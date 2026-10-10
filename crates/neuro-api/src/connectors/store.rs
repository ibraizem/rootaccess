//! CRUD SQL pour `org_connectors` + journal `connector_push_log`.

use crate::byok::EncryptionKey;
use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format, Kind};
use crate::connectors::encryption::{decrypt_credentials, encrypt_credentials};
use crate::connectors::{Error, Result};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::{PgPool, Row};
use uuid::Uuid;

/// Row publique exposée par `list_connectors` / `get_connector` — sans les
/// credentials décryptés. Le caller appelle `load_credentials()` séparément
/// quand il a besoin de pusher.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectorRow {
    pub id: Uuid,
    pub organization_id: String,
    pub name: String,
    pub kind: Kind,
    pub config: ConnectorConfig,
    pub default_format: Format,
    pub enabled: bool,
    pub last_test_at: Option<DateTime<Utc>>,
    pub last_test_ok: Option<bool>,
    pub last_test_error: Option<String>,
    pub last_push_at: Option<DateTime<Utc>>,
    pub push_count: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    /// Indication binaire : true si des credentials sont stockées.
    /// On NE renvoie JAMAIS les creds réelles dans les listings.
    pub has_credentials: bool,
}

pub async fn create_connector(
    pool: &PgPool,
    org_id: String,
    name: &str,
    config: &ConnectorConfig,
    credentials: Option<&ConnectorCredentials>,
    default_format: Format,
    encryption_key: Option<&EncryptionKey>,
) -> Result<ConnectorRow> {
    // Coherence : config.kind == credentials.kind si fourni.
    if let Some(creds) = credentials {
        if creds.kind() != config.kind() {
            return Err(Error::InvalidConfig {
                kind: config.kind(),
                reason: format!(
                    "credentials.kind={:?} ne correspond pas à config.kind={:?}",
                    creds.kind(),
                    config.kind()
                ),
            });
        }
    }

    // SSRF — valide les URLs publiques de la config AVANT INSERT.
    validate_config_urls(config).await?;

    let cipher = match credentials {
        Some(creds) => {
            let key = encryption_key.ok_or(Error::EncryptionDisabled)?;
            Some(encrypt_credentials(key, creds)?)
        }
        None => None,
    };

    let kind = config.kind();
    let config_json = serde_json::to_value(config)
        .map_err(|e| Error::Format(format!("config encode: {e}")))?;

    let row = sqlx::query(
        r#"
        INSERT INTO org_connectors (
            organization_id, name, kind, config, credentials_cipher,
            default_format, enabled
        )
        VALUES ($1, $2, $3::connector_kind, $4, $5, $6, true)
        RETURNING id, organization_id, name, kind::text as kind_str, config,
                  credentials_cipher IS NOT NULL AS has_credentials,
                  default_format, enabled,
                  last_test_at, last_test_ok, last_test_error,
                  last_push_at, push_count, created_at, updated_at
        "#,
    )
    .bind(org_id.clone())
    .bind(name)
    .bind(kind.as_str())
    .bind(&config_json)
    .bind(&cipher)
    .bind(format_to_str(default_format))
    .fetch_one(pool)
    .await?;

    Ok(row_to_connector(&row)?)
}

pub async fn list_connectors(pool: &PgPool, org_id: String) -> Result<Vec<ConnectorRow>> {
    let rows = sqlx::query(
        r#"
        SELECT id, organization_id, name, kind::text as kind_str, config,
               credentials_cipher IS NOT NULL AS has_credentials,
               default_format, enabled,
               last_test_at, last_test_ok, last_test_error,
               last_push_at, push_count, created_at, updated_at
        FROM org_connectors
        WHERE organization_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .bind(org_id.clone())
    .fetch_all(pool)
    .await?;

    rows.iter().map(row_to_connector).collect()
}

pub async fn get_connector(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
) -> Result<ConnectorRow> {
    let row = sqlx::query(
        r#"
        SELECT id, organization_id, name, kind::text as kind_str, config,
               credentials_cipher IS NOT NULL AS has_credentials,
               default_format, enabled,
               last_test_at, last_test_ok, last_test_error,
               last_push_at, push_count, created_at, updated_at
        FROM org_connectors
        WHERE organization_id = $1 AND id = $2
        "#,
    )
    .bind(org_id.clone())
    .bind(connector_id)
    .fetch_optional(pool)
    .await?
    .ok_or(Error::NotFound)?;

    row_to_connector(&row)
}

pub async fn update_connector(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
    name: Option<&str>,
    config: Option<&ConnectorConfig>,
    credentials: Option<&ConnectorCredentials>,
    default_format: Option<Format>,
    enabled: Option<bool>,
    encryption_key: Option<&EncryptionKey>,
) -> Result<ConnectorRow> {
    // Charge la row existante pour patch partiel.
    let existing = get_connector(pool, org_id.clone(), connector_id).await?;

    let new_name = name.unwrap_or(&existing.name);
    let new_config = config.unwrap_or(&existing.config);
    let new_format = default_format.unwrap_or(existing.default_format);
    let new_enabled = enabled.unwrap_or(existing.enabled);

    let new_cipher = match credentials {
        Some(creds) => {
            if creds.kind() != new_config.kind() {
                return Err(Error::InvalidConfig {
                    kind: new_config.kind(),
                    reason: "credentials.kind != config.kind".to_string(),
                });
            }
            let key = encryption_key.ok_or(Error::EncryptionDisabled)?;
            Some(encrypt_credentials(key, creds)?)
        }
        None => None,
    };

    // SSRF — revalide les URLs si config est patché.
    if config.is_some() {
        validate_config_urls(new_config).await?;
    }

    let kind = new_config.kind();
    let config_json = serde_json::to_value(new_config)
        .map_err(|e| Error::Format(format!("config encode: {e}")))?;

    // Si new_cipher est None, on ne touche pas à credentials_cipher existant
    // (le user qui PATCH sans envoyer creds garde les anciennes).
    let row = if let Some(cipher) = new_cipher {
        sqlx::query(
            r#"
            UPDATE org_connectors
            SET name = $3, kind = $4::connector_kind, config = $5,
                credentials_cipher = $6, default_format = $7, enabled = $8,
                updated_at = NOW()
            WHERE organization_id = $1 AND id = $2
            RETURNING id, organization_id, name, kind::text as kind_str, config,
                      credentials_cipher IS NOT NULL AS has_credentials,
                      default_format, enabled,
                      last_test_at, last_test_ok, last_test_error,
                      last_push_at, push_count, created_at, updated_at
            "#,
        )
        .bind(org_id.clone())
        .bind(connector_id)
        .bind(new_name)
        .bind(kind.as_str())
        .bind(&config_json)
        .bind(&cipher)
        .bind(format_to_str(new_format))
        .bind(new_enabled)
        .fetch_one(pool)
        .await?
    } else {
        sqlx::query(
            r#"
            UPDATE org_connectors
            SET name = $3, kind = $4::connector_kind, config = $5,
                default_format = $6, enabled = $7,
                updated_at = NOW()
            WHERE organization_id = $1 AND id = $2
            RETURNING id, organization_id, name, kind::text as kind_str, config,
                      credentials_cipher IS NOT NULL AS has_credentials,
                      default_format, enabled,
                      last_test_at, last_test_ok, last_test_error,
                      last_push_at, push_count, created_at, updated_at
            "#,
        )
        .bind(org_id.clone())
        .bind(connector_id)
        .bind(new_name)
        .bind(kind.as_str())
        .bind(&config_json)
        .bind(format_to_str(new_format))
        .bind(new_enabled)
        .fetch_one(pool)
        .await?
    };

    row_to_connector(&row)
}

pub async fn delete_connector(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
) -> Result<()> {
    let affected = sqlx::query(
        "DELETE FROM org_connectors WHERE organization_id = $1 AND id = $2",
    )
    .bind(org_id.clone())
    .bind(connector_id)
    .execute(pool)
    .await?
    .rows_affected();

    if affected == 0 {
        Err(Error::NotFound)
    } else {
        Ok(())
    }
}

/// Charge + déchiffre les credentials d'un connector. Utilisé par `push()`.
pub async fn load_credentials(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
    encryption_key: Option<&EncryptionKey>,
) -> Result<(ConnectorConfig, Option<ConnectorCredentials>)> {
    let row = sqlx::query(
        r#"
        SELECT config, credentials_cipher
        FROM org_connectors
        WHERE organization_id = $1 AND id = $2 AND enabled = true
        "#,
    )
    .bind(org_id.clone())
    .bind(connector_id)
    .fetch_optional(pool)
    .await?
    .ok_or(Error::NotFound)?;

    let config_json: JsonValue = row.try_get("config").unwrap_or(JsonValue::Null);
    let config: ConnectorConfig = serde_json::from_value(config_json)
        .map_err(|e| Error::Format(format!("config decode: {e}")))?;

    let cipher: Option<String> = row.try_get("credentials_cipher").ok();
    let credentials = match cipher {
        Some(c) if !c.is_empty() => {
            let key = encryption_key.ok_or(Error::EncryptionDisabled)?;
            Some(decrypt_credentials(key, &c)?)
        }
        _ => None,
    };

    Ok((config, credentials))
}

/// Update `last_test_*` après un appel à `test_connector`.
pub async fn record_test(
    pool: &PgPool,
    connector_id: Uuid,
    success: bool,
    error: Option<&str>,
) -> Result<()> {
    sqlx::query(
        r#"
        UPDATE org_connectors
        SET last_test_at = NOW(),
            last_test_ok = $2,
            last_test_error = $3,
            updated_at = NOW()
        WHERE id = $1
        "#,
    )
    .bind(connector_id)
    .bind(success)
    .bind(error)
    .execute(pool)
    .await?;
    Ok(())
}

/// Test minimal du connector — appelle le backend avec un payload vide.
/// Met à jour `last_test_*` dans la foulée.
pub async fn test_connector(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
    encryption_key: Option<&EncryptionKey>,
) -> Result<crate::connectors::types::TestResult> {
    let (config, creds) = load_credentials(pool, org_id, connector_id, encryption_key).await?;
    let res = crate::connectors::backends::test_backend(&config, creds.as_ref()).await;

    let (success, error_str) = match &res {
        Ok(r) => (r.success, r.error.clone()),
        Err(e) => (false, Some(e.to_string())),
    };
    let _ = record_test(pool, connector_id, success, error_str.as_deref()).await;

    res
}

/// Log d'un push (success ET failed) + update push_count + last_push_at.
pub async fn log_push(
    pool: &PgPool,
    connector_id: Uuid,
    org_id: String,
    job_id: Option<Uuid>,
    job_kind: &str,
    bytes_written: u64,
    record_count: usize,
    format: Format,
    success: bool,
    error: Option<&str>,
    latency_ms: u64,
) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO connector_push_log (
            connector_id, organization_id, job_id, job_kind,
            bytes_written, record_count, format, success, error, latency_ms
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        "#,
    )
    .bind(connector_id)
    .bind(org_id.clone())
    .bind(job_id)
    .bind(job_kind)
    .bind(bytes_written as i64)
    .bind(record_count as i32)
    .bind(format_to_str(format))
    .bind(success)
    .bind(error)
    .bind(latency_ms as i32)
    .execute(pool)
    .await?;

    if success {
        sqlx::query(
            r#"
            UPDATE org_connectors
            SET push_count = push_count + 1,
                last_push_at = NOW(),
                updated_at = NOW()
            WHERE id = $1
            "#,
        )
        .bind(connector_id)
        .execute(pool)
        .await?;
    }
    Ok(())
}

// ── Helpers de mapping ────────────────────────────────────────────────

fn row_to_connector(row: &sqlx::postgres::PgRow) -> Result<ConnectorRow> {
    let kind_str: String = row.try_get("kind_str").map_err(|e| Error::Db(e.to_string()))?;
    let kind = kind_str_to_enum(&kind_str)?;
    let config_json: JsonValue = row.try_get("config").map_err(|e| Error::Db(e.to_string()))?;
    let config: ConnectorConfig = serde_json::from_value(config_json)
        .map_err(|e| Error::Format(format!("config decode: {e}")))?;
    let format_str: String = row.try_get("default_format").map_err(|e| Error::Db(e.to_string()))?;
    let default_format = str_to_format(&format_str)?;
    Ok(ConnectorRow {
        id: row.try_get("id").map_err(|e| Error::Db(e.to_string()))?,
        organization_id: row.try_get("organization_id").map_err(|e| Error::Db(e.to_string()))?,
        name: row.try_get("name").map_err(|e| Error::Db(e.to_string()))?,
        kind,
        config,
        default_format,
        enabled: row.try_get("enabled").map_err(|e| Error::Db(e.to_string()))?,
        last_test_at: row.try_get("last_test_at").ok(),
        last_test_ok: row.try_get("last_test_ok").ok(),
        last_test_error: row.try_get("last_test_error").ok(),
        last_push_at: row.try_get("last_push_at").ok(),
        push_count: row.try_get("push_count").map_err(|e| Error::Db(e.to_string()))?,
        created_at: row.try_get("created_at").map_err(|e| Error::Db(e.to_string()))?,
        updated_at: row.try_get("updated_at").map_err(|e| Error::Db(e.to_string()))?,
        has_credentials: row.try_get("has_credentials").unwrap_or(false),
    })
}

fn kind_str_to_enum(s: &str) -> Result<Kind> {
    match s {
        "s3" => Ok(Kind::S3),
        "gcs" => Ok(Kind::Gcs),
        "sheets" => Ok(Kind::Sheets),
        "supabase" => Ok(Kind::Supabase),
        "webhook" => Ok(Kind::Webhook),
        other => Err(Error::InvalidConfig {
            kind: Kind::Webhook,
            reason: format!("kind inconnu: {other}"),
        }),
    }
}

fn format_to_str(f: Format) -> &'static str {
    match f {
        Format::Csv => "csv",
        Format::Json => "json",
        Format::Jsonl => "jsonl",
        Format::Parquet => "parquet",
    }
}

fn str_to_format(s: &str) -> Result<Format> {
    match s {
        "csv" => Ok(Format::Csv),
        "json" => Ok(Format::Json),
        "jsonl" => Ok(Format::Jsonl),
        "parquet" => Ok(Format::Parquet),
        other => Err(Error::Format(format!("format inconnu: {other}"))),
    }
}

/// Valide que les URLs publiques (webhook url, S3 endpoint custom, Supabase
/// project_url) ne pointent pas vers le réseau interne. Appelée à création
/// + update d'un connector pour bloquer le SSRF avant qu'il n'arrive au push.
async fn validate_config_urls(config: &ConnectorConfig) -> Result<()> {
    let urls_to_check: Vec<&str> = match config {
        ConnectorConfig::Webhook { url, .. } => vec![url.as_str()],
        ConnectorConfig::S3 { endpoint, .. } => endpoint.as_deref().into_iter().collect(),
        ConnectorConfig::Supabase { project_url, .. } => vec![project_url.as_str()],
        // GCS et Sheets utilisent uniquement *.googleapis.com — pas d'URL user-fournie.
        ConnectorConfig::Gcs { .. } | ConnectorConfig::Sheets { .. } => vec![],
    };
    for url in urls_to_check {
        crate::security::validate_url_not_internal(url)
            .await
            .map_err(|e| Error::InvalidConfig {
                kind: config.kind(),
                reason: format!("URL refusée (SSRF protection): {e}"),
            })?;
    }
    Ok(())
}

/// Helper utilisable depuis l'extérieur (handlers/leads.rs `leads_extract_handler`
/// et `leads_jobs_create_handler`) pour valider qu'un `connector_id` :
///   - existe pour cette org
///   - est `enabled = true`
///
/// Retourne `Error::NotFound` si introuvable. Appelé avant d'accepter un job
/// avec `export_to` pour éviter de scraper + facturer un job dont l'export
/// échouera systématiquement.
pub async fn assert_connector_exists_and_enabled(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
) -> Result<()> {
    let exists: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS(
            SELECT 1 FROM org_connectors
            WHERE organization_id = $1 AND id = $2 AND enabled = true
        )
        "#,
    )
    .bind(org_id.clone())
    .bind(connector_id)
    .fetch_one(pool)
    .await?;
    if !exists {
        return Err(Error::NotFound);
    }
    Ok(())
}
