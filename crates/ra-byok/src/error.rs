//! # Erreurs BYOK
//! 
//! Types d'erreurs spécialisés pour la gestion BYOK

use thiserror::Error;

/// Erreurs spécifiques au système BYOK
#[derive(Error, Debug)]
pub enum ByokError {
    #[error("Erreur de chiffrement: {0}")]
    EncryptionError(String),

    #[error("Erreur de déchiffrement: {0}")]
    DecryptionError(String),

    #[error("Clé non trouvée: {0}")]
    KeyNotFound(uuid::Uuid),

    #[error("Clé invalide: {0}")]
    InvalidKey(String),

    #[error("Provider non supporté: {0:?}")]
    UnsupportedProvider(super::providers::ProviderType),

    #[error("Erreur de configuration provider: {0}")]
    ProviderConfigError(String),

    #[error("Erreur d'authentification provider: {0}")]
    ProviderAuthError(String),

    #[error("Erreur API provider: {0}")]
    ProviderApiError(String),

    #[error("Erreur de quota: {0}")]
    QuotaError(String),

    #[error("Quota dépassé")]
    QuotaExceeded,

    #[error("Erreur de stockage: {0}")]
    StorageError(String),

    #[error("Erreur de routage: {0}")]
    RoutingError(String),

    #[error("Erreur d'audit: {0}")]
    AuditError(String),

    #[error("Erreur de validation: {0}")]
    ValidationError(String),

    #[error("Erreur réseau: {0}")]
    NetworkError(String),

    #[error("Erreur interne: {0}")]
    InternalError(String),
}

impl ByokError {
    /// Crée une erreur de chiffrement
    pub fn encryption(msg: impl Into<String>) -> Self {
        Self::EncryptionError(msg.into())
    }

    /// Crée une erreur de déchiffrement
    pub fn decryption(msg: impl Into<String>) -> Self {
        Self::DecryptionError(msg.into())
    }

    /// Crée une erreur de clé invalide
    pub fn invalid_key(msg: impl Into<String>) -> Self {
        Self::InvalidKey(msg.into())
    }

    /// Crée une erreur de provider
    pub fn provider(msg: impl Into<String>) -> Self {
        Self::ProviderApiError(msg.into())
    }

    /// Crée une erreur de quota
    pub fn quota(msg: impl Into<String>) -> Self {
        Self::QuotaError(msg.into())
    }

    /// Crée une erreur de stockage
    pub fn storage(msg: impl Into<String>) -> Self {
        Self::StorageError(msg.into())
    }

    /// Crée une erreur de routage
    pub fn routing(msg: impl Into<String>) -> Self {
        Self::RoutingError(msg.into())
    }

    /// Crée une erreur de validation
    pub fn validation(msg: impl Into<String>) -> Self {
        Self::ValidationError(msg.into())
    }

    /// Crée une erreur réseau
    pub fn network(msg: impl Into<String>) -> Self {
        Self::NetworkError(msg.into())
    }
}

/// Résultat de type BYOK avec erreur spécialisée
pub type ByokResult<T> = Result<T, ByokError>;

impl From<sqlx::Error> for ByokError {
    fn from(err: sqlx::Error) -> Self {
        Self::StorageError(err.to_string())
    }
}

impl From<anyhow::Error> for ByokError {
    fn from(err: anyhow::Error) -> Self {
        Self::InternalError(err.to_string())
    }
}

impl From<reqwest::Error> for ByokError {
    fn from(err: reqwest::Error) -> Self {
        Self::NetworkError(err.to_string())
    }
}

impl From<serde_json::Error> for ByokError {
    fn from(err: serde_json::Error) -> Self {
        Self::ValidationError(format!("JSON error: {}", err))
    }
}
