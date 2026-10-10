
/// Structure de données d'entrée pour une passe forward du modèle.
///
/// Regroupe les tokens de plusieurs séquences (continuous batching) pour maximiser
/// le débit hardware (SIMD). Toutes les données sont des primitives Rust pures —
/// aucune dépendance framework.
pub struct BatchInput {
    /// Tokens aplatis pour toutes les séquences du lot.
    pub input_ids: Vec<u32>,
    /// Longueurs respectives de chaque séquence dans `input_ids`.
    pub seq_lens: Vec<usize>,
    /// Identifiants uniques de chaque séquence (utilisés pour le KV-cache).
    pub seq_ids: Vec<u64>,
    /// Tokens des prompts (phase de Prefill).
    pub prompt_tokens: Vec<u32>,
    /// Longueurs respectives des prompts.
    pub prompt_lens: Vec<usize>,
    /// Mapping physique vers le KV-cache (PagedAttention slot mapping).
    pub slot_mapping: Vec<usize>,
}

impl BatchInput {
    /// Transforme un `Batch` issu du scheduler en `BatchInput`.
    pub fn from_scheduler_batch(batch: &crate::scheduler::Batch) -> anyhow::Result<Self> {
        Ok(Self {
            input_ids: batch.token_ids.clone(),
            seq_lens: batch.seq_lens.clone(),
            seq_ids: batch.seq_ids.clone(),
            prompt_tokens: vec![],
            prompt_lens: vec![],
            slot_mapping: vec![], // Sera rempli par le scheduler dans nc-runtime
        })
    }
}
