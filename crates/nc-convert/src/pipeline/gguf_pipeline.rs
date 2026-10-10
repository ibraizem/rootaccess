use crate::error::ConvertResult;
use crate::models::ModelConfig;
use crate::pipeline::lfm2moe::{
    build_lfm2moe_plans, detect_lfm2_arch, LfmMoeHparams, ARCH_LFM2MOE,
};
use crate::pipeline::lfm2vl::{
    build_lfm2vl_mmproj_plans, build_lfm2vl_text_plans, detect_lfm2vl_arch, write_lfm2vl_mmproj_kv,
    write_lfm2vl_text_kv, LfmVlHparams,
};
use crate::reader::{ModelReader, SafetensorsReader, ShardedSafetensorsReader};
use crate::tokenizer::GgufTokenizer;
use crate::writer::{GgufWriter, KvValue, TensorPlan, TensorSource, WriteDtype};
use std::path::Path;

pub struct GgufConvertOpts {
    pub dtype: WriteDtype,
    pub include_tokenizer: bool,
}

impl Default for GgufConvertOpts {
    fn default() -> Self {
        Self {
            dtype: WriteDtype::F16,
            include_tokenizer: true,
        }
    }
}

pub fn safetensors_to_gguf(
    model_path: &Path,
    config: &ModelConfig,
    opts: GgufConvertOpts,
    output_path: &Path,
) -> ConvertResult<()> {
    let arch = guess_arch(config);

    let mut writer = GgufWriter::new();
    let model_name = derive_model_name(model_path);
    let file_type = write_dtype_to_file_type(opts.dtype);
    write_general_kv(&mut writer, &arch, config, model_name.as_deref(), file_type);
    write_arch_kv(&mut writer, &arch, config);

    let tokenizer_dir = if model_path.is_dir() {
        Some(model_path.to_path_buf())
    } else {
        model_path.parent().map(|p| p.to_path_buf())
    };
    if opts.include_tokenizer {
        if let Some(dir) = &tokenizer_dir {
            match GgufTokenizer::from_hf_dir(dir) {
                Ok(mut tk) => {
                    tk.pad_to_vocab_size(config.vocab_size as usize);
                    tk.write_kv(&mut writer);
                }
                Err(e) => {
                    log::warn!("Tokenizer absent ou invalide: {e}");
                }
            }
        }
    }

    if model_path.is_dir() {
        let reader = ShardedSafetensorsReader::from_dir(model_path)?;
        // Branche dédiée LFM2-VL : produit DEUX fichiers (texte + mmproj).
        // Convention: si output_path = "X.gguf" → écrit "X.gguf" (texte) +
        // "X-mmproj.gguf" (vision encoder + projector).
        if detect_lfm2vl_arch(config) {
            return convert_lfm2vl(model_path, &reader, config, opts, output_path);
        }
        // Branche dédiée LFM2-MoE (stacking experts + KV custom)
        if arch == ARCH_LFM2MOE {
            let hp = LfmMoeHparams::from_config(config)?;
            write_lfm2moe_kv(&mut writer, config, &hp);
            let plans = build_lfm2moe_plans(&reader, &hp)?;
            for p in &plans {
                // Convertir LfmTensorSource → TensorSource (du writer)
                use crate::pipeline::lfm2moe::LfmTensorSource;
                let source = match &p.source {
                    LfmTensorSource::Direct { hf_name } => TensorSource::Direct(hf_name.clone()),
                    LfmTensorSource::SqueezeFirst { hf_name } => TensorSource::Reshape {
                        hf_name: hf_name.clone(),
                    },
                    LfmTensorSource::StackExperts { hf_names, per_expert_dims } => {
                        TensorSource::Stack {
                            hf_names: hf_names.clone(),
                            per_expert_dims: *per_expert_dims,
                        }
                    }
                };
                writer.add_tensor(TensorPlan {
                    name: p.gguf_name.clone(),
                    dims: p.dims.clone(),
                    dtype: opts.dtype,
                    source,
                });
            }
            // Plus besoin du wrapper LfmMoeReader : le writer résout directement
            // via plan.source → reader (qui indexe par nom HF).
            writer.write(&reader, output_path)?;
            return Ok(());
        }
        let names = reader.tensor_names()?;
        for name in &names {
            let mut dims = reader.tensor_shape(name)?;
            dims.reverse();
            let gguf_name = hf_to_gguf_tensor_name(name, &arch);
            let source = qk_aware_source(name, &gguf_name, &arch, config);
            writer.add_tensor(TensorPlan {
                dtype: per_tensor_dtype(&gguf_name, opts.dtype),
                name: gguf_name,
                dims,
                source,
            });
        }
        writer.write(&reader, output_path)?;
    } else {
        let reader = SafetensorsReader::from_path(model_path)?;
        let names = reader.tensor_names()?;
        for name in &names {
            let mut dims = reader.tensor_shape(name)?;
            dims.reverse();
            let gguf_name = hf_to_gguf_tensor_name(name, &arch);
            let source = qk_aware_source(name, &gguf_name, &arch, config);
            writer.add_tensor(TensorPlan {
                dtype: per_tensor_dtype(&gguf_name, opts.dtype),
                name: gguf_name,
                dims,
                source,
            });
        }
        writer.write(&reader, output_path)?;
    }
    Ok(())
}

/// Pour les architectures `llama` (incluant Mistral) qui utilisent la
/// convention RoPE interleaved côté HF, applique la permutation Q/K
/// qui désentrelace les axes vers la convention sequential de llama.cpp.
///
/// Cf. `convert_hf_to_gguf.py::LlamaModel.permute` (ligne ~2882). Sans cette
/// permutation, les têtes d'attention Q et K sont rotées dans le mauvais
/// ordre par RoPE à l'inférence → le modèle hallucine. Tous les tenseurs
/// non-Q/K ainsi que les modèles non-llama (qwen, gemma, lfm2, ...) restent
/// en `TensorSource::Direct`.
fn qk_aware_source(
    hf_name: &str,
    gguf_name: &str,
    arch: &str,
    config: &ModelConfig,
) -> TensorSource {
    if arch != "llama" {
        return TensorSource::Direct(hf_name.to_string());
    }
    let is_q = gguf_name.ends_with("attn_q.weight") || gguf_name.ends_with("attn_q.bias");
    let is_k = gguf_name.ends_with("attn_k.weight") || gguf_name.ends_with("attn_k.bias");
    if !is_q && !is_k {
        return TensorSource::Direct(hf_name.to_string());
    }
    let n_head = if is_q {
        config.num_attention_heads as usize
    } else {
        // GQA : n_head_kv peut être < n_head ; sinon ils sont égaux.
        config.num_key_value_heads as usize
    };
    if n_head == 0 {
        return TensorSource::Direct(hf_name.to_string());
    }
    TensorSource::PermuteQK {
        hf_name: hf_name.to_string(),
        n_head,
    }
}

/// Convention llama.cpp : les *_norm.weight sont TOUJOURS en F32, peu importe le
/// dtype global. Le runtime crashe avec "binary_op f32+f16 unsupported" sinon.
/// Pour LFM2 hybrid : `shortconv.conv.weight` doit aussi être F32 (kernel
/// `conv1d` exige `nb[0] == sizeof(float)`, ggml-cpu/ops.cpp:9297).
/// Pour CLIP vision : `v.position_embd.weight` doit être F32 — `ggml_interpolate`
/// (resize des position embeddings pour images de tailles variables) ne
/// supporte que f32.
fn per_tensor_dtype(gguf_name: &str, default: WriteDtype) -> WriteDtype {
    let n = gguf_name;
    let is_norm = n.ends_with("_norm.weight")
        || n.ends_with(".norm.weight")
        || n == "output_norm.weight";
    let is_lfm2_conv = n.contains(".shortconv.conv.");
    let is_vision_pos_embd = n == "v.position_embd.weight";
    if is_norm || is_lfm2_conv || is_vision_pos_embd {
        WriteDtype::F32
    } else {
        default
    }
}

fn guess_arch(config: &ModelConfig) -> String {
    if let Some(a) = detect_lfm2_arch(config) {
        return a.to_string();
    }
    let raw = config
        .architectures
        .first()
        .map(|s| s.to_lowercase())
        .unwrap_or_default();
    // Variantes spécifiques d'abord (plus précises avant plus génériques)
    if raw.contains("qwen3") {
        return "qwen3".into();
    }
    if raw.contains("qwen2") {
        return "qwen2".into();
    }
    if raw.contains("gemma3") {
        return "gemma3".into();
    }
    if raw.contains("gemma2") {
        return "gemma2".into();
    }
    if raw.contains("gemma") {
        return "gemma".into();
    }
    if raw.contains("phi3") || raw.contains("phi-3") {
        return "phi3".into();
    }
    if raw.contains("phi") {
        return "phi3".into();
    }
    if raw.contains("llama") || raw.contains("mistral") {
        return "llama".into();
    }
    raw
}

/// Pipeline complet LFM2-VL : 2 sorties (texte + mmproj).
/// Convention : `output_path = "X.gguf"` → écrit `X.gguf` + `X-mmproj.gguf`.
fn convert_lfm2vl(
    model_path: &Path,
    reader: &ShardedSafetensorsReader,
    config: &ModelConfig,
    opts: GgufConvertOpts,
    output_path: &Path,
) -> ConvertResult<()> {
    let mut hp = LfmVlHparams::from_config(config)?;

    // LFM2 utilise `block_auto_adjust_ff_dim=true` : l'intermediate déclaré
    // dans config.text_config.intermediate_size (ex 6656) est ajusté au
    // chargement via formule `multiple_of * ceil(2*ff/3 * mult / multiple_of)`.
    // La valeur réelle est dans la shape du tenseur `feed_forward.w1.weight`.
    // On override hp.text_intermediate_size depuis la shape réelle.
    if let Ok(shape) = reader.tensor_shape("model.language_model.layers.0.feed_forward.w1.weight") {
        if shape.len() == 2 && shape[0] > 0 {
            hp.text_intermediate_size = shape[0]; // HF row-major: [out, in] → out = real ff
        }
    }

    // 1) Fichier texte
    let mut text_writer = GgufWriter::new();
    write_lfm2vl_text_kv(&mut text_writer, config, &hp);
    // Tokenizer : LFM2-VL utilise le tokenizer du backbone texte LFM2 (BPE).
    // Sans ce bloc, `llama_model_load` rejette le GGUF avec "key not found:
    // tokenizer.ggml.model".
    if opts.include_tokenizer {
        let tokenizer_dir = if model_path.is_dir() {
            Some(model_path.to_path_buf())
        } else {
            model_path.parent().map(|p| p.to_path_buf())
        };
        if let Some(dir) = &tokenizer_dir {
            match GgufTokenizer::from_hf_dir(dir) {
                Ok(mut tk) => {
                    tk.pad_to_vocab_size(hp.text_vocab_size as usize);
                    tk.write_kv(&mut text_writer);
                }
                Err(e) => {
                    log::warn!("LFM2-VL: tokenizer absent ou invalide: {e}");
                }
            }
        }
    }
    for p in build_lfm2vl_text_plans(reader)? {
        let source = match p.source {
            crate::pipeline::lfm2moe::LfmTensorSource::Direct { hf_name } =>
                TensorSource::Direct(hf_name),
            crate::pipeline::lfm2moe::LfmTensorSource::SqueezeFirst { hf_name } =>
                TensorSource::Reshape { hf_name },
            crate::pipeline::lfm2moe::LfmTensorSource::StackExperts { .. } =>
                return Err(crate::error::ConvertError::Internal(
                    "lfm2vl: stack experts inattendu côté texte".into())),
        };
        text_writer.add_tensor(TensorPlan {
            dtype: per_tensor_dtype(&p.gguf_name, opts.dtype),
            name: p.gguf_name,
            dims: p.dims,
            source,
        });
    }
    text_writer.write(reader, output_path)?;

    // 2) Fichier mmproj (suffix "-mmproj.gguf")
    // ATTENTION : le mmproj DOIT être F32 entièrement. Le graphe clip vision
    // mélange add/mul entre tenseurs f32 (position_embd, embd_norm) et les
    // weights des layers → `binary_op: unsupported types f32+f16`. Le golden
    // upstream LiquidAI émet F32 partout pour le mmproj — on suit la convention.
    let mmproj_path = mmproj_output_path(output_path);
    let mut vw = GgufWriter::new();
    write_lfm2vl_mmproj_kv(&mut vw, config, &hp);
    for p in build_lfm2vl_mmproj_plans(reader)? {
        let source = match p.source {
            crate::pipeline::lfm2moe::LfmTensorSource::Direct { hf_name } =>
                TensorSource::Direct(hf_name),
            crate::pipeline::lfm2moe::LfmTensorSource::SqueezeFirst { hf_name } =>
                TensorSource::Reshape { hf_name },
            crate::pipeline::lfm2moe::LfmTensorSource::StackExperts { .. } =>
                return Err(crate::error::ConvertError::Internal(
                    "lfm2vl: stack experts inattendu côté mmproj".into())),
        };
        vw.add_tensor(TensorPlan {
            dtype: WriteDtype::F32, // override : mmproj toujours F32
            name: p.gguf_name,
            dims: p.dims,
            source,
        });
    }
    vw.write(reader, &mmproj_path)?;
    Ok(())
}

/// Transforme `path/lfm2vl.gguf` → `path/lfm2vl-mmproj.gguf`. Si le path n'a
/// pas d'extension `.gguf`, on append `-mmproj.gguf`.
fn mmproj_output_path(output_path: &Path) -> std::path::PathBuf {
    let stem = output_path.file_stem().map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "model".into());
    let parent = output_path.parent().unwrap_or_else(|| Path::new("."));
    parent.join(format!("{stem}-mmproj.gguf"))
}

/// KV metadata spécifiques à `lfm2moe.*` (en plus des KV génériques arch).
fn write_lfm2moe_kv(w: &mut GgufWriter, config: &ModelConfig, hp: &LfmMoeHparams) {
    let arch = "lfm2moe";
    // LFM2-MoE n'expose pas le dtype dans cette fonction (legacy) — on
    // garde MOSTLY_F16 par défaut, à raffiner si nécessaire.
    write_general_kv(w, arch, config, None, 1);
    write_arch_kv(w, arch, config);
    // Metadata MoE custom — alignement strict avec llama-arch.cpp upstream.
    w.set_kv(
        format!("{arch}.expert_count"),
        KvValue::U32(hp.num_experts as u32),
    );
    w.set_kv(
        format!("{arch}.expert_used_count"),
        KvValue::U32(hp.num_experts_per_tok as u32),
    );
    w.set_kv(
        format!("{arch}.expert_feed_forward_length"),
        KvValue::U32(hp.moe_intermediate_size as u32),
    );
    w.set_kv(
        format!("{arch}.leading_dense_block_count"),
        KvValue::U32(hp.num_dense_layers as u32),
    );
    // SIGMOID = 1 (cf. llama-arch enum llama_expert_gating_func_type)
    w.set_kv(format!("{arch}.expert_gating_func"), KvValue::U32(1));
    w.set_kv(
        format!("{arch}.shortconv.l_cache"),
        KvValue::U32(hp.conv_l_cache as u32),
    );
}

fn write_general_kv(
    w: &mut GgufWriter,
    arch: &str,
    config: &ModelConfig,
    name: Option<&str>,
    file_type: u32,
) {
    w.set_kv("general.architecture", KvValue::String(arch.to_string()));
    // `general.name` = basename du dossier modèle si fourni, sinon fallback
    // générique. Upstream extrait souvent du `_name_or_path` ou du README,
    // mais le basename donne déjà une identification utile à l'utilisateur.
    let model_name = name
        .map(|s| s.to_string())
        .unwrap_or_else(|| "converted-by-nc-convert".into());
    w.set_kv("general.name", KvValue::String(model_name));
    // `general.file_type` reflète la quantization dominante. Mapping
    // bit-exact `LlamaFileType` (gguf-py/constants.py) — utilisé par
    // llama.cpp pour décider de l'allocation mémoire et du dispatch noyau.
    w.set_kv("general.file_type", KvValue::U32(file_type));
    w.set_kv("general.quantization_version", KvValue::U32(2));
    let _ = config;
}

/// Mappe un [`WriteDtype`] vers le code `LlamaFileType` GGUF correspondant.
///
/// Référence : `gguf-py/gguf/constants.py::LlamaFileType`.
fn write_dtype_to_file_type(dtype: WriteDtype) -> u32 {
    match dtype {
        WriteDtype::F32 => 0,    // ALL_F32
        WriteDtype::F16 => 1,    // MOSTLY_F16
        WriteDtype::Bf16 => 32,  // MOSTLY_BF16
        WriteDtype::Q4_0 => 2,   // MOSTLY_Q4_0
        WriteDtype::Q8_0 => 7,   // MOSTLY_Q8_0
        WriteDtype::Q2_K => 10,  // MOSTLY_Q2_K
        WriteDtype::Q3_K => 12,  // MOSTLY_Q3_K_M (M = medium, défaut)
        WriteDtype::Q4_K => 15,  // MOSTLY_Q4_K_M
        WriteDtype::Q5_K => 17,  // MOSTLY_Q5_K_M
        WriteDtype::Q6_K => 18,  // MOSTLY_Q6_K
    }
}

/// Extrait un nom lisible depuis le `model_path` (basename du dossier ou du
/// fichier sans extension). Renvoie `None` si extraction impossible.
fn derive_model_name(model_path: &Path) -> Option<String> {
    let name = if model_path.is_dir() {
        model_path.file_name()?.to_string_lossy().to_string()
    } else {
        model_path.file_stem()?.to_string_lossy().to_string()
    };
    if name.is_empty() {
        None
    } else {
        Some(name)
    }
}

fn write_arch_kv(w: &mut GgufWriter, arch: &str, config: &ModelConfig) {
    let put_u32 = |w: &mut GgufWriter, key: String, v: u64| {
        w.set_kv(key, KvValue::U32(v as u32));
    };
    let put_f32 = |w: &mut GgufWriter, key: String, v: f32| {
        w.set_kv(key, KvValue::F32(v));
    };

    // `context_length` = `max_position_embeddings` du config.json HF, sans
    // floor. Upstream `convert_hf_to_gguf.py` (ligne 2286/2730) écrit
    // directement la valeur sans la clamp à 4096.
    put_u32(w, format!("{arch}.context_length"), config.max_position_embeddings);
    put_u32(w, format!("{arch}.embedding_length"), config.hidden_size);
    put_u32(w, format!("{arch}.feed_forward_length"), config.intermediate_size);
    put_u32(w, format!("{arch}.block_count"), config.num_hidden_layers);
    put_u32(w, format!("{arch}.attention.head_count"), config.num_attention_heads);
    put_u32(w, format!("{arch}.attention.head_count_kv"), config.num_key_value_heads);
    put_f32(
        w,
        format!("{arch}.attention.layer_norm_rms_epsilon"),
        config.rms_norm_eps as f32,
    );
    if let Some(theta) = config.rope_theta {
        put_f32(w, format!("{arch}.rope.freq_base"), theta as f32);
    }
    // head_dim peut être explicite dans config (Qwen3 0.6B : head_dim=128 mais
    // hidden_size/n_heads=64 → mismatch). On lit `config.head_dim` en priorité.
    let head_dim = config
        .custom_fields
        .get("head_dim")
        .and_then(|v| v.as_u64())
        .unwrap_or_else(|| {
            if config.num_attention_heads > 0 {
                config.hidden_size / config.num_attention_heads
            } else {
                128
            }
        });
    put_u32(w, format!("{arch}.attention.key_length"), head_dim);
    put_u32(w, format!("{arch}.attention.value_length"), head_dim);
    put_u32(w, format!("{arch}.rope.dimension_count"), head_dim);
    put_u32(w, format!("{arch}.vocab_size"), config.vocab_size);
}

/// Renommage HF → GGUF arch-aware.
///
/// Patterns canoniques alignés sur `gguf-py/gguf/tensor_mapping.py` upstream
/// (llama.cpp). Dispatch sur `arch` pour gérer les particularités :
///
/// - **Gemma2 / Gemma3** : `post_attention_layernorm` n'est PAS le ffn_norm
///   (c'est `attn_post_norm`); `pre_feedforward_layernorm` est le vrai
///   `ffn_norm`; `post_feedforward_layernorm` → `ffn_post_norm`.
/// - **Qwen3** : Q/K norms (`self_attn.q_norm`, `self_attn.k_norm`) en plus
///   du standard.
/// - **Qwen** (legacy GPT-2 style) : `transformer.h.{X}.attn.c_attn` (QKV mergé),
///   `c_proj` (output), `mlp.w1/w2/c_proj`. Ce cas demande split QKV — non géré ici.
/// - **Phi-3 / Llama / Mistral** : standard (q/k/v/o_proj, gate/up/down).
fn hf_to_gguf_tensor_name(hf_name: &str, arch: &str) -> String {
    // Gemma2/3 a une convention d'attention/ffn norms différente : on dispatche
    // d'abord les renames spécifiques avant les patterns standard.
    if arch == "gemma" || arch == "gemma2" || arch == "gemma3" {
        return hf_to_gguf_gemma(hf_name);
    }
    // Standard (llama, mistral, qwen2, qwen3, phi3, ...).
    let s = hf_name.replace("model.", "");
    let s = s.replace("layers.", "blk.");
    let s = s.replace("self_attn.q_proj", "attn_q");
    let s = s.replace("self_attn.k_proj", "attn_k");
    let s = s.replace("self_attn.v_proj", "attn_v");
    let s = s.replace("self_attn.o_proj", "attn_output");
    let s = s.replace("self_attn.q_norm", "attn_q_norm");
    let s = s.replace("self_attn.k_norm", "attn_k_norm");
    let s = s.replace("input_layernorm", "attn_norm");
    let s = s.replace("post_attention_layernorm", "ffn_norm");
    let s = s.replace("mlp.gate_proj", "ffn_gate");
    let s = s.replace("mlp.up_proj", "ffn_up");
    let s = s.replace("mlp.down_proj", "ffn_down");
    let s = s.replace("embed_tokens", "token_embd");
    let s = s.replace("lm_head", "output");
    // Le rename `norm.weight` → `output_norm.weight` ne doit s'appliquer
    // QU'AU tensor final `model.norm.weight` (devenu `norm.weight` après
    // strip de `model.`). Sinon il corrompt tous les `attn_norm.weight`,
    // `ffn_norm.weight`, `q_norm.weight`, etc.
    if s == "norm.weight" { "output_norm.weight".to_string() } else { s }
}

/// Gemma2 / Gemma3 : ordre des renames important.
/// `post_attention_layernorm` doit devenir `attn_post_norm` (pas `ffn_norm`),
/// et c'est `pre_feedforward_layernorm` qui prend le rôle de `ffn_norm`.
fn hf_to_gguf_gemma(hf_name: &str) -> String {
    let s = hf_name.replace("model.", "");
    let s = s.replace("layers.", "blk.");
    let s = s.replace("self_attn.q_proj", "attn_q");
    let s = s.replace("self_attn.k_proj", "attn_k");
    let s = s.replace("self_attn.v_proj", "attn_v");
    let s = s.replace("self_attn.o_proj", "attn_output");
    let s = s.replace("self_attn.q_norm", "attn_q_norm");
    let s = s.replace("self_attn.k_norm", "attn_k_norm");
    // ATTENTION : ordre — pre_feedforward_layernorm avant post_attention_layernorm
    // pour éviter qu'un .replace antérieur ne consomme le mauvais.
    let s = s.replace("pre_feedforward_layernorm", "ffn_norm");
    let s = s.replace("post_feedforward_layernorm", "ffn_post_norm");
    let s = s.replace("post_attention_layernorm", "attn_post_norm");
    let s = s.replace("input_layernorm", "attn_norm");
    let s = s.replace("mlp.gate_proj", "ffn_gate");
    let s = s.replace("mlp.up_proj", "ffn_up");
    let s = s.replace("mlp.down_proj", "ffn_down");
    let s = s.replace("embed_tokens", "token_embd");
    let s = s.replace("lm_head", "output");
    if s == "norm.weight" { "output_norm.weight".to_string() } else { s }
}

pub fn ftype_id(s: &str) -> Option<i32> {
    match s.to_lowercase().as_str() {
        "f32" => Some(0),
        "f16" => Some(1),
        "q4_0" => Some(2),
        "q4_1" => Some(3),
        "q5_0" => Some(8),
        "q5_1" => Some(9),
        "q8_0" => Some(7),
        "q2_k" => Some(10),
        "q2_k_s" => Some(21),
        "q3_k_s" => Some(11),
        "q3_k_m" => Some(12),
        "q3_k_l" => Some(13),
        "q4_k_s" => Some(14),
        "q4_k_m" => Some(15),
        "q5_k_s" => Some(16),
        "q5_k_m" => Some(17),
        "q6_k" => Some(18),
        "iq2_xxs" => Some(19),
        "iq2_xs" => Some(20),
        "iq2_s" => Some(28),
        "iq2_m" => Some(29),
        "iq3_xs" => Some(22),
        "iq3_xxs" => Some(23),
        "iq3_s" => Some(26),
        "iq3_m" => Some(27),
        "iq1_s" => Some(24),
        "iq1_m" => Some(31),
        "iq4_nl" => Some(25),
        "iq4_xs" => Some(30),
        "bf16" => Some(32),
        "tq1_0" => Some(36),
        "tq2_0" => Some(37),
        "mxfp4_moe" => Some(38),
        "nvfp4" => Some(39),
        "q1_0" => Some(40),
        "tq3_1s" => Some(43),
        "tq4_1s" => Some(44),
        _ => None,
    }
}

pub fn list_supported_ftypes() -> Vec<&'static str> {
    vec![
        "f32", "f16", "bf16", "q4_0", "q4_1", "q5_0", "q5_1", "q8_0", "q2_k", "q2_k_s",
        "q3_k_s", "q3_k_m", "q3_k_l", "q4_k_s", "q4_k_m", "q5_k_s", "q5_k_m", "q6_k",
        "iq2_xxs", "iq2_xs", "iq2_s", "iq2_m", "iq3_xs", "iq3_xxs", "iq3_s", "iq3_m",
        "iq1_s", "iq1_m", "iq4_nl", "iq4_xs", "tq1_0", "tq2_0", "tq3_1s", "tq4_1s",
        "mxfp4_moe", "nvfp4", "q1_0",
    ]
}

pub fn dtype_passthrough(target: &str) -> Option<WriteDtype> {
    match target.to_lowercase().as_str() {
        "f32" => Some(WriteDtype::F32),
        "f16" => Some(WriteDtype::F16),
        "bf16" => Some(WriteDtype::Bf16),
        _ => None,
    }
}
