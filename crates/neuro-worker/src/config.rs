use anyhow::{Context, Result};
use std::env;

/// Configuration du worker Neuro Leads
///
/// Cette structure contient tous les paramètres de configuration nécessaires
/// au fonctionnement du worker, chargés depuis les variables d'environnement.
#[derive(Debug, Clone)]
pub struct WorkerConfig {
    /// URL de connexion à la base de données PostgreSQL
    pub database_url: String,
    /// URL de connexion à Redis pour la file d'attente
    pub redis_url: String,
    /// Nom du stream Redis pour les jobs de recherche
    pub search_stream_name: String,
    /// Nom du consumer group pour ce worker
    pub consumer_group_name: String,
    /// ID unique du consumer (hostname + PID)
    pub consumer_name: String,
    /// Timeout pour lire depuis le stream (secondes)
    pub stream_read_timeout_secs: u64,
    /// Nombre maximum de messages à lire par batch
    pub max_messages_per_batch: usize,
    /// Nombre maximum de tentatives par message
    pub max_delivery_attempts: u32,
    /// Nom du stream pour les messages en échec
    pub dead_letter_stream_name: String,
    /// Nom du stream Redis pour les jobs Solar Intelligence batch.
    /// ⚠️ DOIT matcher le défaut côté neuro-api (`NEURO_SOLAR_STREAM`,
    /// `neuro:solar:estimate` — cf. handlers/solar/mod.rs). Mismatch =
    /// jobs solar bloqués à 0/N « running ».
    pub solar_stream_name: String,
    /// Consumer group pour le stream solar.
    pub solar_consumer_group: String,
}

impl WorkerConfig {
    pub fn from_env() -> Result<Self> {
        let database_url = Self::get_required_env("DATABASE_URL")?;
        let redis_url = Self::get_env_with_default("REDIS_URL", "redis://localhost:6379");

        // Redis Streams configuration.
        // ⚠️ Le défaut DOIT matcher le stream sur lequel neuro-api publie les
        // sous-tâches de jobs leads (`NEURO_WORKER_STREAM`, défaut
        // `neuro:lead-gen:search` — cf. handlers/leads_shared.rs). Un mismatch =
        // le worker écoute un stream vide et les jobs restent à 0/N « running ».
        let search_stream_name = Self::get_env_with_default("SEARCH_STREAM_NAME", "neuro:lead-gen:search");
        let consumer_group_name = Self::get_env_with_default("CONSUMER_GROUP_NAME", "neuro-search-workers");
        let consumer_name = Self::get_env_with_default("CONSUMER_NAME", &format!("worker-{}", std::process::id()));
        let stream_read_timeout_secs = Self::get_env_as_u64("STREAM_READ_TIMEOUT_SECS", 30)
            .context("STREAM_READ_TIMEOUT_SECS doit être un nombre entier positif")?;
        let max_messages_per_batch = Self::get_env_as_usize("MAX_MESSAGES_PER_BATCH", 10)
            .context("MAX_MESSAGES_PER_BATCH doit être un nombre entier positif")?;
        let max_delivery_attempts = Self::get_env_as_u32("MAX_DELIVERY_ATTEMPTS", 3)
            .context("MAX_DELIVERY_ATTEMPTS doit être un nombre entier positif")?;
        let dead_letter_stream_name = Self::get_env_with_default("DEAD_LETTER_STREAM_NAME", "neuro:search:dead_letter");

        // Solar batch : le défaut DOIT matcher `NEURO_SOLAR_STREAM` côté
        // neuro-api (handlers/solar/mod.rs). Voir invariant ci-dessus.
        let solar_stream_name = Self::get_env_with_default("NEURO_SOLAR_STREAM", "neuro:solar:estimate");
        let solar_consumer_group = Self::get_env_with_default("SOLAR_CONSUMER_GROUP", "neuro-solar-workers");

        // Validation des URLs
        Self::validate_url(&database_url, "DATABASE_URL")?;
        Self::validate_url(&redis_url, "REDIS_URL")?;

        // Validation des plages de valeurs
        if stream_read_timeout_secs == 0 {
            anyhow::bail!("STREAM_READ_TIMEOUT_SECS doit être supérieur à 0");
        }
        if max_messages_per_batch == 0 {
            anyhow::bail!("MAX_MESSAGES_PER_BATCH doit être supérieur à 0");
        }
        if max_delivery_attempts == 0 {
            anyhow::bail!("MAX_DELIVERY_ATTEMPTS doit être supérieur à 0");
        }

        Ok(Self {
            database_url,
            redis_url,
            search_stream_name,
            consumer_group_name,
            consumer_name,
            stream_read_timeout_secs,
            max_messages_per_batch,
            max_delivery_attempts,
            dead_letter_stream_name,
            solar_stream_name,
            solar_consumer_group,
        })
    }

    /// Récupère une variable d'environnement obligatoire
    fn get_required_env(key: &str) -> Result<String> {
        env::var(key).with_context(|| format!("{} doit être défini", key))
    }

    /// Récupère une variable d'environnement avec valeur par défaut
    fn get_env_with_default(key: &str, default: &str) -> String {
        env::var(key).unwrap_or_else(|_| default.to_string())
    }

    /// Récupère une variable d'environnement en tant que u32 avec valeur par défaut
    fn get_env_as_u32(key: &str, default: u32) -> Result<u32> {
        match env::var(key) {
            Ok(val) => val.parse::<u32>()
                .with_context(|| format!("{} doit être un nombre entier positif", key)),
            Err(_) => Ok(default),
        }
    }

    /// Récupère une variable d'environnement en tant que usize avec valeur par défaut
    fn get_env_as_usize(key: &str, default: usize) -> Result<usize> {
        match env::var(key) {
            Ok(val) => val.parse::<usize>()
                .with_context(|| format!("{} doit être un nombre entier positif", key)),
            Err(_) => Ok(default),
        }
    }

    /// Récupère une variable d'environnement en tant que u64 avec valeur par défaut
    fn get_env_as_u64(key: &str, default: u64) -> Result<u64> {
        match env::var(key) {
            Ok(val) => val.parse::<u64>()
                .with_context(|| format!("{} doit être un nombre entier positif", key)),
            Err(_) => Ok(default),
        }
    }

    /// Valide qu'une chaîne est une URL avec un schéma reconnu.
    /// Accepte les schémas standards utilisés par les services du worker :
    /// - `postgresql://` / `postgres://` pour DATABASE_URL
    /// - `redis://` / `rediss://` pour REDIS_URL
    /// - `http://` / `https://` pour APIs HTTP externes
    fn validate_url(url: &str, field: &str) -> Result<()> {
        if url.is_empty() {
            anyhow::bail!("{} ne peut pas être vide", field);
        }
        const ALLOWED_SCHEMES: &[&str] = &[
            "postgresql://",
            "postgres://",
            "redis://",
            "rediss://",
            "http://",
            "https://",
        ];
        if !ALLOWED_SCHEMES.iter().any(|s| url.starts_with(s)) {
            anyhow::bail!(
                "{} doit utiliser un schéma reconnu (postgresql/postgres/redis/rediss/http/https)",
                field,
            );
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_url() {
        assert!(WorkerConfig::validate_url("http://localhost:7700", "TEST").is_ok());
        assert!(WorkerConfig::validate_url("https://example.com", "TEST").is_ok());
        assert!(WorkerConfig::validate_url("redis://localhost:6379", "TEST").is_ok());
        assert!(WorkerConfig::validate_url("", "TEST").is_err());
        assert!(WorkerConfig::validate_url("invalid", "TEST").is_err());
    }

    #[test]
    fn test_get_env_as_u32() {
        // Test avec valeur par défaut
        let result = WorkerConfig::get_env_as_u32("NON_EXISTENT_VAR", 42);
        assert_eq!(result.unwrap(), 42);
    }
}
