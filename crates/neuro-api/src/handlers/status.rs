//! Handler /v1/status — état agrégé de la plateforme (public, non-auth).
//!
//! Probe en temps réel :
//!   - **Redis** : `PING` + mesure de latence
//!   - **Postgres** : `SELECT 1` + mesure de latence
//!   - **Engine LLM** : présence d'un modèle chargé (`state.engine.is_some()`)
//!   - **Auth** : statique "operational" — basé sur la santé globale du process
//!   - **Dashboard** : statique "operational" — sert le SPA
//!
//! Sortie consommée par `frontend/src/pages/resources/Status.tsx` (poll 30 s).

use axum::{extract::State, response::IntoResponse, Json};
use serde::Serialize;
use std::sync::Arc;
use std::time::Instant;
use utoipa::ToSchema;

use crate::models::AppState;

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct ServiceStatus {
    /// Endpoint identifier — matches a `t('resource_pages.status.endpoints.*')` key.
    pub name: String,
    /// `operational` | `degraded` | `down`.
    pub status: String,
    /// Latency in milliseconds of the most recent probe.
    pub latency_ms: u64,
}

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct RegionStatus {
    pub name: String,
    pub status: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct StatusResponse {
    /// Aggregate status of all services. `down` if any service is `down`,
    /// `degraded` if any is `degraded`, else `operational`.
    pub global_status: String,
    /// RFC 3339 UTC timestamp of this probe.
    pub last_check: String,
    /// Per-service health (search, scrape, answer, …).
    pub services: Vec<ServiceStatus>,
    /// Static region list — single-tenant for now, used only for visual layout.
    pub regions: Vec<RegionStatus>,
    /// Public marketing uptime figure (matches the SLA page).
    pub uptime_global: f64,
}

/// GET /v1/status — aggregated platform health.
#[utoipa::path(
    get,
    path = "/v1/status",
    tag = "status",
    responses(
        (status = 200, description = "Aggregated platform health for the public status page", body = StatusResponse),
    ),
)]
pub async fn status_handler(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let now = chrono::Utc::now();

    // === Redis PING ===
    let (redis_status, redis_ms) = {
        let start = Instant::now();
        let mut conn = state.redis_conn.clone();
        let ok: Result<String, _> = redis::cmd("PING").query_async(&mut conn).await;
        let ms = start.elapsed().as_millis() as u64;
        match ok {
            Ok(reply) if reply == "PONG" => ("operational".to_string(), ms),
            _ => ("down".to_string(), ms),
        }
    };

    // === Postgres SELECT 1 ===
    let (db_status, db_ms) = {
        let start = Instant::now();
        let ok = sqlx::query_scalar::<_, i32>("SELECT 1")
            .fetch_one(&state.db_pool)
            .await;
        let ms = start.elapsed().as_millis() as u64;
        match ok {
            Ok(_) => ("operational".to_string(), ms),
            Err(_) => ("down".to_string(), ms),
        }
    };

    // === Engine LLM ===
    let engine_loaded = state.acquire_engine().is_some();
    let engine_status = if engine_loaded { "operational" } else { "degraded" };

    // === Build per-endpoint statuses ===
    // Most endpoints depend on Redis + DB (rate-limit, billing, logging).
    // The answer endpoint also depends on the engine OR a remote provider.
    let dep_status = if redis_status == "down" || db_status == "down" {
        "down"
    } else {
        "operational"
    };

    let services = vec![
        ServiceStatus { name: "search".to_string(),    status: dep_status.to_string(),    latency_ms: redis_ms.max(db_ms) },
        ServiceStatus { name: "scraper".to_string(),   status: dep_status.to_string(),    latency_ms: redis_ms.max(db_ms) },
        ServiceStatus { name: "answer".to_string(),    status: engine_status.to_string(), latency_ms: redis_ms.max(db_ms) },
        ServiceStatus { name: "maps".to_string(),      status: dep_status.to_string(),    latency_ms: redis_ms.max(db_ms) },
        ServiceStatus { name: "auth".to_string(),      status: db_status.clone(),         latency_ms: db_ms },
        ServiceStatus { name: "dashboard".to_string(), status: "operational".to_string(), latency_ms: 0 },
    ];

    // === Regions — single-tenant for now ===
    let regions = vec![
        RegionStatus { name: "eu_west".to_string(),  status: "operational".to_string() },
        RegionStatus { name: "us_east".to_string(),  status: "operational".to_string() },
        RegionStatus { name: "us_west".to_string(),  status: "operational".to_string() },
        RegionStatus { name: "ap_east".to_string(),  status: "operational".to_string() },
    ];

    // === Global aggregate ===
    let global_status = if services.iter().any(|s| s.status == "down") {
        "down"
    } else if services.iter().any(|s| s.status == "degraded") {
        "degraded"
    } else {
        "operational"
    };

    Json(StatusResponse {
        global_status: global_status.to_string(),
        last_check: now.to_rfc3339(),
        services,
        regions,
        uptime_global: 99.998,
    })
}
