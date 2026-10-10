//! Backend Google Cloud Storage — REST upload "media" via OAuth2 JWT signé
//! avec la clé privée d'un service account.
//!
//! Docs : <https://cloud.google.com/storage/docs/uploading-objects>

use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format};
use crate::connectors::{Error, Result};
use serde::Deserialize;
use serde_json::Value as JsonValue;

const GCS_SCOPE: &str = "https://www.googleapis.com/auth/devstorage.read_write";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";

pub async fn push(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: Format,
) -> Result<Option<String>> {
    let (bucket, prefix) = match config {
        ConnectorConfig::Gcs { bucket, prefix } => (bucket.clone(), prefix.clone()),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "gcs backend called with non-gcs config".to_string(),
        }),
    };

    let sa_json = match creds {
        Some(ConnectorCredentials::Gcs { service_account_json }) => service_account_json.clone(),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "missing/invalid GCS credentials".to_string(),
        }),
    };

    let sa: ServiceAccount = serde_json::from_str(&sa_json)
        .map_err(|e| Error::InvalidConfig {
            kind: config.kind(),
            reason: format!("service_account_json invalid: {e}"),
        })?;

    let object_name = match prefix.as_deref() {
        Some(p) if !p.is_empty() => format!(
            "{}/{}.{}",
            p.trim_end_matches('/'),
            filename,
            format.extension(),
        ),
        _ => format!("{}.{}", filename, format.extension()),
    };

    let access_token = fetch_access_token(&sa).await?;
    let upload_url = format!(
        "https://storage.googleapis.com/upload/storage/v1/b/{}/o?uploadType=media&name={}",
        urlencoding::encode(&bucket),
        urlencoding::encode(&object_name),
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()?;

    let resp = client
        .post(&upload_url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {access_token}"))
        .header(reqwest::header::CONTENT_TYPE, format.content_type())
        .body(bytes.to_vec())
        .send()
        .await?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: config.kind(),
            message: format!("GCS HTTP {status}: {}", body.chars().take(400).collect::<String>()),
        });
    }

    Ok(Some(format!("gs://{}/{}", bucket, object_name)))
}

#[derive(Deserialize)]
struct ServiceAccount {
    client_email: String,
    private_key: String,
    #[serde(default)]
    token_uri: Option<String>,
}

async fn fetch_access_token(sa: &ServiceAccount) -> Result<String> {
    let token_url = sa.token_uri.clone().unwrap_or_else(|| TOKEN_URL.to_string());
    let now = chrono::Utc::now().timestamp();
    let iat = now;
    let exp = now + 3600;

    let header = serde_json::json!({"alg":"RS256","typ":"JWT"});
    let claims = serde_json::json!({
        "iss": sa.client_email,
        "scope": GCS_SCOPE,
        "aud": token_url,
        "iat": iat,
        "exp": exp,
    });

    let header_b64 = b64url(&serde_json::to_vec(&header).map_err(|e| Error::Format(format!("jwt header: {e}")))?);
    let claims_b64 = b64url(&serde_json::to_vec(&claims).map_err(|e| Error::Format(format!("jwt claims: {e}")))?);
    let signing_input = format!("{header_b64}.{claims_b64}");

    let signature = rs256_sign(&signing_input, &sa.private_key)?;
    let assertion = format!("{signing_input}.{}", b64url(&signature));

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?;

    let resp = client
        .post(&token_url)
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
            ("assertion", &assertion),
        ])
        .send()
        .await?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: format!("GCS token HTTP {status}: {body}"),
        });
    }

    let token_resp: JsonValue = resp.json().await
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: format!("GCS token decode: {e}"),
        })?;

    token_resp.get("access_token")
        .and_then(|v| v.as_str())
        .map(String::from)
        .ok_or(Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: "no access_token in response".to_string(),
        })
}

fn b64url(bytes: &[u8]) -> String {
    use base64::engine::{general_purpose::URL_SAFE_NO_PAD, Engine};
    URL_SAFE_NO_PAD.encode(bytes)
}

/// Signe `input` avec la clé RSA privée PEM via la crate `jsonwebtoken` (déjà
/// dans le workspace). On utilise `jsonwebtoken::crypto::sign` qui prend
/// l'input brut (sans la passe encode).
fn rs256_sign(input: &str, private_key_pem: &str) -> Result<Vec<u8>> {
    use jsonwebtoken::{crypto, Algorithm, EncodingKey};

    let key = EncodingKey::from_rsa_pem(private_key_pem.as_bytes())
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: format!("private_key PEM parse: {e}"),
        })?;

    // crypto::sign retourne déjà du base64-url. On le decode pour avoir les
    // bytes bruts qu'on re-encode après.
    let sig_b64url = crypto::sign(input.as_bytes(), &key, Algorithm::RS256)
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: format!("RS256 sign: {e}"),
        })?;

    use base64::engine::{general_purpose::URL_SAFE_NO_PAD, Engine};
    URL_SAFE_NO_PAD.decode(sig_b64url.as_bytes())
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Gcs,
            message: format!("RS256 sig decode: {e}"),
        })
}
