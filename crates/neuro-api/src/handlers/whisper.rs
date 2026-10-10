use crate::error::ApiError;
use crate::middleware::auth::Claims;
use axum::extract::Multipart;
use axum::response::Json;
use axum::extract::State;
use serde::Serialize;
use std::ffi::{CStr, CString};
use std::sync::Arc;
use crate::models::AppState;

#[derive(Serialize)]
pub struct TranscribeResponse {
    pub text: String,
    pub segments: Vec<Segment>,
    pub language: String,
    pub duration_ms: i64,
}

#[derive(Serialize)]
pub struct Segment {
    pub text: String,
    pub t0: i64,
    pub t1: i64,
}

// Raw FFI bindings to libwhisper.so

#[repr(C)]
struct whisper_context_params {
    use_gpu: bool,
    flash_attn: bool,
    gpu_device: i32,
    dtw_token_timestamps: bool,
    dtw_aheads_preset: i32,
    dtw_n_top: i32,
    dtw_aheads: [i64; 3],
    dtw_mem_size: usize,
}

#[repr(C)]
struct whisper_full_params {
    strategy: i32,
    n_threads: i32,
    n_max_text_ctx: i32,
    offset_ms: i32,
    duration_ms: i32,
    translate: bool,
    no_context: bool,
    no_timestamps: bool,
    single_segment: bool,
    print_special: bool,
    print_progress: bool,
    print_realtime: bool,
    print_timestamps: bool,
    token_timestamps: bool,
    thold_pt: f32,
    thold_ptsum: f32,
    max_len: i32,
    split_on_word: bool,
    max_tokens: i32,
    debug_mode: bool,
    audio_ctx: i32,
    tdrz_enable: bool,
    suppress_regex: *const std::ffi::c_char,
    initial_prompt: *const std::ffi::c_char,
    carry_initial_prompt: bool,
    prompt_tokens: *const i32,
    prompt_n_tokens: i32,
    language: *const std::ffi::c_char,
    detect_language: bool,
    suppress_blank: bool,
    suppress_nst: bool,
    temperature: f32,
    max_initial_ts: f32,
    length_penalty: f32,
    temperature_inc: f32,
    entropy_thold: f32,
    logprob_thold: f32,
    no_speech_thold: f32,
    greedy: [i32; 1],
    beam_search: [f32; 2],
    new_segment_callback: Option<unsafe extern "C" fn(*mut std::ffi::c_void, *mut std::ffi::c_void, i32, *mut std::ffi::c_void)>,
    new_segment_callback_user_data: *mut std::ffi::c_void,
    progress_callback: Option<unsafe extern "C" fn(*mut std::ffi::c_void, *mut std::ffi::c_void, i32, *mut std::ffi::c_void)>,
    progress_callback_user_data: *mut std::ffi::c_void,
    encoder_begin_callback: Option<unsafe extern "C" fn(*mut std::ffi::c_void, *mut std::ffi::c_void) -> bool>,
    encoder_begin_callback_user_data: *mut std::ffi::c_void,
    abort_callback: Option<unsafe extern "C" fn(*mut std::ffi::c_void) -> bool>,
    abort_callback_user_data: *mut std::ffi::c_void,
    logits_filter_callback: Option<unsafe extern "C" fn(*mut std::ffi::c_void, *mut std::ffi::c_void, *const i32, i32, *mut f32, *mut std::ffi::c_void)>,
    logits_filter_callback_user_data: *mut std::ffi::c_void,
    grammar_rules: *const std::ffi::c_void,
    n_grammar_rules: usize,
    i_start_rule: usize,
    grammar_penalty: f32,
    vad: bool,
    vad_model_path: *const std::ffi::c_char,
    vad_params: [f32; 4],
}

extern "C" {
    fn whisper_init_from_file_with_params(pathname: *const std::ffi::c_char, params: whisper_context_params) -> *mut std::ffi::c_void;
    fn whisper_free(ctx: *mut std::ffi::c_void);
    fn whisper_full_default_params(strategy: i32) -> whisper_full_params;
    fn whisper_full(ctx: *mut std::ffi::c_void, params: whisper_full_params, samples: *const f32, n_samples: i32) -> i32;
    fn whisper_full_n_segments(ctx: *mut std::ffi::c_void) -> i32;
    fn whisper_full_get_segment_text(ctx: *mut std::ffi::c_void, i_segment: i32) -> *const std::ffi::c_char;
    fn whisper_full_get_segment_t0(ctx: *mut std::ffi::c_void, i_segment: i32) -> i64;
    fn whisper_full_get_segment_t1(ctx: *mut std::ffi::c_void, i_segment: i32) -> i64;
    fn whisper_full_lang_id(ctx: *mut std::ffi::c_void) -> i32;
    fn whisper_lang_str(id: i32) -> *const std::ffi::c_char;
}

const WHISPER_SAMPLING_GREEDY: i32 = 0;

pub struct WhisperContext {
    inner: *mut std::ffi::c_void,
}

unsafe impl Send for WhisperContext {}
unsafe impl Sync for WhisperContext {}

impl WhisperContext {
    pub fn from_file(path: &str) -> Result<Self, ApiError> {
        let cpath = CString::new(path).map_err(|_| ApiError::BadRequest("Invalid model path".into()))?;

        let params = whisper_context_params {
            use_gpu: false,
            flash_attn: false,
            gpu_device: 0,
            dtw_token_timestamps: false,
            dtw_aheads_preset: 0,
            dtw_n_top: 0,
            dtw_aheads: [0; 3],
            dtw_mem_size: 0,
        };

        let inner = unsafe { whisper_init_from_file_with_params(cpath.as_ptr(), params) };

        if inner.is_null() {
            return Err(ApiError::Inference(format!("Failed to load whisper model from {}", path)));
        }

        Ok(Self { inner })
    }

    pub fn transcribe(&self, samples: &[f32], lang: Option<&str>) -> Result<TranscribeResponse, ApiError> {
        unsafe {
            let mut params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);

            let lang_cstr = lang
                .and_then(|l| CString::new(l).ok());

            params.n_threads = 4;
            params.no_timestamps = false;
            params.single_segment = false;
            params.print_progress = false;
            params.print_realtime = false;
            params.print_timestamps = false;
            params.detect_language = lang.is_none();
            params.language = lang_cstr
                .as_ref()
                .map(|c| c.as_ptr())
                .unwrap_or(std::ptr::null());

            let ret = whisper_full(self.inner, params, samples.as_ptr(), samples.len() as i32);
            if ret != 0 {
                return Err(ApiError::Inference(format!("whisper_full failed: {}", ret)));
            }

            let n_segments = whisper_full_n_segments(self.inner);
            let mut segments = Vec::with_capacity(n_segments as usize);

            for i in 0..n_segments {
                let text_ptr = whisper_full_get_segment_text(self.inner, i);
                let text = if !text_ptr.is_null() {
                    CStr::from_ptr(text_ptr).to_string_lossy().into_owned()
                } else {
                    String::new()
                };
                let t0 = whisper_full_get_segment_t0(self.inner, i);
                let t1 = whisper_full_get_segment_t1(self.inner, i);
                segments.push(Segment { text, t0, t1 });
            }

            let lang_id = whisper_full_lang_id(self.inner);
            let lang_str_ptr = whisper_lang_str(lang_id);
            let language = if !lang_str_ptr.is_null() {
                CStr::from_ptr(lang_str_ptr).to_string_lossy().into_owned()
            } else {
                "unknown".into()
            };

            let full_text = segments.iter()
                .map(|s| s.text.as_str())
                .collect::<Vec<_>>()
                .join(" ");

            let duration_ms = segments.last()
                .map(|s| s.t1)
                .unwrap_or(0);

            Ok(TranscribeResponse {
                text: full_text,
                segments,
                language,
                duration_ms,
            })
        }
    }
}

impl Drop for WhisperContext {
    fn drop(&mut self) {
        if !self.inner.is_null() {
            unsafe { whisper_free(self.inner) };
        }
    }
}

/// POST /v1/transcribe — transcribe audio file to text
///
/// Accepts multipart upload with audio file (wav, ogg, mp3, etc.).
/// Uses ffmpeg internally to convert to 16kHz PCM WAV, then runs
/// whisper.cpp inference.
pub async fn transcribe_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    mut multipart: Multipart,
) -> Result<Json<TranscribeResponse>, ApiError> {
    let _org_id = claims.organization_id;
    let _user_id = claims.user_id;

    let mut audio_data: Vec<u8> = Vec::new();
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::BadRequest(format!("multipart error: {}", e)))?
    {
        let name = field.name().unwrap_or("").to_string();
        if name == "file" || name == "audio" {
            audio_data = field
                .bytes()
                .await
                .map_err(|e| ApiError::BadRequest(format!("read error: {}", e)))?
                .to_vec();
        }
    }

    if audio_data.is_empty() {
        return Err(ApiError::BadRequest("No audio file provided. Send as 'file' or 'audio' field.".into()));
    }

    let pcm = convert_audio_to_pcm(&audio_data)
        .map_err(|e| ApiError::Inference(format!("Audio conversion failed: {}", e)))?;

    let whisper_guard = state
        .whisper
        .lock()
        .map_err(|e| ApiError::Inference(format!("whisper lock: {}", e)))?;

    if let Some(ref ctx) = *whisper_guard {
        let response = ctx.transcribe(&pcm, None)?;
        Ok(Json(response))
    } else {
        Err(ApiError::Inference("Whisper model not loaded. Set WHISPER_MODEL_PATH env var.".into()))
    }
}

/// Convert any audio bytes (ogg/opus/mp3/wav) to 16kHz mono f32 PCM using ffmpeg
fn convert_audio_to_pcm(audio_data: &[u8]) -> Result<Vec<f32>, String> {
    use std::io::Write;
    use std::process::{Command, Stdio};

    let mut child = Command::new("ffmpeg")
        .args([
            "-y",
            "-f", "ogg",
            "-i", "pipe:0",
            "-acodec", "pcm_f32le",
            "-ar", "16000",
            "-ac", "1",
            "-f", "f32le",
            "pipe:1",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("ffmpeg spawn: {}", e))?;

    child
        .stdin
        .take()
        .ok_or("stdin not available")?
        .write_all(audio_data)
        .map_err(|e| format!("ffmpeg stdin write: {}", e))?;

    let output = child
        .wait_with_output()
        .map_err(|e| format!("ffmpeg wait: {}", e))?;

    if !output.status.success() {
        return Err(format!("ffmpeg exit: {}", output.status));
    }

    let raw = output.stdout;
    let float_count = raw.len() / 4;
    let mut pcm = Vec::with_capacity(float_count);

    for chunk in raw.chunks_exact(4) {
        let bytes: [u8; 4] = chunk.try_into().unwrap();
        pcm.push(f32::from_le_bytes(bytes));
    }

    Ok(pcm)
}

/// GET /v1/whisper/info — check if whisper is available
pub async fn whisper_info_handler(
    State(state): State<Arc<AppState>>,
    _claims: Claims,
) -> Result<Json<serde_json::Value>, ApiError> {
    let whisper_guard = state
        .whisper
        .lock()
        .map_err(|e| ApiError::Inference(format!("whisper lock: {}", e)))?;

    let loaded = whisper_guard.is_some();

    Ok(Json(serde_json::json!({
        "loaded": loaded,
        "model_path": std::env::var("WHISPER_MODEL_PATH").unwrap_or_default(),
    })))
}
