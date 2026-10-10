//! Handler `POST /v1/rephrase` — version bloquante (réponse JSON unique).
//!
//! Pour le streaming SSE équivalent : cf. `super::stream::rephrase_stream_handler`
//! (à venir).

use super::common::{
    build_cache_key, normalize_choice, resolve_backend, rephrase_one_blocking,
    COST_PER_1K_CHARS, MAX_BATCH_SIZE, MAX_CHARS_PER_TEXT, VALID_STYLES, VALID_TONES,
};
use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AppState, RephraseItem, RephraseRequest, RephraseResponse};
use crate::providers::ProviderConfig;
use axum::{
    extract::{Json, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use std::sync::Arc;
use tracing::{info, instrument, warn};
use validator::Validate;

#[utoipa::path(
    post,
    path = "/v1/rephrase",
    tag = "rephrase",
    request_body = crate::models::RephraseRequest,
    responses(
        (status = 200, description = "Rephrased texts", body = crate::models::RephraseResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(style = %req.style, tone = %req.tone, model = %req.model))]
pub async fn rephrase_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<RephraseRequest>,
) -> Result<Response, ApiError> {
    crate::llm_slots::validate_public_model_name(Some(&req.model))?;
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    let items = req.text.items();
    if items.is_empty() {
        return Err(ApiError::Validation("text vide".to_string()));
    }
    if items.len() > MAX_BATCH_SIZE {
        return Err(ApiError::Validation(format!("batch max {} entrées", MAX_BATCH_SIZE)));
    }
    for (i, t) in items.iter().enumerate() {
        if t.is_empty() {
            return Err(ApiError::Validation(format!("text[{}] vide", i)));
        }
        if t.chars().count() > MAX_CHARS_PER_TEXT {
            return Err(ApiError::Validation(format!("text[{}] dépasse {} caractères", i, MAX_CHARS_PER_TEXT)));
        }
    }

    let style = normalize_choice(&req.style, VALID_STYLES, "default");
    let tone = normalize_choice(&req.tone, VALID_TONES, "default");
    let target_lang = req.target_lang.trim().to_uppercase();
    let target_lang_label = if target_lang.is_empty() || target_lang == "AUTO" {
        "auto".to_string()
    } else {
        target_lang.clone()
    };
    let model_choice = req.model.trim().to_lowercase();

    let start = std::time::Instant::now();

    let cache_key = build_cache_key(&items, &target_lang_label, &style, &tone, &model_choice, req.context.as_deref());
    if let Some(cached) = state.rephrase_cache.get(&cache_key).await {
        info!("rephrase cache HIT style={} tone={} count={}", style, tone, cached.rephrases.len());
        let mut clone = cached.clone();
        clone.cached = true;
        clone.cost = 0.0;
        clone.latency_ms = start.elapsed().as_millis() as u64;
        return Ok((StatusCode::OK, Json(clone)).into_response());
    }

    let (provider, model_id, model_label) = resolve_backend(&model_choice, &state)?;

    let provider_config = ProviderConfig::from_env();
    let context_opt = req.context.clone();

    let mut handles = Vec::with_capacity(items.len());
    for text in items.iter().cloned() {
        let pc = provider_config.clone();
        let style_inst = style.clone();
        let tone_inst = tone.clone();
        let target = target_lang_label.clone();
        let ctx = context_opt.clone();
        let mid = model_id.clone();
        let state_for_local = state.clone();
        let prov = provider;
        handles.push(tokio::spawn(async move {
            rephrase_one_blocking(
                prov,
                &pc,
                &mid,
                &text,
                &target,
                &style_inst,
                &tone_inst,
                ctx.as_deref(),
                state_for_local,
            )
            .await
            .map(|out| (text, out))
        }));
    }

    let mut rephrases: Vec<RephraseItem> = Vec::with_capacity(items.len());
    let mut total_chars: usize = 0;

    for h in handles {
        let joined = h.await.map_err(|e| ApiError::Inference(format!("rephrase task panicked: {}", e)))?;
        match joined {
            Ok((source_text, rewritten)) => {
                let chars = source_text.chars().count();
                total_chars += chars;
                rephrases.push(RephraseItem {
                    detected_source_lang: "auto".to_string(),
                    target_lang: target_lang_label.clone(),
                    text: rewritten,
                    billed_characters: chars,
                });
            }
            Err(e) => {
                warn!("rephrase item KO: {}", e);
                return Err(ApiError::Inference(format!("rephrase failed: {}", e)));
            }
        }
    }

    let cost = (total_chars as f64 / 1000.0) * COST_PER_1K_CHARS;
    let latency_ms = start.elapsed().as_millis() as u64;

    let output_chars: usize = rephrases.iter().map(|r| r.text.chars().count()).sum();
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/rephrase".to_string(),
        total_chars as i32,
        output_chars as i32,
        latency_ms as i32,
        cost,
        200,
    );

    let response = RephraseResponse {
        rephrases,
        total_characters: total_chars,
        cost,
        model: model_label,
        style: style.clone(),
        tone: tone.clone(),
        cached: false,
        latency_ms,
    };

    if !response.rephrases.is_empty() && response.rephrases.iter().all(|r| !r.text.is_empty()) {
        state.rephrase_cache.insert(cache_key, response.clone()).await;
    }

    Ok((StatusCode::OK, Json(response)).into_response())
}
