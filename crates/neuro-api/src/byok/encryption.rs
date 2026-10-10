//! Chiffrement AES-256-GCM pour les clés BYOK.
//!
//! Master key 32 bytes (hex 64 chars) chargée depuis `BYOK_ENCRYPTION_KEY`
//! au boot. Chaque clé user est chiffrée avec un nonce 12 bytes random.

use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    AeadCore, Aes256Gcm, Key, Nonce,
};
use secrecy::SecretString;
use zeroize::Zeroizing;

/// Master encryption key — 32 bytes (AES-256). Loaded once at boot, kept in
/// memory for the process lifetime. Zeroed on drop.
#[derive(Clone)]
pub struct EncryptionKey {
    key: Zeroizing<[u8; 32]>,
}

impl EncryptionKey {
    /// Charge la master key depuis l'env var `BYOK_ENCRYPTION_KEY` (hex 64 chars).
    /// Retourne `None` si absente — la feature BYOK est alors désactivée.
    /// Retourne `Err` si présente mais mal formée (log critique pour ops).
    pub fn from_env() -> Result<Option<Self>, String> {
        let hex = match std::env::var("BYOK_ENCRYPTION_KEY") {
            Ok(v) if !v.trim().is_empty() => v,
            _ => return Ok(None),
        };
        let raw = hex::decode(hex.trim())
            .map_err(|e| format!("BYOK_ENCRYPTION_KEY: hex decode error: {}", e))?;
        if raw.len() != 32 {
            return Err(format!(
                "BYOK_ENCRYPTION_KEY: doit faire exactement 32 bytes (64 hex chars), trouvé {} bytes",
                raw.len()
            ));
        }
        let mut key = [0u8; 32];
        key.copy_from_slice(&raw);
        Ok(Some(Self {
            key: Zeroizing::new(key),
        }))
    }

    /// Chiffre une clé API user. Retourne `(ciphertext, nonce)` à persister.
    pub fn encrypt(&self, plaintext: &str) -> Result<(Vec<u8>, [u8; 12]), String> {
        let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&self.key[..]));
        let nonce_bytes = Aes256Gcm::generate_nonce(&mut OsRng);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = cipher
            .encrypt(nonce, plaintext.as_bytes())
            .map_err(|e| format!("AES-GCM encrypt: {}", e))?;
        let mut nonce_arr = [0u8; 12];
        nonce_arr.copy_from_slice(&nonce_bytes);
        Ok((ciphertext, nonce_arr))
    }

    /// Déchiffre une clé API user. Retourne `SecretString` (zeroed on drop).
    pub fn decrypt(&self, ciphertext: &[u8], nonce: &[u8]) -> Result<SecretString, String> {
        if nonce.len() != 12 {
            return Err(format!("nonce length invalid: {} (expected 12)", nonce.len()));
        }
        let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&self.key[..]));
        let nonce = Nonce::from_slice(nonce);
        let plain_bytes = cipher
            .decrypt(nonce, ciphertext)
            .map_err(|e| format!("AES-GCM decrypt: {}", e))?;
        let plain_str = String::from_utf8(plain_bytes)
            .map_err(|e| format!("decrypted bytes not valid UTF-8: {}", e))?;
        Ok(SecretString::new(plain_str))
    }
}

// Manuel : éviter d'imprimer la clé dans les logs.
impl std::fmt::Debug for EncryptionKey {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("EncryptionKey")
            .field("key", &"<redacted 32 bytes>")
            .finish()
    }
}

#[cfg(test)]
impl EncryptionKey {
    /// Constructeur réservé aux tests. Permet d'instancier une `EncryptionKey`
    /// déterministe pour les tests unitaires d'autres modules.
    pub fn for_testing(seed: u8) -> Self {
        Self {
            key: Zeroizing::new([seed; 32]),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use secrecy::ExposeSecret;

    #[test]
    fn roundtrip() {
        let key = EncryptionKey {
            key: Zeroizing::new([42u8; 32]),
        };
        let plaintext = "sk-test-1234567890";
        let (ct, nonce) = key.encrypt(plaintext).unwrap();
        let decrypted = key.decrypt(&ct, &nonce).unwrap();
        assert_eq!(decrypted.expose_secret(), plaintext);
    }

    #[test]
    fn invalid_nonce_length() {
        let key = EncryptionKey {
            key: Zeroizing::new([1u8; 32]),
        };
        let (ct, _nonce) = key.encrypt("hello").unwrap();
        assert!(key.decrypt(&ct, &[0u8; 8]).is_err());
    }

    #[test]
    fn tampered_ciphertext_fails() {
        let key = EncryptionKey {
            key: Zeroizing::new([7u8; 32]),
        };
        let (mut ct, nonce) = key.encrypt("secret").unwrap();
        ct[0] ^= 0xFF;
        assert!(key.decrypt(&ct, &nonce).is_err());
    }
}
