//! Système de cache Redis pour l'API Neuro Leads
//!
//! Ce module fournit un système de cache basé sur Redis pour améliorer
//! les performances des réponses API avec gestion TTL automatique.

use redis::{AsyncCommands, RedisResult};
use serde::{de::DeserializeOwned, Serialize};
use std::time::Duration;
use tracing::{debug, warn};

/// Client de cache Redis avec TTL
///
/// Fournit des méthodes pour stocker et récupérer des données
/// sérialisées depuis Redis avec expiration automatique.
pub struct CacheClient {
    /// Connexion Redis
    connection: redis::aio::MultiplexedConnection,
    /// Préfixe pour les clés de cache (namespace)
    key_prefix: String,
    /// TTL par défaut en secondes
    default_ttl: usize,
}

impl CacheClient {
    /// Crée un nouveau client de cache
    ///
    /// # Arguments
    /// * `redis_url` - URL de connexion Redis
    /// * `key_prefix` - Préfixe pour les clés (ex: "api:")
    /// * `default_ttl` - TTL par défaut en secondes
    ///
    /// # Erreurs
    /// Retourne une erreur si la connexion Redis échoue
    pub async fn new(
        redis_url: &str,
        key_prefix: impl Into<String>,
        default_ttl: usize,
    ) -> Result<Self, redis::RedisError> {
        let client = redis::Client::open(redis_url)?;
        let connection = client.get_multiplexed_async_connection().await?;

        Ok(Self {
            connection,
            key_prefix: key_prefix.into(),
            default_ttl,
        })
    }

    /// Génère une clé de cache complète
    ///
    /// # Arguments
    /// * `key` - Clé relative (sera préfixée)
    fn make_key(&self, key: &str) -> String {
        format!("{}{}", self.key_prefix, key)
    }

    /// Stocke une valeur dans le cache avec TTL
    ///
    /// Sérialise la valeur en JSON et la stocke dans Redis.
    ///
    /// # Arguments
    /// * `key` - Clé de cache (relative)
    /// * `value` - Valeur à stocker (doit implémenter Serialize)
    /// * `ttl` - Durée de vie en secondes (optionnel, utilise default sinon)
    ///
    /// # Erreurs
    /// Retourne une erreur en cas d'échec sérialisation ou Redis
    pub async fn set<T: Serialize>(
        &mut self,
        key: &str,
        value: &T,
        ttl: Option<usize>,
    ) -> RedisResult<()> {
        let full_key = self.make_key(key);
        let serialized = serde_json::to_string(value)
            .map_err(|e| redis::RedisError::from((redis::ErrorKind::TypeError, "Serialization failed", e.to_string())))?;

        let ttl_value = ttl.unwrap_or(self.default_ttl) as usize;

        redis::cmd("SETEX")
            .arg(&full_key)
            .arg(ttl_value)
            .arg(serialized)
            .query_async(&mut self.connection)
            .await?;

        debug!("Cache SET: {} (TTL: {}s)", full_key, ttl_value);
        Ok(())
    }

    /// Récupère une valeur depuis le cache
    ///
    /// Désérialise la valeur depuis JSON stocké dans Redis.
    ///
    /// # Arguments
    /// * `key` - Clé de cache (relative)
    ///
    /// # Retourne
    /// Some(valeur) si trouvée, None si absente ou expirée
    ///
    /// # Erreurs
    /// Retourne une erreur en cas d'échec désérialisation ou Redis
    pub async fn get<T: DeserializeOwned>(&mut self, key: &str) -> RedisResult<Option<T>> {
        let full_key = self.make_key(key);

        let result: Option<String> = self.connection.get(&full_key).await?;

        match result {
            Some(serialized) => {
                let value: T = serde_json::from_str(&serialized)
                    .map_err(|e| redis::RedisError::from((redis::ErrorKind::TypeError, "Deserialization failed", e.to_string())))?;

                debug!("Cache HIT: {}", full_key);
                Ok(Some(value))
            }
            None => {
                debug!("Cache MISS: {}", full_key);
                Ok(None)
            }
        }
    }

    /// Supprime une clé du cache
    ///
    /// # Arguments
    /// * `key` - Clé de cache à supprimer (relative)
    ///
    /// # Erreurs
    /// Retourne une erreur si l'opération Redis échoue
    pub async fn delete(&mut self, key: &str) -> RedisResult<()> {
        let full_key = self.make_key(key);
        let _: () = self.connection.del(&full_key).await?;
        debug!("Cache DEL: {}", full_key);
        Ok(())
    }

    /// Supprime toutes les clés avec un pattern
    ///
    /// # Arguments
    /// * `pattern` - Pattern Redis (ex: "user:*")
    ///
    /// # Erreurs
    /// Retourne une erreur si l'opération Redis échoue
    pub async fn delete_pattern(&mut self, pattern: &str) -> RedisResult<()> {
        let full_pattern = self.make_key(pattern);

        // Récupère toutes les clés matching
        let keys: Vec<String> = redis::cmd("KEYS")
            .arg(&full_pattern)
            .query_async(&mut self.connection)
            .await?;

        if !keys.is_empty() {
            let _: () = self.connection.del(&keys).await?;
            debug!("Cache DEL pattern: {} ({} clés)", full_pattern, keys.len());
        }

        Ok(())
    }

    /// Vérifie si une clé existe dans le cache
    ///
    /// # Arguments
    /// * `key` - Clé de cache (relative)
    ///
    /// # Retourne
    /// true si la clé existe et n'est pas expirée
    ///
    /// # Erreurs
    /// Retourne une erreur si l'opération Redis échoue
    pub async fn exists(&mut self, key: &str) -> RedisResult<bool> {
        let full_key = self.make_key(key);
        let exists: bool = self.connection.exists(&full_key).await?;
        Ok(exists)
    }

    /// Vide complètement le cache
    ///
    /// Supprime toutes les clés avec le préfixe configuré.
    ///
    /// # Erreurs
    /// Retourne une erreur si l'opération Redis échoue
    pub async fn clear_all(&mut self) -> RedisResult<()> {
        let pattern = format!("{}*", self.key_prefix);
        self.delete_pattern("*").await?;
        debug!("Cache CLEARED: all keys with prefix {}", self.key_prefix);
        Ok(())
    }
}

/// Générateur de clés de cache pour les requêtes API
///
/// Fournit des méthodes pour générer des clés de cache cohérentes
/// basées sur les paramètres des requêtes.
pub struct CacheKey;

impl CacheKey {
    /// Génère une clé pour les statistiques dashboard
    ///
    /// # Arguments
    /// * `organization_id` - ID de l'organisation
    pub fn dashboard_stats(organization_id: &str) -> String {
        format!("dashboard:stats:{}", organization_id)
    }

    /// Génère une clé pour la liste des recherches
    ///
    /// # Arguments
    /// * `organization_id` - ID de l'organisation
    /// * `page` - Numéro de page
    /// * `limit` - Nombre d'éléments par page
    pub fn searches_list(organization_id: &str, page: i64, limit: i64) -> String {
        format!("searches:list:{}:{}:{}", organization_id, page, limit)
    }

    /// Génère une clé pour une recherche spécifique
    ///
    /// # Arguments
    /// * `search_id` - ID de la recherche
    pub fn search_detail(search_id: &str) -> String {
        format!("search:detail:{}", search_id)
    }

    /// Génère une clé pour la liste des leads
    ///
    /// # Arguments
    /// * `organization_id` - ID de l'organisation
    /// * `search_id` - ID de recherche (optionnel)
    /// * `status` - Statut des leads (optionnel)
    /// * `page` - Numéro de page
    /// * `limit` - Nombre d'éléments par page
    pub fn leads_list(
        organization_id: &str,
        search_id: Option<&str>,
        status: Option<&str>,
        page: i64,
        limit: i64,
    ) -> String {
        let search_part = search_id.map(|id| format!(":search:{}", id)).unwrap_or_default();
        let status_part = status.map(|s| format!(":status:{}", s)).unwrap_or_default();
        format!("leads:list:{}{}{}:{}:{}", organization_id, search_part, status_part, page, limit)
    }

    /// Génère une clé pour un lead spécifique
    ///
    /// # Arguments
    /// * `lead_id` - ID du lead
    pub fn lead_detail(lead_id: &str) -> String {
        format!("lead:detail:{}", lead_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;


    // Pour l'instant, tests unitaires des clés de cache

    #[test]
    fn test_cache_keys() {
        assert_eq!(CacheKey::dashboard_stats("org123"), "dashboard:stats:org123");
        assert_eq!(CacheKey::searches_list("org123", 1, 10), "searches:list:org123:1:10");
        assert_eq!(CacheKey::search_detail("search456"), "search:detail:search456");
        assert_eq!(
            CacheKey::leads_list("org123", Some("search456"), Some("qualified"), 1, 20),
            "leads:list:org123:search:search456:status:qualified:1:20"
        );
        assert_eq!(CacheKey::lead_detail("lead789"), "lead:detail:lead789");
    }
}
