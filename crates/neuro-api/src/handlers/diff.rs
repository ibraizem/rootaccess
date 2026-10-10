//! `POST /v1/diff` — Snapshot+compare via **webclaw-core verbatim**.
//!
//! 2 modes :
//! 1. `previous_url` fourni → fetch les 2 URLs, extract + diff
//! 2. `previous_content` (markdown) fourni → fetch URL courante, extract, compare texte

use axum::{extract::State, Json};
use serde::Deserialize;
use std::sync::Arc;
use tracing::{info, instrument};
use utoipa::ToSchema;
use validator::Validate;

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct DiffRequest {
    /// URL courante à snapshoter.
    #[validate(url)]
    pub url: String,
    /// URL d'un snapshot précédent (mode 1). Mutuellement exclusif avec
    /// `previous_content`. Si les 2 fournis, `previous_url` priorise.
    #[validate(url)]
    #[serde(default)]
    pub previous_url: Option<String>,
    /// Contenu markdown précédent (mode 2). Si fourni, on compare texte.
    #[serde(default)]
    pub previous_content: Option<String>,
}

#[utoipa::path(
    post,
    path = "/v1/diff",
    tag = "diff",
    request_body = DiffRequest,
    responses(
        (status = 200, description = "Diff computed between current and previous snapshots"),
        (status = 400, description = "Invalid request"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn diff_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<DiffRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;
    crate::security::validate_url_not_internal(&req.url)
        .await
        .map_err(ApiError::Validation)?;

    let start = std::time::Instant::now();

    // Fetch URL courante via cascade tier 1 webclaw → tier 2 V8 fallback.
    // `fetch_with_fallback` retourne déjà l'ExtractionResult complet (markdown
    // + métadonnées + liens), pas besoin de re-call ra_pilot_core::extract.
    let curr_fetched = crate::handlers::fetch_strategy::fetch_with_fallback(
        &req.url,
        crate::handlers::fetch_strategy::FetchStrategy::default(),
    )
    .await?;
    let curr = curr_fetched.extraction.clone();

    // Mode 1 : previous_url fourni → fetch + extract aussi (avec même cascade).
    let diff_result = if let Some(prev_url) = req.previous_url.as_deref() {
        crate::security::validate_url_not_internal(prev_url)
            .await
            .map_err(ApiError::Validation)?;
        let prev_fetched = crate::handlers::fetch_strategy::fetch_with_fallback(
            prev_url,
            crate::handlers::fetch_strategy::FetchStrategy::default(),
        )
        .await?;
        let prev = prev_fetched.extraction;
        ra_pilot_core::diff::diff(&prev, &curr)
    } else if let Some(prev_text) = req.previous_content.as_deref() {
        // Mode 2 : construit un ExtractionResult "fake" depuis le texte fourni.
        let mut prev = curr.clone();
        prev.content.markdown = prev_text.to_string();
        prev.content.plain_text = prev_text.to_string();
        ra_pilot_core::diff::diff(&prev, &curr)
    } else {
        return Err(ApiError::Validation(
            "previous_url OU previous_content requis".into(),
        ));
    };

    let latency = start.elapsed().as_millis() as u64;
    info!(
        "📊 diff: {} (status={:?}, +{} -{} links, Δ{} words) en {}ms",
        req.url,
        diff_result.status,
        diff_result.links_added.len(),
        diff_result.links_removed.len(),
        diff_result.word_count_delta,
        latency
    );

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/diff".to_string(),
        count_input_tokens(&req.url),
        count_output_tokens(&curr.content.markdown),
        latency as i32,
        crate::pricing::DIFF_EUR,
        200,
    );

    Ok(Json(serde_json::json!({
        "url": req.url,
        "status": format!("{:?}", diff_result.status),
        "text_diff": diff_result.text_diff,
        "metadata_changes": diff_result.metadata_changes,
        "links_added": diff_result.links_added,
        "links_removed": diff_result.links_removed,
        "word_count_delta": diff_result.word_count_delta,
        "current_markdown": curr.content.markdown,
        "latency_ms": latency,
    })))
}
