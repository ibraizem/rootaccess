use axum::{
    extract::{Multipart, Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::path::PathBuf;
use tracing::info;

use crate::models::AppState;

const TTS_DIR: &str = "data/tts";

#[derive(Deserialize, Debug)]
pub struct TtsQuery {
    #[serde(default = "default_temperature")]
    temperature: f32,
    #[serde(default = "default_repetition_penalty")]
    repetition_penalty: f32,
}

fn default_temperature() -> f32 { 0.65 }
fn default_repetition_penalty() -> f32 { 1.1 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TtsEntry {
    pub id: String,
    pub text: String,
    pub filename: String,
    pub timestamp: String,
    pub duration_secs: f64,
    pub has_speaker: bool,
    pub file_size: u64,
}

fn history_path() -> PathBuf {
    PathBuf::from(TTS_DIR).join("history.json")
}

async fn load_history() -> Vec<TtsEntry> {
    let path = history_path();
    if !path.exists() {
        return Vec::new();
    }
    match tokio::fs::read_to_string(&path).await {
        Ok(data) => serde_json::from_str(&data).unwrap_or_default(),
        Err(_) => Vec::new(),
    }
}

async fn save_history(entries: &[TtsEntry]) -> Result<(), String> {
    let dir = PathBuf::from(TTS_DIR);
    tokio::fs::create_dir_all(&dir).await.map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    tokio::fs::write(history_path(), json).await.map_err(|e| e.to_string())?;
    Ok(())
}

pub async fn tts_handler(
    State(state): State<Arc<AppState>>,
    Query(query): Query<TtsQuery>,
    mut multipart: Multipart,
) -> Result<axum::response::Response, (StatusCode, Json<serde_json::Value>)> {
    let config = &state.config;

    for (name, path) in [
        ("llama-tts binary", &config.tts_bin_path),
        ("TTS model", &config.tts_model_path),
        ("WavTokenizer", &config.tts_wavtokenizer_path),
    ] {
        if !std::path::Path::new(path).exists() {
            return Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({"error": format!("{} not found at {}", name, path)})),
            ));
        }
    }

    let mut text: Option<String> = None;
    let mut speaker_audio: Option<Vec<u8>> = None;
    let mut speaker_id: Option<String> = None;

    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or("").to_string();
        match name.as_str() {
            "text" => text = Some(field.text().await.unwrap_or_default()),
            "speaker" => {
                let data = field.bytes().await.unwrap_or_default();
                if !data.is_empty() {
                    speaker_audio = Some(data.to_vec());
                }
            }
            "speaker_id" => {
                let val = field.text().await.unwrap_or_default();
                if !val.is_empty() {
                    speaker_id = Some(val);
                }
            }
            _ => {}
        }
    }

    let text = text.ok_or_else(|| {
        (StatusCode::BAD_REQUEST, Json(serde_json::json!({"error": "Missing 'text' field"})))
    })?;

    let id = uuid::Uuid::new_v4().to_string();
    let filename = format!("{}.wav", id);
    let output_path = PathBuf::from(TTS_DIR).join(&filename);

    tokio::fs::create_dir_all(TTS_DIR).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    let mut cmd = tokio::process::Command::new(&config.tts_bin_path);
    cmd.arg("-m").arg(&config.tts_model_path)
        .arg("-mv").arg(&config.tts_wavtokenizer_path)
        .arg("-p").arg(&text)
        .arg("-o").arg(&output_path)
        .arg("-c").arg("32768")
        .arg("-n").arg("16384")
        .arg("--temp").arg(query.temperature.to_string())
        .arg("--repeat-penalty").arg(query.repetition_penalty.to_string())
        .arg("--tts-use-guide-tokens")
        .arg("--vocoder-n-ctx").arg("8192");

    let mut speaker_json_path: Option<String> = None;
    let mut has_speaker = false;

    // Case 1: pre-extracted speaker_id sent by frontend
    if let Some(ref sid) = speaker_id {
        let pre_path = PathBuf::from(TTS_DIR).join("speakers").join(format!("{}.json", sid));
        if pre_path.exists() {
            has_speaker = true;
            speaker_json_path = Some(pre_path.to_string_lossy().to_string());
            cmd.arg("--tts-speaker-file").arg(&pre_path);
            info!("TTS: using pre-extracted speaker {}", sid);
        } else {
            tracing::warn!("Speaker JSON not found at {:?}", pre_path);
        }
    }
    // Case 2: raw audio uploaded — extract on the fly
    else if let Some(audio_data) = speaker_audio {
        has_speaker = true;
        let speaker_wav_path = format!("/tmp/speaker_{}.wav", uuid::Uuid::new_v4());
        if let Err(e) = tokio::fs::write(&speaker_wav_path, &audio_data).await {
            tracing::warn!("Failed to save speaker audio: {}", e);
        } else {
            let extract_script = std::env::current_dir()
                .unwrap_or_default()
                .join("scripts/extract_speaker.py");

            if extract_script.exists() {
                let json_path = format!("/tmp/speaker_{}.json", uuid::Uuid::new_v4());
                let extract_output = tokio::process::Command::new("python3")
                    .arg(extract_script.to_str().unwrap_or_default())
                    .arg(&speaker_wav_path)
                    .arg(&json_path)
                    .arg(&config.tts_model_path)
                    .output()
                    .await;

                match extract_output {
                    Ok(out) if out.status.success() => {
                        speaker_json_path = Some(json_path.clone());
                        cmd.arg("--tts-speaker-file").arg(&json_path);
                        info!("TTS: speaker extracted to {}", json_path);
                    }
                    Ok(out) => {
                        let stderr = String::from_utf8_lossy(&out.stderr);
                        tracing::warn!("Speaker extraction failed: {}", stderr);
                        let _ = tokio::fs::remove_file(&speaker_wav_path).await;
                    }
                    Err(e) => {
                        tracing::warn!("Failed to run speaker extraction: {}", e);
                        let _ = tokio::fs::remove_file(&speaker_wav_path).await;
                    }
                }
            } else {
                tracing::warn!("extract_speaker.py not found at {:?}", extract_script);
                let _ = tokio::fs::remove_file(&speaker_wav_path).await;
            }
        }
    }

    let text_preview: String = text.chars().take(60).collect();
    info!("TTS: text='{}'", text_preview);

    let output = cmd.output().await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": format!("Process error: {}", e)})))
    })?;

    let stderr_str = String::from_utf8_lossy(&output.stderr);

    // Log full stderr for diagnostic
    for line in stderr_str.lines() {
        info!("TTS llama-tts: {}", line);
    }

    if !output.status.success() {
        let _ = tokio::fs::remove_file(&output_path).await;
        if speaker_id.is_none() {
            if let Some(ref p) = speaker_json_path {
                let _ = tokio::fs::remove_file(p).await;
            }
        }
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({"error": format!("llama-tts failed: {}", stderr_str), "stderr": stderr_str.to_string()})),
        ));
    }

    let file_size = tokio::fs::metadata(&output_path).await
        .map(|m| m.len())
        .unwrap_or(0);

    // Parse codes count from stderr: look for "codes size:" and "codes audio size:"
    let codes_total: Option<i32> = stderr_str
        .lines()
        .find(|l| l.contains("codes size:") && !l.contains("audio"))
        .and_then(|l| l.split("codes size:").nth(1))
        .and_then(|s| s.trim().split_whitespace().next())
        .and_then(|s| s.parse().ok());

    let codes_audio: Option<i32> = stderr_str
        .lines()
        .find(|l| l.contains("codes audio size:"))
        .and_then(|l| l.split("codes audio size:").nth(1))
        .and_then(|s| s.trim().split_whitespace().next())
        .and_then(|s| s.parse().ok());

    // Parse duration from llama-tts stderr (look for "total time:" line)
    let duration_secs = stderr_str
        .lines()
        .find(|l| l.contains("total time:"))
        .and_then(|l| l.split("total time:").nth(1))
        .and_then(|s| s.trim().split_whitespace().next())
        .and_then(|s| s.parse::<f64>().ok())
        .map(|ms| ms / 1000.0)
        .unwrap_or(0.0);

    info!("TTS diagnostic: text_len={} codes_total={:?} codes_audio={:?} duration_secs={:.2} file_size={}",
        text.len(), codes_total, codes_audio, duration_secs, file_size);

    // Save metadata
    let entry = TtsEntry {
        id: id.clone(),
        text: text.clone(),
        filename: filename.clone(),
        timestamp: chrono::Utc::now().to_rfc3339(),
        duration_secs,
        has_speaker,
        file_size,
    };

    let mut history = load_history().await;
    history.insert(0, entry.clone());
    // Keep last 100 entries
    history.truncate(100);
    if let Err(e) = save_history(&history).await {
        tracing::warn!("Failed to save TTS history: {}", e);
    }

    // Only clean up temp files from on-the-fly extraction, NOT pre-extracted speakers
    if speaker_id.is_none() {
        if let Some(ref p) = speaker_json_path {
            let _ = tokio::fs::remove_file(p).await;
        }
    }

    info!("TTS done: id={} size={} bytes", id, file_size);

    Ok((
        StatusCode::OK,
        [("Content-Type", "application/json")],
        Json(serde_json::json!({
            "id": entry.id,
            "text": entry.text,
            "filename": entry.filename,
            "timestamp": entry.timestamp,
            "duration_secs": entry.duration_secs,
            "has_speaker": entry.has_speaker,
            "file_size": entry.file_size,
            "audio_url": format!("/v1/tts/files/{}", entry.id),
            "diagnostic": {
                "codes_total": codes_total,
                "codes_audio": codes_audio,
                "text_len": text.len(),
            },
        })),
    ).into_response())
}

pub async fn tts_history() -> Result<Json<Vec<TtsEntry>>, (StatusCode, Json<serde_json::Value>)> {
    let history = load_history().await;
    Ok(Json(history))
}

pub async fn tts_file(
    Path(id): Path<String>,
) -> Result<axum::response::Response, (StatusCode, Json<serde_json::Value>)> {
    let path = PathBuf::from(TTS_DIR).join(format!("{}.wav", id));
    if !path.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({"error": "File not found"})),
        ));
    }

    let data = tokio::fs::read(&path).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    Ok((
        StatusCode::OK,
        [("Content-Type", "audio/wav")],
        axum::body::Body::from(data),
    ).into_response())
}

#[derive(Serialize)]
pub struct ExtractSpeakerResponse {
    pub speaker_id: String,
    pub codes_count: usize,
    pub name: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SpeakerMeta {
    pub id: String,
    pub name: String,
    pub codes_count: usize,
    pub created_at: String,
}

fn speakers_meta_path() -> PathBuf {
    PathBuf::from(TTS_DIR).join("speakers_meta.json")
}

async fn load_speakers_meta() -> Vec<SpeakerMeta> {
    let path = speakers_meta_path();
    if !path.exists() {
        return Vec::new();
    }
    match tokio::fs::read_to_string(&path).await {
        Ok(data) => serde_json::from_str(&data).unwrap_or_default(),
        Err(_) => Vec::new(),
    }
}

async fn save_speakers_meta(entries: &[SpeakerMeta]) -> Result<(), String> {
    let json = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    tokio::fs::write(speakers_meta_path(), json).await.map_err(|e| e.to_string())?;
    Ok(())
}

pub async fn extract_speaker_handler(
    State(state): State<Arc<AppState>>,
    mut multipart: Multipart,
) -> Result<Json<ExtractSpeakerResponse>, (StatusCode, Json<serde_json::Value>)> {
    let config = &state.config;

    let extract_script = std::env::current_dir()
        .unwrap_or_default()
        .join("scripts/extract_speaker.py");

    if !extract_script.exists() {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({"error": "extract_speaker.py not found"})),
        ));
    }

    let mut audio_data: Option<Vec<u8>> = None;

    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or("").to_string();
        if name == "speaker" || name == "audio" || name == "file" {
            let data = field.bytes().await.unwrap_or_default();
            if !data.is_empty() {
                audio_data = Some(data.to_vec());
            }
        }
    }

    let audio_data = audio_data.ok_or_else(|| {
        (StatusCode::BAD_REQUEST, Json(serde_json::json!({"error": "Missing audio file"})))
    })?;

    let speaker_id = uuid::Uuid::new_v4().to_string();
    let speakers_dir = PathBuf::from(TTS_DIR).join("speakers");
    tokio::fs::create_dir_all(&speakers_dir).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    let wav_path = format!("/tmp/speaker_{}.wav", speaker_id);
    let json_path = speakers_dir.join(format!("{}.json", speaker_id));

    tokio::fs::write(&wav_path, &audio_data).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    let output = match tokio::process::Command::new("python3")
        .arg(extract_script.to_str().unwrap_or_default())
        .arg(&wav_path)
        .arg(&json_path)
        .arg(&config.tts_model_path)
        .output()
        .await
    {
        Ok(o) => o,
        Err(e) => {
            let _ = tokio::fs::remove_file(&wav_path).await;
            return Err((StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": format!("Failed to run extraction: {}", e)}))));
        }
    };

    let _ = tokio::fs::remove_file(&wav_path).await;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({"error": format!("Speaker extraction failed: {}", stderr)})),
        ));
    }

    // Count codes in the generated JSON
    let json_content = tokio::fs::read_to_string(&json_path).await.unwrap_or_default();
    let codes_count = serde_json::from_str::<serde_json::Value>(&json_content)
        .ok()
        .and_then(|v| v.get("words").and_then(|w| w.as_array()).map(|a| a.len()))
        .unwrap_or(0);

    // Save metadata
    let meta = SpeakerMeta {
        id: speaker_id.clone(),
        name: format!("Voix {}", &speaker_id[..8]),
        codes_count,
        created_at: chrono::Utc::now().to_rfc3339(),
    };
    let mut all_meta = load_speakers_meta().await;
    all_meta.insert(0, meta.clone());
    let _ = save_speakers_meta(&all_meta).await;

    info!("Speaker extracted: id={} codes={} name={}", speaker_id, codes_count, meta.name);

    Ok(Json(ExtractSpeakerResponse {
        speaker_id,
        codes_count,
        name: meta.name,
    }))
}

pub async fn tts_speaker_file(
    Path(id): Path<String>,
) -> Result<axum::response::Response, (StatusCode, Json<serde_json::Value>)> {
    let path = PathBuf::from(TTS_DIR).join("speakers").join(format!("{}.json", id));
    if !path.exists() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({"error": "Speaker not found"})),
        ));
    }

    let data = tokio::fs::read(&path).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    Ok((
        StatusCode::OK,
        [("Content-Type", "application/json")],
        axum::body::Body::from(data),
    ).into_response())
}

pub async fn tts_list_speakers() -> Result<Json<Vec<SpeakerMeta>>, (StatusCode, Json<serde_json::Value>)> {
    let meta = load_speakers_meta().await;
    Ok(Json(meta))
}

#[derive(Deserialize)]
pub struct RenameSpeakerRequest {
    pub name: String,
}

pub async fn tts_rename_speaker(
    Path(id): Path<String>,
    Json(req): Json<RenameSpeakerRequest>,
) -> Result<Json<SpeakerMeta>, (StatusCode, Json<serde_json::Value>)> {
    let mut meta = load_speakers_meta().await;
    let entry = meta.iter_mut().find(|m| m.id == id);
    match entry {
        Some(e) => {
            e.name = req.name;
            let updated = e.clone();
            save_speakers_meta(&meta).await.map_err(|e| {
                (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e})))
            })?;
            Ok(Json(updated))
        }
        None => Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({"error": "Speaker not found"})),
        )),
    }
}

pub async fn tts_delete_speaker(
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    // Remove JSON file
    let json_path = PathBuf::from(TTS_DIR).join("speakers").join(format!("{}.json", id));
    let _ = tokio::fs::remove_file(&json_path).await;

    // Remove from metadata
    let mut meta = load_speakers_meta().await;
    meta.retain(|m| m.id != id);
    save_speakers_meta(&meta).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e})))
    })?;

    Ok(StatusCode::OK)
}
