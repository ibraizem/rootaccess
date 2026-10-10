//! Middleware kill-switch admin par endpoint
//!
//! Permet à l'admin de couper à chaud (sans redeploy) un endpoint `/v1/*` en
//! cas d'incident, surcharge ou maintenance.
//!
//! ## Backing store
//! Redis : clé `admin:api:<endpoint>:enabled` (string "true"/"false").
//! - Clé absente → endpoint **enabled** par défaut
//! - Clé = "false" → middleware retourne **503** avec body JSON explicite
//!
//! ## Performance
//! Cache Moka 5s (TTL court car le toggle admin doit prendre effet vite mais
//! sans hammer Redis à chaque requête). Hit Moka = ~50ns, hit Redis = ~1ms.

use axum::{
    extract::{Request, State},
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Json, Response},
};
use moka::future::Cache;
use std::sync::Arc;
use std::time::Duration;
use tracing::warn;

use crate::state::AppState;

/// Cache TTL pour les flags `admin:api:*:enabled`. 5s = bon compromis entre
/// réactivité du toggle UI et limitation du trafic Redis.
const API_ENABLED_CACHE_TTL: Duration = Duration::from_secs(5);

/// Le cache est partagé par tous les middlewares de tous les threads, créé une
/// fois au boot via `OnceLock`.
pub fn api_enabled_cache() -> &'static Cache<String, bool> {
    use std::sync::OnceLock;
    static CACHE: OnceLock<Cache<String, bool>> = OnceLock::new();
    CACHE.get_or_init(|| {
        Cache::builder()
            .max_capacity(64) // 19 endpoints + marge
            .time_to_live(API_ENABLED_CACHE_TTL)
            .build()
    })
}

/// Extrait le nom canonique de l'endpoint depuis le path. Normalise pour les
/// routes paramétrées (ex: `/v1/maps/jobs/abc-123` → `maps_jobs`).
fn endpoint_key_from_path(path: &str) -> Option<&'static str> {
    // Liste explicite : 19 endpoints facturables + monitor CRUD. On match sur
    // les préfixes pour éviter le mismatch sur paramètres dynamiques.
    let p = path;
    let key = if p.starts_with("/v1/search") { "search" }
        else if p.starts_with("/v1/scrape") { "scrape" }
        else if p.starts_with("/v1/crawl") { "crawl" }
        else if p.starts_with("/v1/map") && !p.starts_with("/v1/maps") { "map" }
        else if p.starts_with("/v1/maps/search") || p.starts_with("/v1/maps/jobs") { "maps_search" }
        else if p.starts_with("/v1/maps/reviews") { "maps_reviews" }
        else if p.starts_with("/v1/answer") { "answer" }
        else if p.starts_with("/v1/transcript") { "transcript" }
        else if p.starts_with("/v1/documents") { "documents" }
        else if p.starts_with("/v1/embed") { "embed" }
        else if p.starts_with("/v1/route") { "route" }
        else if p.starts_with("/v1/brand") { "brand" }
        else if p.starts_with("/v1/diff") { "diff" }
        else if p.starts_with("/v1/batch") { "batch" }
        else if p.starts_with("/v1/translate") { "translate" }
        else if p.starts_with("/v1/rephrase") { "rephrase" }
        else if p.starts_with("/v1/monitor") { "monitor" }
        else { return None; };
    Some(key)
}

/// Vérifie si un endpoint est enabled (cache Moka 5s + fallback Redis).
/// Retourne `true` si la clé Redis `admin:api:<endpoint>:enabled` n'existe
/// pas ou vaut "true". `false` si vaut "false".
pub async fn is_endpoint_enabled(
    state: &Arc<AppState>,
    endpoint: &str,
) -> bool {
    let cache = api_enabled_cache();
    if let Some(v) = cache.get(endpoint).await {
        return v;
    }

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    let redis_key = format!("admin:api:{}:enabled", endpoint);
    let val: Option<String> = conn.get(&redis_key).await.unwrap_or(None);

    let enabled = match val.as_deref() {
        Some("false") => false,
        _ => true, // clé absente ou "true" ou n'importe quoi d'autre → enabled
    };

    cache.insert(endpoint.to_string(), enabled).await;
    enabled
}

/// Invalide le cache pour un endpoint (appelé par le toggle handler après set Redis).
pub async fn invalidate_cache(endpoint: &str) {
    api_enabled_cache().invalidate(endpoint).await;
}

/// Middleware Axum. À insérer **avant** `check_credits` et après l'auth dans la
/// chaîne `/v1/*` — si l'endpoint est suspendu, on coupe avant tout débit.
pub async fn api_enabled_layer(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path().to_string();
    let Some(endpoint_key) = endpoint_key_from_path(&path) else {
        // Path non-facturable (admin, dashboard, health, ...) → laisse passer.
        return next.run(req).await;
    };

    let enabled = is_endpoint_enabled(&state, endpoint_key).await;
    if !enabled {
        warn!("🚫 endpoint {} suspendu par admin — 503", endpoint_key);
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({
                "error": "endpoint_suspended",
                "endpoint": endpoint_key,
                "message": format!("L'endpoint /{} est temporairement suspendu par l'administrateur.", endpoint_key),
            })),
        )
            .into_response();
    }

    next.run(req).await
}
