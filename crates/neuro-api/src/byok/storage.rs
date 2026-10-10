//! Persistance Postgres des clés BYOK chiffrées.
//!
//! Schéma : voir `migrations/20260517_byok_provider_keys.sql`.
//!
//! Une seule clé active par `(user_id, provider)` (contrainte UNIQUE partielle
//! WHERE revoked_at IS NULL). Soft delete via `revoked_at`.

use neuro_models::DbPool;
use secrecy::{ExposeSecret, SecretString};
use serde::Serialize;
use sqlx::types::Uuid;

use super::encryption::EncryptionKey;

#[derive(Debug, thiserror::Error)]
pub enum ByokError {
    #[error("BYOK désactivé : BYOK_ENCRYPTION_KEY absent au boot")]
    Disabled,
    #[error("clé BYOK déjà active pour ce provider (révoquez-la d'abord)")]
    DuplicateActiveKey,
    #[error("clé BYOK introuvable ou déjà révoquée")]
    NotFound,
    #[error("provider invalide : '{0}' (attendu : openai, anthropic, cerebras, groq, google)")]
    InvalidProvider(String),
    #[error("erreur chiffrement : {0}")]
    Crypto(String),
    #[error("erreur base de données : {0}")]
    Database(String),
}

/// Représentation user-facing d'une clé BYOK (sans le ciphertext).
#[derive(Debug, Serialize, Clone)]
pub struct ByokKeyMeta {
    pub id: Uuid,
    pub provider: String,
    pub label: Option<String>,
    pub use_count: i64,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub last_used_at: Option<chrono::DateTime<chrono::Utc>>,
}

/// Clé BYOK avec ciphertext — utilisé en interne pour le déchiffrement.
#[derive(Debug, Clone)]
pub struct ByokKey {
    pub id: Uuid,
    pub ciphertext: Vec<u8>,
    pub nonce: Vec<u8>,
}

impl ByokKey {
    /// Déchiffre la clé API user avec la master key. Retourne un `SecretString`
    /// (zeroed on drop) pour injection sécurisée dans le call HTTP provider.
    pub fn decrypt_with(&self, master: &EncryptionKey) -> Result<SecretString, ByokError> {
        master
            .decrypt(&self.ciphertext, &self.nonce)
            .map_err(ByokError::Crypto)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_provider_accepts_known_lowercase() {
        assert_eq!(ByokStorage::validate_provider_for_test("openai").unwrap(), "openai");
        assert_eq!(ByokStorage::validate_provider_for_test("anthropic").unwrap(), "anthropic");
        assert_eq!(ByokStorage::validate_provider_for_test("cerebras").unwrap(), "cerebras");
    }

    #[test]
    fn validate_provider_normalizes_case_and_whitespace() {
        assert_eq!(ByokStorage::validate_provider_for_test("OpenAI").unwrap(), "openai");
        assert_eq!(ByokStorage::validate_provider_for_test("  Cerebras  ").unwrap(), "cerebras");
        assert_eq!(ByokStorage::validate_provider_for_test("ANTHROPIC").unwrap(), "anthropic");
    }

    #[test]
    fn validate_provider_rejects_unknown() {
        let err = ByokStorage::validate_provider_for_test("cohere").unwrap_err();
        assert!(matches!(err, ByokError::InvalidProvider(_)));
        let err = ByokStorage::validate_provider_for_test("").unwrap_err();
        assert!(matches!(err, ByokError::InvalidProvider(_)));
        let err = ByokStorage::validate_provider_for_test("gpt-4").unwrap_err();
        assert!(matches!(err, ByokError::InvalidProvider(_)));
    }

    #[test]
    fn byok_key_decrypt_with_correct_master_succeeds() {
        let master = EncryptionKey::for_testing(0xAB);
        let (ciphertext, nonce_arr) = master.encrypt("sk-test-user-key-12345").unwrap();
        let key = ByokKey {
            id: Uuid::new_v4(),
            ciphertext,
            nonce: nonce_arr.to_vec(),
        };
        let decrypted = key.decrypt_with(&master).unwrap();
        use secrecy::ExposeSecret;
        assert_eq!(decrypted.expose_secret(), "sk-test-user-key-12345");
    }

    #[test]
    fn byok_key_decrypt_with_wrong_master_fails() {
        let master = EncryptionKey::for_testing(0xAB);
        let wrong_master = EncryptionKey::for_testing(0xCD);
        let (ciphertext, nonce_arr) = master.encrypt("sk-secret").unwrap();
        let key = ByokKey {
            id: Uuid::new_v4(),
            ciphertext,
            nonce: nonce_arr.to_vec(),
        };
        let err = key.decrypt_with(&wrong_master).unwrap_err();
        assert!(matches!(err, ByokError::Crypto(_)));
    }
}

#[cfg(test)]
mod e2e_tests {
    //! Tests E2E qui touchent une vraie Postgres. **Skip auto** si
    //! `TEST_DATABASE_URL` absent du contexte d'exécution (CI sans DB OK).
    //!
    //! Pré-requis pour exécuter en local :
    //!   1. `export TEST_DATABASE_URL=postgres://devlink@localhost/rootaccess_test`
    //!   2. `psql $TEST_DATABASE_URL -f migrations/20260517_byok_provider_keys.sql`
    //!   3. La table `users` doit exister (FK byok_provider_keys.user_id).
    //!
    //! Run : `TEST_DATABASE_URL=... cargo test -p neuro-api --bin neuro-api byok::storage::e2e_tests`
    use super::*;
    use secrecy::ExposeSecret;
    use sqlx::postgres::PgPoolOptions;
    use sqlx::PgPool;

    async fn setup() -> Option<(PgPool, EncryptionKey, Uuid)> {
        let db_url = std::env::var("TEST_DATABASE_URL").ok()?;
        let pool = PgPoolOptions::new()
            .max_connections(2)
            .connect(&db_url)
            .await
            .ok()?;
        let key = EncryptionKey::for_testing(0x42);
        let test_user_id: Uuid = sqlx::query_scalar(
            "INSERT INTO users (email, password_hash, role) \
             VALUES ($1, 'test', 'user') \
             ON CONFLICT (email) DO UPDATE SET role = 'user' \
             RETURNING id",
        )
        .bind(format!("byok-e2e-{}@test.local", Uuid::new_v4()))
        .fetch_one(&pool)
        .await
        .ok()?;
        Some((pool, key, test_user_id))
    }

    async fn cleanup(pool: &PgPool, user_id: Uuid) {
        let _ = sqlx::query("DELETE FROM byok_provider_keys WHERE user_id = $1")
            .bind(user_id.to_string())
            .execute(pool)
            .await;
    }

    #[tokio::test]
    async fn register_then_lookup_returns_matching_decrypted_key() {
        let Some((pool, key, user_id)) = setup().await else {
            eprintln!("⏭  Skip: TEST_DATABASE_URL absent");
            return;
        };
        cleanup(&pool, user_id).await;

        let storage = ByokStorage::new(&pool, Some(&key));
        let secret = SecretString::new("sk-test-1234567890abcdef".to_string());
        let meta = storage
            .register(user_id.to_string(), "cerebras", &secret, Some("e2e-test"))
            .await
            .expect("register OK");
        assert_eq!(meta.provider, "cerebras");
        assert_eq!(meta.label.as_deref(), Some("e2e-test"));

        let looked_up = storage
            .lookup_active(user_id.to_string(), "cerebras")
            .await
            .expect("lookup OK")
            .expect("clé trouvée");
        let decrypted = looked_up.decrypt_with(&key).expect("decrypt OK");
        assert_eq!(decrypted.expose_secret(), "sk-test-1234567890abcdef");

        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn duplicate_active_key_for_same_provider_fails() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let secret = SecretString::new("sk-key-1".to_string());
        storage.register(user_id.to_string(), "openai", &secret, None).await.expect("première");

        let secret2 = SecretString::new("sk-key-2".to_string());
        let err = storage.register(user_id.to_string(), "openai", &secret2, None).await.expect_err("doit échouer");
        assert!(matches!(err, ByokError::DuplicateActiveKey));
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn revoke_then_lookup_returns_none() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let secret = SecretString::new("sk-temp".to_string());
        let meta = storage.register(user_id.to_string(), "anthropic", &secret, None).await.expect("register");
        storage.revoke(user_id.to_string(), meta.id, Some("test_revoke")).await.expect("revoke");
        let after = storage.lookup_active(user_id.to_string(), "anthropic").await.expect("lookup");
        assert!(after.is_none());

        let err = storage.revoke(user_id.to_string(), meta.id, None).await.expect_err("double revoke");
        assert!(matches!(err, ByokError::NotFound));
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn revoke_then_register_same_provider_succeeds() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let secret_a = SecretString::new("sk-A".to_string());
        let meta_a = storage.register(user_id.to_string(), "cerebras", &secret_a, Some("A")).await.unwrap();
        storage.revoke(user_id.to_string(), meta_a.id, None).await.unwrap();

        let secret_b = SecretString::new("sk-B".to_string());
        let meta_b = storage.register(user_id.to_string(), "cerebras", &secret_b, Some("B")).await.expect("register B après revoke A");
        assert_ne!(meta_a.id, meta_b.id);

        let looked = storage.lookup_active(user_id.to_string(), "cerebras").await.unwrap().unwrap();
        let plain = looked.decrypt_with(&key).unwrap();
        assert_eq!(plain.expose_secret(), "sk-B");
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn list_returns_only_active_keys() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let s1 = SecretString::new("k1".to_string());
        let s2 = SecretString::new("k2".to_string());
        let s3 = SecretString::new("k3".to_string());
        storage.register(user_id.to_string(), "cerebras", &s1, None).await.unwrap();
        let meta_o = storage.register(user_id.to_string(), "openai", &s2, None).await.unwrap();
        storage.register(user_id.to_string(), "anthropic", &s3, None).await.unwrap();
        storage.revoke(user_id.to_string(), meta_o.id, None).await.unwrap();

        let listed = storage.list(user_id.to_string()).await.unwrap();
        let providers: Vec<String> = listed.iter().map(|k| k.provider.clone()).collect();
        assert_eq!(listed.len(), 2);
        assert!(providers.contains(&"cerebras".to_string()));
        assert!(providers.contains(&"anthropic".to_string()));
        assert!(!providers.contains(&"openai".to_string()));
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn lookup_increments_use_count() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let secret = SecretString::new("sk-counter".to_string());
        storage.register(user_id.to_string(), "cerebras", &secret, None).await.unwrap();

        for _ in 0..3 {
            let _ = storage.lookup_active(user_id.to_string(), "cerebras").await.unwrap();
        }
        tokio::time::sleep(std::time::Duration::from_millis(150)).await;
        let listed = storage.list(user_id.to_string()).await.unwrap();
        let key_meta = listed.iter().find(|k| k.provider == "cerebras").unwrap();
        assert!(key_meta.use_count >= 3, "use_count = {}", key_meta.use_count);
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn invalid_provider_rejected_at_register() {
        let Some((pool, key, user_id)) = setup().await else { return; };
        cleanup(&pool, user_id).await;
        let storage = ByokStorage::new(&pool, Some(&key));
        let secret = SecretString::new("sk-x".to_string());
        let err = storage.register(user_id.to_string(), "cohere", &secret, None).await.expect_err("provider inconnu");
        assert!(matches!(err, ByokError::InvalidProvider(_)));
        cleanup(&pool, user_id).await;
    }

    #[tokio::test]
    async fn disabled_storage_returns_none_on_lookup() {
        let Some((pool, _key, user_id)) = setup().await else { return; };
        let storage = ByokStorage::new(&pool, None);
        let result = storage.lookup_active(user_id.to_string(), "cerebras").await.unwrap();
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn disabled_storage_blocks_register() {
        let Some((pool, _key, user_id)) = setup().await else { return; };
        let storage = ByokStorage::new(&pool, None);
        let secret = SecretString::new("sk-blocked".to_string());
        let err = storage.register(user_id.to_string(), "cerebras", &secret, None).await.expect_err("doit refuser");
        assert!(matches!(err, ByokError::Disabled));
    }
}

pub struct ByokStorage<'a> {
    pool: &'a DbPool,
    encryption: Option<&'a EncryptionKey>,
}

impl<'a> ByokStorage<'a> {
    pub fn new(pool: &'a DbPool, encryption: Option<&'a EncryptionKey>) -> Self {
        Self { pool, encryption }
    }

    fn validate_provider(p: &str) -> Result<String, ByokError> {
        let normalized = p.trim().to_ascii_lowercase();
        match normalized.as_str() {
            "openai" | "anthropic" | "cerebras" | "groq" | "google" => Ok(normalized),
            _ => Err(ByokError::InvalidProvider(p.to_string())),
        }
    }

    /// Enregistre une nouvelle clé BYOK pour un user. Chiffre la clé en clair
    /// avec la master key, persiste en DB. Échoue si une clé active existe déjà
    /// pour ce (user, provider) — l'utilisateur doit d'abord la révoquer.
    pub async fn register(
        &self,
        user_id: String,
        provider: &str,
        api_key: &SecretString,
        label: Option<&str>,
    ) -> Result<ByokKeyMeta, ByokError> {
        let master = self.encryption.ok_or(ByokError::Disabled)?;
        let provider = Self::validate_provider(provider)?;

        let (ciphertext, nonce) = master
            .encrypt(api_key.expose_secret())
            .map_err(ByokError::Crypto)?;

        let row = sqlx::query_as::<_, (Uuid, chrono::DateTime<chrono::Utc>)>(
            r#"
            INSERT INTO byok_provider_keys
                (user_id, provider, label, ciphertext, nonce)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id, created_at
            "#,
        )
        .bind(user_id)
        .bind(&provider)
        .bind(label)
        .bind(&ciphertext)
        .bind(&nonce[..])
        .fetch_one(self.pool)
        .await
        .map_err(|e| {
            // Violation de la contrainte UNIQUE partielle (user, provider, active).
            if let sqlx::Error::Database(db_err) = &e {
                if db_err.constraint() == Some("idx_byok_keys_user_provider_active") {
                    return ByokError::DuplicateActiveKey;
                }
            }
            ByokError::Database(e.to_string())
        })?;

        Ok(ByokKeyMeta {
            id: row.0,
            provider,
            label: label.map(str::to_string),
            use_count: 0,
            created_at: row.1,
            last_used_at: None,
        })
    }

    /// Lookup la clé active du user pour un provider donné. Retourne `None` si
    /// aucune clé BYOK active — le routeur tombe alors sur la clé serveur.
    /// Incrémente `use_count` + `last_used_at` en best-effort (warn si fail).
    pub async fn lookup_active(
        &self,
        user_id: String,
        provider: &str,
    ) -> Result<Option<ByokKey>, ByokError> {
        if self.encryption.is_none() {
            return Ok(None); // feature désactivée, fallback silent
        }
        let provider_norm = Self::validate_provider(provider)?;

        let row: Option<(Uuid, Vec<u8>, Vec<u8>)> = sqlx::query_as(
            r#"
            SELECT id, ciphertext, nonce
            FROM byok_provider_keys
            WHERE user_id = $1 AND provider = $2 AND revoked_at IS NULL
            LIMIT 1
            "#,
        )
        .bind(user_id)
        .bind(&provider_norm)
        .fetch_optional(self.pool)
        .await
        .map_err(|e| ByokError::Database(e.to_string()))?;

        match row {
            None => Ok(None),
            Some((id, ciphertext, nonce)) => {
                // Best-effort use_count update — pas bloquant si fail.
                let _ = sqlx::query(
                    "UPDATE byok_provider_keys SET use_count = use_count + 1, last_used_at = NOW() WHERE id = $1",
                )
                .bind(id)
                .execute(self.pool)
                .await;

                Ok(Some(ByokKey {
                    id,
                    ciphertext,
                    nonce,
                }))
            }
        }
    }

    /// Liste toutes les clés du user (actives + révoquées, ordonnées par récence).
    pub async fn list(&self, user_id: String) -> Result<Vec<ByokKeyMeta>, ByokError> {
        type Row = (
            Uuid,
            String,
            Option<String>,
            i64,
            chrono::DateTime<chrono::Utc>,
            Option<chrono::DateTime<chrono::Utc>>,
        );
        let rows: Vec<Row> = sqlx::query_as(
            r#"
            SELECT id, provider, label, use_count, created_at, last_used_at
            FROM byok_provider_keys
            WHERE user_id = $1 AND revoked_at IS NULL
            ORDER BY created_at DESC
            "#,
        )
        .bind(user_id)
        .fetch_all(self.pool)
        .await
        .map_err(|e| ByokError::Database(e.to_string()))?;

        Ok(rows
            .into_iter()
            .map(|r| ByokKeyMeta {
                id: r.0,
                provider: r.1,
                label: r.2,
                use_count: r.3,
                created_at: r.4,
                last_used_at: r.5,
            })
            .collect())
    }

    /// Exposé pour les tests unitaires — validation pure du nom de provider.
    #[cfg(test)]
    pub fn validate_provider_for_test(p: &str) -> Result<String, ByokError> {
        Self::validate_provider(p)
    }

    /// Révoque une clé (soft delete). Retourne `NotFound` si la clé n'existe
    /// pas, n'appartient pas au user, ou est déjà révoquée.
    pub async fn revoke(
        &self,
        user_id: String,
        key_id: Uuid,
        reason: Option<&str>,
    ) -> Result<(), ByokError> {
        let res = sqlx::query(
            r#"
            UPDATE byok_provider_keys
            SET revoked_at = NOW(), revoke_reason = $3
            WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
            "#,
        )
        .bind(key_id)
        .bind(user_id)
        .bind(reason)
        .execute(self.pool)
        .await
        .map_err(|e| ByokError::Database(e.to_string()))?;

        if res.rows_affected() == 0 {
            return Err(ByokError::NotFound);
        }
        Ok(())
    }
}
