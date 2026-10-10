//! # Erreurs Wasm Host
//! 
//! Types d'erreurs spécialisés pour le runtime Wasm sécurisé

use thiserror::Error;

/// Erreurs spécifiques au WasmHost
#[derive(Error, Debug)]
pub enum WasmHostError {
    #[error("Erreur de compilation Wasm: {0}")]
    CompilationError(String),

    #[error("Erreur de validation de sécurité: {0}")]
    SecurityValidationError(String),

    #[error("Erreur d'exécution Wasm: {0}")]
    ExecutionError(String),

    #[error("Module non trouvé: {0}")]
    ModuleNotFound(String),

    #[error("Fonction non trouvée: {0}")]
    FunctionNotFound(String),

    #[error("Erreur de mémoire Wasm: {0}")]
    MemoryError(String),

    #[error("Limite de ressources dépassée: {0}")]
    ResourceLimitExceeded(String),

    #[error("Erreur de sandbox: {0}")]
    SandboxError(String),

    #[error("Erreur d'allocation mémoire: {0}")]
    AllocationError(String),

    #[error("Erreur de désallocation mémoire: {0}")]
    DeallocationError(String),

    #[error("Erreur de parsing des résultats: {0}")]
    ResultParsingError(String),

    #[error("Erreur interne: {0}")]
    InternalError(String),
}

impl WasmHostError {
    /// Crée une erreur de compilation
    pub fn compilation(msg: impl Into<String>) -> Self {
        Self::CompilationError(msg.into())
    }

    /// Crée une erreur de sécurité
    pub fn security(msg: impl Into<String>) -> Self {
        Self::SecurityValidationError(msg.into())
    }

    /// Crée une erreur d'exécution
    pub fn execution(msg: impl Into<String>) -> Self {
        Self::ExecutionError(msg.into())
    }

    /// Crée une erreur de module non trouvé
    pub fn module_not_found(name: impl Into<String>) -> Self {
        Self::ModuleNotFound(name.into())
    }

    /// Crée une erreur de fonction non trouvée
    pub fn function_not_found(name: impl Into<String>) -> Self {
        Self::FunctionNotFound(name.into())
    }

    /// Crée une erreur de mémoire
    pub fn memory(msg: impl Into<String>) -> Self {
        Self::MemoryError(msg.into())
    }

    /// Crée une erreur de limite de ressources
    pub fn resource_limit(limit: impl Into<String>) -> Self {
        Self::ResourceLimitExceeded(limit.into())
    }

    /// Crée une erreur de sandbox
    pub fn sandbox(msg: impl Into<String>) -> Self {
        Self::SandboxError(msg.into())
    }

    /// Crée une erreur d'allocation
    pub fn allocation(msg: impl Into<String>) -> Self {
        Self::AllocationError(msg.into())
    }

    /// Crée une erreur de parsing
    pub fn parsing(msg: impl Into<String>) -> Self {
        Self::ResultParsingError(msg.into())
    }
}

/// Résultat de type WasmHost avec erreur spécialisée
pub type WasmResult<T> = Result<T, WasmHostError>;

impl From<wasmtime::Error> for WasmHostError {
    fn from(err: wasmtime::Error) -> Self {
        Self::ExecutionError(err.to_string())
    }
}

impl From<anyhow::Error> for WasmHostError {
    fn from(err: anyhow::Error) -> Self {
        Self::InternalError(err.to_string())
    }
}
