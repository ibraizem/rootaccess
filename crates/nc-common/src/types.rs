use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Métriques système standard pour NeuroOS.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct SystemMetrics {
    pub cpu_usage: f32,
    pub memory_used: u64,
    pub memory_total: u64,
    pub gpu_memory_used: u64,
    pub gpu_memory_total: u64,
}

/// Informations standard sur un modèle chargé ou disponible.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub path: std::path::PathBuf,
    pub size: u64,
    pub format: String,
}

/// Types d'erreurs standard pour l'ensemble du workspace NeuroOS.
#[derive(Error, Debug)]
pub enum NeuroError {
    #[error("Erreur de l'engin d'inférence : {0}")]
    Inference(String),
    #[error("Erreur Kernel (Bas-niveau) : {0}")]
    Kernel(String),
    #[error("Erreur de structure modèle : {0}")]
    Model(String),
    #[error("Erreur E/S : {0}")]
    Io(#[from] std::io::Error),
    #[error("Erreur de sérialisation/désérialisation : {0}")]
    Serialization(String),
    #[error("Erreur système non spécifiée : {0}")]
    Other(String),
}

impl From<anyhow::Error> for NeuroError {
    fn from(err: anyhow::Error) -> Self { Self::Other(err.to_string()) }
}
impl From<serde_json::Error> for NeuroError {
    fn from(err: serde_json::Error) -> Self { Self::Serialization(err.to_string()) }
}

/// Result type spécialisé NeuroOS.
pub type Result<T> = std::result::Result<T, NeuroError>;
