//! FFI bindings to liboul-engine.a (oul-c port + Zig kernels).
//! Strict rule: this module ONLY declares C signatures, no logic.

#![allow(non_camel_case_types, dead_code, non_snake_case)]

use std::os::raw::{c_char, c_float, c_int, c_uint, c_void};

pub type llama_token = i32;
pub type llama_pos = i32;
pub type llama_seq_id = i32;

// ggml_type enum (subset). Source: oul-c/ggml/include/ggml.h
pub const GGML_TYPE_F32: c_uint = 0;
pub const GGML_TYPE_F16: c_uint = 1;
pub const GGML_TYPE_Q4_0: c_uint = 2;
pub const GGML_TYPE_Q4_1: c_uint = 3;
pub const GGML_TYPE_Q5_0: c_uint = 6;
pub const GGML_TYPE_Q5_1: c_uint = 7;
pub const GGML_TYPE_Q8_0: c_uint = 8;
pub const GGML_TYPE_IQ4_NL: c_uint = 20;
pub const GGML_TYPE_BF16: c_uint = 30;
pub const GGML_TYPE_TURBO2_0: c_uint = 42;
pub const GGML_TYPE_TURBO3_0: c_uint = 43;
pub const GGML_TYPE_TURBO4_0: c_uint = 44;

// Aliases legacy (anciens noms de la session précédente, gardés pour compat)
pub const OUL_TYPE_F32: c_uint = GGML_TYPE_F32;
pub const OUL_TYPE_F16: c_uint = GGML_TYPE_F16;
pub const OUL_TYPE_Q4_0: c_uint = GGML_TYPE_Q4_0;
pub const OUL_TYPE_Q8_0: c_uint = GGML_TYPE_Q8_0;
pub const OUL_TYPE_BF16: c_uint = GGML_TYPE_BF16;
pub const OUL_TYPE_TQ3_K: c_uint = GGML_TYPE_TURBO3_0;
pub const OUL_TYPE_TQ3_V: c_uint = GGML_TYPE_TURBO3_0;

#[repr(C)]
pub struct llama_model {
    _private: [u8; 0],
}
#[repr(C)]
pub struct llama_context {
    _private: [u8; 0],
}
#[repr(C)]
pub struct llama_vocab {
    _private: [u8; 0],
}

#[repr(C)]
#[derive(Clone, Copy)]
pub struct llama_batch {
    pub n_tokens: c_int,
    pub token: *mut llama_token,
    pub embd: *mut c_float,
    pub pos: *mut llama_pos,
    pub n_seq_id: *mut c_int,
    pub seq_id: *mut *mut llama_seq_id,
    pub logits: *mut i8,
}

// Opaque param structs — passed by value but we treat them as byte-arrays sized
// by helper functions that return them. Use Box<[u8; ?]> via C call.
//
// Cleaner: re-declare the layout. But signatures change across versions. Instead
// keep it as opaque memory with size known via a runtime helper. Both
// model_default_params and context_default_params are returned by value.
//
// We rely on the C ABI. The struct layout is:

#[repr(C)]
pub struct llama_model_params {
    pub devices: *mut *mut c_void,
    pub tensor_buft_overrides: *const c_void,
    pub n_gpu_layers: i32,
    pub split_mode: c_int,
    pub main_gpu: i32,
    pub tensor_split: *const f32,
    pub progress_callback: *const c_void,
    pub progress_callback_user_data: *mut c_void,
    pub kv_overrides: *const c_void,
    pub vocab_only: bool,
    pub use_mmap: bool,
    pub use_mlock: bool,
    pub check_tensors: bool,
    pub use_extra_bufts: bool,
    pub no_host: bool,
}

#[repr(C)]
pub struct llama_context_params {
    pub n_ctx: u32,
    pub n_batch: u32,
    pub n_ubatch: u32,
    pub n_seq_max: u32,
    pub n_threads: i32,
    pub n_threads_batch: i32,
    pub rope_scaling_type: c_int,
    pub pooling_type: c_int,
    pub attention_type: c_int,
    pub flash_attn_type: c_int,
    pub rope_freq_base: f32,
    pub rope_freq_scale: f32,
    pub yarn_ext_factor: f32,
    pub yarn_attn_factor: f32,
    pub yarn_beta_fast: f32,
    pub yarn_beta_slow: f32,
    pub yarn_orig_ctx: u32,
    pub defrag_thold: f32,
    pub cb_eval: *const c_void,
    pub cb_eval_user_data: *mut c_void,
    pub type_k: c_uint,
    pub type_v: c_uint,
    pub abort_callback: *const c_void,
    pub abort_callback_data: *mut c_void,
    pub embeddings: bool,
    pub offload_kqv: bool,
    pub no_perf: bool,
    pub op_offload: bool,
    pub swa_full: bool,
    pub kv_unified: bool,
    pub sampler: *mut c_void,
    pub n_sampler: i32,
}

unsafe extern "C" {
    pub fn llama_backend_init();
    pub fn llama_log_set(cb: *const c_void, user_data: *mut c_void);

    pub fn llama_model_default_params() -> llama_model_params;
    pub fn llama_context_default_params() -> llama_context_params;

    pub fn llama_model_load_from_file(
        path: *const c_char,
        params: llama_model_params,
    ) -> *mut llama_model;
    pub fn llama_model_free(model: *mut llama_model);
    pub fn llama_model_get_vocab(model: *const llama_model) -> *const llama_vocab;
    pub fn llama_vocab_n_tokens(vocab: *const llama_vocab) -> i32;
    pub fn llama_vocab_is_eog(vocab: *const llama_vocab, token: llama_token) -> bool;

    pub fn llama_init_from_model(
        model: *mut llama_model,
        params: llama_context_params,
    ) -> *mut llama_context;
    pub fn llama_free(ctx: *mut llama_context);

    pub fn llama_tokenize(
        vocab: *const llama_vocab,
        text: *const c_char,
        text_len: i32,
        tokens: *mut llama_token,
        n_tokens_max: i32,
        add_special: bool,
        parse_special: bool,
    ) -> i32;
    pub fn llama_token_to_piece(
        vocab: *const llama_vocab,
        token: llama_token,
        buf: *mut c_char,
        length: i32,
        lstrip: i32,
        special: bool,
    ) -> i32;

    pub fn llama_batch_init(n_tokens: i32, embd: i32, n_seq_max: i32) -> llama_batch;
    pub fn llama_batch_free(batch: llama_batch);
    pub fn llama_decode(ctx: *mut llama_context, batch: llama_batch) -> i32;
    pub fn llama_get_logits(ctx: *mut llama_context) -> *mut f32;
    pub fn llama_get_logits_ith(ctx: *mut llama_context, i: i32) -> *mut f32;

    pub fn llama_get_memory(ctx: *const llama_context) -> *mut c_void;
    pub fn llama_memory_clear(mem: *mut c_void, data: bool);
    /// Vide les tokens d'une seq sur [p0, p1). p0/p1 négatifs = bornes
    /// infinies. Indispensable pour libérer un slot KV in-flight.
    pub fn llama_memory_seq_rm(
        mem: *mut c_void,
        seq_id: llama_seq_id,
        p0: llama_pos,
        p1: llama_pos,
    ) -> bool;

    /// Retourne la position maximale présente dans le KV cache pour une seq.
    /// -1 si la seq est vide. Utile pour vérifier la cohérence avant un decode.
    pub fn llama_memory_seq_pos_max(mem: *const c_void, seq_id: llama_seq_id) -> llama_pos;

    // Embeddings — disponibles quand le model est chargé avec
    // `context_params.embeddings = true`.
    pub fn llama_get_embeddings(ctx: *mut llama_context) -> *mut f32;
    pub fn llama_get_embeddings_seq(ctx: *mut llama_context, seq_id: i32) -> *mut f32;
    pub fn llama_n_embd(model: *const llama_model) -> i32;

    pub fn llama_model_chat_template(
        model: *const llama_model,
        name: *const c_char,
    ) -> *const c_char;
    pub fn llama_chat_apply_template(
        tmpl: *const c_char,
        chat: *const llama_chat_message,
        n_msg: usize,
        add_ass: bool,
        buf: *mut c_char,
        length: i32,
    ) -> i32;
}

#[repr(C)]
pub struct llama_chat_message {
    pub role: *const c_char,
    pub content: *const c_char,
}

#[repr(C)]
pub struct llama_model_quantize_params {
    pub nthread: i32,
    pub ftype: c_int,
    pub output_tensor_type: c_uint,
    pub token_embedding_type: c_uint,
    pub allow_requantize: bool,
    pub quantize_output_tensor: bool,
    pub only_copy: bool,
    pub pure: bool,
    pub keep_split: bool,
    pub dry_run: bool,
    pub imatrix: *const c_void,
    pub kv_overrides: *const c_void,
    pub tensor_types: *const c_void,
    pub tt_overrides: *const c_void,
    pub prune_layers: *const i32,
}

extern "C" {
    pub fn llama_model_quantize_default_params() -> llama_model_quantize_params;
    pub fn llama_model_quantize(
        fname_inp: *const c_char,
        fname_out: *const c_char,
        params: *const llama_model_quantize_params,
    ) -> u32;
}

// ─── mtmd : multimodal (vision/audio) via libmtmd.so ───────────────────
// Couplé à `llama_model` (le mmproj est chargé en relation à un text model).
// Activé via build.rs si `oul-c/build/bin/libmtmd.so` existe.

#[repr(C)]
pub struct mtmd_context { _private: [u8; 0] }
#[repr(C)]
pub struct mtmd_bitmap { _private: [u8; 0] }
#[repr(C)]
pub struct mtmd_input_chunks { _private: [u8; 0] }
#[repr(C)]
pub struct mtmd_input_chunk { _private: [u8; 0] }

#[repr(C)]
pub struct mtmd_context_params {
    pub use_gpu: bool,
    pub print_timings: bool,
    pub n_threads: c_int,
    pub image_marker: *const c_char,   // deprecated
    pub media_marker: *const c_char,
    pub flash_attn_type: c_int,
    pub warmup: bool,
}

#[repr(C)]
pub struct mtmd_input_text {
    pub text: *const c_char,
    pub add_special: bool,
    pub parse_special: bool,
}

#[cfg(mtmd_enabled)]
extern "C" {
    pub fn mtmd_context_params_default() -> mtmd_context_params;
    pub fn mtmd_default_marker() -> *const c_char;
    pub fn mtmd_init_from_file(
        mmproj_fname: *const c_char,
        text_model: *const llama_model,
        ctx_params: mtmd_context_params,
    ) -> *mut mtmd_context;
    pub fn mtmd_free(ctx: *mut mtmd_context);
    pub fn mtmd_support_vision(ctx: *const mtmd_context) -> bool;

    pub fn mtmd_input_chunks_init() -> *mut mtmd_input_chunks;
    pub fn mtmd_input_chunks_size(chunks: *const mtmd_input_chunks) -> usize;
    pub fn mtmd_input_chunks_get(
        chunks: *const mtmd_input_chunks,
        idx: usize,
    ) -> *const mtmd_input_chunk;
    pub fn mtmd_input_chunks_free(chunks: *mut mtmd_input_chunks);

    pub fn mtmd_tokenize(
        ctx: *mut mtmd_context,
        output: *mut mtmd_input_chunks,
        text: *const mtmd_input_text,
        bitmaps: *const *const mtmd_bitmap,
        n_bitmaps: usize,
    ) -> i32;

    // mtmd-helper.h
    pub fn mtmd_helper_bitmap_init_from_buf(
        ctx: *mut mtmd_context,
        buf: *const u8,
        len: usize,
    ) -> *mut mtmd_bitmap;
    pub fn mtmd_bitmap_free(bitmap: *mut mtmd_bitmap);

    pub fn mtmd_helper_get_n_tokens(chunks: *const mtmd_input_chunks) -> usize;
    pub fn mtmd_helper_get_n_pos(chunks: *const mtmd_input_chunks) -> llama_pos;

    /// Prefill complet : pour chaque chunk, decode texte ou encode_image+decode_embedding.
    /// `logits_last=true` → garde les logits du dernier token (pour generate).
    /// Retour : 0 = ok, autre = erreur.
    pub fn mtmd_helper_eval_chunks(
        ctx: *mut mtmd_context,
        lctx: *mut llama_context,
        chunks: *const mtmd_input_chunks,
        n_past: llama_pos,
        seq_id: llama_seq_id,
        n_batch: i32,
        logits_last: bool,
        new_n_past: *mut llama_pos,
    ) -> i32;
}

// ─── Qwen3-TTS via libcrispasr.so ───────────────────────────────────
// Backend C++ : third_party/crispasr (MIT, CrispStrobe). API exposée par
// qwen3_tts.h. Buildé séparément + soname renommé via scripts/patch-crispasr-libs.sh.

#[repr(C)]
pub struct qwen3_tts_context { _private: [u8; 0] }

#[repr(C)]
#[derive(Clone, Copy)]
pub struct qwen3_tts_context_params {
    pub n_threads: c_int,
    pub verbosity: c_int,
    pub use_gpu: bool,
    pub temperature: c_float,
    pub max_codec_steps: c_int,
    pub flash_attn: bool,
}

// TTS Qwen3 (crispasr) : hors scope V2. Pour réactiver : build oul-c avec
// crispasr libs + déclarer `cargo:rustc-check-cfg=cfg(crispasr_enabled)` +
// `cargo:rustc-cfg=crispasr_enabled` dans neuro-api/build.rs.
#[cfg(crispasr_enabled)]
extern "C" {
    pub fn qwen3_tts_context_default_params() -> qwen3_tts_context_params;
    pub fn qwen3_tts_init_from_file(
        path_model: *const c_char,
        params: qwen3_tts_context_params,
    ) -> *mut qwen3_tts_context;
    pub fn qwen3_tts_set_codec_path(ctx: *mut qwen3_tts_context, path: *const c_char) -> c_int;
    pub fn qwen3_tts_set_speaker_by_name(ctx: *mut qwen3_tts_context, name: *const c_char) -> c_int;
    pub fn qwen3_tts_set_voice_prompt_with_text(
        ctx: *mut qwen3_tts_context,
        wav_path: *const c_char,
        ref_text: *const c_char,
    ) -> c_int;
    pub fn qwen3_tts_set_instruct(ctx: *mut qwen3_tts_context, instruct: *const c_char) -> c_int;
    pub fn qwen3_tts_set_language(ctx: *mut qwen3_tts_context, codec_language_id: c_int) -> c_int;
    pub fn qwen3_tts_set_n_threads(ctx: *mut qwen3_tts_context, n_threads: c_int);
    pub fn qwen3_tts_set_temperature(ctx: *mut qwen3_tts_context, temperature: c_float);
    pub fn qwen3_tts_n_speakers(ctx: *mut qwen3_tts_context) -> c_int;
    pub fn qwen3_tts_get_speaker_name(ctx: *mut qwen3_tts_context, i: c_int) -> *const c_char;
    pub fn qwen3_tts_is_custom_voice(ctx: *mut qwen3_tts_context) -> c_int;
    pub fn qwen3_tts_is_voice_design(ctx: *mut qwen3_tts_context) -> c_int;
    /// Synthétise `text` → PCM f32 mono 24 kHz. `out_n_samples` rempli avec
    /// le nombre de samples. Le pointeur retourné DOIT être libéré via
    /// `qwen3_tts_pcm_free`. Null en cas d'échec.
    pub fn qwen3_tts_synthesize(
        ctx: *mut qwen3_tts_context,
        text: *const c_char,
        out_n_samples: *mut c_int,
    ) -> *mut c_float;
    pub fn qwen3_tts_pcm_free(pcm: *mut c_float);
    pub fn qwen3_tts_free(ctx: *mut qwen3_tts_context);
}
