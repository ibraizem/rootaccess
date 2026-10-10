//! Support de l'architecture LiquidAI LFM2 + LFM2-MoE
//! (port en Rust du `LFM2MoeModel` du `convert_hf_to_gguf.py` upstream
//! introduit par la PR ggml-org/llama.cpp#16464).
//!
//! Particularités à gérer côté safetensors → GGUF :
//!  1. Tenseurs MoE éclatés en 32 fichiers `experts.{X}.{w1,w2,w3}.weight`
//!     → stack en 3 tenseurs 3D `blk.{layer}.ffn_{gate,down,up}_exps.weight`
//!     de shape `[n_experts, dim_in, dim_out]`.
//!  2. Tenseurs `conv.conv.weight` shape `[1, A, B]` → squeeze dim 1 → `[A, B]`.
//!  3. Renames spécifiques : `feed_forward.gate` → `ffn_gate_inp`,
//!     `feed_forward.expert_bias` → `exp_probs_b.bias`, `conv.{conv,in_proj,
//!     out_proj}` → `shortconv.{conv,in_proj,out_proj}`,
//!     `embedding_norm` → `token_embd_norm`.
//!  4. KV metadata `lfm2moe.*` : `expert_count`, `expert_feed_forward_length`,
//!     `leading_dense_block_count`, `expert_gating_func`, `shortconv.l_cache`.
//!
//! Pour les couches **denses** (les `num_dense_layers` premières), le mapping
//! reste classique : `feed_forward.w{1,2,3}.weight` → `blk.X.ffn_{gate,down,up}.weight`.

use crate::error::{ConvertError, ConvertResult};
use crate::models::config::ModelConfig;
use crate::reader::sharded_safetensors::ShardedSafetensorsReader;
use crate::reader::traits::ModelReader;
use std::collections::HashMap;

/// Identifiant arch GGUF.
pub const ARCH_LFM2: &str = "lfm2";
pub const ARCH_LFM2MOE: &str = "lfm2moe";

/// Detect Lfm2 / Lfm2Moe à partir du `architectures[]` du config.json.
pub fn detect_lfm2_arch(config: &ModelConfig) -> Option<&'static str> {
    let raw = config
        .architectures
        .first()
        .map(|s| s.to_lowercase())
        .unwrap_or_default();
    if raw.contains("lfm2moe") || raw.contains("lfm2_moe") {
        Some(ARCH_LFM2MOE)
    } else if raw.contains("lfm2") {
        Some(ARCH_LFM2)
    } else {
        None
    }
}

/// Hyperparams MoE extraits de config.json (custom_fields).
#[derive(Debug, Clone)]
pub struct LfmMoeHparams {
    pub num_experts: u64,
    pub num_experts_per_tok: u64,
    pub moe_intermediate_size: u64,
    pub num_dense_layers: u64,
    pub conv_l_cache: u64,
    pub layer_types: Vec<String>,
}

impl LfmMoeHparams {
    pub fn from_config(config: &ModelConfig) -> ConvertResult<Self> {
        let cf = &config.custom_fields;
        let get_u64 = |k: &str| -> ConvertResult<u64> {
            cf.get(k)
                .and_then(|v| v.as_u64())
                .ok_or_else(|| {
                    ConvertError::InvalidInput(format!(
                        "lfm2moe: clé '{k}' manquante ou non-entière dans config.json"
                    ))
                })
        };
        let layer_types = cf
            .get("layer_types")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        Ok(Self {
            num_experts: get_u64("num_experts")?,
            num_experts_per_tok: get_u64("num_experts_per_tok")?,
            moe_intermediate_size: get_u64("moe_intermediate_size")?,
            num_dense_layers: get_u64("num_dense_layers")?,
            conv_l_cache: get_u64("conv_L_cache")?,
            layer_types,
        })
    }
}

/// Plan d'un tenseur GGUF côté output, avec sa source côté safetensors HF.
#[derive(Debug, Clone)]
pub struct LfmTensorPlan {
    /// Nom GGUF final (écrit dans le header du fichier).
    pub gguf_name: String,
    /// Forme finale (en GGUF).
    pub dims: Vec<u64>,
    /// Comment lire/assembler les données depuis le reader.
    pub source: LfmTensorSource,
}

#[derive(Debug, Clone)]
pub enum LfmTensorSource {
    /// Lookup direct par nom HF.
    Direct { hf_name: String },
    /// Charge un tenseur 3D `[1, A, B]` puis squeeze dim 0 ou 1 → 2D `[A, B]`.
    SqueezeFirst { hf_name: String },
    /// Stack de N tenseurs 2D HF en un tenseur 3D `[N, dim0, dim1]`.
    StackExperts { hf_names: Vec<String>, per_expert_dims: (u64, u64) },
}

/// Construit la liste des `LfmTensorPlan` à partir des tenseurs HF présents
/// dans le reader, en appliquant les règles de rename et de stacking.
pub fn build_lfm2moe_plans(
    reader: &ShardedSafetensorsReader,
    hparams: &LfmMoeHparams,
) -> ConvertResult<Vec<LfmTensorPlan>> {
    let names = reader.tensor_names()?;
    let n_experts = hparams.num_experts;
    let mut plans = Vec::new();
    let mut handled = std::collections::HashSet::new();

    // Regex-like : "model.layers.{X}.feed_forward.experts.{Y}.{w1|w2|w3}.weight"
    // On collecte les experts par (layer, w_name) et on émet 1 plan stack par groupe.
    let mut expert_groups: HashMap<(u64, String), Vec<(u64, String)>> = HashMap::new();
    for name in &names {
        if let Some((layer, expert_id, w_name)) = parse_expert_tensor(name) {
            handled.insert(name.clone());
            expert_groups
                .entry((layer, w_name))
                .or_default()
                .push((expert_id, name.clone()));
        }
    }
    for ((layer, w_name), mut group) in expert_groups {
        if group.len() != n_experts as usize {
            return Err(ConvertError::Internal(format!(
                "lfm2moe: layer {layer} {w_name}: {} experts trouvés, {} attendus",
                group.len(),
                n_experts
            )));
        }
        group.sort_by_key(|(id, _)| *id);
        let hf_names: Vec<String> = group.into_iter().map(|(_, n)| n).collect();
        let sample = &hf_names[0];
        let shape = reader.tensor_shape(sample)?;
        if shape.len() != 2 {
            return Err(ConvertError::Internal(format!(
                "lfm2moe: tenseur expert {sample} attendu 2D, trouvé {shape:?}"
            )));
        }
        let (d0, d1) = (shape[0], shape[1]);
        let gguf_suffix = match w_name.as_str() {
            "w1" => "ffn_gate_exps",
            "w2" => "ffn_down_exps",
            "w3" => "ffn_up_exps",
            other => {
                return Err(ConvertError::Internal(format!(
                    "lfm2moe: w_name inattendu '{other}'"
                )));
            }
        };
        plans.push(LfmTensorPlan {
            gguf_name: format!("blk.{layer}.{gguf_suffix}.weight"),
            // Convention llama.cpp Mixtral : [n_experts, dim_in, dim_out]
            // On préserve l'ordre observé en safetensors (les data sont écrits
            // séquentiellement, le concat sur axis 0 ajoute la dim n_experts).
            dims: vec![n_experts, d0, d1],
            source: LfmTensorSource::StackExperts {
                hf_names,
                per_expert_dims: (d0, d1),
            },
        });
    }

    // Tenseurs non-experts : rename direct, squeeze conv.conv.
    for name in &names {
        if handled.contains(name) {
            continue;
        }
        let plan = map_single_tensor(name, reader)?;
        plans.push(plan);
    }
    // GGUF stocke les dims en column-major (Fortran). Safetensors expose en
    // row-major C. Reverse pour tous les plans (no-op pour les 1D, swap [out,in]
    // pour 2D, [N,d0,d1] → [d1,d0,N] pour 3D experts stacks).
    for p in plans.iter_mut() {
        p.dims.reverse();
    }
    plans.sort_by(|a, b| a.gguf_name.cmp(&b.gguf_name));
    Ok(plans)
}

/// Parse "model.layers.{X}.feed_forward.experts.{Y}.{w1|w2|w3}.weight".
fn parse_expert_tensor(name: &str) -> Option<(u64, u64, String)> {
    let stripped = name.strip_prefix("model.layers.")?;
    let mut parts = stripped.split('.');
    let layer: u64 = parts.next()?.parse().ok()?;
    if parts.next()? != "feed_forward" {
        return None;
    }
    if parts.next()? != "experts" {
        return None;
    }
    let expert_id: u64 = parts.next()?.parse().ok()?;
    let w_name = parts.next()?.to_string();
    if !matches!(w_name.as_str(), "w1" | "w2" | "w3") {
        return None;
    }
    if parts.next()? != "weight" {
        return None;
    }
    Some((layer, expert_id, w_name))
}

/// Mappe un tenseur HF non-expert vers son nom GGUF + source.
fn map_single_tensor(
    hf_name: &str,
    reader: &ShardedSafetensorsReader,
) -> ConvertResult<LfmTensorPlan> {
    let shape = reader.tensor_shape(hf_name)?;
    let gguf_name = hf_to_gguf_lfm2_name(hf_name);
    // conv.conv arrive en shape [out, in, k] ou [1, A, B] selon le modèle.
    // La PR upstream fait `data_torch.squeeze(1)` → on squeeze la dim médiane si =1.
    let mut dims = shape.clone();
    let mut source = LfmTensorSource::Direct {
        hf_name: hf_name.to_string(),
    };
    if hf_name.contains("conv.conv") && dims.len() == 3 {
        // Squeeze la dimension intérieure si =1
        if dims[1] == 1 {
            dims.remove(1);
            source = LfmTensorSource::SqueezeFirst {
                hf_name: hf_name.to_string(),
            };
        }
    }
    Ok(LfmTensorPlan {
        gguf_name,
        dims,
        source,
    })
}

/// Renames spécifiques LFM2 / LFM2MOE.
pub fn hf_to_gguf_lfm2_name(hf_name: &str) -> String {
    let s = hf_name.replace("model.", "");
    let s = s.replace("layers.", "blk.");
    // Attention/Q/K/V/O + Q/K norms
    let s = s.replace("self_attn.q_proj", "attn_q");
    let s = s.replace("self_attn.k_proj", "attn_k");
    let s = s.replace("self_attn.v_proj", "attn_v");
    let s = s.replace("self_attn.o_proj", "attn_output");
    let s = s.replace("self_attn.q_norm", "attn_q_norm");
    let s = s.replace("self_attn.k_norm", "attn_k_norm");
    // ffn norm = "operator_norm" en LFM2 (mappé sur attn_norm en GGUF)
    let s = s.replace("operator_norm", "attn_norm");
    let s = s.replace("ffn_norm", "ffn_norm");
    // dense ffn (layers 0..num_dense_layers)
    let s = s.replace("feed_forward.w1", "ffn_gate");
    let s = s.replace("feed_forward.w2", "ffn_down");
    let s = s.replace("feed_forward.w3", "ffn_up");
    // MoE router + bias
    let s = s.replace("feed_forward.gate", "ffn_gate_inp");
    let s = s.replace("feed_forward.expert_bias", "exp_probs_b.bias");
    // shortconv (LFM2 hybrid layers)
    let s = s.replace("conv.conv", "shortconv.conv");
    let s = s.replace("conv.in_proj", "shortconv.in_proj");
    let s = s.replace("conv.out_proj", "shortconv.out_proj");
    // Embeddings + norm + head
    let s = s.replace("embed_tokens", "token_embd");
    let s = s.replace("embedding_norm", "token_embd_norm");
    let s = s.replace("lm_head", "output");
    s
}

/// Reader wrapper qui présente au writer la vue GGUF (noms stackés / squeezés)
/// tout en lisant les tenseurs HF en interne.
pub struct LfmMoeReader<'a> {
    inner: &'a ShardedSafetensorsReader,
    plans: Vec<LfmTensorPlan>,
    by_name: HashMap<String, usize>,
}

impl<'a> LfmMoeReader<'a> {
    pub fn new(
        inner: &'a ShardedSafetensorsReader,
        plans: Vec<LfmTensorPlan>,
    ) -> Self {
        let mut by_name = HashMap::new();
        for (i, p) in plans.iter().enumerate() {
            by_name.insert(p.gguf_name.clone(), i);
        }
        Self { inner, plans, by_name }
    }

    pub fn plans(&self) -> &[LfmTensorPlan] {
        &self.plans
    }
}

impl<'a> ModelReader for LfmMoeReader<'a> {
    fn tensor_names(&self) -> ConvertResult<Vec<String>> {
        Ok(self.plans.iter().map(|p| p.gguf_name.clone()).collect())
    }

    fn tensor_shape(&self, gguf_name: &str) -> ConvertResult<Vec<u64>> {
        let idx = self.by_name.get(gguf_name).ok_or_else(|| {
            ConvertError::Internal(format!("lfm2moe: shape inconnu pour {gguf_name}"))
        })?;
        Ok(self.plans[*idx].dims.clone())
    }

    fn load_tensor_f32(&self, gguf_name: &str) -> ConvertResult<Vec<f32>> {
        let idx = self.by_name.get(gguf_name).ok_or_else(|| {
            ConvertError::Internal(format!("lfm2moe: data inconnu pour {gguf_name}"))
        })?;
        let plan = &self.plans[*idx];
        match &plan.source {
            LfmTensorSource::Direct { hf_name } => self.inner.load_tensor_f32(hf_name),
            LfmTensorSource::SqueezeFirst { hf_name } => {
                // Le tenseur source 3D [A, 1, B] ou [1, A, B] a la même
                // séquence d'octets qu'un 2D [A, B] (squeeze d'une dim de 1
                // est une no-op sur la mémoire) → on lit tel quel.
                self.inner.load_tensor_f32(hf_name)
            }
            LfmTensorSource::StackExperts { hf_names, per_expert_dims } => {
                let (d0, d1) = *per_expert_dims;
                let total = (d0 * d1) as usize * hf_names.len();
                let mut out = Vec::with_capacity(total);
                for hf_name in hf_names {
                    let chunk = self.inner.load_tensor_f32(hf_name)?;
                    if chunk.len() != (d0 * d1) as usize {
                        return Err(ConvertError::Internal(format!(
                            "lfm2moe: stack expert {hf_name} mauvaise taille {}",
                            chunk.len()
                        )));
                    }
                    out.extend_from_slice(&chunk);
                }
                Ok(out)
            }
        }
    }

    fn load_tensor_f16(&self, gguf_name: &str) -> ConvertResult<Vec<f32>> {
        self.load_tensor_f32(gguf_name)
    }

    fn get_metadata(&self) -> ConvertResult<serde_json::Value> {
        Ok(serde_json::json!({}))
    }
}
