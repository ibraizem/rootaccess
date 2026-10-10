//! Erreurs du `ScrapePipeline`.
//!
//! Découplé de `neuro_api::error::ApiError` pour que la lib soit consommable
//! depuis n'importe quel binaire (neuro-api, neuro-worker, futur CLI…) sans
//! tirer les types web framework spécifiques.

/// Erreur de la cascade scrape.
///
/// Mappage typique côté caller :
/// - neuro-api : `ScrapeError::*` → `ApiError::Scraping` (HTTP 502/503)
/// - neuro-worker : log + skip URL
#[derive(Debug, thiserror::Error)]
pub enum ScrapeError {
    /// Validation de l'URL d'entrée (SSRF, schéma invalide, etc.).
    #[error("validation: {0}")]
    Validation(String),

    /// Tier 1 webclaw HTTP a échoué. String pour préserver le détail du caller.
    #[error("tier 1 (http): {0}")]
    Tier1Http(String),

    /// Tier 2 V8 a échoué (timeout navigate, JS error, get_html KO).
    #[error("tier 2 (v8): {0}")]
    Tier2V8(String),

    /// Tier 3 Chromium a échoué (binaire absent, navigate KO, page.close KO).
    #[error("tier 3 (chromium): {0}")]
    Tier3Chromium(String),

    /// Tous les tiers autorisés ont échoué. Inclut les détails de chaque tier.
    #[error("cascade complète échouée: {0}")]
    AllTiersFailed(String),

    /// Erreur d'extraction (`ra_pilot_core::extract`) — typiquement HTML
    /// malformé ou caractères non-UTF8.
    #[error("extraction: {0}")]
    Extract(String),
}
