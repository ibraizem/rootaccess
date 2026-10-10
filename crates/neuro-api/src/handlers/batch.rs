//! `POST /v1/batch` — Multi-URL fetch via **webclaw FetchClient::fetch_batch**.
//!
//! Parallèle (concurrency interne webclaw), avec retry 429/5xx intégré.
//! Délègue à `ra_pilot_fetch::FetchClient::fetch_batch` qui retourne
//! `Vec<BatchResult<FetchResult>>`. On extrait ensuite via `ra_pilot_core::extract`.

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
pub struct BatchRequest {
    #[validate(length(min = 1, max = 50))]
    pub urls: Vec<String>,
    #[serde(default = "default_format")]
    pub format: String,
}
fn default_format() -> String { "markdown".to_string() }

#[utoipa::path(
    post,
    path = "/v1/batch",
    tag = "batch",
    request_body = BatchRequest,
    responses(
        (status = 200, description = "Batch fetch+extract — parallel with retry"),
        (status = 400, description = "Invalid request"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn batch_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<BatchRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;

    let start = std::time::Instant::now();
    let fc = crate::handlers::crawl::shared_fetch_client_arc();

    // SSRF check sur chaque URL avant fetch. Parallélisé via `try_join_all` :
    // chaque check = 1 DNS lookup async ; en série on accumulait ~50× la
    // latence DNS (≈ 1-2s sur batch max) avant le 1er fetch. En parallèle on
    // paye le max(latencies), bornée par le DNS resolver lui-même.
    let ssrf_checks = req.urls.iter().map(|url| async move {
        crate::security::validate_url_not_internal(url)
            .await
            .map_err(|e| format!("URL {}: {}", url, e))
    });
    if let Err(e) = futures::future::try_join_all(ssrf_checks).await {
        return Err(ApiError::Validation(e));
    }

    // fetch_batch webclaw : parallèle avec semaphore interne + retry.
    let url_refs: Vec<&str> = req.urls.iter().map(|s| s.as_str()).collect();
    let results = fc.fetch_batch(&url_refs, 5).await;

    let mut pages = Vec::with_capacity(results.len());
    let mut successful = 0usize;
    let mut total_content_chars = 0usize;
    for (url, br) in req.urls.iter().zip(results.iter()) {
        match &br.result {
            Ok(fetched) => {
                let html = fetched.html.clone();
                let (title, content) = match ra_pilot_core::extract(&html, Some(url)) {
                    Ok(ext) => {
                        let t = ext.metadata.title.clone().unwrap_or_default();
                        let c = match req.format.as_str() {
                            "html" => html.clone(),
                            "text" => ext.content.plain_text.clone(),
                            _ => ext.content.markdown.clone(),
                        };
                        (t, c)
                    }
                    Err(_) => (String::new(), html.clone()),
                };
                total_content_chars += content.len();
                successful += 1;
                pages.push(serde_json::json!({
                    "url": url,
                    "ok": true,
                    "title": title,
                    "content": content,
                    "status": fetched.status,
                    "elapsed_ms": fetched.elapsed.as_millis() as u64,
                }));
            }
            Err(e) => {
                pages.push(serde_json::json!({
                    "url": url,
                    "ok": false,
                    "error": format!("{e}"),
                }));
            }
        }
    }

    let latency = start.elapsed().as_millis() as u64;
    let cost = (successful as f64) * crate::pricing::BATCH_PER_SUCCESS_EUR;
    info!(
        "📦 batch webclaw: {}/{} ok, {} chars, {}ms",
        successful,
        req.urls.len(),
        total_content_chars,
        latency
    );

    let urls_joined = req.urls.join(" ");
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/batch".to_string(),
        count_input_tokens(&urls_joined),
        count_output_tokens(&format!("{}", total_content_chars)),
        latency as i32,
        cost,
        200,
    );

    Ok(Json(serde_json::json!({
        "total": req.urls.len(),
        "successful": successful,
        "pages": pages,
        "total_latency_ms": latency,
        "cost": cost,
    })))
}
