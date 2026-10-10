//! Backend Supabase Storage : PUT vers `/storage/v1/object/{bucket}/{path}`
//! avec `Authorization: Bearer <service_role_key>`.
//!
//! Docs : <https://supabase.com/docs/reference/api/storage>

use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format};
use crate::connectors::{Error, Result};

pub async fn push(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: Format,
) -> Result<Option<String>> {
    let (project_url, bucket, prefix) = match config {
        ConnectorConfig::Supabase { project_url, bucket, prefix } => {
            (project_url.clone(), bucket.clone(), prefix.clone())
        }
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "supabase backend called with non-supabase config".to_string(),
        }),
    };

    // SSRF — refuse project_url interne.
    crate::security::validate_url_not_internal(&project_url)
        .await
        .map_err(|e| Error::Backend {
            kind: config.kind(),
            message: format!("Supabase URL refused (SSRF protection): {e}"),
        })?;

    let service_role_key = match creds {
        Some(ConnectorCredentials::Supabase { service_role_key }) => service_role_key.clone(),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "missing/invalid supabase credentials".to_string(),
        }),
    };

    let path = match &prefix {
        Some(p) if !p.is_empty() => format!("{}/{}.{}", p.trim_end_matches('/'), filename, format.extension()),
        _ => format!("{}.{}", filename, format.extension()),
    };

    let url = format!(
        "{}/storage/v1/object/{}/{}",
        project_url.trim_end_matches('/'),
        bucket,
        path,
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()?;

    let resp = client
        .post(&url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {service_role_key}"))
        .header(reqwest::header::CONTENT_TYPE, format.content_type())
        .header("x-upsert", "true") // overwrite si existe
        .body(bytes.to_vec())
        .send()
        .await?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: config.kind(),
            message: format!("Supabase HTTP {status}: {}", body.chars().take(400).collect::<String>()),
        });
    }

    Ok(Some(format!("supabase://{bucket}/{path}")))
}
