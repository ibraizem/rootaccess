use axum::{
    extract::{Multipart, Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::post,
    Json, Router,
};
use serde::Deserialize;
use std::sync::Arc;
use std::path::Path;
use tracing::info;
use uuid::Uuid;

#[derive(Clone)]
struct AppConfig {
    tts_bin: String,
    tts_model: String,
    tts_wavtokenizer: String,
}

#[derive(Deserialize)]
struct TtsQuery {
    #[serde(default = "default_temp")]
    temperature: f32,
    #[serde(default = "default_rp")]
    repetition_penalty: f32,
}

fn default_temp() -> f32 { 0.65 }
fn default_rp() -> f32 { 1.1 }

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    let config = Arc::new(AppConfig {
        tts_bin: std::env::var("TTS_BIN")
            .unwrap_or_else(|_| "third_party/oul-c/build/bin/llama-tts".to_string()),
        tts_model: std::env::var("TTS_MODEL")
            .unwrap_or_else(|_| "models/darija-tts-q8_0.gguf".to_string()),
        tts_wavtokenizer: std::env::var("TTS_WAVTOKENIZER")
            .unwrap_or_else(|_| "models/wavtokenizer-large-75-f16.gguf".to_string()),
    });

    let app = Router::new()
        .route("/v1/tts", post(tts_handler))
        .with_state(config);

    let addr = "0.0.0.0:3000";
    info!("TTS server listening on {}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn tts_handler(
    State(config): State<Arc<AppConfig>>,
    Query(query): Query<TtsQuery>,
    mut multipart: Multipart,
) -> Result<axum::response::Response, (StatusCode, Json<serde_json::Value>)> {
    for path in [&config.tts_bin, &config.tts_model, &config.tts_wavtokenizer] {
        if !Path::new(path).exists() {
            return Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({"error": format!("File not found: {}", path)})),
            ));
        }
    }

    let mut text: Option<String> = None;
    let mut speaker_audio: Option<Vec<u8>> = None;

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
            _ => {}
        }
    }

    let text = text.ok_or_else(|| {
        (StatusCode::BAD_REQUEST, Json(serde_json::json!({"error": "Missing 'text' field"})))
    })?;

    let rid = Uuid::new_v4();
    let out = format!("/tmp/tts_{}.wav", rid);

    let mut cmd = tokio::process::Command::new(&config.tts_bin);
    cmd.arg("-m").arg(&config.tts_model)
        .arg("-mv").arg(&config.tts_wavtokenizer)
        .arg("-p").arg(&text)
        .arg("-o").arg(&out)
        .arg("--temp").arg(query.temperature.to_string())
        .arg("--repeat-penalty").arg(query.repetition_penalty.to_string());

    let mut speaker_json_path: Option<String> = None;

    if let Some(audio_data) = speaker_audio {
        let speaker_wav_path = format!("/tmp/speaker_{}.wav", Uuid::new_v4());
        if let Err(e) = tokio::fs::write(&speaker_wav_path, &audio_data).await {
            tracing::warn!("Failed to save speaker audio: {}", e);
        } else {
            let extract_script = std::env::current_dir()
                .unwrap_or_default()
                .join("scripts/extract_speaker.py");

            if extract_script.exists() {
                let json_path = format!("/tmp/speaker_{}.json", Uuid::new_v4());
                let extract_output = tokio::process::Command::new("python3")
                    .arg(extract_script.to_str().unwrap_or_default())
                    .arg(&speaker_wav_path)
                    .arg(&json_path)
                    .arg(&config.tts_model)
                    .output()
                    .await;

                match extract_output {
                    Ok(out) if out.status.success() => {
                        speaker_json_path = Some(json_path.clone());
                        cmd.arg("--tts-speaker-file").arg(&json_path);
                        info!("Speaker extracted to {}", json_path);
                    }
                    Ok(out) => {
                        let stderr = String::from_utf8_lossy(&out.stderr);
                        tracing::warn!("Speaker extraction failed: {}", stderr);
                    }
                    Err(e) => {
                        tracing::warn!("Failed to run speaker extraction: {}", e);
                    }
                }
            } else {
                tracing::warn!("extract_speaker.py not found, running without speaker");
            }
            let _ = tokio::fs::remove_file(&speaker_wav_path).await;
        }
    }

    info!("TTS generate id={}", rid);

    let output = cmd.output().await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let _ = tokio::fs::remove_file(&out).await;
        if let Some(ref sp) = speaker_json_path { let _ = tokio::fs::remove_file(sp).await; }
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({"error": format!("TTS failed: {}", stderr)})),
        ));
    }

    let audio = tokio::fs::read(&out).await.map_err(|e| {
        (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": e.to_string()})))
    })?;

    let _ = tokio::fs::remove_file(&out).await;
    if let Some(ref sp) = speaker_json_path { let _ = tokio::fs::remove_file(sp).await; }

    info!("TTS done id={} size={}", rid, audio.len());
    Ok((StatusCode::OK, [("Content-Type", "audio/wav")], axum::body::Body::from(audio)).into_response())
}
