//! Dédup contre le CRM client + priorisation ICP (V2 premium).

use crate::handlers::leads_shared::LeadContact;
use crate::models::AppState;
use std::collections::HashSet;
use std::sync::Arc;
use tracing::warn;

const CRMDEDUP_TTL_SECS: usize = 24 * 3600;

fn crmdedup_cache_key(org: &str, domain: &str) -> String {
    format!("crmdedup:{}:{}", org, domain)
}

/// Ensemble des domaines/SIREN présents dans le CRM client (normalisés minuscules).
#[derive(Debug, Clone, Default)]
pub struct CrmExisting {
    pub domains: HashSet<String>,
    pub sirens: HashSet<String>,
}

impl CrmExisting {
    pub fn contains(&self, domain: &str, siren: Option<&str>) -> bool {
        self.domains.contains(&domain.to_lowercase())
            || siren.map(|s| self.sirens.contains(s)).unwrap_or(false)
    }
}

/// Vérifie un batch contre le CRM (appel autoritaire), avec cache Redis best-effort
/// des positifs (TTL 1j) et tolérance panne (set vide si CRM absent/injoignable).
pub async fn check_against_crm(
    state: &Arc<AppState>,
    org_id: &str,
    domains: &[String],
    sirens: &[String],
) -> CrmExisting {
    let res = neuro_lib::crm_webhook::check_existing_in_crm(org_id, domains, sirens).await;
    let existing = CrmExisting {
        domains: res
            .existing_domains
            .into_iter()
            .map(|d| d.to_lowercase())
            .collect(),
        sirens: res.existing_sirens.into_iter().collect(),
    };
    {
        let mut conn = state.redis_conn.clone();
        for d in &existing.domains {
            let key = crmdedup_cache_key(org_id, d);
            let r: Result<(), redis::RedisError> = redis::cmd("SETEX")
                .arg(&key)
                .arg(CRMDEDUP_TTL_SECS)
                .arg("1")
                .query_async(&mut conn)
                .await;
            if let Err(e) = r {
                warn!("crmdedup: SETEX KO ({}): {}", key, e);
            }
        }
    }
    existing
}

/// Facteur de contactabilité d'après le statut email (Cluster B).
pub fn contactability_factor(email_status: Option<&str>) -> f32 {
    match email_status {
        Some("deliverable") => 1.0,
        Some("risky") => 0.6,
        Some("unknown") => 0.3,
        _ => 0.0,
    }
}

/// Meilleure contactabilité parmi les contacts d'un lead.
pub fn best_contactability(contacts: &[LeadContact]) -> f32 {
    contacts.iter()
        .map(|c| contactability_factor(c.email_status.as_deref()))
        .fold(0.0_f32, f32::max)
}

/// Score de priorité ICP composite, borné 0..1. Valeurs absentes → 0.5 (neutre).
pub fn priority_score(
    intent: Option<f32>,
    industry_fit: Option<f32>,
    size_fit: Option<f32>,
    contactability: f32,
) -> f32 {
    let i = intent.unwrap_or(0.5);
    let ind = industry_fit.unwrap_or(0.5);
    let sz = size_fit.unwrap_or(0.5);
    (0.45 * i + 0.25 * ind + 0.15 * sz + 0.15 * contactability).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contactability_by_status() {
        assert_eq!(contactability_factor(Some("deliverable")), 1.0);
        assert_eq!(contactability_factor(Some("risky")), 0.6);
        assert_eq!(contactability_factor(Some("unknown")), 0.3);
        assert_eq!(contactability_factor(Some("invalid")), 0.0);
        assert_eq!(contactability_factor(None), 0.0);
    }

    #[test]
    fn priority_blends_and_clamps() {
        let p = priority_score(Some(1.0), Some(1.0), Some(1.0), 1.0);
        assert!((p - 1.0).abs() < f32::EPSILON);
        let p2 = priority_score(None, None, None, 0.0);
        assert!((p2 - 0.425).abs() < 1e-6);
        let hi = priority_score(Some(1.0), Some(0.0), Some(0.0), 0.0);
        let lo = priority_score(Some(0.0), Some(1.0), Some(1.0), 0.0);
        assert!(hi > lo);
    }

    #[test]
    fn best_contactability_picks_max() {
        let mk = |s: Option<&str>| LeadContact { email_status: s.map(String::from), ..Default::default() };
        let contacts = vec![mk(Some("unknown")), mk(Some("deliverable")), mk(Some("invalid"))];
        assert_eq!(best_contactability(&contacts), 1.0);
        assert_eq!(best_contactability(&[]), 0.0);
    }

    #[test]
    fn crmdedup_key_namespaced() {
        assert_eq!(crmdedup_cache_key("org123", "acme.fr"), "crmdedup:org123:acme.fr");
    }
}
