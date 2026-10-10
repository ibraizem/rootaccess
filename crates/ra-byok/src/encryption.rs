//! # Chiffrement Sécurisé BYOK
//! 
//! Gestion du chiffrement/déchiffrement des clés API avec AES-GCM et rotation

use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use ring::rand::{SecureRandom, SystemRandom};
use secrecy::{ExposeSecret, SecretString, SecretVec};
use tracing::{info, warn, error};
use crate::error::{ByokError, ByokResult};

/// Gestionnaire de chiffrement pour les clés BYOK
pub struct KeyManager {
    /// Clé de chiffrement maître
    master_key: LessSafeKey,
    /// Générateur aléatoire sécurisé
    rng: SystemRandom,
}

/// Clé chiffrée avec metadata
#[derive(Debug, Clone)]
pub struct EncryptedKey {
    /// Données chiffrées (base64)
    pub ciphertext: String,
    /// Nonce utilisé pour le chiffrement
    pub nonce: String,
    /// Timestamp du chiffrement
    pub created_at: chrono::DateTime<chrono::Utc>,
    /// Algorithme utilisé
    pub algorithm: String,
    /// Version du format
    pub version: u32,
}

impl KeyManager {
    /// Crée un nouveau gestionnaire avec clé maître
    pub fn new(master_key: &[u8]) -> ByokResult<Self> {
        if master_key.len() != 32 {
            return Err(ByokError::encryption(
                "La clé maître doit faire exactement 32 octets (256 bits)"
            ));
        }

        let unbound_key = UnboundKey::new(&AES_256_GCM, master_key)
            .map_err(|e| ByokError::encryption(format!("Erreur création clé: {}", e)))?;
        
        let master_key = LessSafeKey::new(unbound_key);

        info!("🔐 KeyManager initialisé avec chiffrement AES-256-GCM");

        Ok(Self {
            master_key,
            rng: SystemRandom::new(),
        })
    }

    /// Chiffre une clé API
    pub fn encrypt_key(&self, api_key: &SecretString) -> ByokResult<EncryptedKey> {
        let plaintext = api_key.expose_secret().as_bytes();

        // Générer un nonce unique
        let mut nonce_bytes = [0u8; 12];
        self.rng.fill(&mut nonce_bytes)
            .map_err(|e| ByokError::encryption(format!("Erreur génération nonce: {}", e)))?;

        let nonce = Nonce::assume_unique_for_key(nonce_bytes);

        // Chiffrer avec AES-GCM
        let mut ciphertext = vec![0u8; plaintext.len() + AES_256_GCM.tag_len()];
        
        self.master_key.seal_in_place_separate_tag(
            nonce,
            Aad::empty(),
            plaintext,
            &mut ciphertext[..plaintext.len()],
        )
            .map_err(|e| ByokError::encryption(format!("Erreur chiffrement: {}", e)))?;

        // Ajouter le tag
        let tag = self.master_key.seal_in_place_tag(
            nonce,
            Aad::empty(),
            &mut ciphertext[..plaintext.len()],
        ).map_err(|e| ByokError::encryption(format!("Erreur tag: {}", e)))?;

        ciphertext.extend_from_slice(tag.as_ref());

        let encrypted_key = EncryptedKey {
            ciphertext: base64::encode(&ciphertext),
            nonce: base64::encode(&nonce_bytes),
            created_at: chrono::Utc::now(),
            algorithm: "AES-256-GCM".to_string(),
            version: 1,
        };

        info!("🔑 Clé API chiffrée avec succès");
        Ok(encrypted_key)
    }

    /// Déchiffre une clé API
    pub fn decrypt_key(&self, encrypted_key: &EncryptedKey) -> ByokResult<SecretString> {
        // Décoder les données base64
        let ciphertext = base64::decode(&encrypted_key.ciphertext)
            .map_err(|e| ByokError::decryption(format!("Erreur décodage ciphertext: {}", e)))?;

        let nonce_bytes = base64::decode(&encrypted_key.nonce)
            .map_err(|e| ByokError::decryption(format!("Erreur décodage nonce: {}", e)))?;

        if nonce_bytes.len() != 12 {
            return Err(ByokError::decryption("Taille nonce invalide".to_string()));
        }

        let nonce = Nonce::assume_unique_for_key(
            nonce_bytes.try_into()
                .map_err(|_| ByokError::decryption("Conversion nonce échouée".to_string()))?
        );

        if ciphertext.len() < AES_256_GCM.tag_len() {
            return Err(ByokError::decryption("Ciphertext trop court".to_string()));
        }

        let tag_len = AES_256_GCM.tag_len();
        let (ciphertext_data, tag) = ciphertext.split_at(ciphertext.len() - tag_len);

        // Combiner ciphertext et tag pour déchiffrement
        let mut encrypted_data = ciphertext_data.to_vec();
        encrypted_data.extend_from_slice(tag);

        // Déchiffrer
        let mut plaintext = encrypted_data;
        
        self.master_key.open_in_place(
            nonce,
            Aad::empty(),
            &mut plaintext,
        )
            .map_err(|e| ByokError::decryption(format!("Erreur déchiffrement: {}", e)))?;

        // Retirer le tag du plaintext
        let plaintext_len = plaintext.len() - tag_len;
        let plaintext_bytes = &plaintext[..plaintext_len];

        // Convertir en chaîne
        let plaintext_string = String::from_utf8(plaintext_bytes.to_vec())
            .map_err(|e| ByokError::decryption(format!("Erreur conversion UTF-8: {}", e)))?;

        Ok(SecretString::new(plaintext_string))
    }

    /// Génère une nouvelle clé maître aléatoire
    pub fn generate_master_key() -> ByokResult<SecretVec<u8>> {
        let mut key_bytes = vec![0u8; 32];
        
        SystemRandom::new().fill(&mut key_bytes)
            .map_err(|e| ByokError::encryption(format!("Erreur génération clé: {}", e)))?;

        Ok(SecretVec::new(key_bytes))
    }

    /// Dérive une clé depuis un mot de passe avec Argon2
    pub fn derive_key_from_password(
        password: &str,
        salt: &[u8],
    ) -> ByokResult<SecretVec<u8>> {
        use argon2::{Argon2, PasswordHasher, PasswordVerifier, password_hash::{SaltString, PasswordHash}};

        let salt_string = SaltString::encode_b64(salt)
            .map_err(|e| ByokError::encryption(format!("Erreur encodage sel: {}", e)))?;

        let argon2 = Argon2::default();
        
        let password_hash = argon2.hash_password(password.as_bytes(), &salt_string)
            .map_err(|e| ByokError::encryption(format!("Erreur hashage: {}", e)))?;

        let hash = password_hash.hash.unwrap();
        let key_bytes = hash.as_bytes().to_vec();

        Ok(SecretVec::new(key_bytes))
    }

    /// Vérifie l'intégrité d'une clé chiffrée
    pub fn verify_integrity(&self, encrypted_key: &EncryptedKey) -> ByokResult<bool> {
        // Tenter de déchiffrer pour vérifier l'intégrité
        match self.decrypt_key(encrypted_key) {
            Ok(_) => Ok(true),
            Err(ByokError::DecryptionError(_)) => Ok(false),
            Err(e) => Err(e),
        }
    }

    /// Recycle une clé chiffrée avec nouveau nonce
    pub fn recycle_key(&self, api_key: &SecretString) -> ByokResult<EncryptedKey> {
        info!("🔄 Recyclage clé API avec nouveau nonce");
        self.encrypt_key(api_key)
    }

    /// Statistiques du gestionnaire de clés
    pub fn stats(&self) -> KeyManagerStats {
        KeyManagerStats {
            algorithm: "AES-256-GCM".to_string(),
            key_size: 256,
            nonce_size: 12,
            tag_size: AES_256_GCM.tag_len(),
        }
    }
}

/// Statistiques du KeyManager
#[derive(Debug, Clone)]
pub struct KeyManagerStats {
    pub algorithm: String,
    pub key_size: usize,
    pub nonce_size: usize,
    pub tag_size: usize,
}

/// Utilitaires pour la gestion des clés
pub mod utils {
    use super::*;

    /// Génère un sel aléatoire pour la dérivation de clés
    pub fn generate_salt() -> ByokResult<Vec<u8>> {
        let mut salt = vec![0u8; 16];
        SystemRandom::new().fill(&mut salt)
            .map_err(|e| ByokError::encryption(format!("Erreur génération sel: {}", e)))?;
        Ok(salt)
    }

    /// Valide le format d'une clé API
    pub fn validate_api_key_format(provider: super::providers::ProviderType, key: &str) -> ByokResult<()> {
        match provider {
            super::providers::ProviderType::OpenAI => {
                if !key.starts_with("sk-") || key.len() < 20 {
                    return Err(ByokError::validation("Format clé OpenAI invalide"));
                }
            }
            super::providers::ProviderType::Anthropic => {
                if !key.starts_with("sk-ant-") || key.len() < 20 {
                    return Err(ByokError::validation("Format clé Anthropic invalide"));
                }
            }
            super::providers::ProviderType::Cohere => {
                if key.len() < 20 {
                    return Err(ByokError::validation("Format clé Cohere invalide"));
                }
            }
            _ => {
                // Validation générique pour autres providers
                if key.len() < 10 {
                    return Err(ByokError::validation("Clé API trop courte"));
                }
            }
        }
        Ok(())
    }

    /// Masque une clé API pour les logs
    pub fn mask_api_key(key: &str) -> String {
        if key.len() <= 8 {
            "*".repeat(key.len())
        } else {
            format!("{}...{}", &key[..4], &key[key.len()-4..])
        }
    }

    /// Calcule un hash SHA-256 pour vérification
    pub fn hash_key_identifier(key: &str) -> String {
        use sha2::{Sha256, Digest};
        let mut hasher = Sha256::new();
        hasher.update(key.as_bytes());
        format!("{:x}", hasher.finalize())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_key_encryption_decryption() {
        let master_key = vec![0u8; 32]; // Clé de test
        let key_manager = KeyManager::new(&master_key).unwrap();
        
        let api_key = SecretString::new("sk-test1234567890abcdef".to_string());
        
        // Chiffrement
        let encrypted = key_manager.encrypt_key(&api_key).unwrap();
        assert!(!encrypted.ciphertext.is_empty());
        assert!(!encrypted.nonce.is_empty());
        
        // Déchiffrement
        let decrypted = key_manager.decrypt_key(&encrypted).unwrap();
        assert_eq!(decrypted.expose_secret(), api_key.expose_secret());
    }

    #[tokio::test]
    async fn test_key_integrity() {
        let master_key = vec![0u8; 32];
        let key_manager = KeyManager::new(&master_key).unwrap();
        
        let api_key = SecretString::new("test-key".to_string());
        let encrypted = key_manager.encrypt_key(&api_key).unwrap();
        
        // Vérifier l'intégrité
        let is_valid = key_manager.verify_integrity(&encrypted).unwrap();
        assert!(is_valid);
    }

    #[test]
    fn test_api_key_validation() {
        // Valide OpenAI
        assert!(utils::validate_api_key_format(
            super::providers::ProviderType::OpenAI,
            "sk-1234567890abcdef"
        ).is_ok());

        // Invalide OpenAI
        assert!(utils::validate_api_key_format(
            super::providers::ProviderType::OpenAI,
            "invalid-key"
        ).is_err());

        // Test masquage
        let masked = utils::mask_api_key("sk-1234567890abcdef");
        assert_eq!(masked, "sk-1...def");
    }
}
