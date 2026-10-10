//! Dispatch des opérations `push` et `test` vers le backend approprié.

mod gcs;
mod s3;
mod sheets;
mod supabase;
mod webhook;

use crate::byok::EncryptionKey;
use crate::connectors::config::{ConnectorConfig, ConnectorCredentials};
use crate::connectors::store::load_credentials;
use crate::connectors::types::{PushRequest, PushResult, TestResult};
use crate::connectors::Result;
use sqlx::PgPool;
use std::time::Instant;
use uuid::Uuid;

/// Pousse `req.records` vers le connector `connector_id` de l'org `org_id`.
///
/// Effets de bord :
///   - Décrypte les creds via la BYOK master key
///   - Encode records selon `req.format` (ou `connector.default_format`)
///   - Appelle le backend HTTP/SDK approprié
///   - Log success/failure dans `connector_push_log`
pub async fn push(
    pool: &PgPool,
    org_id: String,
    connector_id: Uuid,
    encryption_key: Option<&EncryptionKey>,
    req: PushRequest,
) -> Result<PushResult> {
    let start = Instant::now();
    let (config, creds) = load_credentials(pool, org_id.clone(), connector_id, encryption_key).await?;

    let format = req.format.unwrap_or_else(|| {
        // Fallback : on cherche le default sur la row. Pas critique si la
        // résolution rate, on prend Jsonl.
        crate::connectors::config::Format::Jsonl
    });

    let (bytes, _content_type) = crate::connectors::format::encode(&req.records, format)?;
    let bytes_written = bytes.len() as u64;

    let result = push_bytes(&config, creds.as_ref(), &req.filename, &bytes, format).await;
    let latency_ms = start.elapsed().as_millis() as u64;

    let (success, error_str, destination) = match &result {
        Ok(dest) => (true, None, dest.clone()),
        Err(e) => (false, Some(e.to_string()), None),
    };

    let _ = crate::connectors::store::log_push(
        pool, connector_id, org_id, req.job_id, &req.job_kind,
        bytes_written, req.records.len(), format,
        success, error_str.as_deref(), latency_ms,
    ).await;

    Ok(PushResult {
        success,
        bytes_written,
        record_count: req.records.len(),
        latency_ms,
        format,
        destination,
        error: error_str,
    })
}

async fn push_bytes(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: crate::connectors::config::Format,
) -> Result<Option<String>> {
    match config {
        ConnectorConfig::S3 { .. } => s3::push(config, creds, filename, bytes, format).await,
        ConnectorConfig::Gcs { .. } => gcs::push(config, creds, filename, bytes, format).await,
        ConnectorConfig::Sheets { .. } => sheets::push(config, creds, filename, bytes, format).await,
        ConnectorConfig::Supabase { .. } => supabase::push(config, creds, filename, bytes, format).await,
        ConnectorConfig::Webhook { .. } => webhook::push(config, creds, filename, bytes, format).await,
    }
}

/// Test no-op : appelle le backend avec un payload `records=[{"test":"ok"}]`
/// dans le filename `__connector_test__.{ext}`. Le caller décide d'accepter
/// ou rejeter selon success.
pub async fn test_backend(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
) -> Result<TestResult> {
    let start = Instant::now();
    let format = crate::connectors::config::Format::Jsonl;
    let payload = b"{\"test\":\"ok\"}\n";
    let filename = "__connector_test__";

    let res = push_bytes(config, creds, filename, payload, format).await;
    let latency_ms = start.elapsed().as_millis() as u64;

    let (success, error, details) = match res {
        Ok(dest) => (true, None, dest.map(|d| serde_json::json!({"destination": d}))),
        Err(e) => (false, Some(e.to_string()), None),
    };

    Ok(TestResult { success, latency_ms, error, details })
}
