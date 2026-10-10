//! Dorking LinkedIn pour enrichir les `key_decision_makers` issus du scoring
//! LLM (`scoring::LeadScore.key_decision_makers`).
//!
//! Stratégie : pour un décideur sans `linkedin_url`, lance une recherche
//! `site:linkedin.com/in/ "<name>" "<company>"` via `WebSearchClient` (websurfx
//! puis fallback DDG en interne) et garde le premier résultat dont le slug
//! `/in/<slug>` matche au moins un mot du name (anti-homonyme).
//!
//! ## Garanties
//!
//! - **Cap par batch** : `DORKING_MAX_PER_BATCH` (10) — au-delà, on tronque.
//!   Évite qu'un job V2 sur 100 contacts ne lance 100 dorking searches.
//! - **Concurrence bornée** : `DORKING_CONCURRENCY` (5) via `Semaphore`.
//!   Évite le rate-limit DDG sur fan-out massif.
//! - **Cache (name, company) → URL** : Moka 5000 entrées, TTL 7j. Les profils
//!   LinkedIn sont stables, on évite de re-cogner DDG pour la même paire.
//!   La valeur cache est `Option<String>` — `None` = miss connu (négatif),
//!   évite de re-tenter sur les noms introuvables.
//! - **Validation slug match** : refuse les URLs où le slug LinkedIn ne contient
//!   aucun mot du name (≥3 chars). Réduit drastiquement les faux positifs
//!   d'homonymes.
//! - **Logs explicites** : `warn!` sur erreur DDG (vs `.ok()` silencieux),
//!   `debug!` sur cache hit/miss et rejets validation.
//!
//! ## Conformité mémoires
//!
//! Respecte `linkedin-no-direct-scraping` : aucune requête vers `linkedin.com`,
//! uniquement DDG/websurfx en tant qu'index. On stocke l'URL trouvée mais on
//! ne scrape pas la page LinkedIn elle-même.

use crate::search_engine::WebSearchClient;
use moka::future::Cache;
use neuro_lib::web_search::SearchQuery;
use std::sync::OnceLock;
use std::time::Duration;
use tokio::sync::Semaphore;
use tracing::{debug, warn};

/// Cap dur de dorking par batch (un appel `dork_decision_makers`).
pub const DORKING_MAX_PER_BATCH: usize = 10;

/// Concurrence max simultanée pour les requêtes dorking.
const DORKING_CONCURRENCY: usize = 5;

/// Capacité du cache LinkedIn (`name|company` → `Option<URL>`).
const CACHE_CAPACITY: u64 = 5_000;

/// TTL des entrées de cache (profils LinkedIn = stables).
const CACHE_TTL: Duration = Duration::from_secs(7 * 24 * 3_600);

/// Nombre max de résultats DDG à examiner par requête (économie quota DDG).
const PER_QUERY_RESULTS: u8 = 2;

/// Décideur enrichi (input du dorking).
pub trait DecisionMakerLike {
    fn name(&self) -> &str;
    fn linkedin_url(&self) -> Option<&str>;
    fn set_linkedin_url(&mut self, url: String);
}

impl DecisionMakerLike for crate::scoring::DecisionMaker {
    fn name(&self) -> &str {
        &self.name
    }
    fn linkedin_url(&self) -> Option<&str> {
        self.linkedin_url.as_deref()
    }
    fn set_linkedin_url(&mut self, url: String) {
        self.linkedin_url = Some(url);
    }
}

/// Permet de dorker directement les `LeadContact` post-merge (utile au V2
/// sync qui dorke à la fois les DMs synthétiques et les contacts extraits
/// par `LeadExtractor`). Un contact sans name retournera `""` → filtré côté
/// helper (skip).
///
/// Le type `LeadContact` est partagé entre v1 et v2 via `leads_shared`.
impl DecisionMakerLike for crate::handlers::leads_shared::LeadContact {
    fn name(&self) -> &str {
        self.name.as_deref().unwrap_or("")
    }
    fn linkedin_url(&self) -> Option<&str> {
        self.linkedin.as_deref()
    }
    fn set_linkedin_url(&mut self, url: String) {
        self.linkedin = Some(url);
    }
}

/// Cache global lazy. `Option<String>` : `Some(url)` = hit positif,
/// `None` = hit négatif (DDG n'a rien retourné de valide). Évite de
/// re-cogner DDG pour la même requête dans la fenêtre TTL.
fn cache() -> &'static Cache<String, Option<String>> {
    static CACHE: OnceLock<Cache<String, Option<String>>> = OnceLock::new();
    CACHE.get_or_init(|| {
        Cache::builder()
            .max_capacity(CACHE_CAPACITY)
            .time_to_live(CACHE_TTL)
            .build()
    })
}

/// Sémaphore global lazy.
fn semaphore() -> &'static Semaphore {
    static SEM: OnceLock<Semaphore> = OnceLock::new();
    SEM.get_or_init(|| Semaphore::new(DORKING_CONCURRENCY))
}

/// Enrichit en place une liste de décideurs avec leur URL LinkedIn.
///
/// - Ne dorke QUE les décideurs sans `linkedin_url` déjà set.
/// - Tronque à `DORKING_MAX_PER_BATCH` (les surplus restent sans URL).
/// - Concurrence bornée via le sémaphore global.
/// - Cache cross-requêtes via le cache global Moka.
///
/// Retourne `(found, attempted)` pour observabilité.
pub async fn dork_decision_makers<T: DecisionMakerLike + Send>(
    dms: &mut [T],
    company: &str,
) -> (usize, usize) {
    let company_norm = normalize(company);
    if company_norm.is_empty() {
        debug!("dork: company vide, skip batch");
        return (0, 0);
    }

    let web_client = match WebSearchClient::new() {
        Ok(c) => c,
        Err(e) => {
            warn!("dork: WebSearchClient init KO: {e} — skip batch");
            return (0, 0);
        }
    };

    let mut futures = Vec::new();
    let mut attempted = 0usize;

    for (idx, dm) in dms.iter().enumerate() {
        if dm.linkedin_url().is_some() {
            continue;
        }
        if attempted >= DORKING_MAX_PER_BATCH {
            debug!(
                "dork: cap atteint ({}), {} décideurs restants ignorés",
                DORKING_MAX_PER_BATCH,
                dms.len().saturating_sub(idx)
            );
            break;
        }
        let name = dm.name().trim().to_string();
        if name.is_empty() {
            continue;
        }
        attempted += 1;
        let client = web_client.clone();
        let company_q = company.to_string();
        let name_q = name.clone();
        let cache_key = format!("{}|{}", normalize(&name), company_norm);
        futures.push(async move {
            let url = lookup_or_search(&client, &name_q, &company_q, cache_key).await;
            (idx, url)
        });
    }

    let results = futures::future::join_all(futures).await;
    let mut found = 0usize;
    for (idx, url_opt) in results {
        if let Some(url) = url_opt {
            dms[idx].set_linkedin_url(url);
            found += 1;
        }
    }
    debug!(
        "dork: {}/{} décideurs enrichis (cap={}, conc={})",
        found, attempted, DORKING_MAX_PER_BATCH, DORKING_CONCURRENCY
    );
    (found, attempted)
}

async fn lookup_or_search(
    client: &WebSearchClient,
    name: &str,
    company: &str,
    cache_key: String,
) -> Option<String> {
    // Cache hit (positif OU négatif) → court-circuit.
    if let Some(cached) = cache().get(&cache_key).await {
        debug!("dork: cache HIT key={}", cache_key);
        return cached;
    }

    // Sémaphore : limite la concurrence sortante vers DDG/websurfx.
    let permit = match semaphore().acquire().await {
        Ok(p) => p,
        Err(_) => {
            warn!("dork: semaphore closed (shutdown ?) — skip");
            return None;
        }
    };
    let query = format!("site:linkedin.com/in/ \"{}\" \"{}\"", name, company);
    let sq = SearchQuery::new(&query).count(PER_QUERY_RESULTS);

    let results = match client.search(&sq, None).await {
        Ok(r) => r,
        Err(e) => {
            warn!("dork: search KO pour '{}' @ '{}': {}", name, company, e);
            drop(permit);
            // On NE cache PAS les erreurs réseau (transitoires) — réessai au
            // prochain dorking demandé.
            return None;
        }
    };
    drop(permit);

    // Filtre URLs linkedin.com/in/ et validate slug match.
    let url = results
        .into_iter()
        .find_map(|r| {
            if r.url.contains("linkedin.com/in/") && slug_matches_name(&r.url, name) {
                Some(r.url)
            } else {
                None
            }
        });

    if url.is_none() {
        debug!(
            "dork: aucun match valide pour '{}' @ '{}' (homonyme rejeté ou 0 résultat)",
            name, company
        );
    }
    cache().insert(cache_key, url.clone()).await;
    url
}

/// Vérifie que le slug LinkedIn (segment après `/in/`) contient au moins un
/// mot ≥3 caractères du `name`. Réduit drastiquement les homonymes : un
/// "John Smith" dont le slug est `marie-dupont-12345` est rejeté.
fn slug_matches_name(url: &str, name: &str) -> bool {
    let slug = match url.split("/in/").nth(1) {
        Some(s) => s.split(['/', '?', '#']).next().unwrap_or(""),
        None => return false,
    };
    let slug_norm = normalize(slug);
    let name_words: Vec<&str> = name
        .split_whitespace()
        .filter(|w| w.chars().count() >= 3)
        .collect();
    if name_words.is_empty() {
        // Name trop court / vide → on accepte par défaut (pas de signal).
        return true;
    }
    name_words.iter().any(|w| slug_norm.contains(&normalize(w)))
}

/// Normalisation : lowercase, alphanumérique + tirets seulement (compatible
/// avec le format slug LinkedIn). Remplace les autres chars par rien.
fn normalize(s: &str) -> String {
    s.chars()
        .map(|c| c.to_ascii_lowercase())
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_match_accepts_partial() {
        assert!(slug_matches_name(
            "https://www.linkedin.com/in/jean-dupont-12345/",
            "Jean Dupont"
        ));
        assert!(slug_matches_name(
            "https://linkedin.com/in/jdupont",
            "Jean Dupont"
        ));
    }

    #[test]
    fn slug_match_rejects_homonyme() {
        // "Jean Martin" vs slug "marie-dupont-12345" → rejeté.
        assert!(!slug_matches_name(
            "https://linkedin.com/in/marie-dupont-12345",
            "Jean Martin"
        ));
    }

    #[test]
    fn slug_match_accepts_short_name() {
        // Pas de mot ≥3 chars dans le name → accepte par défaut (pas de signal).
        assert!(slug_matches_name("https://linkedin.com/in/al-x", "Al X"));
    }

    #[test]
    fn slug_match_handles_no_in_segment() {
        assert!(!slug_matches_name(
            "https://linkedin.com/company/foo",
            "Foo"
        ));
    }
}
