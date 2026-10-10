//! Handler `POST /v1/translate` — version bloquante (réponse JSON unique).
//!
//! Pour le streaming SSE équivalent : cf. `super::stream::translate_stream_handler`
//! (à venir).

use super::common::{
    build_cache_key, normalize_formality, normalize_lang, resolve_backend,
    translate_one_blocking, COST_PER_1K_CHARS, MAX_BATCH_SIZE, MAX_CHARS_PER_TEXT,
};
use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranslateRequest, TranslateResponse, TranslationItem};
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
    path = "/v1/translate",
    tag = "translate",
    request_body = crate::models::TranslateRequest,
    responses(
        (status = 200, description = "Translations", body = crate::models::TranslateResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(target = %req.target_lang, model = %req.model))]
pub async fn translate_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranslateRequest>,
) -> Result<Response, ApiError> {
    // ── Validation ─────────────────────────────────────────────────────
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

    let start = std::time::Instant::now();

    // ── Cache lookup global (toute la requête, pas item-by-item) ──────
    let cache_key = build_cache_key(
        &items,
        &source_lang_norm,
        &target_lang,
        &formality,
        &model_choice,
        req.context.as_deref(),
        req.preserve_formatting,
    );
    if let Some(cached) = state.translate_cache.get(&cache_key).await {
        info!(
            "translate cache HIT target={} count={}",
            target_lang,
            cached.translations.len()
        );
        let mut clone = cached.clone();
        clone.cached = true;
        clone.cost = 0.0;
        clone.latency_ms = start.elapsed().as_millis() as u64;
        return Ok((StatusCode::OK, Json(clone)).into_response());
    }

    // ── Résolution provider + model ID ─────────────────────────────────
    let (provider, model_id, model_label) = resolve_backend(&model_choice, &state)?;

    // ── Traduction (parallélisable sur batch via tokio::join_all) ──────
    let provider_config = ProviderConfig::from_env();
    let glossary = req.glossary.clone().unwrap_or_default();
    let context_opt = req.context.clone();
    let preserve_fmt = req.preserve_formatting;

    let mut handles = Vec::with_capacity(items.len());
    for text in items.iter().cloned() {
        let pc = provider_config.clone();
        let target = target_lang.clone();
        let source = source_lang_norm.clone();
        let formality_inst = formality.clone();
        let ctx = context_opt.clone();
        let gloss = glossary.clone();
        let mid = model_id.clone();
        let state_for_local = state.clone();
        let prov = provider;
        let preserve = preserve_fmt;
        handles.push(tokio::spawn(async move {
            translate_one_blocking(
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
                state_for_local,
            )
            .await
            .map(|out| (text, out))
        }));
    }

    let mut translations: Vec<TranslationItem> = Vec::with_capacity(items.len());
    let mut total_chars: usize = 0;

    for h in handles {
        let joined = h.await.map_err(|e| {
            ApiError::Inference(format!("translate task panicked: {}", e))
        })?;
        match joined {
            Ok((source_text, translated)) => {
                let chars = source_text.chars().count();
                total_chars += chars;
                translations.push(TranslationItem {
                    detected_source_lang: if source_lang_norm == "auto" {
                        "auto".to_string()
                    } else {
                        source_lang_norm.clone()
                    },
                    text: translated,
                    billed_characters: chars,
                });
            }
            Err(e) => {
                warn!("translate item KO: {}", e);
                return Err(ApiError::Inference(format!(
                    "translation failed: {}",
                    e
                )));
            }
        }
    }

    let cost = (total_chars as f64 / 1000.0) * COST_PER_1K_CHARS;
    let latency_ms = start.elapsed().as_millis() as u64;

    // ── Logging billing ───────────────────────────────────────────────
    let output_chars: usize = translations.iter().map(|t| t.text.chars().count()).sum();
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/translate".to_string(),
        total_chars as i32,
        output_chars as i32,
        latency_ms as i32,
        cost,
        200,
    );

    let response = TranslateResponse {
        translations,
        total_characters: total_chars,
        cost,
        model: model_label,
        cached: false,
        latency_ms,
    };

    // Cache uniquement si on a au moins une traduction non vide.
    if !response.translations.is_empty() && response.translations.iter().all(|t| !t.text.is_empty()) {
        state.translate_cache.insert(cache_key, response.clone()).await;
    }

    Ok((StatusCode::OK, Json(response)).into_response())
}
