//! # Gestion des Quotas BYOK
//! 
//! Système de quotas et limites d'utilisation pour les clés utilisateur

use std::collections::HashMap;
use uuid::Uuid;
use chrono::{DateTime, Utc, Duration};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tracing::{info, warn, debug};
use crate::error::{ByokError, ByokResult};
use crate::providers::ProviderType;

/// Configuration des quotas pour un utilisateur/provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuotaConfig {
    /// Requêtes maximum par heure
    pub requests_per_hour: u32,
    /// Tokens maximum par heure
    pub tokens_per_hour: u32,
    /// Requêtes maximum par jour
    pub requests_per_day: u32,
    /// Tokens maximum par jour
    pub tokens_per_day: u32,
    /// Coût maximum par jour (en crédits)
    pub max_cost_per_day: u32,
    /// Coût maximum par mois
    pub max_cost_per_month: u32,
}

impl Default for QuotaConfig {
    fn default() -> Self {
        Self {
            requests_per_hour: 100,
            tokens_per_hour: 10000,
            requests_per_day: 1000,
            tokens_per_day: 100000,
            max_cost_per_day: 100,
            max_cost_per_month: 1000,
        }
    }
}

impl QuotaConfig {
    /// Configuration par défaut pour un provider
    pub fn default_for_provider(provider: ProviderType) -> Self {
        match provider {
            ProviderType::OpenAI => Self {
                requests_per_hour: 60,
                tokens_per_hour: 90000,
                requests_per_day: 500,
                tokens_per_day: 100000,
                max_cost_per_day: 50,
                max_cost_per_month: 500,
            },
            ProviderType::Anthropic => Self {
                requests_per_hour: 50,
                tokens_per_hour: 40000,
                requests_per_day: 400,
                tokens_per_day: 50000,
                max_cost_per_day: 60,
                max_cost_per_month: 600,
            },
            ProviderType::Cohere => Self {
                requests_per_hour: 100,
                tokens_per_hour: 100000,
                requests_per_day: 1000,
                tokens_per_day: 1000000,
                max_cost_per_day: 40,
                max_cost_per_month: 400,
            },
            _ => Self::default(),
        }
    }
}

/// Utilisation actuelle des quotas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuotaUsage {
    /// Provider concerné
    pub provider: ProviderType,
    /// Requêtes depuis le début de l'heure
    pub requests_this_hour: u32,
    /// Tokens depuis le début de l'heure
    pub tokens_this_hour: u32,
    /// Requêtes depuis le début du jour
    pub requests_today: u32,
    /// Tokens depuis le début du jour
    pub tokens_today: u32,
    /// Coût aujourd'hui
    pub cost_today: u32,
    /// Coût ce mois-ci
    pub cost_this_month: u32,
    /// Dernière mise à jour
    pub last_updated: DateTime<Utc>,
}

impl QuotaUsage {
    /// Vérifie si l'utilisateur peut faire une requête
    pub fn can_make_request(&self, config: &QuotaConfig) -> bool {
        self.requests_this_hour < config.requests_per_hour
            && self.requests_today < config.requests_per_day
            && self.cost_today < config.max_cost_per_day
            && self.cost_this_month < config.max_cost_per_month
    }

    /// Vérifie si l'utilisateur peut utiliser des tokens
    pub fn can_use_tokens(&self, tokens: u32, config: &QuotaConfig) -> bool {
        (self.tokens_this_hour + tokens) <= config.tokens_per_hour
            && (self.tokens_today + tokens) <= config.tokens_per_day
    }

    /// Calcule le pourcentage d'utilisation horaire
    pub fn hourly_usage_percentage(&self, config: &QuotaConfig) -> f32 {
        let requests_pct = (self.requests_this_hour as f32 / config.requests_per_hour as f32) * 100.0;
        let tokens_pct = (self.tokens_this_hour as f32 / config.tokens_per_hour as f32) * 100.0;
        requests_pct.max(tokens_pct)
    }

    /// Calcule le pourcentage d'utilisation quotidien
    pub fn daily_usage_percentage(&self, config: &QuotaConfig) -> f32 {
        let requests_pct = (self.requests_today as f32 / config.requests_per_day as f32) * 100.0;
        let tokens_pct = (self.tokens_today as f32 / config.tokens_per_day as f32) * 100.0;
        let cost_pct = (self.cost_today as f32 / config.max_cost_per_day as f32) * 100.0;
        requests_pct.max(tokens_pct).max(cost_pct)
    }
}

/// Gestionnaire de quotas
pub struct QuotaManager {
    db_pool: PgPool,
    cache: std::sync::Mutex<HashMap<(Uuid, ProviderType), (QuotaUsage, DateTime<Utc>)>>,
    cache_ttl_seconds: u64,
}

impl QuotaManager {
    /// Crée un nouveau gestionnaire de quotas
    pub fn new(db_pool: PgPool) -> Self {
        Self {
            db_pool,
            cache: std::sync::Mutex::new(HashMap::new()),
            cache_ttl_seconds: 60, // Cache de 1 minute
        }
    }

    /// Définit la configuration de quotas pour un utilisateur
    pub async fn set_quota(
        &self,
        user_id: Uuid,
        provider: ProviderType,
        config: QuotaConfig,
    ) -> ByokResult<()> {
        info!("⚙️  Configuration quota pour utilisateur {} (provider: {:?})", user_id, provider);

        let config_json = serde_json::to_value(&config)
            .map_err(|e| ByokError::quota(format!("Erreur sérialisation config: {}", e)))?;

        sqlx::query!(
            r#"
            INSERT INTO user_quotas (user_id, provider, config_json, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $4)
            ON CONFLICT (user_id, provider) 
            DO UPDATE SET 
                config_json = $3,
                updated_at = $4
            "#,
            user_id,
            provider.to_string(),
            config_json,
            Utc::now(),
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur insertion quota: {}", e)))?;

        // Invalider le cache
        self.invalidate_cache(user_id, provider);

        info!("✅ Configuration quota enregistrée");
        Ok(())
    }

    /// Vérifie si un utilisateur respecte ses quotas
    pub async fn check_quota(&self, user_id: Uuid, provider: ProviderType) -> ByokResult<bool> {
        let usage = self.get_usage(user_id, provider).await?;
        let config = self.get_quota_config(user_id, provider).await?;

        let can_request = usage.can_make_request(&config);
        
        debug!("📊 Vérification quota: {} -> {} (provider: {:?})", 
               user_id, can_request, provider);

        Ok(can_request)
    }

    /// Vérifie si un utilisateur peut utiliser un certain nombre de tokens
    pub async fn check_token_quota(
        &self,
        user_id: Uuid,
        provider: ProviderType,
        tokens: u32,
    ) -> ByokResult<bool> {
        let usage = self.get_usage(user_id, provider).await?;
        let config = self.get_quota_config(user_id, provider).await?;

        let can_use = usage.can_use_tokens(tokens, &config);
        
        debug!("📊 Vérification tokens {}: {} -> {} (provider: {:?})", 
               tokens, user_id, can_use, provider);

        Ok(can_use)
    }

    /// Met à jour l'utilisation après une requête
    pub async fn update_usage(
        &self,
        user_id: Uuid,
        provider: ProviderType,
        tokens_used: u32,
    ) -> ByokResult<()> {
        info!("📈 Mise à jour utilisation: {} (provider: {:?}, tokens: {})", 
              user_id, provider, tokens_used);

        let now = Utc::now();
        let hour_start = now.with_minute(0).with_second(0).with_nanosecond(0).unwrap();
        let day_start = now.with_hour(0).with_minute(0).with_second(0).with_nanosecond(0).unwrap();
        let month_start = now.with_day(1).with_hour(0).with_minute(0).with_second(0).with_nanosecond(0).unwrap();

        // Coût estimé par token selon le provider
        let cost_per_token = match provider {
            ProviderType::OpenAI => 1,
            ProviderType::Anthropic => 2,
            ProviderType::Cohere => 1,
            _ => 1,
        };

        let cost = tokens_used * cost_per_token;

        // Mettre à jour les compteurs
        sqlx::query!(
            r#"
            INSERT INTO quota_usage (
                user_id, provider, hour_start, day_start, month_start,
                requests_this_hour, tokens_this_hour, requests_today, tokens_today,
                cost_today, cost_this_month, last_updated
            ) VALUES ($1, $2, $3, $4, $5, 1, $6, 1, $6, $7, $7, $8)
            ON CONFLICT (user_id, provider, hour_start, day_start, month_start)
            DO UPDATE SET
                requests_this_hour = quota_usage.requests_this_hour + 1,
                tokens_this_hour = quota_usage.tokens_this_hour + $6,
                requests_today = quota_usage.requests_today + 1,
                tokens_today = quota_usage.tokens_today + $6,
                cost_today = quota_usage.cost_today + $7,
                cost_this_month = quota_usage.cost_this_month + $7,
                last_updated = $8
            "#,
            user_id,
            provider.to_string(),
            hour_start,
            day_start,
            month_start,
            tokens_used as i64,
            cost as i64,
            now,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur mise à jour usage: {}", e)))?;

        // Invalider le cache
        self.invalidate_cache(user_id, provider);

        Ok(())
    }

    /// Récupère l'utilisation actuelle
    pub async fn get_usage(&self, user_id: Uuid, provider: ProviderType) -> ByokResult<QuotaUsage> {
        // Vérifier le cache
        {
            let cache = self.cache.lock().unwrap();
            if let Some((usage, cached_at)) = cache.get(&(user_id, provider)) {
                if Utc::now().signed_duration_since(*cached_at).num_seconds() < self.cache_ttl_seconds as i64 {
                    return Ok(usage.clone());
                }
            }
        }

        // Récupérer depuis la base
        let now = Utc::now();
        let hour_start = now.with_minute(0).with_second(0).with_nanosecond(0).unwrap();
        let day_start = now.with_hour(0).with_minute(0).with_second(0).with_nanosecond(0).unwrap();

        let row = sqlx::query!(
            r#"
            SELECT 
                requests_this_hour, tokens_this_hour, requests_today, tokens_today,
                cost_today, cost_this_month, last_updated
            FROM quota_usage 
            WHERE user_id = $1 AND provider = $2 
            AND hour_start = $3 AND day_start = $4
            "#,
            user_id,
            provider.to_string(),
            hour_start,
            day_start,
        )
        .fetch_optional(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur récupération usage: {}", e)))?;

        let usage = if let Some(row) = row {
            QuotaUsage {
                provider,
                requests_this_hour: row.requests_this_hour as u32,
                tokens_this_hour: row.tokens_this_hour as u32,
                requests_today: row.requests_today as u32,
                tokens_today: row.tokens_today as u32,
                cost_today: row.cost_today as u32,
                cost_this_month: row.cost_this_month as u32,
                last_updated: row.last_updated,
            }
        } else {
            // Utilisation nulle si pas d'enregistrement
            QuotaUsage {
                provider,
                requests_this_hour: 0,
                tokens_this_hour: 0,
                requests_today: 0,
                tokens_today: 0,
                cost_today: 0,
                cost_this_month: 0,
                last_updated: now,
            }
        };

        // Mettre en cache
        {
            let mut cache = self.cache.lock().unwrap();
            cache.insert((user_id, provider), (usage.clone(), now));
        }

        Ok(usage)
    }

    /// Récupère la configuration des quotas
    pub async fn get_quota_config(&self, user_id: Uuid, provider: ProviderType) -> ByokResult<QuotaConfig> {
        let row = sqlx::query!(
            "SELECT config_json FROM user_quotas WHERE user_id = $1 AND provider = $2",
            user_id,
            provider.to_string(),
        )
        .fetch_optional(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur récupération config: {}", e)))?;

        if let Some(row) = row {
            let config: QuotaConfig = serde_json::from_value(row.config_json)
                .map_err(|e| ByokError::quota(format!("Erreur désérialisation config: {}", e)))?;
            Ok(config)
        } else {
            // Configuration par défaut
            Ok(QuotaConfig::default_for_provider(provider))
        }
    }

    /// Réinitialise les quotas pour un utilisateur
    pub async fn reset_user_quotas(&self, user_id: Uuid) -> ByokResult<()> {
        info!("🔄 Réinitialisation quotas utilisateur: {}", user_id);

        sqlx::query!(
            "DELETE FROM quota_usage WHERE user_id = $1",
            user_id,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur réinitialisation usage: {}", e)))?;

        // Vider le cache pour cet utilisateur
        let mut cache = self.cache.lock().unwrap();
        cache.retain(|(uid, _), _| *uid != user_id);

        Ok(())
    }

    /// Nettoie les anciennes données d'utilisation
    pub async fn cleanup_old_usage(&self, older_than_days: u32) -> ByokResult<u64> {
        let cutoff = Utc::now() - Duration::days(older_than_days as i64);

        let result = sqlx::query!(
            "DELETE FROM quota_usage WHERE day_start < $1",
            cutoff,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur nettoyage usage: {}", e)))?;

        let deleted_count = result.rows_affected();

        if deleted_count > 0 {
            info!("🧹 Nettoyage: {} enregistrements d'utilisation supprimés", deleted_count);
        }

        Ok(deleted_count)
    }

    /// Statistiques des quotas
    pub async fn get_quota_stats(&self, user_id: Uuid) -> ByokResult<QuotaStats> {
        let mut stats = QuotaStats::default();

        // Récupérer les providers utilisés
        let providers = sqlx::query_scalar!(
            "SELECT DISTINCT provider FROM quota_usage WHERE user_id = $1",
            user_id,
        )
        .fetch_all(&self.db_pool)
        .await
        .map_err(|e| ByokError::quota(format!("Erreur récupération providers: {}", e)))?;

        for provider_str in providers {
            if let Ok(provider) = provider_str.parse::<ProviderType>() {
                let usage = self.get_usage(user_id, provider).await?;
                let config = self.get_quota_config(user_id, provider).await?;

                stats.providers.insert(provider, ProviderQuotaStats {
                    usage,
                    config,
                });
            }
        }

        Ok(stats)
    }

    /// Invalide le cache pour un utilisateur/provider
    fn invalidate_cache(&self, user_id: Uuid, provider: ProviderType) {
        let mut cache = self.cache.lock().unwrap();
        cache.remove(&(user_id, provider));
    }
}

/// Statistiques complètes des quotas
#[derive(Debug, Clone, Default)]
pub struct QuotaStats {
    pub providers: HashMap<ProviderType, ProviderQuotaStats>,
}

/// Statistiques par provider
#[derive(Debug, Clone)]
pub struct ProviderQuotaStats {
    pub usage: QuotaUsage,
    pub config: QuotaConfig,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_quota_config_default() {
        let config = QuotaConfig::default();
        assert_eq!(config.requests_per_hour, 100);
        assert_eq!(config.tokens_per_hour, 10000);
    }

    #[test]
    fn test_quota_usage_can_make_request() {
        let usage = QuotaUsage {
            provider: ProviderType::OpenAI,
            requests_this_hour: 50,
            tokens_this_hour: 5000,
            requests_today: 500,
            tokens_today: 50000,
            cost_today: 50,
            cost_this_month: 500,
            last_updated: Utc::now(),
        };

        let config = QuotaConfig::default();
        assert!(usage.can_make_request(&config));
        assert!(usage.can_use_tokens(4000, &config));
        assert!(!usage.can_use_tokens(6000, &config)); // Dépasse limite horaire
    }

    #[test]
    fn test_usage_percentages() {
        let usage = QuotaUsage {
            provider: ProviderType::OpenAI,
            requests_this_hour: 50,
            tokens_this_hour: 5000,
            requests_today: 500,
            tokens_today: 50000,
            cost_today: 50,
            cost_this_month: 500,
            last_updated: Utc::now(),
        };

        let config = QuotaConfig::default();
        assert_eq!(usage.hourly_usage_percentage(&config), 50.0); // 50/100
        assert_eq!(usage.daily_usage_percentage(&config), 50.0);  // 500/1000
    }
}
