//! # Stockage Sécurisé des Clés BYOK
//! 
//! Persistance des clés chiffrées en base de données avec métadonnées

use sqlx::PgPool;
use uuid::Uuid;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::{info, warn, error};
use crate::error::{ByokError, ByokResult};
use crate::providers::ProviderType;
use crate::encryption::EncryptedKey;

/// Clé utilisateur stockée en base
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserKey {
    /// ID unique de la clé
    pub id: Uuid,
    /// ID de l'utilisateur propriétaire
    pub user_id: Uuid,
    /// ID de l'organisation
    pub organization_id: Uuid,
    /// Type de provider
    pub provider: ProviderType,
    /// Clé chiffrée
    pub encrypted_key: EncryptedKey,
    /// Configuration du provider
    pub config: Option<crate::providers::ProviderConfig>,
    /// Date de création
    pub created_at: DateTime<Utc>,
    /// Date de dernière utilisation
    pub last_used_at: Option<DateTime<Utc>>,
    /// Indique si la clé est révoquée
    pub revoked: bool,
    /// Date de révocation
    pub revoked_at: Option<DateTime<Utc>>,
    /// Motif de révocation
    pub revoke_reason: Option<String>,
    /// Statut de la clé
    pub status: KeyStatus,
}

/// Statuts possibles pour une clé
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum KeyStatus {
    /// Active et fonctionnelle
    Active,
    /// Temporairement désactivée
    Disabled,
    /// Révoquée définitivement
    Revoked,
    /// En attente de validation
    Pending,
    /// Expirée
    Expired,
}

impl From<i32> for KeyStatus {
    fn from(value: i32) -> Self {
        match value {
            0 => KeyStatus::Active,
            1 => KeyStatus::Disabled,
            2 => KeyStatus::Revoked,
            3 => KeyStatus::Pending,
            4 => KeyStatus::Expired,
            _ => KeyStatus::Active,
        }
    }
}

impl From<KeyStatus> for i32 {
    fn from(status: KeyStatus) -> Self {
        match status {
            KeyStatus::Active => 0,
            KeyStatus::Disabled => 1,
            KeyStatus::Revoked => 2,
            KeyStatus::Pending => 3,
            KeyStatus::Expired => 4,
        }
    }
}

/// Stockage des clés BYOK
pub struct KeyStorage {
    db_pool: PgPool,
}

impl KeyStorage {
    /// Crée une nouvelle instance de stockage
    pub fn new(db_pool: PgPool) -> Self {
        Self { db_pool }
    }

    /// Stocke une nouvelle clé chiffrée
    pub async fn store_key(
        &self,
        user_id: Uuid,
        organization_id: Uuid,
        provider: ProviderType,
        encrypted_key: EncryptedKey,
        config: Option<crate::providers::ProviderConfig>,
    ) -> ByokResult<UserKey> {
        info!("💾 Stockage clé BYOK pour utilisateur {} (provider: {:?})", user_id, provider);

        let key_id = Uuid::new_v4();
        let now = Utc::now();

        let config_json = config.map(|c| serde_json::to_value(c))
            .transpose()
            .map_err(|e| ByokError::storage(format!("Erreur sérialisation config: {}", e)))?;

        sqlx::query!(
            r#"
            INSERT INTO user_api_keys (
                id, user_id, organization_id, provider, 
                encrypted_key, nonce, algorithm, version, created_at,
                config_json, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            "#,
            key_id,
            user_id,
            organization_id,
            provider.to_string(),
            encrypted_key.ciphertext,
            encrypted_key.nonce,
            encrypted_key.algorithm,
            encrypted_key.version as i32,
            now,
            config_json,
            KeyStatus::Active as i32,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur insertion clé: {}", e)))?;

        let stored_key = UserKey {
            id: key_id,
            user_id,
            organization_id,
            provider,
            encrypted_key,
            config,
            created_at: now,
            last_used_at: None,
            revoked: false,
            revoked_at: None,
            revoke_reason: None,
            status: KeyStatus::Active,
        };

        info!("✅ Clé BYOK stockée avec succès: {}", key_id);
        Ok(stored_key)
    }

    /// Récupère une clé par son ID
    pub async fn get_key(&self, user_id: Uuid, key_id: Uuid) -> ByokResult<Option<UserKey>> {
        let row = sqlx::query!(
            r#"
            SELECT 
                id, user_id, organization_id, provider,
                encrypted_key, nonce, algorithm, version, created_at,
                last_used_at, revoked, revoked_at, revoke_reason,
                status, config_json
            FROM user_api_keys 
            WHERE id = $1 AND user_id = $2
            "#,
            key_id,
            user_id,
        )
        .fetch_optional(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur récupération clé: {}", e)))?;

        if let Some(row) = row {
            let provider: ProviderType = row.provider.parse()
                .map_err(|e| ByokError::storage(format!("Erreur parsing provider: {}", e)))?;

            let encrypted_key = EncryptedKey {
                ciphertext: row.encrypted_key,
                nonce: row.nonce,
                created_at: row.created_at,
                algorithm: row.algorithm,
                version: row.version as u32,
            };

            let config = row.config_json
                .map(|json| serde_json::from_value(json))
                .transpose()
                .map_err(|e| ByokError::storage(format!("Erreur désérialisation config: {}", e)))?;

            let user_key = UserKey {
                id: row.id,
                user_id: row.user_id,
                organization_id: row.organization_id,
                provider,
                encrypted_key,
                config,
                created_at: row.created_at,
                last_used_at: row.last_used_at,
                revoked: row.revoked,
                revoked_at: row.revoked_at,
                revoke_reason: row.revoke_reason,
                status: KeyStatus::from(row.status),
            };

            Ok(Some(user_key))
        } else {
            Ok(None)
        }
    }

    /// Liste toutes les clés d'un utilisateur
    pub async fn list_user_keys(&self, user_id: Uuid) -> ByokResult<Vec<UserKey>> {
        let rows = sqlx::query!(
            r#"
            SELECT 
                id, user_id, organization_id, provider,
                encrypted_key, nonce, algorithm, version, created_at,
                last_used_at, revoked, revoked_at, revoke_reason,
                status, config_json
            FROM user_api_keys 
            WHERE user_id = $1
            ORDER BY created_at DESC
            "#,
            user_id,
        )
        .fetch_all(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur liste clés: {}", e)))?;

        let mut keys = Vec::new();

        for row in rows {
            let provider: ProviderType = row.provider.parse()
                .map_err(|e| ByokError::storage(format!("Erreur parsing provider: {}", e)))?;

            let encrypted_key = EncryptedKey {
                ciphertext: row.encrypted_key,
                nonce: row.nonce,
                created_at: row.created_at,
                algorithm: row.algorithm,
                version: row.version as u32,
            };

            let config = row.config_json
                .map(|json| serde_json::from_value(json))
                .transpose()
                .map_err(|e| ByokError::storage(format!("Erreur désérialisation config: {}", e)))?;

            let user_key = UserKey {
                id: row.id,
                user_id: row.user_id,
                organization_id: row.organization_id,
                provider,
                encrypted_key,
                config,
                created_at: row.created_at,
                last_used_at: row.last_used_at,
                revoked: row.revoked,
                revoked_at: row.revoked_at,
                revoke_reason: row.revoke_reason,
                status: KeyStatus::from(row.status),
            };

            keys.push(user_key);
        }

        Ok(keys)
    }

    /// Révoque une clé
    pub async fn revoke_key(&self, user_id: Uuid, key_id: Uuid) -> ByokResult<bool> {
        info!("🗑️  Révocation clé {} pour utilisateur {}", key_id, user_id);

        let result = sqlx::query!(
            r#"
            UPDATE user_api_keys 
            SET revoked = true, revoked_at = $1, status = $2
            WHERE id = $3 AND user_id = $4 AND revoked = false
            "#,
            Utc::now(),
            KeyStatus::Revoked as i32,
            key_id,
            user_id,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur révocation clé: {}", e)))?;

        let revoked = result.rows_affected() > 0;

        if revoked {
            info!("✅ Clé {} révoquée avec succès", key_id);
        } else {
            warn!("⚠️  Clé {} non trouvée ou déjà révoquée", key_id);
        }

        Ok(revoked)
    }

    /// Met à jour la date de dernière utilisation
    pub async fn update_last_used(&self, key_id: Uuid) -> ByokResult<()> {
        sqlx::query!(
            "UPDATE user_api_keys SET last_used_at = $1 WHERE id = $2",
            Utc::now(),
            key_id,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur update last_used: {}", e)))?;

        Ok(())
    }

    /// Désactive temporairement une clé
    pub async fn disable_key(&self, user_id: Uuid, key_id: Uuid) -> ByokResult<bool> {
        let result = sqlx::query!(
            "UPDATE user_api_keys SET status = $1 WHERE id = $2 AND user_id = $3",
            KeyStatus::Disabled as i32,
            key_id,
            user_id,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur désactivation clé: {}", e)))?;

        Ok(result.rows_affected() > 0)
    }

    /// Réactive une clé désactivée
    pub async fn enable_key(&self, user_id: Uuid, key_id: Uuid) -> ByokResult<bool> {
        let result = sqlx::query!(
            "UPDATE user_api_keys SET status = $1 WHERE id = $2 AND user_id = $3",
            KeyStatus::Active as i32,
            key_id,
            user_id,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur réactivation clé: {}", e)))?;

        Ok(result.rows_affected() > 0)
    }

    /// Nettoie les clés expirées
    pub async fn cleanup_expired_keys(&self, older_than_days: u32) -> ByokResult<u64> {
        let cutoff = Utc::now() - chrono::Duration::days(older_than_days as i64);

        let result = sqlx::query!(
            r#"
            UPDATE user_api_keys 
            SET status = $1, revoked = true, revoked_at = $2
            WHERE created_at < $3 AND status != $4
            "#,
            KeyStatus::Expired as i32,
            Utc::now(),
            cutoff,
            KeyStatus::Revoked as i32,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur nettoyage clés expirées: {}", e)))?;

        let expired_count = result.rows_affected();

        if expired_count > 0 {
            info!("🧹 Nettoyage: {} clés expirées marquées comme révoquées", expired_count);
        }

        Ok(expired_count)
    }

    /// Statistiques de stockage
    pub async fn storage_stats(&self) -> ByokResult<StorageStats> {
        let total_keys: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_api_keys")
            .fetch_one(&self.db_pool)
            .await
            .map_err(|e| ByokError::storage(format!("Erreur comptage total: {}", e)))?;

        let active_keys: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM user_api_keys WHERE status = $1"
        )
        .bind(KeyStatus::Active as i32)
        .fetch_one(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur comptage actives: {}", e)))?;

        let revoked_keys: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM user_api_keys WHERE revoked = true"
        )
        .fetch_one(&self.db_pool)
        .await
        .map_err(|e| ByokError::storage(format!("Erreur comptage révoquées: {}", e)))?;

        Ok(StorageStats {
            total_keys: total_keys as usize,
            active_keys: active_keys as usize,
            revoked_keys: revoked_keys as usize,
        })
    }
}

/// Statistiques de stockage
#[derive(Debug, Clone)]
pub struct StorageStats {
    pub total_keys: usize,
    pub active_keys: usize,
    pub revoked_keys: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_key_status_conversion() {
        assert_eq!(KeyStatus::from(0), KeyStatus::Active);
        assert_eq!(KeyStatus::from(2), KeyStatus::Revoked);
        assert_eq!(i32::from(KeyStatus::Active), 0);
        assert_eq!(i32::from(KeyStatus::Revoked), 2);
    }
}
