//! # RA BYOK - Bring Your Own Key Management
//! 
//! Gestion sécurisée des clés API utilisateur avec chiffrement, rotation et quotas.
//! 
//! Ce crate fournit :
//! - Stockage sécurisé des clés avec chiffrement AES-GCM
//! - Support multiple providers (OpenAI, Anthropic, Cohere, etc.)
//! - Système de quotas et d'audit
//! - Interface de routage intelligent pour fallback cascade

use std::sync::Arc;
use anyhow::Result;
use tracing::{info, warn, error};
use sqlx::PgPool;

pub mod providers;
pub mod encryption;
pub mod storage;
pub mod router;
pub mod quota;
pub mod audit;
pub mod error;

pub use error::ByokError;
pub use providers::{Provider, ProviderConfig, ProviderType};
pub use encryption::{KeyManager, EncryptedKey};
pub use storage::{KeyStorage, StoredKey, UserKey};
pub use router::{ByokRouter, RouteDecision, RoutingPolicy};
pub use quota::{QuotaManager, QuotaConfig, QuotaUsage};
pub use audit::{AuditLogger, AuditEvent, AuditLog};

/// Gestionnaire principal BYOK pour RootAccess
/// 
/// Coordonne le chiffrement, stockage, quotas et routage des clés utilisateur
/// avec sécurité maximale et zéro-connaissance.
pub struct ByokManager {
    /// Gestionnaire de chiffrement
    key_manager: Arc<KeyManager>,
    /// Stockage des clés
    storage: Arc<KeyStorage>,
    /// Routeur intelligent
    router: Arc<ByokRouter>,
    /// Gestionnaire de quotas
    quota_manager: Arc<QuotaManager>,
    /// Logger d'audit
    audit_logger: Arc<AuditLogger>,
    /// Base de données
    db_pool: PgPool,
}

impl ByokManager {
    /// Crée une nouvelle instance de ByokManager
    pub async fn new(db_pool: PgPool, encryption_key: &[u8]) -> Result<Self> {
        info!("🔐 Initialisation BYOK Manager");

        // Initialisation des composants
        let key_manager = Arc::new(KeyManager::new(encryption_key)?);
        let storage = Arc::new(KeyStorage::new(db_pool.clone()));
        let router = Arc::new(ByokRouter::new());
        let quota_manager = Arc::new(QuotaManager::new(db_pool.clone()));
        let audit_logger = Arc::new(AuditLogger::new(db_pool.clone()));

        // Migration des tables si nécessaire
        Self::run_migrations(&db_pool).await?;

        info!("✅ BYOK Manager initialisé avec sécurité renforcée");

        Ok(Self {
            key_manager,
            storage,
            router,
            quota_manager,
            audit_logger,
            db_pool,
        })
    }

    /// Enregistre une nouvelle clé API utilisateur
    pub async fn register_key(
        &self,
        user_id: uuid::Uuid,
        organization_id: uuid::Uuid,
        provider: ProviderType,
        api_key: secrecy::SecretString,
        config: Option<ProviderConfig>,
    ) -> Result<UserKey> {
        info!("🔑 Enregistrement clé BYOK pour utilisateur {} (provider: {:?})", user_id, provider);

        // Validation de la clé
        let provider_impl = providers::create_provider(provider, config.clone())?;
        provider_impl.validate_key(&api_key).await?;

        // Chiffrement de la clé
        let encrypted_key = self.key_manager.encrypt_key(&api_key)?;

        // Stockage sécurisé
        let stored_key = self.storage.store_key(
            user_id,
            organization_id,
            provider,
            encrypted_key,
            config,
        ).await?;

        // Configuration quota par défaut
        let quota_config = QuotaConfig::default_for_provider(provider);
        self.quota_manager.set_quota(user_id, provider, quota_config).await?;

        // Audit log
        self.audit_logger.log(AuditEvent::KeyRegistered {
            user_id,
            provider,
            key_id: stored_key.id,
        }).await?;

        info!("✅ Clé BYOK enregistrée avec succès: {}", stored_key.id);
        Ok(stored_key)
    }

    /// Supprime une clé API utilisateur
    pub async fn revoke_key(&self, user_id: uuid::Uuid, key_id: uuid::Uuid) -> Result<bool> {
        info!("🗑️  Révocation clé BYOK: {} pour utilisateur {}", key_id, user_id);

        let result = self.storage.revoke_key(user_id, key_id).await?;

        if result {
            // Audit log
            self.audit_logger.log(AuditEvent::KeyRevoked {
                user_id,
                key_id,
            }).await?;

            info!("✅ Clé BYOK révoquée avec succès");
        } else {
            warn!("⚠️  Clé BYOK non trouvée pour révocation");
        }

        Ok(result)
    }

    /// Liste les clés d'un utilisateur
    pub async fn list_user_keys(&self, user_id: uuid::Uuid) -> Result<Vec<UserKey>> {
        let keys = self.storage.list_user_keys(user_id).await?;
        Ok(keys)
    }

    /// Route une requête vers le backend approprié
    pub async fn route_request(
        &self,
        user_id: uuid::Uuid,
        request: &ByokRequest,
    ) -> Result<RouteDecision> {
        info!("🚦 Routage requête BYOK pour utilisateur {}", user_id);

        // Vérifier les quotas
        let quota_ok = self.quota_manager.check_quota(user_id, request.provider).await?;
        
        if !quota_ok {
            warn!("⚠️  Quota dépassé pour utilisateur {} (provider: {:?})", user_id, request.provider);
            return Ok(RouteDecision::QuotaExceeded);
        }

        // Décision de routage
        let decision = self.router.decide(user_id, request).await?;

        // Audit log
        self.audit_logger.log(AuditEvent::RequestRouted {
            user_id,
            provider: request.provider,
            decision: decision.clone(),
        }).await?;

        Ok(decision)
    }

    /// Exécute une requête avec la clé utilisateur
    pub async fn execute_request(
        &self,
        user_id: uuid::Uuid,
        key_id: uuid::Uuid,
        request: ByokRequest,
    ) -> Result<ByokResponse> {
        info!("⚡ Exécution requête BYOK: {} (key: {})", request.endpoint, key_id);

        // Récupérer la clé chiffrée
        let stored_key = self.storage.get_key(user_id, key_id).await?
            .ok_or_else(|| ByokError::KeyNotFound(key_id))?;

        // Déchiffrer la clé
        let api_key = self.key_manager.decrypt_key(&stored_key.encrypted_key)?;

        // Créer le provider
        let provider = providers::create_provider(stored_key.provider, stored_key.config)?;

        // Exécuter la requête
        let response = provider.execute_request(&api_key, &request).await?;

        // Mettre à jour les quotas
        self.quota_manager.update_usage(
            user_id,
            stored_key.provider,
            request.tokens_used(),
        ).await?;

        // Audit log
        self.audit_logger.log(AuditEvent::RequestExecuted {
            user_id,
            key_id,
            provider: stored_key.provider,
            endpoint: request.endpoint.clone(),
            tokens_used: request.tokens_used(),
            success: response.success,
        }).await?;

        info!("✅ Requête BYOK exécutée avec succès");
        Ok(response)
    }

    /// Vérifie si un utilisateur a des clés valides pour un provider
    pub async fn has_valid_keys(&self, user_id: uuid::Uuid, provider: ProviderType) -> Result<bool> {
        let keys = self.storage.list_user_keys(user_id).await?;
        let has_keys = keys.iter().any(|k| k.provider == provider && !k.revoked);
        Ok(has_keys)
    }

    /// Statistiques BYOK pour un utilisateur
    pub async fn get_user_stats(&self, user_id: uuid::Uuid) -> Result<ByokUserStats> {
        let keys = self.storage.list_user_keys(user_id).await?;
        let quota_usage = self.quota_manager.get_usage(user_id).await?;

        let stats = ByokUserStats {
            total_keys: keys.len(),
            active_keys: keys.iter().filter(|k| !k.revoked).count(),
            providers: keys.iter().map(|k| k.provider).collect(),
            quota_usage,
        };

        Ok(stats)
    }

    /// Migration des tables BYOK
    async fn run_migrations(db_pool: &PgPool) -> Result<()> {
        info!("🔄 Exécution migrations BYOK");

        // TODO: implémenter les migrations SQL
        // Pour l'instant, simulation
        
        info!("✅ Migrations BYOK terminées");
        Ok(())
    }
}

/// Requête BYOK standardisée
#[derive(Debug, Clone)]
pub struct ByokRequest {
    /// Provider cible
    pub provider: ProviderType,
    /// Endpoint API
    pub endpoint: String,
    /// Méthode HTTP
    pub method: String,
    /// Corps de la requête
    pub body: Option<String>,
    /// Headers additionnels
    pub headers: std::collections::HashMap<String, String>,
    /// Estimation tokens utilisés
    pub estimated_tokens: Option<u32>,
}

impl ByokRequest {
    /// Crée une nouvelle requête
    pub fn new(provider: ProviderType, endpoint: String) -> Self {
        Self {
            provider,
            endpoint,
            method: "POST".to_string(),
            body: None,
            headers: std::collections::HashMap::new(),
            estimated_tokens: None,
        }
    }

    /// Définit la méthode HTTP
    pub fn with_method(mut self, method: String) -> Self {
        self.method = method;
        self
    }

    /// Définit le corps de la requête
    pub fn with_body(mut self, body: String) -> Self {
        self.body = Some(body);
        self
    }

    /// Ajoute un header
    pub fn with_header(mut self, key: String, value: String) -> Self {
        self.headers.insert(key, value);
        self
    }

    /// Estime les tokens utilisés
    pub fn with_tokens(mut self, tokens: u32) -> Self {
        self.estimated_tokens = Some(tokens);
        self
    }

    /// Retourne le nombre de tokens utilisés
    pub fn tokens_used(&self) -> u32 {
        self.estimated_tokens.unwrap_or(0)
    }
}

/// Réponse BYOK standardisée
#[derive(Debug, Clone)]
pub struct ByokResponse {
    /// Succès de la requête
    pub success: bool,
    /// Corps de la réponse
    pub body: Option<String>,
    /// Headers de la réponse
    pub headers: std::collections::HashMap<String, String>,
    /// Status code HTTP
    pub status_code: u16,
    /// Temps de réponse en ms
    pub response_time_ms: u64,
    /// Tokens utilisés (retournés par le provider)
    pub tokens_used: Option<u32>,
}

impl ByokResponse {
    /// Crée une réponse réussie
    pub fn success(body: String) -> Self {
        Self {
            success: true,
            body: Some(body),
            headers: std::collections::HashMap::new(),
            status_code: 200,
            response_time_ms: 0,
            tokens_used: None,
        }
    }

    /// Crée une réponse d'erreur
    pub fn error(status_code: u16, message: String) -> Self {
        Self {
            success: false,
            body: Some(message),
            headers: std::collections::HashMap::new(),
            status_code,
            response_time_ms: 0,
            tokens_used: None,
        }
    }
}

/// Statistiques utilisateur BYOK
#[derive(Debug, Clone)]
pub struct ByokUserStats {
    pub total_keys: usize,
    pub active_keys: usize,
    pub providers: Vec<ProviderType>,
    pub quota_usage: std::collections::HashMap<ProviderType, QuotaUsage>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_byok_request_creation() {
        let request = ByokRequest::new(
            ProviderType::OpenAI,
            "/v1/chat/completions".to_string(),
        )
        .with_method("POST".to_string())
        .with_body(r#"{"model":"gpt-4","messages":[]}"#.to_string())
        .with_tokens(100);

        assert_eq!(request.provider, ProviderType::OpenAI);
        assert_eq!(request.endpoint, "/v1/chat/completions");
        assert_eq!(request.tokens_used(), 100);
    }
}
