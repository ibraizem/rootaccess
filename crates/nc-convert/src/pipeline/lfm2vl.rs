//! Support de l'architecture LiquidAI LFM2-VL (`Lfm2VlForConditionalGeneration`).
//!
//! LFM2-VL = LFM2 text backbone (350M ou 1.6B) + SigLIP-style vision encoder
//! + 2-layer MLP projector. La conversion produit DEUX fichiers GGUF :
//!  - `<output>.gguf`         : modèle texte (arch `"lfm2"`, suit `lfm2moe` pattern)
//!  - `<output>-mmproj.gguf`  : encoder vision + projector (arch `"clip"`)
//!
//! Les KV du `mmproj.gguf` suivent la convention `clip.*` de llama.cpp upstream
//! (`oul-c/tools/mtmd/clip-impl.h:KEY_*`), avec `projector_type="lfm2"`.

use crate::error::{ConvertError, ConvertResult};
use crate::models::config::ModelConfig;
use crate::reader::sharded_safetensors::ShardedSafetensorsReader;
use crate::reader::traits::ModelReader;
use crate::pipeline::lfm2moe::{LfmTensorPlan, LfmTensorSource, hf_to_gguf_lfm2_name, ARCH_LFM2};
use crate::writer::{GgufWriter, KvArray, KvType, KvValue};
use serde_json::Value;

pub const ARCH_LFM2VL:       &str = "lfm2vl";   // notre tag interne
pub const ARCH_LFM2VL_CLIP:  &str = "clip";     // arch GGUF pour le mmproj
pub const PROJECTOR_TYPE_LFM2: &str = "lfm2";

/// Detect `Lfm2VlForConditionalGeneration` à partir du config.json.
pub fn detect_lfm2vl_arch(config: &ModelConfig) -> bool {
    config.architectures
        .iter()
        .any(|s| {
            let l = s.to_lowercase();
            l.contains("lfm2vl") || l == "lfm2vlforconditionalgeneration"
                || (l.contains("lfm2") && l.contains("vl") && l.contains("forconditionalgeneration"))
        })
}

#[derive(Debug, Clone)]
pub struct LfmVlHparams {
    // Texte (extrait de config.text_config)
    pub text_hidden_size: u64,
    pub text_intermediate_size: u64,
    pub text_num_layers: u64,
    pub text_num_heads: u64,
    pub text_num_kv_heads: u64,
    pub text_max_pos: u64,
    pub text_vocab_size: u64,
    pub text_norm_eps: f32,
    pub text_rope_theta: f32,
    pub text_conv_l_cache: u64,
    pub text_layer_types: Vec<String>,
    // Vision
    pub vision_hidden_size: u64,
    pub vision_intermediate_size: u64,
    pub vision_num_layers: u64,
    pub vision_num_heads: u64,
    pub vision_image_size: u64,
    pub vision_patch_size: u64,
    pub vision_layer_norm_eps: f32,
    pub vision_feature_layer: i64,
    // Projector / multimodal
    pub projector_hidden_size: u64,
    pub image_token_id: u64,
    pub min_image_tokens: u64,
    pub max_image_tokens: u64,
    pub downsample_factor: u64,
    pub min_tiles: u64,
    pub max_tiles: u64,
    pub tile_size: u64,
}

impl LfmVlHparams {
    pub fn from_config(config: &ModelConfig) -> ConvertResult<Self> {
        // `config.custom_fields` est un HashMap<String, Value>. On le convertit
        // en `Value::Object` pour uniformiser l'accès avec text_config/vision_config
        // qui sont eux des `Value`.
        let cf_val: Value = Value::Object(
            config.custom_fields.iter().map(|(k, v)| (k.clone(), v.clone())).collect()
        );
        let get_u64 = |obj: &Value, k: &str| -> Option<u64> {
            obj.get(k).and_then(|v| v.as_u64())
        };
        let get_i64 = |obj: &Value, k: &str| -> Option<i64> {
            obj.get(k).and_then(|v| v.as_i64())
        };
        let get_f32 = |obj: &Value, k: &str| -> Option<f32> {
            obj.get(k).and_then(|v| v.as_f64()).map(|f| f as f32)
        };

        let text_cfg = cf_val.get("text_config").cloned().ok_or_else(||
            ConvertError::InvalidInput("lfm2vl: config.text_config manquant".into()))?;
        let vision_cfg = cf_val.get("vision_config")
            .cloned()
            .unwrap_or_else(|| Value::Object(Default::default()));

        // Layer types pour conv vs full_attention (defaults LFM2 350M : 16 couches mixées).
        let layer_types = text_cfg.get("layer_types")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(|x| x.as_str().map(String::from)).collect())
            .unwrap_or_default();

        let rope_theta = text_cfg.get("rope_parameters")
            .and_then(|v| v.get("rope_theta"))
            .and_then(|v| v.as_f64())
            .map(|f| f as f32)
            .or_else(|| get_f32(&text_cfg, "rope_theta"))
            .unwrap_or(1_000_000.0);

        Ok(Self {
            // Text
            text_hidden_size: get_u64(&text_cfg, "hidden_size")
                .ok_or_else(|| ConvertError::InvalidInput("text_config.hidden_size manquant".into()))?,
            text_intermediate_size: get_u64(&text_cfg, "intermediate_size").unwrap_or(0),
            text_num_layers: get_u64(&text_cfg, "num_hidden_layers")
                .ok_or_else(|| ConvertError::InvalidInput("text_config.num_hidden_layers manquant".into()))?,
            text_num_heads: get_u64(&text_cfg, "num_attention_heads").unwrap_or(16),
            text_num_kv_heads: get_u64(&text_cfg, "num_key_value_heads").unwrap_or(8),
            text_max_pos: get_u64(&text_cfg, "max_position_embeddings").unwrap_or(128_000),
            text_vocab_size: get_u64(&text_cfg, "vocab_size").unwrap_or(65536),
            text_norm_eps: get_f32(&text_cfg, "norm_eps").or_else(|| get_f32(&text_cfg, "rms_norm_eps")).unwrap_or(1e-5),
            text_rope_theta: rope_theta,
            text_conv_l_cache: get_u64(&text_cfg, "conv_L_cache").unwrap_or(3),
            text_layer_types: layer_types,
            // Vision (top-level + vision_config)
            vision_hidden_size: get_u64(&vision_cfg, "hidden_size").unwrap_or(768),
            vision_intermediate_size: get_u64(&vision_cfg, "intermediate_size").unwrap_or(3072),
            vision_num_layers: get_u64(&vision_cfg, "num_hidden_layers").unwrap_or(12),
            vision_num_heads: get_u64(&vision_cfg, "num_attention_heads").unwrap_or(12),
            vision_image_size: get_u64(&cf_val, "tile_size")
                .or_else(|| get_u64(&vision_cfg, "image_size"))
                .unwrap_or(256),
            vision_patch_size: get_u64(&cf_val, "encoder_patch_size")
                .or_else(|| get_u64(&vision_cfg, "patch_size"))
                .unwrap_or(16),
            vision_layer_norm_eps: get_f32(&vision_cfg, "layer_norm_eps").unwrap_or(1e-6),
            vision_feature_layer: get_i64(&cf_val, "vision_feature_layer").unwrap_or(-1),
            // Projector / multimodal — top-level
            projector_hidden_size: get_u64(&cf_val, "projector_hidden_size").unwrap_or(2048),
            image_token_id: get_u64(&cf_val, "image_token_id").unwrap_or(396),
            min_image_tokens: get_u64(&cf_val, "min_image_tokens").unwrap_or(64),
            max_image_tokens: get_u64(&cf_val, "max_image_tokens").unwrap_or(256),
            downsample_factor: get_u64(&cf_val, "downsample_factor").unwrap_or(2),
            min_tiles: get_u64(&cf_val, "min_tiles").unwrap_or(2),
            max_tiles: get_u64(&cf_val, "max_tiles").unwrap_or(10),
            tile_size: get_u64(&cf_val, "tile_size").unwrap_or(512),
        })
    }
}

// ─── Plans texte ─────────────────────────────────────────────────────
// Les tenseurs HF ont le préfixe `model.language_model.*`. On strip d'abord
// `model.language_model.` puis on applique le mapping LFM2 standard. Renames
// supplémentaires : `self_attn.out_proj` → `attn_output`, `q_layernorm` →
// `attn_q_norm`, `k_layernorm` → `attn_k_norm`.

pub fn build_lfm2vl_text_plans(
    reader: &ShardedSafetensorsReader,
) -> ConvertResult<Vec<LfmTensorPlan>> {
    let names = reader.tensor_names()?;
    let mut plans = Vec::new();
    for name in &names {
        // Garde uniquement les tenseurs texte (language_model.*). Les autres
        // (vision_tower, multi_modal_projector) sortent dans le mmproj.
        if !name.starts_with("model.language_model.") {
            continue;
        }
        let shape = reader.tensor_shape(name)?;
        // Strip "model.language_model." → "model." pour pouvoir réutiliser
        // hf_to_gguf_lfm2_name qui strip "model." en début.
        let stripped = format!("model.{}", &name["model.language_model.".len()..]);
        let mut gguf_name = hf_to_gguf_lfm2_name(&stripped);
        // Renames spécifiques LFM2-VL (vs LFM2 standard) :
        gguf_name = gguf_name.replace("self_attn.out_proj", "attn_output");
        gguf_name = gguf_name.replace("self_attn.q_layernorm", "attn_q_norm");
        gguf_name = gguf_name.replace("self_attn.k_layernorm", "attn_k_norm");

        let mut dims = shape.clone();
        let mut source = LfmTensorSource::Direct { hf_name: name.clone() };
        if name.contains("conv.conv") && dims.len() == 3 && dims[1] == 1 {
            dims.remove(1);
            source = LfmTensorSource::SqueezeFirst { hf_name: name.clone() };
        }
        plans.push(LfmTensorPlan { gguf_name, dims, source });
    }
    // Reverse dims pour GGUF column-major.
    for p in plans.iter_mut() {
        p.dims.reverse();
    }
    plans.sort_by(|a, b| a.gguf_name.cmp(&b.gguf_name));
    Ok(plans)
}

// ─── Plans mmproj (vision_tower + multi_modal_projector) ─────────────

pub fn build_lfm2vl_mmproj_plans(
    reader: &ShardedSafetensorsReader,
) -> ConvertResult<Vec<LfmTensorPlan>> {
    let names = reader.tensor_names()?;
    let mut plans = Vec::new();

    for name in &names {
        let is_vision = name.starts_with("model.vision_tower.");
        let is_proj   = name.starts_with("model.multi_modal_projector.");
        if !is_vision && !is_proj {
            continue;
        }
        let shape = reader.tensor_shape(name)?;
        let gguf_name = if is_vision {
            hf_vision_to_gguf(name)?
        } else {
            hf_projector_to_gguf(name)?
        };

        // patch_embedding.weight : HF shape [out, k*k*3] → GGUF veut [out, 3, k, k]
        // (les bytes sont identiques sous reshape, on note juste les dims finales).
        let mut dims = shape.clone();
        let mut source = LfmTensorSource::Direct { hf_name: name.clone() };
        if name.ends_with("embeddings.patch_embedding.weight") && dims.len() == 2 {
            // shape HF observée: [out, in] où in = patch*patch*channels
            // Format CLIP llama.cpp : conv2d kernel [out, channels, kh, kw]
            // → 4D dims. Les bytes sont row-major et déjà ordonnés correctement.
            // (LFM2-VL: out=768, patch=16, channels=3 → in=768 = 16*16*3)
            let out = dims[0];
            let in_ = dims[1];
            if in_ == 16 * 16 * 3 {
                dims = vec![out, 3, 16, 16];
                source = LfmTensorSource::SqueezeFirst { hf_name: name.clone() };
            }
        }

        plans.push(LfmTensorPlan { gguf_name, dims, source });
    }
    for p in plans.iter_mut() {
        p.dims.reverse();
    }
    plans.sort_by(|a, b| a.gguf_name.cmp(&b.gguf_name));
    Ok(plans)
}

/// `model.vision_tower.vision_model.X` → nom GGUF clip `v.*`.
fn hf_vision_to_gguf(hf: &str) -> ConvertResult<String> {
    let s = hf.strip_prefix("model.vision_tower.vision_model.")
        .ok_or_else(|| ConvertError::Internal(format!("vision tensor name pas attendu: {hf}")))?;

    // Embeddings → v.patch_embd / v.position_embd
    if s == "embeddings.patch_embedding.weight" { return Ok("v.patch_embd.weight".into()); }
    if s == "embeddings.patch_embedding.bias"   { return Ok("v.patch_embd.bias".into()); }
    if s == "embeddings.position_embedding.weight" { return Ok("v.position_embd.weight".into()); }

    // Post-encoder norm (SigLIP post_layernorm)
    if s == "post_layernorm.weight" { return Ok("v.post_ln.weight".into()); }
    if s == "post_layernorm.bias"   { return Ok("v.post_ln.bias".into()); }

    // Encoder layers : encoder.layers.N.X → v.blk.N.X
    if let Some(rest) = s.strip_prefix("encoder.layers.") {
        let mut it = rest.splitn(2, '.');
        let n: u64 = it.next()
            .and_then(|x| x.parse().ok())
            .ok_or_else(|| ConvertError::Internal(format!("layer idx pas parsable dans {hf}")))?;
        let suffix = it.next().unwrap_or("");
        let mapped = match suffix {
            "layer_norm1.weight"          => "ln1.weight",
            "layer_norm1.bias"            => "ln1.bias",
            "layer_norm2.weight"          => "ln2.weight",
            "layer_norm2.bias"            => "ln2.bias",
            "self_attn.q_proj.weight"     => "attn_q.weight",
            "self_attn.q_proj.bias"       => "attn_q.bias",
            "self_attn.k_proj.weight"     => "attn_k.weight",
            "self_attn.k_proj.bias"       => "attn_k.bias",
            "self_attn.v_proj.weight"     => "attn_v.weight",
            "self_attn.v_proj.bias"       => "attn_v.bias",
            "self_attn.out_proj.weight"   => "attn_out.weight",
            "self_attn.out_proj.bias"     => "attn_out.bias",
            "mlp.fc1.weight"              => "ffn_up.weight",
            "mlp.fc1.bias"                => "ffn_up.bias",
            "mlp.fc2.weight"              => "ffn_down.weight",
            "mlp.fc2.bias"                => "ffn_down.bias",
            other => return Err(ConvertError::Internal(format!(
                "vision encoder suffix inattendu: {other} (full={hf})"
            ))),
        };
        return Ok(format!("v.blk.{n}.{mapped}"));
    }

    Err(ConvertError::Internal(format!("vision tensor non mappé: {hf}")))
}

/// `model.multi_modal_projector.linear_{1|2}.{weight|bias}` → `mm.{1|2}.{weight|bias}`.
/// Le loader `clip.cpp` upstream PROJECTOR_TYPE_LFM2 fait `get_tensor(TN_LLAVA_PROJ, 1)`
/// (= `mm.1.weight/bias`) puis `get_tensor(TN_LLAVA_PROJ, 2)` (= `mm.2.weight/bias`).
/// L'index commence à 1, pas 0.
fn hf_projector_to_gguf(hf: &str) -> ConvertResult<String> {
    let s = hf.strip_prefix("model.multi_modal_projector.")
        .ok_or_else(|| ConvertError::Internal(format!("projector name pas attendu: {hf}")))?;
    Ok(match s {
        "linear_1.weight" => "mm.1.weight".into(),
        "linear_1.bias"   => "mm.1.bias".into(),
        "linear_2.weight" => "mm.2.weight".into(),
        "linear_2.bias"   => "mm.2.bias".into(),
        other => return Err(ConvertError::Internal(format!(
            "projector suffix inattendu: {other} (full={hf})"
        ))),
    })
}

// ─── KV writers ─────────────────────────────────────────────────────

/// KV pour le fichier texte. `general.architecture = "lfm2"` (réutilise le
/// reader/inférence LFM2 existant — pas besoin d'arch spécifique vu que le
/// backbone est strictement LFM2).
pub fn write_lfm2vl_text_kv(writer: &mut GgufWriter, _config: &ModelConfig, hp: &LfmVlHparams) {
    let arch = ARCH_LFM2;
    writer.set_kv("general.architecture", KvValue::String(arch.into()));
    writer.set_kv("general.name", KvValue::String("LFM2-VL".into()));

    writer.set_kv(format!("{arch}.context_length"),       KvValue::U32(hp.text_max_pos as u32));
    writer.set_kv(format!("{arch}.embedding_length"),     KvValue::U32(hp.text_hidden_size as u32));
    writer.set_kv(format!("{arch}.block_count"),          KvValue::U32(hp.text_num_layers as u32));
    writer.set_kv(format!("{arch}.feed_forward_length"),  KvValue::U32(hp.text_intermediate_size as u32));
    writer.set_kv(format!("{arch}.attention.head_count"), KvValue::U32(hp.text_num_heads as u32));
    // Topologie hybride LFM2 : conv layers (recurrent) + attention layers.
    // Le loader `oul-c` détermine `is_recurrent(il)` via `n_head_kv(il) == 0`
    // (llama-model.cpp:2643). On émet donc une ARRAY u32 de longueur n_layer
    // avec 0 pour les couches conv et `text_num_kv_heads` (typiquement 8)
    // pour les couches attention. Source : `text_config.layer_types`.
    let kv_per_layer: Vec<KvValue> = hp.text_layer_types
        .iter()
        .map(|t| {
            if t == "conv" {
                KvValue::U32(0)
            } else {
                KvValue::U32(hp.text_num_kv_heads as u32)
            }
        })
        .collect();
    if kv_per_layer.is_empty() {
        // Fallback (config sans layer_types) : scalaire u32 = num_kv_heads.
        writer.set_kv(format!("{arch}.attention.head_count_kv"), KvValue::U32(hp.text_num_kv_heads as u32));
    } else {
        let arr = KvArray { elem_type: KvType::U32, items: kv_per_layer };
        writer.set_kv(format!("{arch}.attention.head_count_kv"), KvValue::Array(Box::new(arr)));
    }
    writer.set_kv(format!("{arch}.attention.layer_norm_rms_epsilon"), KvValue::F32(hp.text_norm_eps));
    writer.set_kv(format!("{arch}.rope.freq_base"),       KvValue::F32(hp.text_rope_theta));
    writer.set_kv(format!("{arch}.vocab_size"),           KvValue::U32(hp.text_vocab_size as u32));
    writer.set_kv(format!("{arch}.shortconv.l_cache"),    KvValue::U32(hp.text_conv_l_cache as u32));

    // NOTE : on n'écrit PAS `lfm2.layer_types`. Le golden upstream ne l'écrit
    // pas non plus. Llama.cpp détermine conv vs attention par la *présence*
    // des tenseurs `blk.X.attn_q.weight` à l'init — robuste et sans KV custom.
    // Écrire un array string ici fait paniquer le loader (qui peut alors
    // chercher `attn_q_norm` sur des couches conv → "missing tensor").
}

/// KV pour le fichier mmproj. `general.architecture = "clip"`. Suit la
/// convention `oul-c/tools/mtmd/clip-impl.h:KEY_*`.
pub fn write_lfm2vl_mmproj_kv(writer: &mut GgufWriter, _config: &ModelConfig, hp: &LfmVlHparams) {
    writer.set_kv("general.architecture", KvValue::String(ARCH_LFM2VL_CLIP.into()));
    writer.set_kv("general.name", KvValue::String("LFM2-VL MMProj".into()));

    // Globals clip
    writer.set_kv("clip.has_vision_encoder", KvValue::Bool(true));
    writer.set_kv("clip.has_audio_encoder",  KvValue::Bool(false));
    writer.set_kv("clip.projector_type",     KvValue::String(PROJECTOR_TYPE_LFM2.into()));
    writer.set_kv("clip.use_gelu",           KvValue::Bool(true));
    writer.set_kv("clip.use_silu",           KvValue::Bool(false));

    // Vision hparams
    let v_n_block = (hp.vision_num_layers as i64) - (-hp.vision_feature_layer + 1).max(0);
    let v_n_block = v_n_block.max(1) as u32;
    writer.set_kv("clip.vision.embedding_length",    KvValue::U32(hp.vision_hidden_size as u32));
    writer.set_kv("clip.vision.feed_forward_length", KvValue::U32(hp.vision_intermediate_size as u32));
    writer.set_kv("clip.vision.block_count",         KvValue::U32(v_n_block));
    writer.set_kv("clip.vision.projection_dim",      KvValue::U32(hp.text_hidden_size as u32));
    writer.set_kv("clip.vision.attention.head_count", KvValue::U32(hp.vision_num_heads as u32));
    writer.set_kv("clip.vision.attention.layer_norm_epsilon", KvValue::F32(hp.vision_layer_norm_eps));
    writer.set_kv("clip.vision.image_size",          KvValue::U32(hp.vision_image_size as u32));
    writer.set_kv("clip.vision.patch_size",          KvValue::U32(hp.vision_patch_size as u32));
    writer.set_kv("clip.vision.projector.scale_factor", KvValue::U32(hp.downsample_factor as u32));

    // Multi-image / multi-tile (LFM2-VL spécifique)
    writer.set_kv("clip.vision.preproc_min_tiles", KvValue::U32(hp.min_tiles as u32));
    writer.set_kv("clip.vision.preproc_max_tiles", KvValue::U32(hp.max_tiles as u32));
    writer.set_kv("clip.vision.preproc_image_size", KvValue::U32(hp.tile_size as u32));
    let min_pixels = (hp.min_image_tokens * (hp.vision_patch_size * hp.vision_patch_size) * (hp.downsample_factor * hp.downsample_factor)) as u32;
    let max_pixels = (hp.max_image_tokens * (hp.vision_patch_size * hp.vision_patch_size) * (hp.downsample_factor * hp.downsample_factor)) as u32;
    writer.set_kv("clip.vision.image_min_pixels", KvValue::U32(min_pixels));
    writer.set_kv("clip.vision.image_max_pixels", KvValue::U32(max_pixels));

    // Image mean/std SigLIP standard
    let mean_arr = KvArray {
        elem_type: KvType::F32,
        items: vec![KvValue::F32(0.5), KvValue::F32(0.5), KvValue::F32(0.5)],
    };
    let std_arr = KvArray {
        elem_type: KvType::F32,
        items: vec![KvValue::F32(0.5), KvValue::F32(0.5), KvValue::F32(0.5)],
    };
    writer.set_kv("clip.vision.image_mean", KvValue::Array(Box::new(mean_arr)));
    writer.set_kv("clip.vision.image_std",  KvValue::Array(Box::new(std_arr)));

    // Indices LFM2 spécifiques pour le reader llama (image_token_id, etc.)
    writer.set_kv("clip.vision.image_token_id", KvValue::U32(hp.image_token_id as u32));
}
