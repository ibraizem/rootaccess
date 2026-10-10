//! Backend Webhook : POST/PUT HTTP simple avec Authorization optionnelle
//! + signature HMAC-SHA256 optionnelle (`X-Signature`).

use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format};
use crate::connectors::{Error, Result};
use hmac::{Hmac, Mac};
use sha2::Sha256;

pub async fn push(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: Format,
) -> Result<Option<String>> {
    let (url, method, headers) = match config {
        ConnectorConfig::Webhook { url, method, headers } => (url.clone(), method.clone(), headers.clone()),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "webhook backend called with non-webhook config".to_string(),
        }),
    };

    // SSRF — refuse les URLs vers réseaux internes (169.254.169.254 metadata
    // AWS, localhost, RFC1918, etc.). Le sweeper tourne avec la BYOK master
    // key et pourrait exfiltrer des secrets si on lui demande de POST vers
    // l'IMDS d'un cloud provider. Cette validation est défensive — la création
    // du connector la fait aussi côté store::validate_connector_url.
    crate::security::validate_url_not_internal(&url)
        .await
        .map_err(|e| Error::Backend {
            kind: config.kind(),
            message: format!("URL refused (SSRF protection): {e}"),
        })?;

    let (auth, hmac_secret) = match creds {
        Some(ConnectorCredentials::Webhook { authorization, hmac_secret }) => {
            (authorization.clone(), hmac_secret.clone())
        }
        Some(_) => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "credentials kind mismatch".to_string(),
        }),
        None => (None, None),
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?;

    let m = method.to_ascii_uppercase();
    let mut req = match m.as_str() {
        "POST" => client.post(&url),
        "PUT" => client.put(&url),
        "PATCH" => client.patch(&url),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: format!("méthode HTTP non supportée: {m}"),
        }),
    };

    req = req
        .header(reqwest::header::CONTENT_TYPE, format.content_type())
        .header("X-Filename", format!("{}.{}", filename, format.extension()));

    for (k, v) in &headers {
        req = req.header(k, v);
    }

    if let Some(a) = auth {
        req = req.header(reqwest::header::AUTHORIZATION, a);
    }

    if let Some(secret) = hmac_secret.as_deref() {
        let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes())
            .map_err(|e| Error::Backend {
                kind: config.kind(),
                message: format!("HMAC init: {e}"),
            })?;
        mac.update(bytes);
        let sig = hex::encode(mac.finalize().into_bytes());
        req = req.header("X-Signature", format!("sha256={sig}"));
    }

    let resp = req.body(bytes.to_vec()).send().await?;
    let status = resp.status();

    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: config.kind(),
            message: format!("HTTP {status}: {}", body.chars().take(400).collect::<String>()),
        });
    }

    Ok(Some(url))
}
