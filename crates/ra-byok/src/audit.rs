//! # Système d'Audit BYOK
//! 
//! Journalisation sécurisée des opérations BYOK pour conformité et débogage

use std::collections::HashMap;
use uuid::Uuid;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tracing::{info, warn, error};
use crate::error::{ByokError, ByokResult};
use crate::providers::ProviderType;
use crate::router::RouteDecision;

/// Événement d'audit BYOK
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AuditEvent {
    /// Clé enregistrée
    KeyRegistered {
        user_id: Uuid,
        provider: ProviderType,
        key_id: Uuid,
    },
    /// Clé révoquée
    KeyRevoked {
        user_id: Uuid,
        key_id: Uuid,
    },
    /// Requête routée
    RequestRouted {
        user_id: Uuid,
        provider: ProviderType,
        decision: RouteDecision,
    },
    /// Requête exécutée
    RequestExecuted {
        user_id: Uuid,
        key_id: Uuid,
        provider: ProviderType,
        endpoint: String,
        tokens_used: u32,
        success: bool,
    },
    /// Quota dépassé
    QuotaExceeded {
        user_id: Uuid,
        provider: ProviderType,
        quota_type: String,
    },
    /// Erreur de sécurité
    SecurityEvent {
        user_id: Uuid,
        event_type: String,
        details: String,
        severity: SecuritySeverity,
    },
    /// Configuration modifiée
    ConfigurationChanged {
        user_id: Uuid,
        config_type: String,
        old_value: Option<serde_json::Value>,
        new_value: Option<serde_json::Value>,
    },
}

/// Niveau de sévérité des événements de sécurité
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SecuritySeverity {
    Low,
    Medium,
    High,
    Critical,
}

impl AuditEvent {
    /// Retourne le type d'événement pour le logging
    pub fn event_type(&self) -> &'static str {
        match self {
            AuditEvent::KeyRegistered { .. } => "key_registered",
            AuditEvent::KeyRevoked { .. } => "key_revoked",
            AuditEvent::RequestRouted { .. } => "request_routed",
            AuditEvent::RequestExecuted { .. } => "request_executed",
            AuditEvent::QuotaExceeded { .. } => "quota_exceeded",
            AuditEvent::SecurityEvent { .. } => "security_event",
            AuditEvent::ConfigurationChanged { .. } => "configuration_changed",
        }
    }

    /// Retourne l'ID utilisateur concerné
    pub fn user_id(&self) -> Uuid {
        match self {
            AuditEvent::KeyRegistered { user_id, .. } => *user_id,
            AuditEvent::KeyRevoked { user_id, .. } => *user_id,
            AuditEvent::RequestRouted { user_id, .. } => *user_id,
            AuditEvent::RequestExecuted { user_id, .. } => *user_id,
            AuditEvent::QuotaExceeded { user_id, .. } => *user_id,
            AuditEvent::SecurityEvent { user_id, .. } => *user_id,
            AuditEvent::ConfigurationChanged { user_id, .. } => *user_id,
        }
    }

    /// Retourne la sévérité de l'événement
    pub fn severity(&self) -> SecuritySeverity {
        match self {
            AuditEvent::SecurityEvent { severity, .. } => *severity,
            AuditEvent::QuotaExceeded { .. } => SecuritySeverity::Medium,
            AuditEvent::KeyRevoked { .. } => SecuritySeverity::Low,
            _ => SecuritySeverity::Low,
        }
    }

    /// Sérialise l'événement pour le stockage
    pub fn serialize(&self) -> ByokResult<serde_json::Value> {
        serde_json::to_value(self)
            .map_err(|e| ByokError::audit(format!("Erreur sérialisation événement: {}", e)))
    }
}

/// Logger d'audit BYOK
pub struct AuditLogger {
    db_pool: PgPool,
    buffer: std::sync::Mutex<Vec<AuditLogEntry>>,
    buffer_size: usize,
    flush_interval_seconds: u64,
}

/// Entrée de log d'audit
#[derive(Debug, Clone)]
struct AuditLogEntry {
    event: AuditEvent,
    timestamp: DateTime<Utc>,
    ip_address: Option<String>,
    user_agent: Option<String>,
    request_id: Option<String>,
}

impl AuditLogger {
    /// Crée un nouveau logger d'audit
    pub fn new(db_pool: PgPool) -> Self {
        Self {
            db_pool,
            buffer: std::sync::Mutex::new(Vec::new()),
            buffer_size: 1000,
            flush_interval_seconds: 30,
        }
    }

    /// Enregistre un événement d'audit
    pub async fn log(&self, event: AuditEvent) -> ByokResult<()> {
        let entry = AuditLogEntry {
            timestamp: Utc::now(),
            ip_address: None, // TODO: récupérer depuis contexte
            user_agent: None,  // TODO: récupérer depuis contexte
            request_id: None,  // TODO: récupérer depuis contexte
            event,
        };

        // Ajouter au buffer
        {
            let mut buffer = self.buffer.lock().unwrap();
            buffer.push(entry);

            // Forcer le flush si le buffer est plein
            if buffer.len() >= self.buffer_size {
                let entries = buffer.drain(..).collect::<Vec<_>>();
                drop(buffer);
                return self.flush_entries(entries).await;
            }
        }

        Ok(())
    }

    /// Force l'écriture du buffer
    pub async fn flush(&self) -> ByokResult<()> {
        let entries = {
            let mut buffer = self.buffer.lock().unwrap();
            buffer.drain(..).collect::<Vec<_>>()
        };

        if !entries.is_empty() {
            self.flush_entries(entries).await
        } else {
            Ok(())
        }
    }

    /// Écrit les entrées en base de données
    async fn flush_entries(&self, entries: Vec<AuditLogEntry>) -> ByokResult<()> {
        if entries.is_empty() {
            return Ok(());
        }

        info!("📝 Écriture de {} entrées d'audit", entries.len());

        let mut transaction = self.db_pool
            .begin()
            .await
            .map_err(|e| ByokError::audit(format!("Erreur début transaction: {}", e)))?;

        for entry in entries {
            let event_data = entry.event.serialize()?;
            let event_type = entry.event.event_type();
            let user_id = entry.event.user_id();
            let severity = entry.event.severity();

            sqlx::query!(
                r#"
                INSERT INTO audit_logs (
                    id, user_id, event_type, event_data, severity,
                    timestamp, ip_address, user_agent, request_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                "#,
                Uuid::new_v4(),
                user_id,
                event_type,
                event_data,
                serde_json::to_string(&severity).unwrap(),
                entry.timestamp,
                entry.ip_address,
                entry.user_agent,
                entry.request_id,
            )
            .execute(&mut *transaction)
            .await
            .map_err(|e| ByokError::audit(format!("Erreur insertion log: {}", e)))?;
        }

        transaction
            .commit()
            .await
            .map_err(|e| ByokError::audit(format!("Erreur commit transaction: {}", e)))?;

        info!("✅ {} entrées d'audit écrites avec succès", entries.len());
        Ok(())
    }

    /// Recherche les logs d'audit
    pub async fn search_logs(
        &self,
        filters: AuditFilters,
        limit: Option<u32>,
        offset: Option<u32>,
    ) -> ByokResult<Vec<AuditLog>> {
        let mut query = "SELECT * FROM audit_logs WHERE 1=1".to_string();
        let mut params = Vec::new();
        let mut param_index = 1;

        // Filtrer par utilisateur
        if let Some(user_id) = filters.user_id {
            query.push_str(&format!(" AND user_id = ${}", param_index));
            params.push(user_id.to_string());
            param_index += 1;
        }

        // Filtrer par type d'événement
        if let Some(event_type) = filters.event_type {
            query.push_str(&format!(" AND event_type = ${}", param_index));
            params.push(event_type);
            param_index += 1;
        }

        // Filtrer par sévérité
        if let Some(severity) = filters.severity {
            query.push_str(&format!(" AND severity = ${}", param_index));
            params.push(serde_json::to_string(&severity).unwrap());
            param_index += 1;
        }

        // Filtrer par plage de dates
        if let Some(start_date) = filters.start_date {
            query.push_str(&format!(" AND timestamp >= ${}", param_index));
            params.push(start_date.to_rfc3339());
            param_index += 1;
        }

        if let Some(end_date) = filters.end_date {
            query.push_str(&format!(" AND timestamp <= ${}", param_index));
            params.push(end_date.to_rfc3339());
            param_index += 1;
        }

        // Ordre et pagination
        query.push_str(" ORDER BY timestamp DESC");
        
        if let Some(limit_val) = limit {
            query.push_str(&format!(" LIMIT {}", limit_val));
        }
        
        if let Some(offset_val) = offset {
            query.push_str(&format!(" OFFSET {}", offset_val));
        }

        // Exécuter la requête (simplifié pour l'exemple)
        // TODO: implémenter la requête SQL paramétrée correctement
        warn!("🔍 Recherche audit logs non implémentée complètement");
        Ok(Vec::new())
    }

    /// Statistiques d'audit
    pub async fn get_audit_stats(
        &self,
        user_id: Option<Uuid>,
        start_date: Option<DateTime<Utc>>,
        end_date: Option<DateTime<Utc>>,
    ) -> ByokResult<AuditStats> {
        let mut stats = AuditStats::default();

        // TODO: implémenter les requêtes de statistiques
        // Pour l'instant, valeurs factices
        
        stats.total_events = 1000;
        stats.events_by_type.insert("request_executed".to_string(), 600);
        stats.events_by_type.insert("request_routed".to_string(), 300);
        stats.events_by_type.insert("key_registered".to_string(), 50);
        stats.events_by_type.insert("security_event".to_string(), 50);

        stats.security_events = 50;
        stats.quota_violations = 10;

        Ok(stats)
    }

    /// Nettoie les anciens logs d'audit
    pub async fn cleanup_old_logs(&self, older_than_days: u32) -> ByokResult<u64> {
        let cutoff = Utc::now() - chrono::Duration::days(older_than_days as i64);

        let result = sqlx::query!(
            "DELETE FROM audit_logs WHERE timestamp < $1",
            cutoff,
        )
        .execute(&self.db_pool)
        .await
        .map_err(|e| ByokError::audit(format!("Erreur nettoyage logs: {}", e)))?;

        let deleted_count = result.rows_affected();

        if deleted_count > 0 {
            info!("🧹 Nettoyage: {} logs d'audit supprimés", deleted_count);
        }

        Ok(deleted_count)
    }

    /// Exporte les logs au format CSV
    pub async fn export_csv(
        &self,
        filters: AuditFilters,
    ) -> ByokResult<String> {
        let logs = self.search_logs(filters, Some(10000), None).await?;

        let mut csv = String::new();
        csv.push_str("timestamp,user_id,event_type,severity,ip_address,user_agent\n");

        for log in logs {
            csv.push_str(&format!(
                "{},{},{},{},{},{}\n",
                log.timestamp.format("%Y-%m-%d %H:%M:%S UTC"),
                log.user_id,
                log.event_type,
                serde_json::to_string(&log.severity).unwrap(),
                log.ip_address.unwrap_or_else(|| "N/A".to_string()),
                log.user_agent.unwrap_or_else(|| "N/A".to_string()),
            ));
        }

        Ok(csv)
    }
}

/// Filtres pour la recherche de logs
#[derive(Debug, Clone, Default)]
pub struct AuditFilters {
    pub user_id: Option<Uuid>,
    pub event_type: Option<String>,
    pub severity: Option<SecuritySeverity>,
    pub start_date: Option<DateTime<Utc>>,
    pub end_date: Option<DateTime<Utc>>,
    pub ip_address: Option<String>,
    pub request_id: Option<String>,
}

/// Log d'audit complet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: Uuid,
    pub user_id: Uuid,
    pub event_type: String,
    pub event_data: serde_json::Value,
    pub severity: SecuritySeverity,
    pub timestamp: DateTime<Utc>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub request_id: Option<String>,
}

/// Statistiques d'audit
#[derive(Debug, Clone, Default)]
pub struct AuditStats {
    pub total_events: u64,
    pub events_by_type: HashMap<String, u64>,
    pub security_events: u64,
    pub quota_violations: u64,
}

/// Tâche de fond pour le flush automatique des logs
pub struct AuditFlushTask {
    logger: std::sync::Arc<AuditLogger>,
}

impl AuditFlushTask {
    pub fn new(logger: std::sync::Arc<AuditLogger>) -> Self {
        Self { logger }
    }

    /// Démarre la tâche de flush automatique
    pub async fn start(self) {
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(
                std::time::Duration::from_secs(self.logger.flush_interval_seconds)
            );

            loop {
                interval.tick().await;
                
                if let Err(e) = self.logger.flush().await {
                    error!("❌ Erreur flush automatique logs: {}", e);
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_audit_event_serialization() {
        let event = AuditEvent::KeyRegistered {
            user_id: Uuid::new_v4(),
            provider: ProviderType::OpenAI,
            key_id: Uuid::new_v4(),
        };

        assert_eq!(event.event_type(), "key_registered");
        assert_eq!(event.severity(), SecuritySeverity::Low);

        let serialized = event.serialize().unwrap();
        assert!(serialized.is_object());
    }

    #[tokio::test]
    async fn test_security_severity() {
        assert_eq!(SecuritySeverity::Low as i32, 0);
        assert_eq!(SecuritySeverity::Critical as i32, 3);
    }
}
