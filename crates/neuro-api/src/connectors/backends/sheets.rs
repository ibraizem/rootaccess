//! Backend Google Sheets v4.
//!
//! - Décode les bytes CSV/JSONL/JSON en `Vec<Vec<String>>` (rows×cols).
//! - Auth via OAuth2 JWT (même flow que GCS).
//! - Mode `append` : `spreadsheets.values.append`.
//! - Mode `replace` : `spreadsheets.values.clear` puis `update`.

use crate::connectors::config::{ConnectorConfig, ConnectorCredentials, Format, SheetsMode};
use crate::connectors::{Error, Result};
use serde::Deserialize;
use serde_json::{json, Value as JsonValue};

const SHEETS_SCOPE: &str = "https://www.googleapis.com/auth/spreadsheets";

pub async fn push(
    config: &ConnectorConfig,
    creds: Option<&ConnectorCredentials>,
    filename: &str,
    bytes: &[u8],
    format: Format,
) -> Result<Option<String>> {
    let (spreadsheet_id, sheet_name, mode) = match config {
        ConnectorConfig::Sheets { spreadsheet_id, sheet_name, mode } => (
            spreadsheet_id.clone(),
            sheet_name.clone().filter(|s| !s.is_empty()).unwrap_or_else(|| filename.to_string()),
            *mode,
        ),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "sheets backend called with non-sheets config".to_string(),
        }),
    };

    let sa_json = match creds {
        Some(ConnectorCredentials::Sheets { service_account_json }) => service_account_json.clone(),
        _ => return Err(Error::InvalidConfig {
            kind: config.kind(),
            reason: "missing/invalid Sheets credentials".to_string(),
        }),
    };

    let sa: ServiceAccount = serde_json::from_str(&sa_json)
        .map_err(|e| Error::InvalidConfig {
            kind: config.kind(),
            reason: format!("service_account_json invalid: {e}"),
        })?;

    let access_token = fetch_access_token(&sa).await?;
    let rows = decode_to_rows(bytes, format)?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()?;

    // S'assurer que la feuille existe (idempotent).
    ensure_sheet_exists(&client, &access_token, &spreadsheet_id, &sheet_name).await?;

    let range = format!("{}!A1", sheet_name);

    match mode {
        SheetsMode::Replace => {
            // 1) Clear
            let clear_url = format!(
                "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}:clear",
                urlencoding::encode(&spreadsheet_id),
                urlencoding::encode(&sheet_name),
            );
            let r = client
                .post(&clear_url)
                .header(reqwest::header::AUTHORIZATION, format!("Bearer {access_token}"))
                .send().await?;
            if !r.status().is_success() {
                let body = r.text().await.unwrap_or_default();
                return Err(Error::Backend {
                    kind: config.kind(),
                    message: format!("Sheets clear: {body}"),
                });
            }
            // 2) Update
            update_values(&client, &access_token, &spreadsheet_id, &range, rows).await?;
        }
        SheetsMode::Append => {
            append_values(&client, &access_token, &spreadsheet_id, &range, rows).await?;
        }
    }

    Ok(Some(format!(
        "https://docs.google.com/spreadsheets/d/{}/edit#gid=0&sheet={}",
        spreadsheet_id, sheet_name,
    )))
}

#[derive(Deserialize)]
struct ServiceAccount {
    client_email: String,
    private_key: String,
    #[serde(default)]
    token_uri: Option<String>,
}

async fn fetch_access_token(sa: &ServiceAccount) -> Result<String> {
    let token_url = sa.token_uri.clone()
        .unwrap_or_else(|| "https://oauth2.googleapis.com/token".to_string());
    let now = chrono::Utc::now().timestamp();
    let header = serde_json::json!({"alg":"RS256","typ":"JWT"});
    let claims = serde_json::json!({
        "iss": sa.client_email,
        "scope": SHEETS_SCOPE,
        "aud": token_url,
        "iat": now,
        "exp": now + 3600,
    });

    use base64::engine::{general_purpose::URL_SAFE_NO_PAD, Engine};
    let header_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&header)
        .map_err(|e| Error::Format(format!("jwt header: {e}")))?);
    let claims_b64 = URL_SAFE_NO_PAD.encode(serde_json::to_vec(&claims)
        .map_err(|e| Error::Format(format!("jwt claims: {e}")))?);
    let signing_input = format!("{header_b64}.{claims_b64}");

    use jsonwebtoken::{crypto, Algorithm, EncodingKey};
    let key = EncodingKey::from_rsa_pem(sa.private_key.as_bytes())
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("private_key PEM: {e}"),
        })?;
    let sig_b64url = crypto::sign(signing_input.as_bytes(), &key, Algorithm::RS256)
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("RS256 sign: {e}"),
        })?;

    let assertion = format!("{signing_input}.{sig_b64url}");

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()?;

    let resp = client
        .post(&token_url)
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer"),
            ("assertion", &assertion),
        ])
        .send().await?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("Sheets token: {body}"),
        });
    }

    let v: JsonValue = resp.json().await
        .map_err(|e| Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("token decode: {e}"),
        })?;

    v.get("access_token")
        .and_then(|t| t.as_str())
        .map(String::from)
        .ok_or(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: "no access_token in Sheets oauth response".to_string(),
        })
}

async fn ensure_sheet_exists(
    client: &reqwest::Client,
    token: &str,
    spreadsheet_id: &str,
    sheet_name: &str,
) -> Result<()> {
    // Get spreadsheet metadata pour vérifier si la feuille existe.
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}?fields=sheets.properties.title",
        urlencoding::encode(spreadsheet_id),
    );
    let resp = client
        .get(&url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
        .send().await?;
    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("get spreadsheet: {body}"),
        });
    }
    let v: JsonValue = resp.json().await.unwrap_or(JsonValue::Null);
    let exists = v.get("sheets")
        .and_then(|s| s.as_array())
        .map(|arr| arr.iter().any(|s| s.get("properties").and_then(|p| p.get("title")).and_then(|t| t.as_str()) == Some(sheet_name)))
        .unwrap_or(false);

    if exists {
        return Ok(());
    }

    // batchUpdate addSheet.
    let batch_url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}:batchUpdate",
        urlencoding::encode(spreadsheet_id),
    );
    let body = json!({
        "requests": [
            {"addSheet": {"properties": {"title": sheet_name}}}
        ]
    });
    let resp = client
        .post(&batch_url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
        .json(&body)
        .send().await?;
    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("addSheet: {txt}"),
        });
    }
    Ok(())
}

async fn append_values(
    client: &reqwest::Client,
    token: &str,
    spreadsheet_id: &str,
    range: &str,
    rows: Vec<Vec<String>>,
) -> Result<()> {
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
        urlencoding::encode(spreadsheet_id),
        urlencoding::encode(range),
    );
    let body = json!({"values": rows});
    let resp = client
        .post(&url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
        .json(&body)
        .send().await?;
    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("append: {txt}"),
        });
    }
    Ok(())
}

async fn update_values(
    client: &reqwest::Client,
    token: &str,
    spreadsheet_id: &str,
    range: &str,
    rows: Vec<Vec<String>>,
) -> Result<()> {
    let url = format!(
        "https://sheets.googleapis.com/v4/spreadsheets/{}/values/{}?valueInputOption=RAW",
        urlencoding::encode(spreadsheet_id),
        urlencoding::encode(range),
    );
    let body = json!({"values": rows});
    let resp = client
        .put(&url)
        .header(reqwest::header::AUTHORIZATION, format!("Bearer {token}"))
        .json(&body)
        .send().await?;
    if !resp.status().is_success() {
        let txt = resp.text().await.unwrap_or_default();
        return Err(Error::Backend {
            kind: crate::connectors::config::Kind::Sheets,
            message: format!("update: {txt}"),
        });
    }
    Ok(())
}

/// Décode les bytes encodés selon `format` en rows × cols (strings).
fn decode_to_rows(bytes: &[u8], format: Format) -> Result<Vec<Vec<String>>> {
    let s = std::str::from_utf8(bytes)
        .map_err(|e| Error::Format(format!("utf8 decode: {e}")))?;

    match format {
        Format::Jsonl => {
            let mut rows: Vec<Vec<String>> = Vec::new();
            let mut keys: Vec<String> = Vec::new();
            for (i, line) in s.lines().enumerate() {
                if line.trim().is_empty() { continue; }
                let v: JsonValue = serde_json::from_str(line)
                    .map_err(|e| Error::Format(format!("jsonl line {i}: {e}")))?;
                let obj = match v {
                    JsonValue::Object(m) => m,
                    _ => continue,
                };
                // Init keys au premier record.
                if i == 0 || keys.is_empty() {
                    keys = obj.keys().cloned().collect();
                    rows.push(keys.clone());
                }
                let row: Vec<String> = keys.iter()
                    .map(|k| match obj.get(k) {
                        None | Some(JsonValue::Null) => String::new(),
                        Some(JsonValue::String(v)) => v.clone(),
                        Some(other) => other.to_string(),
                    })
                    .collect();
                rows.push(row);
            }
            Ok(rows)
        }
        Format::Json => {
            let v: JsonValue = serde_json::from_str(s)
                .map_err(|e| Error::Format(format!("json decode: {e}")))?;
            let arr = match v {
                JsonValue::Array(a) => a,
                _ => return Err(Error::Format("expected JSON array for Sheets".to_string())),
            };
            // Conversion array→rows via jsonl-style.
            let lines: Vec<String> = arr.iter().map(|e| e.to_string()).collect();
            decode_to_rows(lines.join("\n").as_bytes(), Format::Jsonl)
        }
        Format::Csv => {
            let mut rows: Vec<Vec<String>> = Vec::new();
            for line in s.lines() {
                rows.push(parse_csv_line(line));
            }
            Ok(rows)
        }
        Format::Parquet => Err(Error::Format(
            "Parquet input not decodable for Sheets — use jsonl".to_string(),
        )),
    }
}

/// Mini-parser CSV RFC 4180 (suffisant pour notre encodage interne).
fn parse_csv_line(line: &str) -> Vec<String> {
    let mut fields = Vec::new();
    let mut cur = String::new();
    let mut in_quotes = false;
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    cur.push('"');
                    chars.next();
                } else {
                    in_quotes = false;
                }
            } else {
                cur.push(c);
            }
        } else if c == ',' {
            fields.push(std::mem::take(&mut cur));
        } else if c == '"' && cur.is_empty() {
            in_quotes = true;
        } else {
            cur.push(c);
        }
    }
    fields.push(cur);
    fields
}
