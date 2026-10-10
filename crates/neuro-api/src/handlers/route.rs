//! Handler /v1/route — classification zero-shot de routage.
//!
//! Phase 1 : classification via embeddings BGE-m3 (candle). Embed la query +
//! chaque target en 1 batch, cosine, retourne le best match. Fallback sur
//! word-overlap lexical si le modèle n'est pas chargeable.

use crate::api_log::ApiLogger;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};
use axum::{
    extract::{Json, State},
    response::IntoResponse,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::info;
use utoipa::ToSchema;

#[derive(Deserialize, Debug, ToSchema)]
pub struct RouteRequest {
    pub query: String,
    pub targets: Vec<String>,
    #[serde(default = "default_threshold")]
    pub threshold: f32,
}

fn default_threshold() -> f32 { 0.5 }

#[derive(Serialize, ToSchema)]
pub struct RouteResponse {
    pub best_route: String,
    pub score: f32,
    /// `true` si aucun target n'a atteint le `threshold` demandé. Le caller
    /// peut alors choisir d'ignorer le résultat ou de retomber sur un default.
    pub below_threshold: bool,
}

#[utoipa::path(
    post,
    path = "/v1/route/classify",
    tag = "route",
    request_body = RouteRequest,
    responses(
        (status = 200, description = "Best target with score", body = RouteResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[axum::debug_handler]
pub async fn route_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(payload): Json<RouteRequest>,
) -> impl IntoResponse {
    let start = std::time::Instant::now();
    info!("🚀 Routage zero-shot via BGE-m3 : '{}'", payload.query);

    if payload.targets.is_empty() {
        return axum::Json(RouteResponse {
            best_route: "unknown".to_string(),
            score: 0.0,
            below_threshold: true,
        })
        .into_response();
    }

    // Classification zero-shot via cosine sur embeddings BGE-m3.
    // Batch unique : [query, target_0, target_1, ...]
    let mut batch_owned: Vec<String> = Vec::with_capacity(payload.targets.len() + 1);
    batch_owned.push(payload.query.clone());
    batch_owned.extend(payload.targets.iter().cloned());
    let batch_refs: Vec<&str> = batch_owned.iter().map(|s| s.as_str()).collect();

    let (label, score) = match crate::embeddings::embed_texts(&state, &batch_refs).await {
        Ok(embeddings) if embeddings.len() == batch_owned.len() => {
            let q_emb = &embeddings[0];
            let mut best: Option<(String, f32)> = None;
            for (i, target) in payload.targets.iter().enumerate() {
                let cos = crate::embeddings::cosine(q_emb, &embeddings[i + 1]);
                match best {
                    Some((_, s)) if cos <= s => {}
                    _ => best = Some((target.clone(), cos)),
                }
            }
            best.unwrap_or_else(|| ("unknown".to_string(), 0.0))
        }
        Ok(_) | Err(_) => {
            // Fallback lexical : word-overlap si embeddings indispo.
            tracing::warn!("BGE-m3 indispo, fallback lexical word-overlap");
            let q_terms: Vec<String> = payload
                .query
                .to_lowercase()
                .split_whitespace()
                .map(|s| s.to_string())
                .collect();
            let mut best: Option<(String, f32)> = None;
            for t in &payload.targets {
                let tl = t.to_lowercase();
                let overlap = q_terms.iter().filter(|q| tl.contains(q.as_str())).count() as f32;
                let score = overlap / (q_terms.len().max(1) as f32);
                match best {
                    Some((_, s)) if score <= s => {}
                    _ => best = Some((t.clone(), score)),
                }
            }
            best.unwrap_or_else(|| ("unknown".to_string(), 0.0))
        }
    };

    let below_threshold = score < payload.threshold;

    let latency = start.elapsed().as_millis() as u64;
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/route".to_string(),
        count_input_tokens(&payload.query),
        count_output_tokens(&label),
        latency as i32,
        crate::pricing::ROUTE_EUR,
        200,
    );

    axum::Json(RouteResponse {
        best_route: label,
        score,
        below_threshold,
    })
    .into_response()
}
