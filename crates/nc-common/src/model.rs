use crate::batch::BatchInput;
use crate::device::ComputeDevice;
use crate::memory::BlockManager;
use anyhow::Result;

/// Interface unifiée pour tous les modèles de langage supportés par NeuroOS.
///
/// **Principe zero-allocation** : toutes les sorties sont des `Vec<f32>` retournés
/// par valeur. Les implémentations doivent pré-allouer un `ForwardWorkspace` interne
/// et ne faire aucune allocation dans les méthodes `forward_*`.
pub trait LLMModel: Send + Sync {
    /// Nom de l'architecture ("qwen2", "mistral", "bitnet", …).
    fn architecture_name(&self) -> &str;

    /// Taille de la fenêtre contextuelle maximale.
    fn context_window(&self) -> usize;

    /// Taille du vocabulaire (dimension des logits de sortie).
    fn vocab_size(&self) -> usize;

    /// Matériel cible du modèle.
    fn device(&self) -> &ComputeDevice;

    /// Configuration KV-cache : (n_kv_heads, head_dim).
    fn get_cache_config(&self) -> (usize, usize);

    /// Initialise les ressources internes pour une nouvelle séquence.
    fn init_session(&mut self, seq_id: u64) -> Result<()>;

    /// Quantification dynamique expérimentale.
    fn dynamic_quantize(&mut self, level: u8) -> Result<()>;

    /// Phase de Prefill : traite `input_tokens` et renvoie les logits du dernier token.
    ///
    /// Retourne un `Vec<f32>` de taille `vocab_size`.
    fn forward_prompt(
        &mut self,
        input_tokens: &[u32],
        seq_id: u64,
        kv_manager: &mut BlockManager,
    ) -> Result<Vec<f32>>;

    /// Phase de Decode : génère les logits pour un seul token.
    ///
    /// Retourne un `Vec<f32>` de taille `vocab_size`.
    fn forward_token(
        &mut self,
        token: u32,
        seq_id: u64,
        pos: usize,
        kv_manager: &mut BlockManager,
    ) -> Result<Vec<f32>>;

    /// Inférence par lots (Continuous Batching).
    ///
    /// Retourne les logits aplatis : `[batch_size × vocab_size]`.
    fn forward_batch(
        &mut self,
        batch: &BatchInput,
        kv_manager: &mut BlockManager,
    ) -> Result<Vec<f32>>;
}

/// Modèle possédé dynamiquement.
pub type BoxedModel = Box<dyn LLMModel + Send + Sync>;
/// Modèle partagé — pour le multi-threading read-only.
pub type ArcModel = std::sync::Arc<dyn LLMModel + Send + Sync>;

/// Bloc de données optimisé pour les poids BitNet (1.58 bits).
#[derive(Debug, Clone)]
pub struct BitNetBlock {
    pub data: Vec<u8>,
    pub scales: Vec<f32>,
    pub rows: usize,
    pub cols: usize,
}
