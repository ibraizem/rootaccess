//! Webhook RA → Allax CRM (crm-backend NestJS).
//!
//! Quand un lead est extrait via `/v*/leads/extract` ou `/v*/leads/jobs`,
//! on push un payload signé HMAC-SHA256 vers `ALLAX_CRM_WEBHOOK_URL`
//! (typiquement `https://crm.allax.com/api/leads/allax-ingest`).
//!
//! Le CRM upsert via `(workspaceId, allaxDomain)` côté Prisma — un même
//! domaine ré-extrait remplace ses données précédentes sans dupliquer le
//! Lead. Le user voit son lead enrichi (intent_score, decision_makers,
//! Google Maps…) directement dans la table CRM.
//!
//! **Fire-and-forget** : un échec ne casse pas le call `/v*/leads/extract`,
//! il est juste loggué en `warn!`. Le caller (handlers/leads*.rs) doit
//! tourner ça en `tokio::spawn`.
//!
//! Config :
//! - `ALLAX_CRM_WEBHOOK_URL` : URL absolue. Absent → no-op silencieux.
//! - `ALLAX_CRM_WEBHOOK_SECRET` : secret HMAC partagé avec le CRM
//!   (`ALLAX_WEBHOOK_SECRET` côté NestJS).

use anyhow::Result;
use hmac::{Hmac, Mac};
use serde::Serialize;
use serde_json::Value as JsonValue;
use sha2::Sha256;
use tracing::{debug, warn};

type HmacSha256 = Hmac<Sha256>;

#[derive(Serialize)]
pub struct AllaxIngestPayload<'a> {
    pub workspace_id: &'a str,
    pub job_id: Option<&'a str>,
    pub leads: Vec<JsonValue>,
}

/// Push best-effort vers le CRM. Renvoie Ok si pas configuré (no-op) ou
/// upload réussi. Err uniquement si la signature/serialization échoue.
pub async fn push_to_crm(payload: AllaxIngestPayload<'_>) -> Result<()> {
    let url = match std::env::var("ALLAX_CRM_WEBHOOK_URL").ok() {
        Some(u) if !u.trim().is_empty() => u,
        _ => {
            debug!("ALLAX_CRM_WEBHOOK_URL non configuré, skip CRM push");
            return Ok(());
        }
    };
    let secret = std::env::var("ALLAX_CRM_WEBHOOK_SECRET").unwrap_or_default();
    if secret.is_empty() {
        warn!("ALLAX_CRM_WEBHOOK_URL set mais ALLAX_CRM_WEBHOOK_SECRET manquant — skip CRM push");
        return Ok(());
    }

    let body = serde_json::to_string(&payload)?;
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| anyhow::anyhow!("HMAC key invalide : {}", e))?;
    mac.update(body.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()?;

    let resp = client
        .post(&url)
        .header("X-Allax-Signature", format!("sha256={}", sig))
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        warn!(
            "Allax CRM webhook a retourné {} : {}",
            status,
            text.chars().take(200).collect::<String>()
        );
    } else {
        debug!("Allax CRM webhook push OK ({} leads)", payload.leads.len());
    }
    Ok(())
}

/// Helper : spawn le push en tokio task pour fire-and-forget. Loggue en warn
/// si la sérialisation/signature échoue.
pub fn spawn_push(workspace_id: String, job_id: Option<String>, leads: Vec<JsonValue>) {
    tokio::spawn(async move {
        let payload = AllaxIngestPayload {
            workspace_id: &workspace_id,
            job_id: job_id.as_deref(),
            leads,
        };
        if let Err(e) = push_to_crm(payload).await {
            warn!("Allax CRM webhook push échec : {}", e);
        }
    });
}

// ─── Research session tracking (Phase 2 Stripe) ──────────────────────────

#[derive(Serialize)]
pub struct ResearchSessionPayload<'a> {
    pub workspace_id: &'a str,
    pub session_id: &'a str,
    pub depth: &'a str,
    pub cost_eur: f64,
}

/// Push d'une session Research terminée vers le CRM pour tracking quota
/// `AllaxUsageRecord.researchSessions`. Endpoint cible : `/api/research/session-ingest`.
/// HMAC partagé avec `push_to_crm` (même secret).
async fn push_research_session(payload: ResearchSessionPayload<'_>) -> Result<()> {
    let base_url = match std::env::var("ALLAX_CRM_WEBHOOK_URL").ok() {
        Some(u) if !u.trim().is_empty() => u,
        _ => {
            debug!("ALLAX_CRM_WEBHOOK_URL non configuré, skip research push");
            return Ok(());
        }
    };
    let secret = std::env::var("ALLAX_CRM_WEBHOOK_SECRET").unwrap_or_default();
    if secret.is_empty() {
        warn!("ALLAX_CRM_WEBHOOK_SECRET manquant — skip research push");
        return Ok(());
    }

    // L'URL leads-ingest typique = `.../api/leads/allax-ingest`. Substitue
    // le segment final pour pointer sur `/api/research/session-ingest`.
    // Permet à l'admin de configurer 1 seule env var.
    let url = base_url
        .trim_end_matches('/')
        .trim_end_matches("/api/leads/allax-ingest")
        .to_string()
        + "/api/research/session-ingest";

    let body = serde_json::to_string(&payload)?;
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| anyhow::anyhow!("HMAC key invalide : {}", e))?;
    mac.update(body.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()?;

    let resp = client
        .post(&url)
        .header("X-Allax-Signature", format!("sha256={}", sig))
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        warn!(
            "Allax research webhook a retourné {} : {}",
            status,
            text.chars().take(200).collect::<String>()
        );
    }
    Ok(())
}

// ─── Dédup CRM (Allax Lead V2) ────────────────────────────────────────────

/// Identifiants déjà présents dans le CRM client (réponse du check).
#[derive(Debug, Clone, Default, serde::Deserialize)]
pub struct ExistingSet {
    #[serde(default)]
    pub existing_domains: Vec<String>,
    #[serde(default)]
    pub existing_sirens: Vec<String>,
}

#[derive(serde::Serialize)]
struct CheckPayload<'a> {
    organization_id: &'a str,
    domains: &'a [String],
    sirens: &'a [String],
}

/// Interroge le CRM : quels domaines/SIREN existent déjà pour cette org ?
/// CRM non configuré / injoignable / erreur → `ExistingSet` vide (best-effort).
pub async fn check_existing_in_crm(
    organization_id: &str,
    domains: &[String],
    sirens: &[String],
) -> ExistingSet {
    let base = match std::env::var("ALLAX_CRM_WEBHOOK_URL").ok() {
        Some(u) if !u.is_empty() => u,
        _ => return ExistingSet::default(),
    };
    let secret = std::env::var("ALLAX_CRM_WEBHOOK_SECRET").unwrap_or_default();
    if secret.is_empty() {
        return ExistingSet::default();
    }

    let payload = CheckPayload {
        organization_id,
        domains,
        sirens,
    };
    let body = match serde_json::to_string(&payload) {
        Ok(b) => b,
        Err(_) => return ExistingSet::default(),
    };

    let mut mac = match HmacSha256::new_from_slice(secret.as_bytes()) {
        Ok(m) => m,
        Err(_) => return ExistingSet::default(),
    };
    mac.update(body.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());

    let url = format!("{}/check", base.trim_end_matches('/'));
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build()
    {
        Ok(c) => c,
        Err(_) => return ExistingSet::default(),
    };
    match client
        .post(&url)
        .header("X-Allax-Signature", format!("sha256={}", sig))
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            resp.json::<ExistingSet>().await.unwrap_or_default()
        }
        _ => ExistingSet::default(),
    }
}

/// Helper : spawn le push d'une session Research en tokio task.
pub fn spawn_push_research_session(
    workspace_id: String,
    session_id: String,
    depth: String,
    cost_eur: f64,
) {
    tokio::spawn(async move {
        let payload = ResearchSessionPayload {
            workspace_id: &workspace_id,
            session_id: &session_id,
            depth: &depth,
            cost_eur,
        };
        if let Err(e) = push_research_session(payload).await {
            warn!("Allax research webhook push échec : {}", e);
        }
    });
}
