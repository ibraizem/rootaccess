//! Orchestration de l'enrichissement firmographique V2 (cascade + merge).

use std::collections::BTreeMap;

/// Priorité décroissante des sources au merge (gauche = plus prioritaire).
const SOURCE_PRIORITY: &[&str] = &[
    "insee", "mentions_legales", "pappers", "societe_com", "pjpro", "datalegal", "google_maps",
];

fn source_rank(source: &str) -> usize {
    SOURCE_PRIORITY.iter().position(|s| *s == source).unwrap_or(usize::MAX)
}

/// Une valeur candidate pour un champ donné, issue d'une source.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FieldCandidate {
    pub field: String,
    pub value: String,
    pub source: String,
    pub confidence: f32,
}

/// Sélectionne, pour chaque champ, le meilleur candidat selon (priorité source, puis confiance).
pub fn merge_candidates(candidates: Vec<FieldCandidate>) -> BTreeMap<String, FieldCandidate> {
    let mut best: BTreeMap<String, FieldCandidate> = BTreeMap::new();
    for c in candidates {
        match best.get(&c.field) {
            Some(existing) => {
                let better = source_rank(&c.source) < source_rank(&existing.source)
                    || (source_rank(&c.source) == source_rank(&existing.source)
                        && c.confidence > existing.confidence);
                if better {
                    best.insert(c.field.clone(), c);
                }
            }
            None => {
                best.insert(c.field.clone(), c);
            }
        }
    }
    best
}

use async_trait::async_trait;

/// Clés de lookup disponibles pour une source.
#[derive(Debug, Clone)]
pub struct EnrichInput {
    pub company_name: Option<String>,
    pub siren: Option<String>,
    /// Commune/département pour désambiguïsation (issu de Google Maps/adresse).
    pub locality: Option<String>,
}

/// Une source d'enrichissement : produit des `FieldCandidate`.
#[async_trait]
pub trait EnrichmentSource: Send + Sync {
    fn name(&self) -> &'static str;
    /// Récupère les candidats de cette source. Erreur tolérée (source droppée).
    /// `search` permet aux sources de localiser leur page via une recherche
    /// `site:<domaine>` quand le SIREN n'est pas (encore) connu.
    async fn fetch(
        &self,
        input: &EnrichInput,
        search: &crate::search_engine::WebSearchClient,
    ) -> Result<Vec<FieldCandidate>, String>;
}

/// Confiance minimale pour APPLIQUER un match flou comme enrichissement.
const FUZZY_APPLY_MIN: f32 = 0.55;

/// Décide si un match flou doit être appliqué : il faut qu'il soit unique ET
/// au-dessus du seuil. Sinon → `siren_confirmed = false`, INSEE non appliqué.
pub fn should_apply_fuzzy(unique: bool, similarity: f32) -> bool {
    unique && similarity >= FUZZY_APPLY_MIN
}

use crate::handlers::leads_shared::{EnrichedField, EnrichmentBlock};
use crate::handlers::leads_sirene;
use crate::handlers::leads_enrich_sources;
use crate::models::AppState;
use std::sync::Arc;
use tracing::warn;

/// Champs "complets" qui, une fois tous présents, stoppent le fan-out Tier 2.
const KEY_FIELDS: &[&str] = &["siren", "dirigeant", "email", "telephone"];

fn missing_key_fields(merged: &BTreeMap<String, FieldCandidate>) -> bool {
    KEY_FIELDS.iter().any(|f| !merged.contains_key(*f))
}

/// Cascade d'enrichissement. `seed` = candidats déjà collectés gratuitement
/// (mentions légales + Google Maps) par le pipeline appelant.
pub async fn enrich_company(
    state: &Arc<AppState>,
    input: EnrichInput,
    seed: Vec<FieldCandidate>,
) -> EnrichmentBlock {
    let mut candidates = seed;
    let mut sources_used: Vec<String> = candidates.iter().map(|c| c.source.clone()).collect();
    sources_used.sort();
    sources_used.dedup();
    let mut siren_confirmed = false;

    let mut known_siren = candidates.iter().find(|c| c.field == "siren").map(|c| c.value.clone());
    if known_siren.is_some() {
        siren_confirmed = true;
    }

    // ── Tier 1 : INSEE local ──
    if let Some(siren) = known_siren.clone() {
        match leads_sirene::lookup_by_siren(&state.db_pool, &siren).await {
            Ok(Some(rec)) => push_insee(&mut candidates, &rec, 1.0),
            Ok(None) => {}
            Err(e) => warn!("enrich: lookup INSEE KO: {}", e),
        }
        if !sources_used.iter().any(|s| s == "insee") { sources_used.push("insee".into()); }
    } else if let Some(name) = input.company_name.clone() {
        match leads_sirene::fuzzy_match_denomination(&state.db_pool, &name).await {
            Ok(Some(m)) if should_apply_fuzzy(m.unique, m.similarity) => {
                known_siren = Some(m.record.siren.clone());
                siren_confirmed = false;
                push_insee(&mut candidates, &m.record, m.similarity);
                if !sources_used.iter().any(|s| s == "insee") { sources_used.push("insee".into()); }
            }
            Ok(_) => {}
            Err(e) => warn!("enrich: fuzzy INSEE KO: {}", e),
        }
    }

    // ── Tier 2 : fan-out conditionnel, avec cache Redis par SIREN ──
    let mut merged = merge_candidates(candidates.clone());
    if missing_key_fields(&merged) {
        let mut input_t2 = input.clone();
        if input_t2.siren.is_none() { input_t2.siren = known_siren.clone(); }

        // Si le SIREN est connu, on mémorise/réutilise les candidats Tier 2
        // (la partie coûteuse = ra-pilot). Sinon, fan-out sans cache.
        let tier2: Vec<FieldCandidate> = match known_siren.as_deref() {
            Some(siren) => match cache_get_tier2(state, siren).await {
                Some(cached) => cached,
                None => {
                    let fresh = run_external_sources(state, &input_t2).await;
                    cache_set_tier2(state, siren, &fresh).await;
                    fresh
                }
            },
            None => run_external_sources(state, &input_t2).await,
        };

        for c in &tier2 {
            if !sources_used.iter().any(|s| *s == c.source) {
                sources_used.push(c.source.clone());
            }
        }
        candidates.extend(tier2);
        merged = merge_candidates(candidates);
    }

    EnrichmentBlock {
        siren_confirmed,
        sources_used,
        fields: merged.into_iter().map(|(k, c)| (k, EnrichedField {
            value: c.value, source: c.source, confidence: c.confidence,
        })).collect(),
    }
}

fn push_insee(candidates: &mut Vec<FieldCandidate>, rec: &leads_sirene::SireneRecord, conf: f32) {
    candidates.push(FieldCandidate { field: "siren".into(), value: rec.siren.clone(), source: "insee".into(), confidence: conf });
    // Closure droppée implicitement avant l'accès à `rec.date_creation` ci-dessous
    // posait un conflit d'emprunt mutable sur `candidates` ; on inline les push
    // pour que chaque emprunt soit court et non chevauchant.
    let fields: &[(&str, &Option<String>)] = &[
        ("denomination_legale", &rec.denomination),
        ("dirigeant", &rec.dirigeant),
        ("code_naf", &rec.activite_principale),
        ("tranche_effectifs", &rec.tranche_effectifs),
        ("categorie_entreprise", &rec.categorie_entreprise),
    ];
    for (field, val) in fields {
        if let Some(v) = val.as_ref().filter(|s| !s.trim().is_empty()) {
            candidates.push(FieldCandidate { field: (*field).into(), value: v.clone(), source: "insee".into(), confidence: conf });
        }
    }
    if let Some(d) = rec.date_creation {
        candidates.push(FieldCandidate { field: "date_creation".into(), value: d.to_string(), source: "insee".into(), confidence: conf });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cache Redis des candidats Tier 2 par SIREN (partagé API sync + worker async)
// ─────────────────────────────────────────────────────────────────────────────

/// TTL du cache d'enrichissement Tier 2 : 30 jours (données légales stables).
const ENRICH_CACHE_TTL_SECS: usize = 30 * 24 * 3600;

/// Clé Redis des candidats Tier 2 mis en cache pour un SIREN.
fn enrich_cache_key(siren: &str) -> String {
    format!("enrich:siren:{}", siren)
}

/// Lit les candidats Tier 2 cachés pour un SIREN. Toute erreur Redis/désérial
/// est tolérée (retourne `None` → on refera le fan-out).
async fn cache_get_tier2(state: &Arc<AppState>, siren: &str) -> Option<Vec<FieldCandidate>> {
    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    let key = enrich_cache_key(siren);
    let raw: Option<String> = conn.get(&key).await.ok().flatten();
    raw.and_then(|s| serde_json::from_str(&s).ok())
}

/// Stocke les candidats Tier 2 d'un SIREN avec TTL. Best-effort : un échec
/// Redis ne casse pas l'enrichissement (on log et on continue). Un résultat
/// vide est aussi mis en cache (cache négatif voulu : un SIREN sans donnée
/// externe n'est pas re-scrapé pendant le TTL).
async fn cache_set_tier2(state: &Arc<AppState>, siren: &str, candidates: &[FieldCandidate]) {
    let key = enrich_cache_key(siren);
    let json = match serde_json::to_string(candidates) {
        Ok(j) => j,
        Err(e) => { warn!("enrich: cache serialize KO: {}", e); return; }
    };
    let mut conn = state.redis_conn.clone();
    let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
        .arg(&key)
        .arg(ENRICH_CACHE_TTL_SECS)
        .arg(json)
        .query_async(&mut conn)
        .await;
    if let Err(e) = res {
        warn!("enrich: cache SETEX KO ({}): {}", key, e);
    }
}

/// Lance le fan-out parallèle des sources externes et aplatit leurs candidats.
async fn run_external_sources(state: &Arc<AppState>, input: &EnrichInput) -> Vec<FieldCandidate> {
    let sources = leads_enrich_sources::external_sources();
    let futs = sources.iter().map(|src| {
        let input_ref = input;
        async move {
            match src.fetch(input_ref, &state.search_client).await {
                Ok(c) => c,
                Err(e) => { warn!("enrich: source {} KO: {}", src.name(), e); Vec::new() }
            }
        }
    });
    futures::future::join_all(futs).await.into_iter().flatten().collect()
}

// ─────────────────────────────────────────────────────────────────────────────
// Vérification d'email V2 (Allax Lead) avec cache Redis
// ─────────────────────────────────────────────────────────────────────────────

use neuro_lib::email_verify::{self, EmailVerification};
use crate::handlers::leads_shared::LeadContact;

const EMAILVERIF_TTL_SECS: usize = 30 * 24 * 3600;

fn emailverif_cache_key(email: &str) -> String { format!("emailverif:{}", email) }

/// Vérifie un email avec cache Redis (résultat complet par email). Erreurs Redis
/// tolérées (miss → re-vérif).
pub async fn verify_email_cached(state: &Arc<AppState>, email: &str) -> EmailVerification {
    let key = emailverif_cache_key(email);
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<EmailVerification>(&raw) {
                return v;
            }
        }
    }
    let v = email_verify::verify_email_full(email).await;
    if let Ok(json) = serde_json::to_string(&v) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
            .arg(&key).arg(EMAILVERIF_TTL_SECS).arg(json)
            .query_async(&mut conn).await;
        if let Err(e) = res { warn!("emailverif: SETEX KO ({}): {}", key, e); }
    }
    v
}

/// Vérifie et annote l'email de chaque contact (V2). Jamais de drop.
pub async fn verify_and_annotate_contacts(state: &Arc<AppState>, contacts: &mut [LeadContact]) {
    for c in contacts.iter_mut() {
        let Some(email) = c.email.clone().filter(|e| !e.is_empty()) else { continue; };
        let v = verify_email_cached(state, &email).await;
        c.email_status = Some(v.status.as_str().to_string());
        c.email_confidence = Some(v.confidence);
        c.email_is_role = Some(v.is_role);
    }
}

/// Contacts FACTURABLES : exclut ceux dont l'unique canal est un email `invalid`
/// (pas de téléphone). V1 (email_status=None) → tous comptés.
pub fn billable_contacts(contacts: &[LeadContact]) -> usize {
    contacts.iter().filter(|c| {
        let email_invalid = c.email_status.as_deref() == Some("invalid");
        let has_phone = c.phone.as_ref().is_some_and(|p| !p.is_empty());
        !(email_invalid && !has_phone)
    }).count()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cand(field: &str, value: &str, source: &str, confidence: f32) -> FieldCandidate {
        FieldCandidate { field: field.into(), value: value.into(), source: source.into(), confidence }
    }

    #[test]
    fn insee_wins_over_scraped_for_same_field() {
        let merged = merge_candidates(vec![
            cand("dirigeant", "J. Dupont", "societe_com", 0.9),
            cand("dirigeant", "Jean Dupont", "insee", 0.95),
        ]);
        assert_eq!(merged["dirigeant"].value, "Jean Dupont");
        assert_eq!(merged["dirigeant"].source, "insee");
    }

    #[test]
    fn higher_confidence_wins_within_same_source() {
        let merged = merge_candidates(vec![
            cand("email", "a@x.fr", "pappers", 0.6),
            cand("email", "contact@x.fr", "pappers", 0.85),
        ]);
        assert_eq!(merged["email"].value, "contact@x.fr");
    }

    use super::should_apply_fuzzy;

    #[test]
    fn fuzzy_applied_only_if_unique() {
        assert!(should_apply_fuzzy(true, 0.7));
        assert!(!should_apply_fuzzy(false, 0.9));
        assert!(!should_apply_fuzzy(true, 0.4));
    }

    #[test]
    fn field_candidate_roundtrips_json() {
        let c = FieldCandidate { field: "siren".into(), value: "552100554".into(), source: "pappers".into(), confidence: 0.85 };
        let json = serde_json::to_string(&c).unwrap();
        let back: FieldCandidate = serde_json::from_str(&json).unwrap();
        assert_eq!(back.value, "552100554");
        assert_eq!(back.source, "pappers");
        assert!((back.confidence - 0.85).abs() < f32::EPSILON);
    }

    #[test]
    fn cache_key_is_namespaced_by_siren() {
        assert_eq!(enrich_cache_key("552100554"), "enrich:siren:552100554");
    }

    #[test]
    fn emailverif_keys_namespaced() {
        assert_eq!(emailverif_cache_key("a@b.fr"), "emailverif:a@b.fr");
    }

    #[test]
    fn billable_excludes_invalid_only_contacts() {
        use crate::handlers::leads_shared::LeadContact;
        let mk = |email_status: Option<&str>, phone: Option<&str>| LeadContact {
            email_status: email_status.map(String::from),
            phone: phone.map(String::from),
            ..Default::default()
        };
        let contacts = vec![
            mk(Some("deliverable"), None),
            mk(Some("invalid"), None),
            mk(Some("invalid"), Some("+33123456789")),
            mk(None, None),
        ];
        assert_eq!(billable_contacts(&contacts), 3);
    }
}
