//! Export connectors — destinations CRUD-able par org pour les endpoints async
//! (`/v1/leads/jobs`, `/v1/maps/jobs`, `/v1/crawl/stream`).
//!
//! 5 backends, tous via `reqwest` (pas de SDK lourd) :
//!   - `s3`       : AWS Signature V4 manuel (compatible MinIO/Wasabi/R2)
//!   - `gcs`      : Google Cloud Storage REST v1 (service account JWT auth)
//!   - `sheets`   : Google Sheets REST v4 (service account JWT auth)
//!   - `supabase` : Supabase Storage REST (service_role bearer)
//!   - `webhook`  : POST HTTP simple (optionnel Authorization header)
//!
//! ## Credentials chiffrés
//!
//! Le payload `credentials` est sérialisé en JSON, chiffré AES-256-GCM avec
//! la `BYOK_ENCRYPTION_KEY` master (réutilisée du module `byok::encryption`),
//! puis stocké en base64 dans `org_connectors.credentials_cipher`. À chaque
//! push, on décrypte juste-à-temps. Si la master key est absente, le module
//! retourne `Error::EncryptionDisabled`.
//!
//! ## Formats de sortie
//!
//! `csv`, `json` (array unique), `jsonl` (1 record/ligne), `parquet`. Le
//! caller passe les records sous forme de `Vec<serde_json::Value>` et le
//! format est résolu par `format::encode(...)`.
//!
//! ## Idempotence
//!
//! Chaque push écrit dans `connector_push_log`. Si un push échoue, le job
//! peut retry et générer un nouveau push (pas de dedup interne — c'est au
//! caller de gérer).

mod backends;
pub mod config;
mod encryption;
mod format;
mod store;
mod types;

pub use backends::push;
pub use config::{ConnectorConfig, ConnectorCredentials, Format, Kind};
pub use store::{
    assert_connector_exists_and_enabled,
    create_connector, delete_connector, get_connector, list_connectors, log_push,
    test_connector, update_connector, ConnectorRow,
};
pub use types::{PushRequest, PushResult, TestResult};

/// Erreurs du module connectors.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("encryption disabled (BYOK_ENCRYPTION_KEY missing)")]
    EncryptionDisabled,
    #[error("invalid config for {kind:?}: {reason}")]
    InvalidConfig { kind: Kind, reason: String },
    #[error("credentials decryption failed: {0}")]
    DecryptionFailed(String),
    #[error("connector not found")]
    NotFound,
    #[error("backend error ({kind:?}): {message}")]
    Backend { kind: Kind, message: String },
    #[error("format encoding error: {0}")]
    Format(String),
    #[error("database error: {0}")]
    Db(String),
    #[error("HTTP error: {0}")]
    Http(String),
}

impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        match e {
            sqlx::Error::RowNotFound => Self::NotFound,
            _ => Self::Db(e.to_string()),
        }
    }
}

impl From<reqwest::Error> for Error {
    fn from(e: reqwest::Error) -> Self {
        Self::Http(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
