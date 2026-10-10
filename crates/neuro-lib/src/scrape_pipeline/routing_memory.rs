//! RouteMemory — mémoire par domaine du meilleur tier de scraping.
//!
//! Après chaque fetch réussi, on enregistre le tier utilisé. Au fetch suivant
//! du même domaine, on commence directement par le tier qui a fonctionné,
//! économisant un aller-retour sur un tier qui échouera.
//!
//! Implémentation de base : `NoopRouteMemory` (pas de mémoire).
//! Implémentation Redis : fournie par `neuro-api` (qui a `redis` en dep).

use async_trait::async_trait;

use super::fetch_url::FetchTier;

/// Mémoire de routage par domaine.
#[async_trait]
pub trait RouteMemory: Send + Sync {
    /// Enregistre un succès de fetch pour un domaine donné.
    async fn record_success(&self, domain: &str, tier: FetchTier, latency_ms: u64);

    /// Retourne le tier préféré pour un domaine, si connu.
    async fn preferred_tier(&self, domain: &str) -> Option<FetchTier>;
}

/// Implémentation noop — aucun routage mémoire.
pub struct NoopRouteMemory;

#[async_trait]
impl RouteMemory for NoopRouteMemory {
    async fn record_success(&self, _domain: &str, _tier: FetchTier, _latency_ms: u64) {}

    async fn preferred_tier(&self, _domain: &str) -> Option<FetchTier> {
        None
    }
}
