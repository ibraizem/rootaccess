//! Résolution des décideurs (V2) : fusion LLM pages + dirigeant INSEE,
//! inférence du format email de la société, génération + vérification des
//! emails nominatifs (via Cluster B). Respecte linkedin-no-direct-scraping.

/// Translittération accents → ASCII (cohérente avec le reste du code leads).
fn deaccent(s: &str) -> String {
    s.chars().map(|c| match c {
        'à'|'â'|'ä'|'á'|'ã' => 'a', 'ç' => 'c',
        'è'|'é'|'ê'|'ë' => 'e', 'î'|'ï'|'í'|'ì' => 'i',
        'ô'|'ö'|'ó'|'ò'|'õ' => 'o', 'û'|'ü'|'ú'|'ù' => 'u',
        'ÿ' => 'y', 'ñ' => 'n', other => other,
    }).collect()
}

/// Nom normalisé pour la déduplication : minuscules + sans accents + espaces compactés.
pub fn normalize_name(name: &str) -> String {
    deaccent(&name.to_lowercase()).split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Particules ignorées en tête de nom de famille.
const PARTICLES: &[&str] = &["de", "du", "des", "le", "la", "les", "van", "von", "del"];

/// Découpe un nom complet en (prénom, nom) normalisés ASCII minuscules,
/// sans ponctuation. `None` si on ne peut pas isoler deux tokens.
pub fn split_name(name: &str) -> Option<(String, String)> {
    let cleaned: String = deaccent(&name.to_lowercase())
        .chars().map(|c| if c.is_ascii_alphabetic() || c.is_whitespace() || c == '-' { c } else { ' ' })
        .collect();
    let tokens: Vec<&str> = cleaned.split_whitespace().filter(|t| !t.is_empty()).collect();
    if tokens.len() < 2 { return None; }
    let prenom = tokens[0].replace('-', "");
    let nom = tokens.iter().skip(1)
        .find(|t| !PARTICLES.contains(t))
        .map(|t| t.replace('-', ""))
        .unwrap_or_else(|| tokens[tokens.len() - 1].replace('-', ""));
    if prenom.is_empty() || nom.is_empty() { return None; }
    Some((prenom, nom))
}

/// Patterns d'email d'entreprise, par fréquence décroissante FR/EN.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EmailPattern { FirstDotLast, FInitLast, First, Last, FirstLast }

pub const PATTERN_ORDER: &[EmailPattern] = &[
    EmailPattern::FirstDotLast, EmailPattern::FInitLast,
    EmailPattern::First, EmailPattern::Last, EmailPattern::FirstLast,
];

impl EmailPattern {
    /// Local-part pour ce pattern. `None` si impossible (ex prénom vide pour FInitLast).
    pub fn local(&self, prenom: &str, nom: &str) -> Option<String> {
        let l = match self {
            EmailPattern::FirstDotLast => format!("{}.{}", prenom, nom),
            EmailPattern::FInitLast => format!("{}{}", prenom.chars().next()?, nom),
            EmailPattern::First => prenom.to_string(),
            EmailPattern::Last => nom.to_string(),
            EmailPattern::FirstLast => format!("{}{}", prenom, nom),
        };
        if l.is_empty() { None } else { Some(l) }
    }
}

/// Infère le pattern d'une société à partir d'un couple (nom complet, email connu).
pub fn infer_pattern(full_name: &str, known_email: &str) -> Option<EmailPattern> {
    let (prenom, nom) = split_name(full_name)?;
    let local = known_email.split('@').next()?.to_lowercase();
    let local = deaccent(&local);
    PATTERN_ORDER.iter().copied().find(|p| p.local(&prenom, &nom).as_deref() == Some(local.as_str()))
}

/// Génère les candidats `local@domain` pour un décideur. `inferred` est testé en
/// premier. Cap dur : 4 candidats, dédupliqués.
pub fn generate_candidates(full_name: &str, domain: &str, inferred: Option<EmailPattern>) -> Vec<String> {
    let Some((prenom, nom)) = split_name(full_name) else { return Vec::new(); };
    let mut order: Vec<EmailPattern> = Vec::new();
    if let Some(p) = inferred { order.push(p); }
    for p in PATTERN_ORDER { if !order.contains(p) { order.push(*p); } }
    let mut out: Vec<String> = Vec::new();
    for p in order {
        if let Some(local) = p.local(&prenom, &nom) {
            let addr = format!("{}@{}", local, domain);
            if !out.contains(&addr) { out.push(addr); }
        }
        if out.len() >= 4 { break; }
    }
    out
}

use crate::handlers::leads_shared::LeadContact;

/// Domaine email cible : domaine le plus fréquent parmi les emails des contacts,
/// sinon le domaine de repli (prospect), nettoyé (scheme/www/chemin retirés).
pub fn pick_email_domain(contacts: &[LeadContact], fallback: &str) -> String {
    use std::collections::HashMap;
    let mut counts: HashMap<String, usize> = HashMap::new();
    for c in contacts {
        if let Some(email) = c.email.as_deref() {
            if let Some(dom) = email.split('@').nth(1) {
                *counts.entry(dom.to_lowercase()).or_default() += 1;
            }
        }
    }
    if let Some((dom, _)) = counts.into_iter().max_by_key(|(_, n)| *n) {
        return dom;
    }
    let f = fallback.trim().to_lowercase();
    let f = f.strip_prefix("https://").or_else(|| f.strip_prefix("http://")).unwrap_or(&f);
    let f = f.strip_prefix("www.").unwrap_or(f);
    f.split(['/', '?', '#']).next().unwrap_or(f).to_string()
}

use crate::models::AppState;
use crate::scoring::DecisionMaker;
use neuro_lib::email_verify::EmailStatus;
use std::sync::Arc;
use tracing::info;

/// Infère le pattern email de la société depuis un contact ayant (nom, email).
fn infer_company_pattern(contacts: &[LeadContact]) -> Option<EmailPattern> {
    for c in contacts {
        if let (Some(name), Some(email)) = (c.name.as_deref(), c.email.as_deref()) {
            if let Some(p) = infer_pattern(name, email) {
                return Some(p);
            }
        }
    }
    None
}

/// Trouve l'index d'un contact par nom normalisé.
fn find_by_name(contacts: &[LeadContact], name: &str) -> Option<usize> {
    let target = normalize_name(name);
    contacts.iter().position(|c| c.name.as_deref().map(normalize_name) == Some(target.clone()))
}

/// Résout et enrichit les décideurs. Fusionne LLM + dirigeant INSEE, marque
/// `is_decision_maker`, infère le pattern, génère + vérifie les emails nominatifs.
pub async fn resolve_and_enrich(
    state: &Arc<AppState>,
    contacts: &mut Vec<LeadContact>,
    llm_dms: Vec<DecisionMaker>,
    insee_dirigeant: Option<String>,
    fallback_domain: &str,
) {
    // 1) Unifier les décideurs : (name, role, linkedin, email_guess).
    let mut dms: Vec<(String, String, Option<String>, Option<String>)> =
        llm_dms.into_iter().map(|d| (d.name, d.role, d.linkedin_url, d.email_guess)).collect();
    if let Some(dir) = insee_dirigeant.filter(|s| !s.trim().is_empty()) {
        let norm = normalize_name(&dir);
        if let Some(existing) = dms.iter_mut().find(|(n, _, _, _)| normalize_name(n) == norm) {
            existing.1 = "Dirigeant".to_string();
        } else {
            dms.push((dir, "Dirigeant".to_string(), None, None));
        }
    }

    // 2) Fusion dans contacts + marquage is_decision_maker.
    for (name, role, linkedin, email_guess) in &dms {
        match find_by_name(contacts, name) {
            Some(i) => {
                let c = &mut contacts[i];
                c.is_decision_maker = true;
                if c.role.is_none() { c.role = Some(role.clone()); }
                if c.linkedin.is_none() { c.linkedin = linkedin.clone(); }
                if c.email.is_none() { c.email = email_guess.clone(); }
            }
            None => {
                contacts.push(LeadContact {
                    name: Some(name.clone()),
                    role: Some(role.clone()),
                    linkedin: linkedin.clone(),
                    email: email_guess.clone(),
                    source_url: fallback_domain.to_string(),
                    is_decision_maker: true,
                    ..Default::default()
                });
            }
        }
    }

    // 3) Inférence du pattern + domaine email.
    let pattern = infer_company_pattern(contacts);
    let domain = pick_email_domain(contacts, fallback_domain);

    // 4) Pour chaque décideur sans email deliverable : générer + vérifier.
    let dm_names: Vec<String> = dms.iter().map(|(n, _, _, _)| n.clone()).collect();
    for name in dm_names {
        let Some(idx) = find_by_name(contacts, &name) else { continue; };
        if contacts[idx].email_status.as_deref() == Some("deliverable") { continue; }

        let candidates = generate_candidates(&name, &domain, pattern);
        if candidates.is_empty() { continue; }

        let mut chosen: Option<(String, neuro_lib::email_verify::EmailVerification)> = None;
        for cand in &candidates {
            let v = crate::handlers::leads_enrich::verify_email_cached(state, cand).await;
            match v.status {
                EmailStatus::Deliverable => { chosen = Some((cand.clone(), v)); break; }
                _ if v.is_catch_all => { chosen = Some((cand.clone(), v)); break; }
                _ => continue,
            }
        }
        if let Some((addr, v)) = chosen {
            let c = &mut contacts[idx];
            c.email = Some(addr);
            c.email_status = Some(v.status.as_str().to_string());
            c.email_confidence = Some(v.confidence);
            c.email_is_role = Some(v.is_role);
        }
    }

    let dm_count = contacts.iter().filter(|c| c.is_decision_maker).count();
    info!("decision_makers: {} décideur(s) résolu(s)", dm_count);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_handles_accents_and_particles() {
        assert_eq!(split_name("Jean Dupont"), Some(("jean".into(), "dupont".into())));
        assert_eq!(split_name("Hélène Côté"), Some(("helene".into(), "cote".into())));
        assert_eq!(split_name("Marc de La Tour"), Some(("marc".into(), "tour".into())));
        assert_eq!(split_name("Cher"), None);
    }

    #[test]
    fn pattern_locals() {
        assert_eq!(EmailPattern::FirstDotLast.local("jean", "dupont").as_deref(), Some("jean.dupont"));
        assert_eq!(EmailPattern::FInitLast.local("jean", "dupont").as_deref(), Some("jdupont"));
        assert_eq!(EmailPattern::First.local("jean", "dupont").as_deref(), Some("jean"));
    }

    #[test]
    fn infer_from_known_pair() {
        assert_eq!(infer_pattern("Jean Martin", "jean.martin@acme.fr"), Some(EmailPattern::FirstDotLast));
        assert_eq!(infer_pattern("Jean Martin", "jmartin@acme.fr"), Some(EmailPattern::FInitLast));
        assert_eq!(infer_pattern("Jean Martin", "info@acme.fr"), None);
    }

    #[test]
    fn generate_caps_at_four_inferred_first() {
        let c = generate_candidates("Jean Dupont", "acme.fr", Some(EmailPattern::Last));
        assert_eq!(c.len(), 4);
        assert_eq!(c[0], "dupont@acme.fr");
        assert!(c.contains(&"jean.dupont@acme.fr".to_string()));
    }

    #[test]
    fn normalize_name_dedup() {
        assert_eq!(normalize_name("Jean  DUPONT"), normalize_name("jean dupont"));
        assert_eq!(normalize_name("Hélène"), "helene");
    }

    fn contact_with_email(email: Option<&str>) -> LeadContact {
        LeadContact { email: email.map(String::from), ..Default::default() }
    }

    #[test]
    fn email_domain_prefers_known_then_fallback() {
        let cs = vec![contact_with_email(Some("a@acme.fr")), contact_with_email(Some("b@acme.fr")), contact_with_email(None)];
        assert_eq!(pick_email_domain(&cs, "https://www.other.com/x"), "acme.fr");
        assert_eq!(pick_email_domain(&[], "https://www.other.com/x"), "other.com");
    }
}
