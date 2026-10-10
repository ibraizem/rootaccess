//! Thin wrapper autour de `neuro_lib::scrape_pipeline::ScrapePipeline`.
//!
//! Depuis le refactor ScrapePipeline (cf. CLAUDE.md), la cascade tier 1+2+3
//! vit dans `neuro-lib` pour être partagée entre `neuro-api` et `neuro-worker`.
//! Ce fichier expose une API stable côté neuro-api :
//! - Pipeline singleton (`shared_pipeline()`) avec adapter `V8Fetcher` qui
//!   wrappe `crate::pilot::PilotClient`.
//! - `fetch_with_fallback(url, strategy)` qui mappe `ScrapeError → ApiError`.
//! - Re-export des types publics (`FetchResult`, `FetchStrategy`, `FetchTier`)
//!   pour que les handlers existants n'aient rien à changer.
//! - `fetch_via_http(url)` et `fetch_via_v8(url)` exposés pour les call sites
//!   qui forcent un tier précis (batch, scrape stealth=true).

use std::sync::{Arc, OnceLock};

use async_trait::async_trait;
use neuro_lib::scrape_pipeline::{ScrapeError, ScrapePipeline, V8Fetcher};

use crate::error::ApiError;
use crate::pilot::PilotClient;

// Re-exports : les handlers continuent d'importer depuis `fetch_strategy::*`.
// `FetchTier` exposé pour les call sites qui matchent sur le tier dans la
// sérialisation JSON (`FetchResult.tier_used`).
#[allow(unused_imports)]
pub use neuro_lib::scrape_pipeline::{FetchMode, FetchResult, FetchStrategy, FetchTier};

/// Adapter qui plug le `PilotClient` historique (V8 actor `pilot/manager.rs`)
/// sur le trait `V8Fetcher` du pipeline. Sera supprimé en PR 3 quand le V8
/// actor sera déplacé dans neuro-lib.
struct PilotClientAdapter;

#[async_trait]
impl V8Fetcher for PilotClientAdapter {
    async fn navigate(&self, url: &str) -> Result<(), String> {
        PilotClient::shared().navigate(url).await
    }

    async fn evaluate_bool(&self, expr: &str) -> Result<bool, String> {
        let v = PilotClient::shared().evaluate(expr).await?;
        Ok(v.as_bool().unwrap_or(false))
    }

    async fn evaluate_str(&self, expr: &str) -> Result<String, String> {
        let v = PilotClient::shared().evaluate(expr).await?;
        Ok(v.as_str().unwrap_or_default().to_string())
    }

    async fn get_html(&self) -> Result<String, String> {
        PilotClient::shared().get_html().await
    }
}

/// Pipeline singleton process-wide. Construit paresseusement au premier appel.
fn shared_pipeline() -> &'static ScrapePipeline {
    static PIPELINE: OnceLock<ScrapePipeline> = OnceLock::new();
    PIPELINE.get_or_init(|| {
        let fetch_client = crate::handlers::crawl::shared_fetch_client_arc().clone();
        ScrapePipeline::new(fetch_client).with_v8(Arc::new(PilotClientAdapter))
    })
}

/// Mappe `ScrapeError` (neuro-lib, framework-agnostic) vers `ApiError`
/// (neuro-api, axum HTTP). Tout est traité comme `Scraping` côté HTTP : c'est
/// l'utilisateur qui décide quoi faire d'un 502 (retry, autre URL…).
fn map_err(e: ScrapeError) -> ApiError {
    ApiError::Scraping(e.to_string())
}

/// Fonction principale exposée aux handlers. Signature préservée pour
/// rétro-compat — les call sites n'ont pas à changer.
pub async fn fetch_with_fallback(
    url: &str,
    strategy: FetchStrategy,
) -> Result<FetchResult, ApiError> {
    shared_pipeline()
        .fetch_url(url, strategy)
        .await
        .map_err(map_err)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_strategy_sane() {
        let s = FetchStrategy::default();
        assert!(s.min_content_chars > 0);
        assert!(s.allow_v8_fallback);
        assert!(s.tier1_timeout.as_secs() > 0);
        assert!(s.tier2_timeout.as_secs() > 0);
    }

    #[test]
    fn aggressive_strategy_higher_threshold() {
        let s = FetchStrategy::aggressive();
        assert!(s.min_content_chars >= 400);
        assert!(s.allow_v8_fallback);
    }
}
