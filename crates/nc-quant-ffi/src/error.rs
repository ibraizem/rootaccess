use thiserror::Error;

use crate::types::GgmlType;

#[derive(Debug, Error)]
pub enum QuantError {
    #[error("longueur de données invalide : {len} elts, doit être multiple de {block_size} pour {ty:?}")]
    BadLength {
        ty: GgmlType,
        len: usize,
        block_size: usize,
    },

    #[error("imatrix fournie doit avoir la même longueur que data ({expected}), reçu {actual}")]
    ImatrixLengthMismatch { expected: usize, actual: usize },

    #[error("{ty:?} n'est pas un type quantizable depuis F32 (probablement F32/F16/BF16)")]
    NotQuantizable { ty: GgmlType },

    #[error("ggml a retourné une taille inattendue : attendu {expected} octets, obtenu {actual}")]
    SizeMismatch { expected: usize, actual: usize },
}
