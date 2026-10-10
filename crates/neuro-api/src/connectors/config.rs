//! Schémas de config + credentials par backend.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Type de connector — colonne `org_connectors.kind`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[sqlx(type_name = "connector_kind", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    S3,
    Gcs,
    Sheets,
    Supabase,
    Webhook,
}

impl Kind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Kind::S3 => "s3",
            Kind::Gcs => "gcs",
            Kind::Sheets => "sheets",
            Kind::Supabase => "supabase",
            Kind::Webhook => "webhook",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Csv,
    Json,
    Jsonl,
    Parquet,
}

impl Format {
    pub fn extension(&self) -> &'static str {
        match self {
            Format::Csv => "csv",
            Format::Json => "json",
            Format::Jsonl => "jsonl",
            Format::Parquet => "parquet",
        }
    }
    pub fn content_type(&self) -> &'static str {
        match self {
            Format::Csv => "text/csv",
            Format::Json => "application/json",
            Format::Jsonl => "application/x-ndjson",
            Format::Parquet => "application/vnd.apache.parquet",
        }
    }
}

/// Config NON-secrète stockée en `org_connectors.config` JSONB.
/// Une variant par `Kind`. Le caller route via `kind`.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ConnectorConfig {
    S3 {
        /// Région AWS (ex: "eu-west-3", "us-east-1"). Pour compat MinIO/Wasabi/R2,
        /// passer "auto" et utiliser `endpoint` custom.
        region: String,
        bucket: String,
        /// Préfixe optionnel dans le bucket. Ex: "exports/leads/". Trailing
        /// slash conseillé (sinon on concatène le filename direct).
        #[serde(default)]
        prefix: Option<String>,
        /// Endpoint custom pour S3-compatible non-AWS (MinIO, R2, Wasabi).
        /// Ex: "https://<account>.r2.cloudflarestorage.com". NULL = AWS S3 prod.
        #[serde(default)]
        endpoint: Option<String>,
    },
    Gcs {
        bucket: String,
        #[serde(default)]
        prefix: Option<String>,
    },
    Sheets {
        /// ID Google Sheets (extrait de l'URL : .../d/<ID>/edit).
        spreadsheet_id: String,
        /// Nom de la feuille à utiliser. Si vide, le push utilise `filename`
        /// du PushRequest comme nom de feuille (créée si absente).
        #[serde(default)]
        sheet_name: Option<String>,
        /// Mode d'écriture. `append` = append en bas. `replace` = clear + write.
        #[serde(default = "default_sheets_mode")]
        mode: SheetsMode,
    },
    Supabase {
        /// URL projet Supabase. Ex: "https://abc.supabase.co".
        project_url: String,
        bucket: String,
        #[serde(default)]
        prefix: Option<String>,
    },
    Webhook {
        url: String,
        /// Méthode HTTP. Par défaut POST.
        #[serde(default = "default_webhook_method")]
        method: String,
        /// Headers custom additionnels (hors Authorization qui est dans creds).
        #[serde(default)]
        headers: std::collections::HashMap<String, String>,
    },
}

fn default_sheets_mode() -> SheetsMode { SheetsMode::Append }
fn default_webhook_method() -> String { "POST".to_string() }

#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SheetsMode {
    Append,
    Replace,
}

impl ConnectorConfig {
    pub fn kind(&self) -> Kind {
        match self {
            ConnectorConfig::S3 { .. } => Kind::S3,
            ConnectorConfig::Gcs { .. } => Kind::Gcs,
            ConnectorConfig::Sheets { .. } => Kind::Sheets,
            ConnectorConfig::Supabase { .. } => Kind::Supabase,
            ConnectorConfig::Webhook { .. } => Kind::Webhook,
        }
    }
}

/// Credentials chiffrés dans `org_connectors.credentials_cipher`.
/// Sérialisés en JSON avant chiffrement AES-256-GCM.
///
/// Le user fournit ces creds via `POST /v1/connectors` une seule fois, et
/// on ne les renvoie JAMAIS dans les réponses GET (ni masquées ni complètes).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ConnectorCredentials {
    S3 {
        access_key_id: String,
        secret_access_key: String,
        /// Optional session_token (STS / federated creds).
        #[serde(default)]
        session_token: Option<String>,
    },
    Gcs {
        /// JSON brut du service account (téléchargeable depuis GCP Console).
        /// On stocke le JSON complet et on génère le JWT au moment du push.
        service_account_json: String,
    },
    Sheets {
        service_account_json: String,
    },
    Supabase {
        /// Service role key (commence par `eyJ...`). Pas la anon key.
        service_role_key: String,
    },
    Webhook {
        /// Header `Authorization` à envoyer. Ex: "Bearer xyz" ou
        /// "Basic base64(user:pass)". Optionnel si endpoint public.
        #[serde(default)]
        authorization: Option<String>,
        /// Secret HMAC pour signer le body (header `X-Signature`). Optionnel.
        #[serde(default)]
        hmac_secret: Option<String>,
    },
}

impl ConnectorCredentials {
    pub fn kind(&self) -> Kind {
        match self {
            ConnectorCredentials::S3 { .. } => Kind::S3,
            ConnectorCredentials::Gcs { .. } => Kind::Gcs,
            ConnectorCredentials::Sheets { .. } => Kind::Sheets,
            ConnectorCredentials::Supabase { .. } => Kind::Supabase,
            ConnectorCredentials::Webhook { .. } => Kind::Webhook,
        }
    }
}
