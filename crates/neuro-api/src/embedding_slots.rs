//! Slots embeddings publics — symétrique de `llm_slots` pour les modèles
//! d'embedding.
//!
//! L'API expose **uniquement** des noms publics stables aux callers internes :
//!   - `allax_embed_fast`  — embedding rapide (BGE-small-en-v1.5, 384-dim EN)
//!   - `allax_embed_multi` — embedding multilingue (BGE-m3, 1024-dim, 100+ langues)
//!   - `ra_embed`          — embedding via GGUF (tes modèles Liquid AI fine-tunés)
//!
//! Côté admin, chaque slot `allax_embed_*` se configure avec un **repo HF**
//! (mode Candle), tandis que `ra_embed` se configure avec un **GGUF** (mode
//! llama.cpp).
//!
//! Le caller interne (search rerank, route classify, leads rank, RAG sources)
//! ne voit **jamais** le backing model — il appelle `embed_texts(state, texts)`
//! qui route via le default slot.
//!
//! L'API publique `/v1/embed` n'expose pas de champ `model` — c'est l'admin
//! qui choisit le default via la console.
//!
//! ## Fallback chain
//!
//! Quand un caller demande un slot précis :
//!   1. Slot demandé configuré → l'utilise
//!   2. Sinon → le premier autre slot configuré (fallback inverse)
//!   3. Sinon → Err

use crate::embeddings::{EmbeddingModel, GgufEmbeddingModel};
use std::sync::Arc;

/// Noms publics des slots embeddings exposés à l'API interne.
pub const SLOT_NAMES: &[&str] = &[
    "allax_embed_fast",
    "allax_embed_multi",
    "ra_embed",
];

/// `true` si `name` est un nom de slot embedding valide.
pub fn is_valid_slot_name(name: &str) -> bool {
    SLOT_NAMES.contains(&name)
}

/// Itère sur tous les noms de slots dans l'ordre canonique sauf `current`.
pub fn other_slot_names(current: &str) -> impl Iterator<Item = &'static str> + '_ {
    SLOT_NAMES.iter().copied().filter(move |n| *n != current)
}

/// Message d'erreur user-friendly listant les slots embeddings acceptés.
pub fn public_models_help() -> String {
    format!(
        "Slots embeddings valides : {}. Chargés via l'admin console (tab Embeddings).",
        SLOT_NAMES.join(", "),
    )
}

/// Configuration d'un slot embedding.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, utoipa::ToSchema)]
pub struct EmbeddingSlotConfig {
    /// "candle" (charge un repo HF, défaut pour backward compat) ou
    /// "gguf" (charge un fichier GGUF via llama.cpp avec embeddings=true).
    #[serde(default)]
    pub mode: String,
    // ── Candle mode ──
    /// Identifiant HuggingFace du modèle (ex `BAAI/bge-m3`). Requis en mode candle.
    #[serde(default)]
    pub hf_repo: Option<String>,
    /// Révision/commit HF pinning. `None` = main branch.
    #[serde(default)]
    pub hf_revision: Option<String>,
    /// Longueur max de séquence en tokens (64..=8192). `None` = default.
    #[serde(default)]
    pub max_seq_len: Option<u32>,
    // ── GGUF mode ──
    /// Chemin vers le fichier GGUF. Requis en mode gguf.
    #[serde(default)]
    pub main_gguf_path: Option<String>,
    /// Taille du contexte (tokens). Default 4096.
    #[serde(default)]
    pub n_ctx: Option<u32>,
    /// Quantisation KV cache (ex "q8_0"). Default = f16.
    #[serde(default)]
    pub kv_mode: Option<String>,
    /// Nombre max de séquences concurrentes. Default 4.
    #[serde(default)]
    pub n_seq_max: Option<u32>,
}

impl EmbeddingSlotConfig {
    pub fn is_gguf(&self) -> bool {
        self.mode == "gguf"
    }
}

/// Variante interne du modèle embedding chargé.
pub enum EmbeddingSlotInner {
    Candle(Arc<EmbeddingModel>),
    Gguf(Arc<GgufEmbeddingModel>),
}

/// État runtime d'un slot embedding configuré.
pub struct EmbeddingSlotState {
    pub config: EmbeddingSlotConfig,
    pub inner: EmbeddingSlotInner,
}

impl EmbeddingSlotState {
    pub fn embedding_dim(&self) -> usize {
        match &self.inner {
            EmbeddingSlotInner::Candle(m) => m.embedding_dim,
            EmbeddingSlotInner::Gguf(m) => m.embedding_dim,
        }
    }

    pub fn embed_batch(&self, texts: &[&str]) -> anyhow::Result<Vec<Vec<f32>>> {
        match &self.inner {
            EmbeddingSlotInner::Candle(m) => m.embed_batch(texts),
            EmbeddingSlotInner::Gguf(m) => m.embed_batch(texts),
        }
    }
}

impl std::fmt::Debug for EmbeddingSlotState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let dim = self.embedding_dim();
        f.debug_struct("EmbeddingSlotState")
            .field("config", &self.config)
            .field("embedding_dim", &dim)
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slot_names_contains_all() {
        assert!(is_valid_slot_name("allax_embed_fast"));
        assert!(is_valid_slot_name("allax_embed_multi"));
        assert!(is_valid_slot_name("ra_embed"));
        assert!(!is_valid_slot_name("allax_embed_xl"));
        assert!(!is_valid_slot_name("bge-m3"));
        assert!(!is_valid_slot_name(""));
    }

    #[test]
    fn other_slot_names_excludes_current() {
        let names: Vec<&str> = other_slot_names("allax_embed_fast").collect();
        assert!(names.contains(&"allax_embed_multi"));
        assert!(names.contains(&"ra_embed"));
        assert!(!names.contains(&"allax_embed_fast"));

        let names: Vec<&str> = other_slot_names("ra_embed").collect();
        assert!(!names.contains(&"ra_embed"));
    }

    #[test]
    fn help_lists_all_slots() {
        let help = public_models_help();
        assert!(help.contains("allax_embed_fast"));
        assert!(help.contains("allax_embed_multi"));
        assert!(help.contains("ra_embed"));
    }

    #[test]
    fn config_default_mode_is_candle() {
        let json = r#"{"hf_repo": "BAAI/bge-m3"}"#;
        let config: EmbeddingSlotConfig = serde_json::from_str(json).unwrap();
        assert_eq!(config.mode, "candle");
        assert!(!config.is_gguf());
    }

    #[test]
    fn config_gguf_mode() {
        let json = r#"{"mode": "gguf", "main_gguf_path": "/models/test.gguf", "n_ctx": 4096}"#;
        let config: EmbeddingSlotConfig = serde_json::from_str(json).unwrap();
        assert_eq!(config.mode, "gguf");
        assert!(config.is_gguf());
        assert_eq!(config.main_gguf_path.as_deref(), Some("/models/test.gguf"));
        assert_eq!(config.n_ctx, Some(4096));
    }
}
