//! Sérialisation chiffrée des `ConnectorCredentials` via la BYOK master key.
//!
//! Format stocké en `org_connectors.credentials_cipher` :
//!   base64(nonce_12bytes || ciphertext_with_tag)
//!
//! On réutilise `byok::EncryptionKey` pour le chiffrement AES-256-GCM —
//! même master key, mais usages disjoints (BYOK keys API user vs. connector
//! credentials d'export). Pas de KDF supplémentaire car les inputs sont
//! déjà entropique côté creds (clés API tierces) et le scope est interne.

use crate::byok::EncryptionKey;
use crate::connectors::config::ConnectorCredentials;
use crate::connectors::{Error, Result};
use base64::engine::{general_purpose::STANDARD, Engine};

/// Sérialise les creds en JSON, chiffre, retourne le blob base64.
pub fn encrypt_credentials(
    key: &EncryptionKey,
    creds: &ConnectorCredentials,
) -> Result<String> {
    let json = serde_json::to_string(creds)
        .map_err(|e| Error::Format(format!("creds JSON encode: {e}")))?;
    let (ciphertext, nonce) = key
        .encrypt(&json)
        .map_err(|e| Error::DecryptionFailed(format!("encrypt: {e}")))?;
    let mut blob = Vec::with_capacity(12 + ciphertext.len());
    blob.extend_from_slice(&nonce);
    blob.extend_from_slice(&ciphertext);
    Ok(STANDARD.encode(blob))
}

/// Décode le blob base64, extrait nonce + ciphertext, déchiffre, désérialise.
pub fn decrypt_credentials(
    key: &EncryptionKey,
    cipher_b64: &str,
) -> Result<ConnectorCredentials> {
    let blob = STANDARD
        .decode(cipher_b64)
        .map_err(|e| Error::DecryptionFailed(format!("base64 decode: {e}")))?;
    if blob.len() < 12 {
        return Err(Error::DecryptionFailed(format!(
            "blob too short: {} bytes (need >= 12 for nonce)",
            blob.len()
        )));
    }
    let (nonce, ciphertext) = blob.split_at(12);
    let secret = key
        .decrypt(ciphertext, nonce)
        .map_err(|e| Error::DecryptionFailed(format!("AES-GCM decrypt: {e}")))?;
    let plaintext = secrecy::ExposeSecret::expose_secret(&secret);
    let creds: ConnectorCredentials = serde_json::from_str(plaintext)
        .map_err(|e| Error::DecryptionFailed(format!("creds JSON decode: {e}")))?;
    Ok(creds)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::connectors::config::ConnectorCredentials;

    #[test]
    fn roundtrip_webhook_creds() {
        let key = EncryptionKey::for_testing(42);
        let creds = ConnectorCredentials::Webhook {
            authorization: Some("Bearer abc123".to_string()),
            hmac_secret: Some("supersecret".to_string()),
        };
        let blob = encrypt_credentials(&key, &creds).unwrap();
        let decoded = decrypt_credentials(&key, &blob).unwrap();
        match decoded {
            ConnectorCredentials::Webhook { authorization, hmac_secret } => {
                assert_eq!(authorization.as_deref(), Some("Bearer abc123"));
                assert_eq!(hmac_secret.as_deref(), Some("supersecret"));
            }
            _ => panic!("wrong variant"),
        }
    }

    #[test]
    fn roundtrip_s3_creds() {
        let key = EncryptionKey::for_testing(7);
        let creds = ConnectorCredentials::S3 {
            access_key_id: "AKIA...".to_string(),
            secret_access_key: "xxx".to_string(),
            session_token: None,
        };
        let blob = encrypt_credentials(&key, &creds).unwrap();
        let decoded = decrypt_credentials(&key, &blob).unwrap();
        match decoded {
            ConnectorCredentials::S3 { access_key_id, secret_access_key, session_token } => {
                assert_eq!(access_key_id, "AKIA...");
                assert_eq!(secret_access_key, "xxx");
                assert!(session_token.is_none());
            }
            _ => panic!("wrong variant"),
        }
    }
}
