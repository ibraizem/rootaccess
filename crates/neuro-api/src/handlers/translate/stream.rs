//! Handler `POST /v1/translate/stream` — Streaming SSE multiplex.
//!
//! Mêmes paramètres que `POST /v1/translate` (DTO `TranslateRequest` réutilisé).
//! Émet la séquence d'événements suivante via `text/event-stream` :
//!   - Par item du batch (en parallèle, multiplexés par `index`) :
//!       * `ItemStart { index, source_chars }`
//!       * 1..N × `AnswerChunk { index: Some(i), chunk }`   (tokens bruts LLM)
//!       * `ItemEnd { index, text }`     (texte post-stripped — source de vérité)
//!     ou en cas d'échec :
//!       * `ItemError { index, message }`
//!   - À la fin de tous les items :
//!       * `Done { total_characters, cost, cached, latency_ms }`
//!
//! Côté frontend : afficher `AnswerChunk` en live, puis **remplacer** par
//! `ItemEnd.text` une fois reçu. Le coût est facturé via `ApiLogger::log_usage`
//! (UPDATE atomique `WHERE credits_remaining >= cost`), identique au blocking.

use super::common::{
    build_cache_key, normalize_formality, normalize_lang, resolve_backend,
    translate_one_stream, COST_PER_1K_CHARS, MAX_BATCH_SIZE, MAX_CHARS_PER_TEXT,
};
use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::handlers::neuro_web::SseEvent;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranslateRequest, TranslateResponse, TranslationItem};
use crate::providers::ProviderConfig;
use axum::{
    extract::{Json, State},
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
};
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio::task::JoinSet;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;
use tracing::{info, instrument, warn};
use validator::Validate;

#[utoipa::path(
    post,
    path = "/v1/translate/stream",
    tag = "translate",
    request_body = crate::models::TranslateRequest,
    responses(
        (status = 200, description = "Server-Sent Events stream (text/event-stream). \
                                       Émet ItemStart, AnswerChunk, ItemEnd, ItemError, \
                                       Done — cf. enum SseEvent."),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(target = %req.target_lang, model = %req.model))]
pub async fn translate_stream_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranslateRequest>,
) -> Result<Response, ApiError> {
    // ── Validation identique au handler blocking ────────────────────────
    crate::llm_slots::validate_public_model_name(Some(&req.model))?;
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    let items = req.text.items();
    if items.is_empty() {
        return Err(ApiError::Validation("text vide".to_string()));
    }
    if items.len() > MAX_BATCH_SIZE {
        return Err(ApiError::Validation(format!(
            "batch max {} entrées",
            MAX_BATCH_SIZE
        )));
    }
    for (i, t) in items.iter().enumerate() {
        if t.is_empty() {
            return Err(ApiError::Validation(format!("text[{}] vide", i)));
        }
        if t.chars().count() > MAX_CHARS_PER_TEXT {
            return Err(ApiError::Validation(format!(
                "text[{}] dépasse {} caractères",
                i, MAX_CHARS_PER_TEXT
            )));
        }
    }

    let target_lang = normalize_lang(&req.target_lang);
    let source_lang_norm = normalize_lang(&req.source_lang);
    let formality = normalize_formality(&req.formality);
    let model_choice = req.model.trim().to_lowercase();
    let glossary = req.glossary.clone().unwrap_or_default();
    let context_opt = req.context.clone();
    let preserve_fmt = req.preserve_formatting;

    let start = std::time::Instant::now();
    let cache_key = build_cache_key(
        &items,
        &source_lang_norm,
        &target_lang,
        &formality,
        &model_choice,
        req.context.as_deref(),
        req.preserve_formatting,
    );

    let (tx, rx) = mpsc::channel::<SseEvent>(1024);

    // ── Cache HIT : émettre la réponse complète instantanément en SSE ──
    if let Some(cached) = state.translate_cache.get(&cache_key).await {
        let tx_hit = tx.clone();
        let cached_clone = cached.clone();
        let hit_start = start;
        tokio::spawn(async move {
            for (i, item) in cached_clone.translations.iter().enumerate() {
                let _ = tx_hit
                    .send(SseEvent::ItemStart {
                        index: i,
                        source_chars: item.billed_characters,
                    })
                    .await;
                let _ = tx_hit
                    .send(SseEvent::AnswerChunk {
                        index: Some(i),
                        chunk: item.text.clone(),
                    })
                    .await;
                let _ = tx_hit
                    .send(SseEvent::ItemEnd {
                        index: i,
                        text: item.text.clone(),
                    })
                    .await;
            }
            let _ = tx_hit
                .send(SseEvent::Done {
                    total_tokens: 0,
                    latency_ms: Some(hit_start.elapsed().as_millis() as u64),
                    latency_breakdown: None,
                    total_characters: Some(cached_clone.total_characters),
                    cost: Some(0.0),
                    cached: Some(true),
                })
                .await;
        });
        return Ok(build_sse_response(rx));
    }

    // ── Résolution backend (peut renvoyer 503 ou 400) ──────────────────
    let (provider, model_id, model_label) = resolve_backend(&model_choice, &state)?;

    // ── Pipeline streaming multiplex sous une task superviseur ─────────
    let provider_config = ProviderConfig::from_env();
    let claims_for_log = claims.clone();
    let state_for_supervisor = state.clone();

    // Drapeau d'annulation partagé entre tous les items du batch + la closure
    // remote + la boucle locale. Flippé à `true` dès qu'un item détecte
    // `tx.send(..).is_err()` (client SSE fermé). Évite de payer pour des
    // tokens qu'on ne livrera plus.
    let cancel_flag = Arc::new(std::sync::atomic::AtomicBool::new(false));

    tokio::spawn(async move {
        let mut join_set: JoinSet<(usize, usize, Result<String, String>)> = JoinSet::new();
        let total_items = items.len();

        for (index, text) in items.iter().cloned().enumerate() {
            let tx_item = tx.clone();
            let pc = provider_config.clone();
            let mid = model_id.clone();
            let target = target_lang.clone();
            let source = source_lang_norm.clone();
            let formality_inst = formality.clone();
            let ctx = context_opt.clone();
            let gloss = glossary.clone();
            let state_for_item = state.clone();
            let prov = provider;
            let preserve = preserve_fmt;
            let cancel_for_item = cancel_flag.clone();

            join_set.spawn(async move {
                let source_chars = text.chars().count();
                if tx_item
                    .send(SseEvent::ItemStart { index, source_chars })
                    .await
                    .is_err()
                {
                    cancel_for_item.store(true, std::sync::atomic::Ordering::Relaxed);
                    return (index, source_chars, Err("client disconnected".to_string()));
                }

                let result = translate_one_stream(
                    prov,
                    &pc,
                    &mid,
                    &text,
                    &source,
                    &target,
                    &formality_inst,
                    ctx.as_deref(),
                    &gloss,
                    preserve,
                    state_for_item,
                    tx_item.clone(),
                    index,
                    cancel_for_item.clone(),
                )
                .await;

                match &result {
                    Ok(final_text) => {
                        if tx_item
                            .send(SseEvent::ItemEnd {
                                index,
                                text: final_text.clone(),
                            })
                            .await
                            .is_err()
                        {
                            cancel_for_item.store(true, std::sync::atomic::Ordering::Relaxed);
                        }
                    }
                    Err(msg) => {
                        let _ = tx_item
                            .send(SseEvent::ItemError {
                                index,
                                message: msg.clone(),
                            })
                            .await;
                    }
                }

                (index, source_chars, result)
            });
        }

        let mut final_translations: Vec<TranslationItem> = Vec::with_capacity(total_items);
        let mut total_chars: usize = 0;
        let mut all_succeeded = true;

        while let Some(joined) = join_set.join_next().await {
            match joined {
                Ok((_index, source_chars, Ok(final_text))) => {
                    total_chars += source_chars;
                    final_translations.push(TranslationItem {
                        detected_source_lang: if source_lang_norm == "auto" {
                            "auto".to_string()
                        } else {
                            source_lang_norm.clone()
                        },
                        text: final_text,
                        billed_characters: source_chars,
                    });
                }
                Ok((_, _, Err(_))) => {
                    all_succeeded = false;
                }
                Err(e) => {
                    warn!("translate stream task panic: {}", e);
                    all_succeeded = false;
                }
            }
        }

        let cancelled = cancel_flag.load(std::sync::atomic::Ordering::Relaxed);
        let cost = (total_chars as f64 / 1000.0) * COST_PER_1K_CHARS;
        let latency_ms = start.elapsed().as_millis() as u64;

        // Met à jour le cache Moka si tout est OK *et* le client était
        // toujours là — on ne cache pas du travail jamais consommé pour
        // ne pas créer de divergence (cf. review Task 3).
        if !cancelled
            && all_succeeded
            && !final_translations.is_empty()
            && final_translations.iter().all(|t| !t.text.is_empty())
        {
            let response = TranslateResponse {
                translations: final_translations.clone(),
                total_characters: total_chars,
                cost,
                model: model_label.clone(),
                cached: false,
                latency_ms,
            };
            state_for_supervisor
                .translate_cache
                .insert(cache_key.clone(), response)
                .await;
        }

        // Débit atomique via ApiLogger (UPDATE WHERE credits_remaining >= cost).
        // En cas d'annulation client *avant* qu'un seul ItemEnd ait été délivré,
        // on ne facture rien (`total_chars` ne s'incrémente que sur les items
        // qui ont réussi côté handler — pas une garantie de livraison parfaite,
        // mais empêche de facturer un client qui a coupé instantanément).
        if !cancelled && total_chars > 0 {
            let output_chars: usize = final_translations
                .iter()
                .map(|t| t.text.chars().count())
                .sum();
            ApiLogger::log_usage(
                state_for_supervisor.clone(),
                claims_for_log,
                "/v1/translate/stream".to_string(),
                total_chars as i32,
                output_chars as i32,
                latency_ms as i32,
                cost,
                200,
            );
        }

        let _ = tx
            .send(SseEvent::Done {
                total_tokens: 0,
                latency_ms: Some(latency_ms),
                latency_breakdown: None,
                total_characters: Some(total_chars),
                cost: Some(cost),
                cached: Some(false),
            })
            .await;

        info!(
            "translate/stream target={} items={} chars={} cancelled={} cost={:.6} latency_ms={}",
            target_lang, total_items, total_chars, cancelled, cost, latency_ms
        );
    });

    Ok(build_sse_response(rx))
}

fn build_sse_response(rx: mpsc::Receiver<SseEvent>) -> Response {
    let event_stream = ReceiverStream::new(rx).map(|ev| {
        let json = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".to_string());
        Ok::<_, Infallible>(Event::default().data(json))
    });
    Sse::new(event_stream)
        .keep_alive(KeepAlive::default())
        .into_response()
}
