//! Types I/O publics du module connectors.

use crate::connectors::config::Format;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use utoipa::ToSchema;
use uuid::Uuid;

/// Request d'un push manuel (ou interne worker) vers un connector.
///
/// `records` = vecteur de JSON values (1 record/POI/lead par entrée). Le
/// caller doit s'assurer que tous les records ont la même structure pour
/// que CSV/Parquet marche.
#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct PushRequest {
    /// Format de sortie. Si absent, utilise `connector.default_format`.
    #[serde(default)]
    pub format: Option<Format>,
    /// Nom du fichier (sans extension — celle-ci est ajoutée selon le format).
    /// Ex: "leads-2026-05-20". Pour Sheets, utilisé comme nom de feuille si
    /// la config n'a pas `sheet_name`.
    pub filename: String,
    /// Records à exporter. Au moins 1.
    pub records: Vec<JsonValue>,
    /// Métadonnées trackées dans `connector_push_log` (origine du push).
    /// `job_id` est NULL pour les pushes manuels.
    #[serde(default)]
    pub job_id: Option<Uuid>,
    /// 'leads', 'maps', 'crawl', 'manual_test', etc. Au choix du caller.
    #[serde(default = "default_job_kind")]
    pub job_kind: String,
}

fn default_job_kind() -> String {
    "manual_test".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PushResult {
    pub success: bool,
    pub bytes_written: u64,
    pub record_count: usize,
    pub latency_ms: u64,
    pub format: Format,
    /// URL/path/identifier du fichier écrit côté destination, si applicable.
    /// Ex: "s3://bucket/prefix/leads-2026.csv" ou null pour webhook.
    pub destination: Option<String>,
    /// Erreur formatée (si success=false).
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct TestResult {
    pub success: bool,
    pub latency_ms: u64,
    pub error: Option<String>,
    /// Détails additionnels selon backend (ex: liste buckets, version API).
    pub details: Option<JsonValue>,
}
