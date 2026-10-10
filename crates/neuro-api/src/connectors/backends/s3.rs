//! Backend S3 — AWS Signature V4 manuel via reqwest.
//!
//! Compatible AWS S3 prod (endpoint dérivé de `region`) ET S3-compatible
//! (MinIO, Cloudflare R2, Wasabi) via `endpoint` custom.
//!
//! Docs SigV4 : <https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html>

use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format};
use crate::connectors::{Error, Result};
use chrono::Utc;
use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};

type HmacSha256 = Hmac<Sha256>;

pub async fn push(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: Format,
) -> Result<Option<String>> {
    let (region, bucket, prefix, endpoint) = match config {
        ConnectorConfig::S3 { region, bucket, prefix, endpoint } => (
            region.clone(), bucket.clone(), prefix.clone(), endpoint.clone(),
        ),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "s3 backend called with non-s3 config".to_string(),
        }),
    };

    // SSRF — si endpoint custom (MinIO/R2/Wasabi), valide qu'il ne pointe pas
    // vers le réseau interne. Sans cette check, un user peut pointer vers
    // localhost ou IMDS pour exfiltrer.
    if let Some(ep) = endpoint.as_deref() {
        crate::security::validate_url_not_internal(ep)
            .await
            .map_err(|e| Error::Backend {
                kind: config.kind(),
                message: format!("S3 endpoint refused (SSRF protection): {e}"),
            })?;
    }

    let (access_key, secret_key, session_token) = match creds {
        Some(ConnectorCredentials::S3 { access_key_id, secret_access_key, session_token }) => {
            (access_key_id.clone(), secret_access_key.clone(), session_token.clone())
        }
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "missing/invalid S3 credentials".to_string(),
        }),
    };

    let object_key = match prefix.as_deref() {
        Some(p) if !p.is_empty() => format!(
            "{}/{}.{}",
            p.trim_end_matches('/'),
            filename,
            format.extension(),
        ),
        _ => format!("{}.{}", filename, format.extension()),
    };

    // Endpoint final + host.
    let (base_url, host) = match endpoint.as_deref() {
        Some(ep) => {
            let trimmed = ep.trim_end_matches('/');
            // S3 path-style : <endpoint>/<bucket>/<key>
            let url = format!("{}/{}/{}", trimmed, bucket, object_key);
            let host = trimmed
                .strip_prefix("https://")
                .or_else(|| trimmed.strip_prefix("http://"))
                .unwrap_or(trimmed)
                .to_string();
            (url, host)
        }
        None => {
            // AWS virtual-hosted style : https://<bucket>.s3.<region>.amazonaws.com/<key>
            let host = format!("{}.s3.{}.amazonaws.com", bucket, region);
            let url = format!("https://{}/{}", host, object_key);
            (url, host)
        }
    };

    // SigV4.
    let now = Utc::now();
    let amz_date = now.format("%Y%m%dT%H%M%SZ").to_string();
    let datestamp = now.format("%Y%m%d").to_string();
    let payload_hash = sha256_hex(bytes);

    let mut canonical_headers = format!(
        "host:{}\nx-amz-content-sha256:{}\nx-amz-date:{}\n",
        host, payload_hash, amz_date,
    );
    let mut signed_headers = String::from("host;x-amz-content-sha256;x-amz-date");
    if let Some(token) = session_token.as_deref() {
        canonical_headers.push_str(&format!("x-amz-security-token:{}\n", token));
        signed_headers.push_str(";x-amz-security-token");
    }

    // canonical URI : path-encoded, leading slash
    let canonical_uri = match endpoint.as_deref() {
        Some(_) => format!("/{}/{}", bucket, percent_encode_path(&object_key)),
        None => format!("/{}", percent_encode_path(&object_key)),
    };

    let canonical_request = format!(
        "PUT\n{}\n\n{}\n{}\n{}",
        canonical_uri, canonical_headers, signed_headers, payload_hash,
    );

    let credential_scope = format!("{}/{}/s3/aws4_request", datestamp, region);
    let string_to_sign = format!(
        "AWS4-HMAC-SHA256\n{}\n{}\n{}",
        amz_date, credential_scope, sha256_hex(canonical_request.as_bytes()),
    );

    let signing_key = derive_signing_key(&secret_key, &datestamp, &region, "s3");
    let signature = hex::encode(
        hmac_sha256(&signing_key, string_to_sign.as_bytes())
    );

    let authorization = format!(
        "AWS4-HMAC-SHA256 Credential={}/{}, SignedHeaders={}, Signature={}",
        access_key, credential_scope, signed_headers, signature,
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()?;

    let mut req = client
        .put(&base_url)
        .header("Host", host)
        .header("x-amz-content-sha256", payload_hash)
        .header("x-amz-date", amz_date)
        .header(reqwest::header::AUTHORIZATION, authorization)
        .header(reqwest::header::CONTENT_TYPE, format.content_type())
        .header(reqwest::header::CONTENT_LENGTH, bytes.len());

    if let Some(token) = session_token {
        req = req.header("x-amz-security-token", token);
    }

    let resp = req.body(bytes.to_vec()).send().await?;
    let status = resp.status();

    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: config.kind(),
            message: format!("S3 HTTP {status}: {}", body.chars().take(400).collect::<String>()),
        });
    }

    Ok(Some(format!("s3://{}/{}", bucket, object_key)))
}

fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC accepts any key");
    mac.update(data);
    mac.finalize().into_bytes().to_vec()
}

fn derive_signing_key(secret: &str, date: &str, region: &str, service: &str) -> Vec<u8> {
    let k_secret = format!("AWS4{}", secret);
    let k_date = hmac_sha256(k_secret.as_bytes(), date.as_bytes());
    let k_region = hmac_sha256(&k_date, region.as_bytes());
    let k_service = hmac_sha256(&k_region, service.as_bytes());
    hmac_sha256(&k_service, b"aws4_request")
}

/// Encodage path-style pour S3 SigV4 (cf. RFC 3986 unreserved set + `/`).
fn percent_encode_path(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9'
            | b'-' | b'_' | b'.' | b'~' | b'/' => out.push(byte as char),
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}
