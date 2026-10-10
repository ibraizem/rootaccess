use thiserror::Error;

/// Erreurs spécifiques au processus de conversion de modèles.
#[derive(Error, Debug)]
pub enum ConvertError {
    #[error("Échec de la validation de l'entrée : {0}")]
    InvalidInput(String),

    #[error("Format non supporté : attendu safetensors, reçu {format}")]
    UnsupportedFormat { format: String },

    #[error("Configuration du modèle manquante : champ '{field}'")]
    MissingConfig { field: &'static str },

    #[error("Dimensions du tenseur incompatibles pour {reason} : forme={shape:?}, diviseur attendu={divisor}")]
    IncompatibleShape {
        reason: String,
        shape: Vec<u64>,
        divisor: usize,
    },

    #[error("Échec de la quantification : {reason}")]
    QuantizationFailed { reason: String },

    #[error("Erreur I/O système : {0}")]
    Io(#[from] std::io::Error),

    #[error("Erreur spécifique SafeTensors : {0}")]
    SafetensorsError(String),

    #[error("Erreur interne critique : {0}")]
    Internal(String),

    #[error("Erreur contextuelle (anyhow) : {0}")]
    Anyhow(#[from] anyhow::Error),
}

/// Alias de Result pour simplifier la propagation des erreurs de conversion.
pub type ConvertResult<T> = Result<T, ConvertError>;
