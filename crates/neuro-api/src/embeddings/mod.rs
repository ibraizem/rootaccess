//! Embeddings — deux backends :
//!
//!   - **Candle** : modèles XLM-RoBERTa chargés depuis HuggingFace (BGE-m3,
//!     BGE-small, etc.). Utilisé par les slots `allax_embed_fast` et
//!     `allax_embed_multi`.
//!   - **GGUF** : modèles fine-tunés Liquid AI chargés via llama.cpp avec
//!     `embeddings=true`. Utilisé par le slot `ra_embed`.
//!
//! ## Architecture multi-slots (V3)
//!
//! Les modèles d'embedding ne sont **plus** un singleton global. Ils vivent
//! dans `AppState.embedding_slots: RwLock<HashMap<String, EmbeddingSlotState>>`,
//! chaque slot nommé d'après `crate::embedding_slots::SLOT_NAMES`.
//!
//! Le module expose :
//!   - `EmbeddingModel` — Candle-based (HF repo → safetensors)
//!   - `GgufEmbeddingModel` — GGUF-based (GGUF path → llama.cpp embeddings)
//!   - `embed_texts(state, texts)` — route vers le slot default du state
//!   - `embed_texts_with(state, slot_name, texts)` — slot précis
//!   - `cosine(&[f32], &[f32])` — convenience helper
//!
//! **Aucun global**. Pas de `OnceLock`, pas de `RwLock` statique. Tout traverse
//! l'`AppState` — cohérent avec le pattern `llm_slots`.

use anyhow::{anyhow, Context, Result};
use candle_core::{DType, Device, Tensor};
use candle_nn::VarBuilder;
use candle_transformers::models::xlm_roberta::{Config, XLMRobertaModel};
use hf_hub::api::tokio::{Api, ApiRepo};
use std::sync::Arc;
use std::sync::Mutex;
use tokenizers::Tokenizer;
use tracing::info;

use crate::engine::{Engine, LoadOpts};

pub struct EmbeddingModel {
    model: XLMRobertaModel,
    tokenizer: Tokenizer,
    device: Device,
    /// Dimension de sortie (1024 pour BGE-m3, 384 pour BGE-small).
    pub embedding_dim: usize,
    /// Identifiant HF du modèle chargé (pour logs et admin display).
    pub model_id: String,
}

impl EmbeddingModel {
    /// Charge le modèle depuis HF Hub (cache local `~/.cache/huggingface/`).
    /// Premier appel : download (~568 MB pour BGE-m3). Suivants : 0 download.
    ///
    /// `hf_revision` permet de pinner un commit/branch précis pour la prod.
    pub async fn load(model_id: &str, hf_revision: Option<&str>) -> Result<Self> {
        info!(
            "📥 Loading embedding model: {} (revision={})",
            model_id,
            hf_revision.unwrap_or("main")
        );
        let api = Api::new().context("hf-hub API init")?;
        let repo: ApiRepo = match hf_revision {
            Some(rev) => api.repo(hf_hub::Repo::with_revision(
                model_id.to_string(),
                hf_hub::RepoType::Model,
                rev.to_string(),
            )),
            None => api.model(model_id.to_string()),
        };

        let tokenizer_path = repo
            .get("tokenizer.json")
            .await
            .context("download tokenizer.json")?;
        let config_path = repo
            .get("config.json")
            .await
            .context("download config.json")?;
        let weights_path = match repo.get("model.safetensors").await {
            Ok(p) => p,
            Err(_) => repo
                .get("pytorch_model.bin")
                .await
                .context("download weights (safetensors ou pytorch_model.bin)")?,
        };

        let tokenizer = Tokenizer::from_file(&tokenizer_path)
            .map_err(|e| anyhow!("tokenizer parse: {e}"))?;

        let config_str = std::fs::read_to_string(&config_path)?;
        let config: Config = serde_json::from_str(&config_str).context("config.json parse")?;
        let embedding_dim = config.hidden_size;

        let device = Device::Cpu;
        let dtype = DType::F32;
        let vb = if weights_path.extension().and_then(|s| s.to_str()) == Some("safetensors") {
            unsafe { VarBuilder::from_mmaped_safetensors(&[weights_path], dtype, &device)? }
        } else {
            VarBuilder::from_pth(&weights_path, dtype, &device)?
        };
        let model = XLMRobertaModel::new(&config, vb)?;

        info!(
            "✅ Embedding model ready: {} (dim={}, device=cpu)",
            model_id, embedding_dim
        );
        Ok(Self {
            model,
            tokenizer,
            device,
            embedding_dim,
            model_id: model_id.to_string(),
        })
    }

    /// Embed un batch de textes → `Vec<Vec<f32>>` de taille `embedding_dim`.
    /// Mean-pooling sur les tokens non-pad + l2-normalize (convention BGE).
    pub fn embed_batch(&self, texts: &[&str]) -> Result<Vec<Vec<f32>>> {
        if texts.is_empty() {
            return Ok(Vec::new());
        }

        let encodings = self
            .tokenizer
            .encode_batch(texts.to_vec(), true)
            .map_err(|e| anyhow!("tokenizer encode: {e}"))?;

        let max_len = encodings.iter().map(|e| e.len()).max().unwrap_or(0);
        let batch_size = encodings.len();

        let mut input_ids: Vec<u32> = Vec::with_capacity(batch_size * max_len);
        let mut attn_mask: Vec<u32> = Vec::with_capacity(batch_size * max_len);
        let mut type_ids: Vec<u32> = Vec::with_capacity(batch_size * max_len);
        for enc in &encodings {
            let ids = enc.get_ids();
            let am = enc.get_attention_mask();
            input_ids.extend_from_slice(ids);
            attn_mask.extend_from_slice(am);
            type_ids.extend(std::iter::repeat(0u32).take(ids.len()));
            for _ in ids.len()..max_len {
                input_ids.push(1);
                attn_mask.push(0);
                type_ids.push(0);
            }
        }

        let input_ids = Tensor::from_vec(input_ids, (batch_size, max_len), &self.device)?;
        let attn_mask = Tensor::from_vec(attn_mask, (batch_size, max_len), &self.device)?;
        let type_ids = Tensor::from_vec(type_ids, (batch_size, max_len), &self.device)?;

        let hidden_states = self
            .model
            .forward(&input_ids, &attn_mask, &type_ids, None, None, None)?;

        let attn_f32 = attn_mask.to_dtype(DType::F32)?.unsqueeze(2)?;
        let summed = hidden_states.broadcast_mul(&attn_f32)?.sum(1)?;
        let counts = attn_f32.sum(1)?.clamp(1e-9, f32::INFINITY)?;
        let mean = summed.broadcast_div(&counts)?;

        let norm = mean
            .sqr()?
            .sum_keepdim(1)?
            .sqrt()?
            .clamp(1e-12, f32::INFINITY)?;
        let normalized = mean.broadcast_div(&norm)?;

        let result: Vec<Vec<f32>> = normalized.to_vec2()?;
        Ok(result)
    }
}

/// Modèle embedding chargé depuis un GGUF via llama.cpp (mode embeddings=true).
///
/// Alternative au Candle `EmbeddingModel` pour les modèles fine-tunés Liquid AI.
/// Charge un fichier GGUF via `Engine::load()` avec `embeddings=true`, puis
/// appelle `llama_get_embeddings` pour chaque texte.
pub struct GgufEmbeddingModel {
    engine: Arc<Mutex<Engine>>,
    pub embedding_dim: usize,
}

impl GgufEmbeddingModel {
    /// Charge un GGUF en mode embeddings.
    pub fn load(
        gguf_path: &str,
        n_ctx: u32,
        kv_mode: Option<&str>,
        n_seq_max: u32,
    ) -> Result<Self, String> {
        let opts = LoadOpts {
            path: gguf_path.to_string(),
            n_ctx,
            n_threads: 0,
            kv_mode: kv_mode.map(|s| s.to_string()),
            embeddings: true,
            n_seq_max,
        };
        let engine = Engine::load(&opts)?;
        let n_embd = engine.embedding_dim();
        let dim = if n_embd > 0 && n_embd < 1024 { n_embd } else { 1024 };
        Ok(Self {
            engine: Arc::new(Mutex::new(engine)),
            embedding_dim: dim,
        })
    }

    /// Embed un batch de textes → vecteurs f32 L2-normalisés, pad/trunc à 1024 dims.
    pub fn embed_batch(&self, texts: &[&str]) -> anyhow::Result<Vec<Vec<f32>>> {
        if texts.is_empty() {
            return Ok(Vec::new());
        }
        let mut engine = self.engine.lock().map_err(|e| anyhow!(e.to_string()))?;
        let results: Vec<Vec<f32>> = texts
            .iter()
            .map(|t| {
                let mut v = engine.embed(t).map_err(|e| anyhow!(e))?;
                if v.len() < 1024 {
                    v.resize(1024, 0.0);
                } else {
                    v.truncate(1024);
                }
                Ok(v)
            })
            .collect::<Result<Vec<_>>>()?;
        Ok(results)
    }
}

/// Embed un batch de textes via le **slot default** du state.
///
/// Fail-soft : si aucun slot embedding n'est configuré, retourne `Err`. Les
/// callers (search rerank, leads rank, route classify, RAG sources) doivent
/// implémenter leur propre fallback heuristique pour ne pas bloquer le
/// pipeline.
///
/// Pour `/v1/embed` (endpoint dédié), un Err se transforme en 503 avec un
/// message clair.
pub async fn embed_texts(
    state: &Arc<crate::models::AppState>,
    texts: &[&str],
) -> Result<Vec<Vec<f32>>> {
    let slot = state
        .default_embedding_slot_snapshot()
        .ok_or_else(|| {
            anyhow!(
                "Aucun slot embedding configuré. {}",
                crate::embedding_slots::public_models_help()
            )
        })?;
    embed_texts_with(state, &slot, texts).await
}

/// Embed un batch de textes via un **slot précis**.
///
/// Si le slot n'est pas chargé, tente le fallback vers les autres slots
/// `allax_embed_*` ou `ra_embed` configurés. Si aucun n'est dispo → `Err`.
pub async fn embed_texts_with(
    state: &Arc<crate::models::AppState>,
    slot_name: &str,
    texts: &[&str],
) -> Result<Vec<Vec<f32>>> {
    let slot = state
        .acquire_embedding_slot(slot_name)
        .ok_or_else(|| {
            anyhow!(
                "Slot embedding '{}' indisponible. {}",
                slot_name,
                crate::embedding_slots::public_models_help()
            )
        })?;

    if texts.is_empty() {
        return Ok(Vec::new());
    }

    let owned: Vec<String> = texts.iter().map(|s| s.to_string()).collect();
    // Le forward est CPU-bound — on l'isole sur un blocking thread pour ne
    // pas bloquer le runtime tokio.
    let result = tokio::task::spawn_blocking(move || {
        let refs: Vec<&str> = owned.iter().map(|s| s.as_str()).collect();
        slot.embed_batch(&refs)
    })
    .await??;
    Ok(result)
}

/// Cosine similarity entre deux vecteurs déjà l2-normalisés. = dot product.
pub fn cosine(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}
