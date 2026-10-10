//! SearchRouteMemory — mémoire Redis par domaine du meilleur moteur.
//!
//! Après chaque search réussi, on enregistre quel moteur a donné des résultats
//! pour chaque domaine du top résultat. Au search suivant, on peut prioriser
//! le moteur qui fonctionne pour un domaine donné.

use async_trait::async_trait;

/// Tiers de recherche disponibles pour la mémoire de routage.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum SearchTier {
    /// Race V8 + DDG-html (tier 1 par défaut)
    Tier1Race,
    /// Google Lite HTML scraping
    Tier2Google,
    /// Bing HTML scraping
    Tier3Bing,
}

impl SearchTier {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Tier1Race => "tier1_race",
            Self::Tier2Google => "tier2_google",
            Self::Tier3Bing => "tier3_bing",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "tier1_race" => Some(Self::Tier1Race),
            "tier2_google" => Some(Self::Tier2Google),
            "tier3_bing" => Some(Self::Tier3Bing),
            _ => None,
        }
    }
}

/// Mémoire de routage search par domaine.
#[async_trait]
pub trait SearchRouteMemory: Send + Sync {
    /// Enregistre que `tier` a donné des résultats pour le domaine.
    async fn record_hit(&self, domain: &str, tier: SearchTier);

    /// Retourne le tier préféré pour un domaine, si connu.
    async fn preferred_tier(&self, domain: &str) -> Option<SearchTier>;
}

/// Implémentation Redis — TTL 1h, stocke le tier le plus fréquent par domaine.
pub struct RedisSearchRouteMemory {
    redis: redis::Client,
}

impl RedisSearchRouteMemory {
    pub fn new(redis: redis::Client) -> Self {
        Self { redis }
    }
}

#[async_trait]
impl SearchRouteMemory for RedisSearchRouteMemory {
    async fn record_hit(&self, domain: &str, tier: SearchTier) {
        let Ok(mut conn) = self.redis.get_multiplexed_async_connection().await else {
            return;
        };

        let key = format!("search:route:{}", domain);
        let _: Result<(), _> = redis::cmd("HINCRBY")
            .arg(&key)
            .arg(tier.as_str())
            .arg(1)
            .query_async(&mut conn)
            .await;

        // Expire after 1 hour
        let _: Result<(), _> = redis::cmd("EXPIRE")
            .arg(&key)
            .arg(3600)
            .query_async(&mut conn)
            .await;
    }

    async fn preferred_tier(&self, domain: &str) -> Option<SearchTier> {
        let mut conn = self.redis.get_multiplexed_async_connection().await.ok()?;

        let key = format!("search:route:{}", domain);

        // Get all tier counts
        let counts: Vec<(String, i64)> = redis::cmd("HGETALL")
            .arg(&key)
            .query_async(&mut conn)
            .await
            .ok()?;

        // Find the tier with the highest count
        let mut best_tier = None;
        let mut best_count = 0i64;
        for (tier_str, count) in counts {
            if count > best_count {
                if let Some(tier) = SearchTier::from_str(&tier_str) {
                    best_tier = Some(tier);
                    best_count = count;
                }
            }
        }

        best_tier
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_search_tier_roundtrip() {
        for tier in [SearchTier::Tier1Race, SearchTier::Tier2Google, SearchTier::Tier3Bing] {
            let s = tier.as_str();
            assert_eq!(SearchTier::from_str(s), Some(tier));
        }
        assert_eq!(SearchTier::from_str("unknown"), None);
    }
}
