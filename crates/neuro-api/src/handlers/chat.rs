//! Handler Chat — Streaming SSE via FFI oul-c (chat pur, sans RAG).
//!
//! Pipeline :
//!   1. `Engine::apply_chat_template(messages, add_assistant=true)` → prompt
//!      formaté selon le chat template intégré au GGUF.
//!   2. `tokio::task::spawn_blocking` héberge la génération synchrone CPU-bound
//!      et pousse chaque chunk dans un `mpsc::Sender<SseEvent>`.
//!   3. `tokio_stream::wrappers::ReceiverStream` transforme en `Stream<Event>`
//!      pour `axum::response::Sse`.
//!
//! Deux modes :
//!   - `stream=true` (défaut) : SSE streaming comme ci-dessus.
//!   - `stream=false` : collecte les chunks et retourne `{ "answer": "...", "total_tokens": N }` en JSON.
//!
//! Protocole SSE (aligné avec `neuro_web::SseEvent`) — chaque ligne est un
//! `data: <JSON flat>` avec un champ `event` discriminant :
//!   - `{"event": "AnswerChunk", "chunk": "<texte>"}`
//!   - `{"event": "Done", "total_tokens": <usize>}`
//!   - `{"event": "Error", "message": "<raison>"}`

use crate::engine::SamplingParams;
use crate::error::ApiError;
use crate::handlers::neuro_web::SseEvent;
use crate::llm_slots::{BackendResolutionError, LlmBackend};
use crate::models::AppState;
use crate::providers::{stream_chat_completion, Provider, ProviderConfig};
use axum::{
    extract::State,
    http::StatusCode,
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse,
    },
    Json,
};
use serde::{Deserialize, Serialize};
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;
use tracing::warn;

#[derive(Debug, Deserialize, Clone)]
pub struct ChatMessage {
    pub role: String, // "user" | "assistant" | "system"
    pub content: String,
}

#[derive(Debug, Deserialize)]
pub struct ChatRequest {
    pub messages: Vec<ChatMessage>,
    #[serde(default = "default_max_tokens")]
    pub max_tokens: usize,
    #[serde(default = "default_temperature")]
    pub temperature: f32,
    /// Modèle local explicite (chargé via la console superadmin). None → default.
    #[serde(default)]
    pub model: Option<String>,
    /// Mode streaming SSE (défaut: true). false → réponse JSON unique.
    #[serde(default = "default_true")]
    pub stream: bool,
}

fn default_max_tokens() -> usize { 512 }
fn default_temperature() -> f32 { 0.7 }
fn default_true() -> bool { true }

#[derive(Debug, Serialize)]
pub struct ChatErrorBody {
    pub error: String,
    pub detail: String,
}

#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub answer: String,
    pub total_tokens: usize,
    pub latency_ms: u64,
}

pub async fn neuro_chat_stream(
    State(state): State<Arc<AppState>>,
    Json(req): Json<ChatRequest>,
) -> Result<axum::response::Response, ApiError> {
    crate::llm_slots::validate_public_model_name(req.model.as_deref())?;

    // Résout le backend avec fallback Cerebras transparent. Aligné sur
    // `/v1/answer` : on ne renvoie 503 que si AUCUN backend (local ni Cerebras)
    // n'est dispo.
    let backend = match crate::llm_slots::resolve_local_or_cerebras(&state, req.model.as_deref()) {
        Ok(b) => {
            if let LlmBackend::Local { picked_name, .. } = &b {
                if let Some(req_model) = req.model.as_deref() {
                    if picked_name != req_model {
                        warn!(
                            "/chat: model='{}' indispo → fallback '{}'",
                            req_model, picked_name
                        );
                    }
                }
            }
            b
        }
        Err(BackendResolutionError::Unavailable) => {
            return Ok((
                StatusCode::SERVICE_UNAVAILABLE,
                Json(ChatErrorBody {
                    error: "engine_unavailable".to_string(),
                    detail: "Aucun modèle disponible. Réessayez plus tard.".to_string(),
                }),
            )
                .into_response());
        }
        Err(BackendResolutionError::UnknownModel(unknown)) => {
            return Ok((
                StatusCode::BAD_REQUEST,
                Json(ChatErrorBody {
                    error: "model_not_found".to_string(),
                    detail: format!(
                        "Modèle '{}' inconnu. {}",
                        unknown,
                        crate::llm_slots::public_models_help()
                    ),
                }),
            )
                .into_response());
        }
    };

    let messages_tuples: Vec<(String, String)> = req
        .messages
        .iter()
        .map(|m| (m.role.clone(), m.content.clone()))
        .collect();

    let (tx, mut rx) = mpsc::channel::<SseEvent>(1024);
    let max_tokens = req.max_tokens.min(4096);
    let temperature = req.temperature;

    let start = std::time::Instant::now();
    let cancel = Arc::new(std::sync::atomic::AtomicBool::new(false));

    match backend {
        LlmBackend::Local { scheduler, picked_name } => {
            let prompt =
                crate::engine::apply_chat_template_for(&messages_tuples, true, &picked_name);
            let mut params = SamplingParams::default();
            params.temperature = temperature;
            let mut chunk_rx = match crate::engine::generate_text_stream_auto(
                &scheduler,
                &prompt,
                max_tokens,
                params,
                cancel,
            ) {
                Ok(rx) => rx,
                Err(e) => {
                    warn!("generate_text_stream failed: {}", e);
                    return Ok((
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(ChatErrorBody {
                            error: "inference_error".to_string(),
                            detail: e,
                        }),
                    )
                        .into_response());
                }
            };
            tokio::spawn(async move {
                let gen_start = std::time::Instant::now();
                while let Some(evt) = chunk_rx.recv().await {
                    match evt {
                        crate::engine::ChunkResult::Token(piece) => {
                            if tx
                                .send(SseEvent::AnswerChunk { index: None, chunk: piece })
                                .await
                                .is_err()
                            {
                                crate::middleware::inference_metrics::record_sse_drop("chat");
                                return;
                            }
                        }
                        crate::engine::ChunkResult::Done(n) => {
                            crate::middleware::inference_metrics::ENGINE_GENERATE_MS
                                .observe(gen_start.elapsed().as_millis() as f64);
                            let _ = tx
                                .send(SseEvent::Done {
                                    total_tokens: n,
                                    latency_ms: Some(start.elapsed().as_millis() as u64),
                                    latency_breakdown: None,
                                    total_characters: None,
                                    cost: None,
                                    cached: None,
                                })
                                .await;
                            return;
                        }
                        crate::engine::ChunkResult::Error(msg) => {
                            let _ = tx.send(SseEvent::Error { message: msg }).await;
                            return;
                        }
                    }
                }
            });
        }
        LlmBackend::Cerebras => {
            tokio::spawn(async move {
                let gen_start = std::time::Instant::now();
                let tx_cb = tx.clone();
                let cancel_cb = cancel.clone();
                let token_count = Arc::new(std::sync::atomic::AtomicUsize::new(0));
                let token_cb = token_count.clone();

                let cfg = ProviderConfig::from_env();
                let result = stream_chat_completion(
                    Provider::Cerebras,
                    &cfg,
                    "gpt-oss-120b",
                    &messages_tuples,
                    max_tokens,
                    temperature,
                    move |chunk| {
                        if cancel_cb.load(std::sync::atomic::Ordering::Relaxed) {
                            return false;
                        }
                        if chunk.is_empty() {
                            return true;
                        }
                        token_cb.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        match tx_cb.try_send(SseEvent::AnswerChunk {
                            index: None,
                            chunk: chunk.to_string(),
                        }) {
                            Ok(_) => true,
                            Err(_) => {
                                crate::middleware::inference_metrics::record_sse_drop("chat");
                                false
                            }
                        }
                    },
                )
                .await;
                crate::middleware::inference_metrics::ENGINE_GENERATE_MS
                    .observe(gen_start.elapsed().as_millis() as f64);
                match result {
                    Ok(_) => {
                        let _ = tx
                            .send(SseEvent::Done {
                                total_tokens: token_count
                                    .load(std::sync::atomic::Ordering::Relaxed),
                                latency_ms: Some(start.elapsed().as_millis() as u64),
                                latency_breakdown: None,
                                total_characters: None,
                                cost: None,
                                cached: None,
                            })
                            .await;
                    }
                    Err(e) => {
                        let _ = tx
                            .send(SseEvent::Error {
                                message: format!("cerebras: {}", e),
                            })
                            .await;
                    }
                }
            });
        }
    };

    // ── Mode non-streaming : collecte les chunks et retourne JSON ─────
    if !req.stream {
        let mut answer = String::new();
        let mut total_tokens = 0usize;
        let mut error_msg = None::<String>;

        while let Some(evt) = rx.recv().await {
            match evt {
                SseEvent::AnswerChunk { chunk, .. } => answer.push_str(&chunk),
                SseEvent::Done { total_tokens: n, .. } => {
                    total_tokens = n;
                    break;
                }
                SseEvent::Error { message } => {
                    error_msg = Some(message);
                    break;
                }
                _ => {}
            }
        }

        let latency_ms = start.elapsed().as_millis() as u64;

        if let Some(msg) = error_msg {
            return Ok((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ChatErrorBody {
                    error: "inference_error".to_string(),
                    detail: msg,
                }),
            )
                .into_response());
        }

        return Ok(Json(ChatResponse {
            answer,
            total_tokens,
            latency_ms,
        })
        .into_response());
    }

    // ── Mode streaming SSE ────────────────────────────────────────────
    let event_stream = ReceiverStream::new(rx).map(|ev| {
        let json = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".to_string());
        Ok::<_, Infallible>(Event::default().data(json))
    });

    Ok(Sse::new(event_stream)
        .keep_alive(KeepAlive::default())
        .into_response())
}
