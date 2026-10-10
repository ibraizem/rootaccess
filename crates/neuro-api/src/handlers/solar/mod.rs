//! Solar Intelligence — couche HTTP (axum) au-dessus du moteur `neuro_lib::solar`.
//!
//! Tout le calcul (PVGIS, footprint OSM, géocodage BAN, économie FR) vit dans
//! `neuro_lib::solar` (PUR, partagé avec le worker batch). Ce module ne fait que
//! l'adaptation HTTP : extraction `Claims`, mapping `SolarError → ApiError`.

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::Row;
use std::sync::Arc;
use tracing::{info, warn};
use uuid::Uuid;

use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;

use neuro_lib::solar::economics::{apply_score, simulate, Assumptions};
use neuro_lib::solar::{
    analyze_inner, AnalyzeResponse, EstimateRequest, EstimateResponse, SimulateRequest,
    SimulateResponse, SolarError, SolarInput,
};

// ─────────────────────────────────────────────────────────────────────────────
// Mapping erreur moteur → erreur HTTP
// ─────────────────────────────────────────────────────────────────────────────

impl From<SolarError> for ApiError {
    fn from(e: SolarError) -> Self {
        match e {
            SolarError::Upstream(msg) => ApiError::ExternalService(msg),
            SolarError::BadInput(msg) => ApiError::BadRequest(msg),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Handlers
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/solar/analyze",
    tag = "solar",
    request_body = SolarInput,
    responses(
        (status = 200, body = AnalyzeResponse),
        (status = 400),
        (status = 401),
        (status = 502),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_analyze_handler(
    State(_state): State<Arc<AppState>>,
    _claims: Claims,
    Json(input): Json<SolarInput>,
) -> Result<Json<AnalyzeResponse>, ApiError> {
    Ok(Json(analyze_inner(input).await?))
}

#[utoipa::path(
    post,
    path = "/v1/solar/simulate",
    tag = "solar",
    request_body = SimulateRequest,
    responses(
        (status = 200, body = SimulateResponse),
        (status = 400),
        (status = 401),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_simulate_handler(
    State(_state): State<Arc<AppState>>,
    _claims: Claims,
    Json(req): Json<SimulateRequest>,
) -> Result<Json<SimulateResponse>, ApiError> {
    let mut sim = simulate(req.peak_kwc, req.production_kwh_year, &req.assumptions);
    apply_score(&mut sim, req.production_kwh_year, req.surface_m2, &req.assumptions);
    Ok(Json(SimulateResponse { simulation: sim }))
}

#[utoipa::path(
    post,
    path = "/v1/solar/estimate",
    tag = "solar",
    request_body = EstimateRequest,
    responses(
        (status = 200, body = EstimateResponse),
        (status = 400),
        (status = 401),
        (status = 502),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_estimate_handler(
    State(_state): State<Arc<AppState>>,
    _claims: Claims,
    Json(req): Json<EstimateRequest>,
) -> Result<Json<EstimateResponse>, ApiError> {
    Ok(Json(neuro_lib::solar::estimate(req.input, &req.assumptions).await?))
}

// ─────────────────────────────────────────────────────────────────────────────
// Batch async jobs (POST /v1/solar/jobs) — pattern leads_jobs.
//
// Un job parent agrège N items (un par toiture/lead). On INSERT le job en
// Postgres (`solar_jobs`, status='pending'), puis on publie un message par item
// sur le stream Redis `neuro:solar:estimate`. Le `neuro-worker` consomme ce
// stream, appelle `neuro_lib::solar::estimate(...)` par item, et patche
// `solar_jobs` (completed+1, results[index], status final).
//
// ⚠️ INVARIANT CRITIQUE : la clé de stream par défaut ci-dessous DOIT être
// byte-identique au défaut côté worker (`config.rs` → solar_stream_name) :
// `neuro:solar:estimate`. Un mismatch = jobs bloqués à 0/N « running ».
// ─────────────────────────────────────────────────────────────────────────────

/// Stream Redis sur lequel l'API publie (XADD) et le worker lit (XREADGROUP).
/// Override possible via `NEURO_SOLAR_STREAM`. Le défaut MUST matcher
/// `WorkerConfig::solar_stream_name` (neuro-worker/src/config.rs).
fn solar_stream_name() -> String {
    std::env::var("NEURO_SOLAR_STREAM").unwrap_or_else(|_| "neuro:solar:estimate".to_string())
}

/// Un item du batch — une toiture/lead à estimer.
#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct SolarBatchItem {
    /// Identifiant côté appelant (lead CRM, magasin, ...). Repris tel quel dans
    /// le résultat pour que l'appelant rattache l'estimation à son entité.
    pub lead_id: String,
    #[serde(default)]
    pub lat: Option<f64>,
    #[serde(default)]
    pub lon: Option<f64>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub surface_m2: Option<f64>,
    #[serde(default)]
    pub peak_kwc: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct SolarJobCreateRequest {
    pub items: Vec<SolarBatchItem>,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct SolarJobCreated {
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct SolarJobItemResult {
    pub lead_id: String,
    /// "completed" | "failed"
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub estimate: Option<EstimateResponse>,
}

#[derive(Debug, Clone, Serialize, Deserialize, utoipa::ToSchema)]
pub struct SolarJobStatusDTO {
    pub id: String,
    pub status: String,
    pub total: i32,
    pub completed: i32,
    pub results: Vec<JsonValue>,
    pub total_cost: f64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct SolarListJobsParams {
    #[serde(default = "default_solar_list_limit")]
    pub limit: i64,
}
fn default_solar_list_limit() -> i64 {
    20
}

#[derive(Debug, Deserialize)]
pub struct SolarResultsParams {
    #[serde(default = "default_solar_page")]
    pub page: i64,
    #[serde(default = "default_solar_page_size")]
    pub page_size: i64,
}
fn default_solar_page() -> i64 {
    1
}
fn default_solar_page_size() -> i64 {
    50
}

fn solar_row_to_status(row: &sqlx::postgres::PgRow) -> SolarJobStatusDTO {
    let id: Uuid = row.try_get("id").unwrap_or_else(|_| Uuid::nil());
    let results_json: JsonValue = row.try_get("results").unwrap_or(JsonValue::Array(vec![]));
    let results: Vec<JsonValue> = match results_json {
        JsonValue::Array(a) => a,
        _ => vec![],
    };
    let created: chrono::DateTime<chrono::Utc> =
        row.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now());
    let updated: chrono::DateTime<chrono::Utc> =
        row.try_get("updated_at").unwrap_or_else(|_| chrono::Utc::now());
    SolarJobStatusDTO {
        id: id.to_string(),
        status: row.try_get("status").unwrap_or_else(|_| "unknown".to_string()),
        total: row.try_get("total").unwrap_or(0),
        completed: row.try_get("completed").unwrap_or(0),
        results,
        total_cost: row.try_get("total_cost").unwrap_or(0.0),
        created_at: created.to_rfc3339(),
        updated_at: updated.to_rfc3339(),
    }
}

#[utoipa::path(
    post,
    path = "/v1/solar/jobs",
    tag = "solar",
    request_body = SolarJobCreateRequest,
    responses(
        (status = 202, body = SolarJobCreated),
        (status = 400),
        (status = 401),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_jobs_create_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<SolarJobCreateRequest>,
) -> Result<Response, ApiError> {
    if req.items.is_empty() {
        return Err(ApiError::BadRequest("items ne peut pas être vide".to_string()));
    }
    if req.items.len() > 1000 {
        return Err(ApiError::BadRequest(
            "items dépasse la limite de 1000 par job".to_string(),
        ));
    }
    let total = req.items.len() as i32;
    let items_json: JsonValue = serde_json::to_value(&req.items)
        .map_err(|e| ApiError::BadRequest(format!("items serialize: {}", e)))?;

    let id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO solar_jobs (organization_id, user_id, items, status, total)
        VALUES ($1, $2, $3, 'pending', $4)
        RETURNING id
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(&items_json)
    .bind(total)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let stream = solar_stream_name();
    let mut conn = state.redis_conn.clone();
    let mut publish_errors = 0usize;
    for (idx, item) in req.items.iter().enumerate() {
        let payload = serde_json::json!({
            "solar_job_id": id,
            "item_index": idx as i32,
            "organization_id": claims.organization_id.clone(),
            "lead_id": item.lead_id,
            "lat": item.lat,
            "lon": item.lon,
            "address": item.address,
            "surface_m2": item.surface_m2,
            "peak_kwc": item.peak_kwc,
            "assumptions": req.assumptions,
        })
        .to_string();
        let res: Result<String, _> = redis::cmd("XADD")
            .arg(&stream)
            .arg("MAXLEN")
            .arg("~")
            .arg(100_000)
            .arg("*")
            .arg("data")
            .arg(&payload)
            .query_async(&mut conn)
            .await;
        if let Err(e) = res {
            warn!("solar_jobs: XADD KO item #{}: {}", idx, e);
            publish_errors += 1;
        }
    }

    if publish_errors == req.items.len() {
        let _ = sqlx::query("UPDATE solar_jobs SET status = 'failed', updated_at = now() WHERE id = $1")
            .bind(id)
            .execute(&state.db_pool)
            .await;
        warn!(
            "solar_jobs {}: aucun item publié sur Redis stream={} (errors={}/{})",
            id, stream, publish_errors, req.items.len()
        );
        return Err(ApiError::ExternalService(format!(
            "Redis publish failed for stream={}",
            stream
        )));
    }

    let _ = sqlx::query("UPDATE solar_jobs SET status = 'running', updated_at = now() WHERE id = $1")
        .bind(id)
        .execute(&state.db_pool)
        .await;

    info!(
        "/v1/solar/jobs created id={} total={} stream={} errors={}",
        id, total, stream, publish_errors
    );

    Ok((StatusCode::ACCEPTED, Json(SolarJobCreated { id: id.to_string() })).into_response())
}

#[utoipa::path(
    get,
    path = "/v1/solar/jobs",
    tag = "solar",
    responses(
        (status = 200, body = [SolarJobStatusDTO]),
        (status = 401),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_jobs_list_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(p): Query<SolarListJobsParams>,
) -> Result<Json<Vec<SolarJobStatusDTO>>, ApiError> {
    let limit = p.limit.clamp(1, 100);
    let rows = sqlx::query(
        r#"
        SELECT id, status, total, completed, results, total_cost, created_at, updated_at
        FROM solar_jobs
        WHERE organization_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(limit)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let items: Vec<SolarJobStatusDTO> = rows.iter().map(solar_row_to_status).collect();
    Ok(Json(items))
}

#[utoipa::path(
    get,
    path = "/v1/solar/jobs/{id}",
    tag = "solar",
    params(("id" = String, Path, description = "Solar job id")),
    responses(
        (status = 200, body = SolarJobStatusDTO),
        (status = 401),
        (status = 403),
        (status = 404),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_jobs_get_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let row = sqlx::query(
        r#"
        SELECT id, organization_id, status, total, completed, results, total_cost, created_at, updated_at
        FROM solar_jobs WHERE id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, "job not found").into_response());
    };
    let org: String = row.try_get("organization_id").map_err(ApiError::Database)?;
    if org != claims.organization_id {
        return Ok((StatusCode::FORBIDDEN, "not your job").into_response());
    }
    Ok(Json(solar_row_to_status(&row)).into_response())
}

#[utoipa::path(
    get,
    path = "/v1/solar/jobs/{id}/results",
    tag = "solar",
    params(
        ("id" = String, Path, description = "Solar job id"),
        ("page" = Option<i64>, Query, description = "Page (1-based)"),
        ("page_size" = Option<i64>, Query, description = "Items per page (max 200)"),
    ),
    responses(
        (status = 200, body = [SolarJobItemResult]),
        (status = 401),
        (status = 404),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn solar_jobs_results_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Query(p): Query<SolarResultsParams>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let row = sqlx::query(
        r#"
        SELECT results FROM solar_jobs
        WHERE id = $1 AND organization_id = $2
        "#,
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, "job not found").into_response());
    };

    let results_json: JsonValue = row.try_get("results").unwrap_or(JsonValue::Array(vec![]));
    let all: Vec<JsonValue> = match results_json {
        JsonValue::Array(a) => a.into_iter().filter(|v| !v.is_null()).collect(),
        _ => vec![],
    };

    let page = p.page.max(1);
    let size = p.page_size.clamp(1, 200);
    let offset = ((page - 1) * size) as usize;
    let paged: Vec<JsonValue> = all.into_iter().skip(offset).take(size as usize).collect();

    Ok(Json(paged).into_response())
}
