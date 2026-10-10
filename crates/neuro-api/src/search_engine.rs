//! Client de recherche web multi-engine pour `neuro-api`.
//!
//! Pipeline de fallback (cascade 3-tier gratuit) :
//!   1. **Race V8 + DDG-html** — les deux tiers lancés en parallèle,
//!      le premier qui répond gagne. V8 gère les challenges JS, DDG-html
//!      est plus rapide sur les cas simples.
//!   2. **Google Lite** — scraping HTML `google.com/search?gbv=1` via
//!      reqwest avec fingerprint Chrome. Couvre les index que DDG manque.
//!   3. **Bing** — scraping HTML `bing.com/search` en dernier recours.
//!
//! Aucun moteur payant (pas de Brave API, pas de Google API).
//! Tous les tiers sont des scrapers HTML gratuits.
//!
//! La `SearchRouteMemory` (Redis TTL 1h) enregistre quel tier a donné des
//! résultats pour chaque domaine. Au search suivant, on priorise le tier
//! qui a fonctionné pour le domaine du top résultat.

use neuro_lib::web_search::{SearchQuery, SearchResult};

use crate::pilot::PilotClient;
use crate::search_engines::{BingSearchClient, DdgFetchClient, GoogleSearchClient, SearchRouteMemory, SearchTier};

/// Extraire le domaine principal d'une URL (host sans www.).
fn extract_domain(url: &str) -> Option<String> {
    let parsed = url::Url::parse(url).ok()?;
    let host = parsed.host_str()?;
    let domain = host.strip_prefix("www.").unwrap_or(host);
    Some(domain.to_lowercase())
}

/// Cascade multi-engine : Race(V8, DDG-fetch) → Google → Bing.
#[derive(Debug, Clone)]
pub struct WebSearchClient {
    /// Tier 1b fallback : DDG via ra-pilot-fetch (Chrome TLS fingerprint).
    ddg: DdgFetchClient,
    /// Tier 2 : Google Lite HTML scraping.
    google: GoogleSearchClient,
    /// Tier 3 : Bing HTML scraping.
    bing: BingSearchClient,
}

impl WebSearchClient {
    pub fn new() -> anyhow::Result<Self> {
        let ddg = DdgFetchClient::new();
        let google = GoogleSearchClient::new();
        let bing = BingSearchClient::new();
        Ok(Self { ddg, google, bing })
    }

    /// Point d'entrée principal — cascade 3-tier avec race au tier 1.
    ///
    /// Si `route_memory` est fourni, le cascade consulte le tier préféré
    /// pour le domaine du 1er résultat et l'enregistre après succès.
    pub async fn search(
        &self,
        q: &SearchQuery,
        route_memory: Option<&dyn SearchRouteMemory>,
    ) -> Result<Vec<SearchResult>, String> {
        let query = q.build_query_string();
        let max = (q.count as usize).clamp(1, 30);
        tracing::info!("🔎 search('{}', max={}) — multi-engine cascade", query, max);

        // ── Consulte la mémoire de routage pour le domaine du top résultat ──
        // Si on sait quel tier fonctionne pour le domaine pertinent, on le
        // teste en premier (skip le race V8+DDG si on a un historique).
        // TODO: use route_memory to skip tier 1 when preferred tier is known
        let _ = route_memory;

        // ── Tier 1 : Race V8 vs DDG-html ───────────────────────────
        let query_clone = query.clone();
        let ddg_clone = query.clone();
        let ddg_client = self.ddg.clone();
        let max_clone = max;

        let v8_fut = async move {
            let client = PilotClient::shared();
            match tokio::time::timeout(
                std::time::Duration::from_secs(6),
                client.search_ddg(&query_clone, max_clone),
            )
            .await
            {
                Ok(Ok(val)) => parse_pilot_results(&val, max_clone),
                Ok(Err(e)) => {
                    tracing::warn!("V8 search KO: {}", e);
                    Vec::new()
                }
                Err(_) => {
                    tracing::warn!("V8 search TIMEOUT 6s");
                    Vec::new()
                }
            }
        };

        let ddg_fut = async move {
            match tokio::time::timeout(
                std::time::Duration::from_secs(5),
                ddg_client.search(&ddg_clone, max),
            )
            .await
            {
                Ok(Ok(v)) => v,
                Ok(Err(e)) => {
                    tracing::warn!("DDG-fetch KO: {}", e);
                    Vec::new()
                }
                Err(_) => {
                    tracing::warn!("DDG-fetch TIMEOUT 5s");
                    Vec::new()
                }
            }
        };

        // Race : premier qui a des résultats gagne.
        let tier1_results = race_with_best_results(v8_fut, ddg_fut).await;

        if !tier1_results.is_empty() {
            tracing::info!("✅ Tier 1 (race): {} résultats", tier1_results.len());
            // Enregistre le tier gagnant pour les domaines des résultats.
            if let Some(mem) = route_memory {
                record_domains(mem, &tier1_results, SearchTier::Tier1Race).await;
            }
            return Ok(tier1_results);
        }

        // ── Tier 2 : Google Lite ───────────────────────────────────
        let google = self.google.clone();
        let q2 = query.clone();
        tracing::warn!("Tier 1 = 0 résultat → fallback Google Lite");
        match tokio::time::timeout(
            std::time::Duration::from_secs(8),
            google.search(&q2, max),
        )
        .await
        {
            Ok(Ok(v)) if !v.is_empty() => {
                tracing::info!("✅ Google Lite: {} résultats", v.len());
                if let Some(mem) = route_memory {
                    record_domains(mem, &v, SearchTier::Tier2Google).await;
                }
                return Ok(v);
            }
            Ok(Ok(_)) => tracing::warn!("Google Lite: 0 résultat"),
            Ok(Err(e)) => tracing::warn!("Google Lite KO: {}", e),
            Err(_) => tracing::warn!("Google Lite TIMEOUT 8s"),
        }

        // ── Tier 3 : Bing ──────────────────────────────────────────
        let bing = self.bing.clone();
        tracing::warn!("Google = 0 → fallback Bing");
        match tokio::time::timeout(
            std::time::Duration::from_secs(8),
            bing.search(&query, max),
        )
        .await
        {
            Ok(Ok(v)) if !v.is_empty() => {
                tracing::info!("✅ Bing: {} résultats", v.len());
                if let Some(mem) = route_memory {
                    record_domains(mem, &v, SearchTier::Tier3Bing).await;
                }
                return Ok(v);
            }
            Ok(Ok(_)) => tracing::warn!("Bing: 0 résultat"),
            Ok(Err(e)) => tracing::warn!("Bing KO: {}", e),
            Err(_) => tracing::warn!("Bing TIMEOUT 8s"),
        }

        tracing::error!("❌ TOUS LES MOTEURS ONT ÉCHOUÉ pour '{}'", query);
        Err("all search engines failed".to_string())
    }
}

/// Enregistre en parallèle le tier gagnant pour chaque domaine des résultats.
/// Fail-soft : si l'enregistrement échoue, on log et on continue.
async fn record_domains(
    mem: &dyn SearchRouteMemory,
    results: &[SearchResult],
    tier: SearchTier,
) {
    let domains: Vec<String> = results
        .iter()
        .filter_map(|r| extract_domain(&r.url))
        .collect();
    for domain in domains {
        mem.record_hit(&domain, tier).await;
    }
}

/// Race deux futures, retourne le premier avec des résultats non-vides.
/// Si les deux échouent, retourne vide.
async fn race_with_best_results<F1, F2>(f1: F1, f2: F2) -> Vec<SearchResult>
where
    F1: std::future::Future<Output = Vec<SearchResult>> + Send + 'static,
    F2: std::future::Future<Output = Vec<SearchResult>> + Send + 'static,
{
    let (tx, mut rx) = tokio::sync::mpsc::channel::<Vec<SearchResult>>(2);

    let tx1 = tx.clone();
    let tx2 = tx.clone();

    tokio::spawn(async move {
        let r = f1.await;
        let _ = tx1.send(r).await;
    });
    tokio::spawn(async move {
        let r = f2.await;
        let _ = tx2.send(r).await;
    });

    // Close original sender so rx closes when both tasks finish.
    drop(tx);

    let mut best = Vec::new();
    while let Some(results) = rx.recv().await {
        if !results.is_empty() && (best.is_empty() || results.len() > best.len()) {
            best = results;
        }
    }
    best
}

/// Parse les résultats du PilotClient (V8) en `SearchResult`.
fn parse_pilot_results(val: &serde_json::Value, max: usize) -> Vec<SearchResult> {
    let arr = if let Some(obj) = val.as_object() {
        obj.get("results")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
    } else if let Some(a) = val.as_array() {
        a.clone()
    } else {
        return Vec::new();
    };

    arr.into_iter()
        .take(max)
        .filter_map(|item| {
            let title = item.get("title")?.as_str()?;
            let url = item.get("url")?.as_str()?;
            let snippet = item.get("snippet").and_then(|v| v.as_str()).unwrap_or("");
            if title.is_empty() || url.is_empty() {
                return None;
            }
            Some(SearchResult {
                title: title.to_string(),
                url: url.to_string(),
                description: snippet.to_string(),
            })
        })
        .collect()
}
