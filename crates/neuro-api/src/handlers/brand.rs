//! `GET /v1/brand` — Extraction brand identity via **webclaw-core verbatim**.
//!
//! Délègue à `ra_pilot_core::brand::extract_brand()` (testé production webclaw,
//! ~1500 LoC dédiées : logo variants, palette couleurs, fonts, favicon, OG image).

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
pub struct BrandRequest {
    #[validate(url)]
    pub url: String,
}

#[utoipa::path(
    post,
    path = "/v1/brand",
    tag = "brand",
    request_body = BrandRequest,
    responses(
        (status = 200, description = "Brand identity extracted (logo, palette, fonts, OG image)"),
        (status = 400, description = "Invalid URL"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn brand_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<BrandRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;
    crate::security::validate_url_not_internal(&req.url)
        .await
        .map_err(ApiError::Validation)?;

    let start = std::time::Instant::now();

    // Fetch via cascade tier 1 webclaw → tier 2 V8 fallback. Le V8 est utile
    // pour les marques avec landing page SPA pure ou Cloudflare hard (le
    // brand-fingerprinting tombe sur du HTML quasi-vide en tier 1 sinon).
    let fetched = crate::handlers::fetch_strategy::fetch_with_fallback(
        &req.url,
        crate::handlers::fetch_strategy::FetchStrategy::default(),
    )
    .await?;
    let html = fetched.html.as_deref().unwrap_or("");

    // Extract brand via ra-pilot-core (webclaw verbatim) sur le HTML rendu.
    let brand = ra_pilot_core::brand::extract_brand(html, Some(&req.url));

    let latency = start.elapsed().as_millis() as u64;
    info!(
        "🎨 brand: {} en {}ms tier={:?} (name={:?}, {} logos, {} colors, {} fonts)",
        req.url,
        latency,
        fetched.tier_used,
        brand.name,
        brand.logos.len(),
        brand.colors.len(),
        brand.fonts.len()
    );

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/brand".to_string(),
        count_input_tokens(&req.url),
        count_output_tokens(brand.name.as_deref().unwrap_or("")),
        latency as i32,
        crate::pricing::BRAND_EUR,
        200,
    );

    Ok(Json(serde_json::json!({
        "url": req.url,
        "name": brand.name,
        "colors": brand.colors,
        "fonts": brand.fonts,
        "logos": brand.logos,
        "logo_url": brand.logo_url,
        "favicon_url": brand.favicon_url,
        "og_image": brand.og_image,
        "latency_ms": latency,
    })))
}
