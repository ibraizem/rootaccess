//! Configuration des limites de débit (rate limiting) par endpoint et par palier.
//!
//! Modèle hybride **6 tiers × multiplicateurs par endpoint** :
//!
//! - Le palier (Tier 0 → Tier 5) est déterminé automatiquement par les crédits
//!   totaux achetés (`credits_total`). Cf. `determine_tier`.
//! - Chaque endpoint a un **multiplicateur de charge** qui reflète son coût
//!   relatif (un `/v1/crawl` est ×0.25 d'un `/v1/scrape` ; un `/v1/search` est
//!   ×2). Cf. `endpoint_multiplier`.
//! - La limite finale est `base_rpm[tier] × endpoint_multiplier`.
//!
//! Avantages : UX gamifiée (progression visible Tier 0 → 5) + isolation
//! technique (un endpoint coûteux ne sature pas les autres).

use std::collections::HashMap;

/// RPM de base par palier (multiplicateur ×1.0 — endpoint "scrape" par défaut).
///
/// Index = niveau de tier (0..=5). Doit rester synchronisé avec
/// `frontend/src/components/dashboard/Billing.tsx::TIERS`.
///
/// Valeurs calibrées pour être **2× plus généreux** que le marché établi
/// (Perplexity Sonar plafonne ses tiers payants similaires à [20,50,100,200,500,1000]).
pub const BASE_RPM_PER_TIER: [u32; 6] = [40, 100, 200, 400, 1000, 2000];

/// Seuils de crédits totaux achetés (en USD) pour passer au tier suivant.
///
/// Index = tier visé. Tier 0 = seuil 0 (défaut). Pour atteindre Tier N, il
/// faut `credits_total >= TIER_THRESHOLDS[N]`.
pub const TIER_THRESHOLDS: [f64; 6] = [0.0, 50.0, 150.0, 500.0, 1500.0, 5000.0];

/// Détermine le tier (0..=5) à partir des crédits totaux achetés.
pub fn determine_tier(credits_total: f64) -> usize {
    let mut tier = 0;
    for (i, threshold) in TIER_THRESHOLDS.iter().enumerate() {
        if credits_total >= *threshold {
            tier = i;
        } else {
            break;
        }
    }
    tier
}

/// Configuration des multiplicateurs RPM par endpoint.
///
/// Cas par défaut (endpoint non listé) : ×3.0 — endpoints légers (maps, route,
/// mcp, conversations…).
pub struct EndpointRateLimits {
    multipliers: HashMap<String, f64>,
}

impl EndpointRateLimits {
    pub fn new() -> Self {
        let mut multipliers = HashMap::new();

        // Endpoints coûteux (LLM + crawling)
        multipliers.insert("/v1/answer".to_string(), 0.5);
        multipliers.insert("/v1/crawl".to_string(), 0.25);
        multipliers.insert("/v1/map".to_string(), 0.25);

        // Endpoints moyennement coûteux (rendu + extraction)
        multipliers.insert("/v1/documents".to_string(), 0.75);
        multipliers.insert("/v1/scrape".to_string(), 1.0);
        multipliers.insert("/v1/transcript".to_string(), 1.5);

        // Endpoints légers (recherche)
        multipliers.insert("/v1/search".to_string(), 2.0);

        Self { multipliers }
    }

    /// Multiplicateur de charge d'un endpoint (×1.0 = baseline scrape).
    pub fn endpoint_multiplier(&self, endpoint: &str) -> f64 {
        self.multipliers.get(endpoint).copied().unwrap_or(3.0)
    }

    /// Retourne la limite RPM applicable pour un endpoint donné et un solde
    /// de crédits totaux achetés (en USD).
    pub fn get_limit(&self, endpoint: &str, credits_total: f64) -> u32 {
        let tier = determine_tier(credits_total);
        let base = BASE_RPM_PER_TIER[tier] as f64;
        let mult = self.endpoint_multiplier(endpoint);
        (base * mult).round() as u32
    }

    /// Retourne la ligne complète des 6 RPM pour un endpoint donné (utile pour
    /// la doc, le dashboard, ou les pages comparatives).
    #[allow(dead_code)]
    pub fn get_all_tiers(&self, endpoint: &str) -> [u32; 6] {
        let mult = self.endpoint_multiplier(endpoint);
        let mut out = [0u32; 6];
        for (i, base) in BASE_RPM_PER_TIER.iter().enumerate() {
            out[i] = ((*base as f64) * mult).round() as u32;
        }
        out
    }
}

impl Default for EndpointRateLimits {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tier_thresholds() {
        assert_eq!(determine_tier(0.0), 0);
        assert_eq!(determine_tier(49.99), 0);
        assert_eq!(determine_tier(50.0), 1);
        assert_eq!(determine_tier(149.99), 1);
        assert_eq!(determine_tier(150.0), 2);
        assert_eq!(determine_tier(499.99), 2);
        assert_eq!(determine_tier(500.0), 3);
        assert_eq!(determine_tier(1499.99), 3);
        assert_eq!(determine_tier(1500.0), 4);
        assert_eq!(determine_tier(4999.99), 4);
        assert_eq!(determine_tier(5000.0), 5);
        assert_eq!(determine_tier(50_000.0), 5);
    }

    #[test]
    fn test_answer_per_tier() {
        let limits = EndpointRateLimits::default();
        // /v1/answer × 0.5 sur [40, 100, 200, 400, 1000, 2000]
        assert_eq!(limits.get_limit("/v1/answer", 0.0), 20);
        assert_eq!(limits.get_limit("/v1/answer", 50.0), 50);
        assert_eq!(limits.get_limit("/v1/answer", 150.0), 100);
        assert_eq!(limits.get_limit("/v1/answer", 500.0), 200);
        assert_eq!(limits.get_limit("/v1/answer", 1500.0), 500);
        assert_eq!(limits.get_limit("/v1/answer", 5000.0), 1000);
    }

    #[test]
    fn test_search_per_tier() {
        let limits = EndpointRateLimits::default();
        // /v1/search × 2.0
        assert_eq!(limits.get_limit("/v1/search", 0.0), 80);
        assert_eq!(limits.get_limit("/v1/search", 5000.0), 4000);
    }

    #[test]
    fn test_crawl_strict_isolation() {
        let limits = EndpointRateLimits::default();
        // /v1/crawl × 0.25 sur [40, 100, 200, 400, 1000, 2000]
        assert_eq!(limits.get_limit("/v1/crawl", 0.0), 10);
        assert_eq!(limits.get_limit("/v1/crawl", 50.0), 25);
        assert_eq!(limits.get_limit("/v1/crawl", 5000.0), 500);
    }

    #[test]
    fn test_unknown_endpoint_uses_default_multiplier() {
        let limits = EndpointRateLimits::default();
        // ×3.0 par défaut (maps, route, mcp, …)
        assert_eq!(limits.get_limit("/v1/maps/search", 0.0), 120);
        assert_eq!(limits.get_limit("/v1/route", 5000.0), 6000);
    }

    #[test]
    fn test_get_all_tiers_returns_full_row() {
        let limits = EndpointRateLimits::default();
        // /v1/scrape ×1.0 → mêmes valeurs que BASE_RPM_PER_TIER
        assert_eq!(limits.get_all_tiers("/v1/scrape"), BASE_RPM_PER_TIER);
    }
}
