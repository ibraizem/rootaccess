//! Jobs bulk asynchrones pour `/v1/maps/jobs` — pattern "fire and poll".
//!
//! ## Architecture
//!   1. `POST /v1/maps/jobs` → INSERT row `pending`, spawn `tokio::task` worker, return `{id, status, total}`.
//!   2. Worker boucle séquentiellement sur les queries, appelle `maps::scrape_pois`, UPDATE la row à chaque query (status, completed, results JSONB).
//!   3. `GET /v1/maps/jobs/:id` → polling status + résultats partiels.
//!   4. `GET /v1/maps/jobs` → liste paginée des jobs du user.
//!
//! ## Pourquoi séquentiel ?
//! ra-pilot headless = process lourd (browser embedded, ~200MB RAM par session).
//! Lancer N queries en parallèle saturerait le worker actor. Séquentiel garantit
//! la fairness inter-utilisateurs. V2 : pool de N workers ra-pilot → parallélisme contrôlé.
//!
//! ## Pourquoi pas Redis Streams (neuro-worker) ?
//! V1 : usage attendu <100 queries/job, déclenché manuellement → tokio::spawn suffit.
//! V2 si volume justifie cross-instance / persistence on restart → migrer vers Redis Streams.

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::handlers::maps;
use crate::middleware::auth::Claims;
use crate::models::{
    AppState, MapsJobCreated, MapsJobQueryResult, MapsJobRequest, MapsJobStatusDTO,
    MapsSearchRequest,
};
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::Value as JsonValue;
use sqlx::Row;
use std::sync::Arc;
use tracing::{info, instrument, warn};
use uuid::Uuid;
use validator::Validate;

const COST_PER_POI: f64 = crate::pricing::MAPS_PER_POI_EUR;

/// `POST /v1/maps/jobs` — enqueue un bulk de queries.
#[utoipa::path(
    post,
    path = "/v1/maps/jobs",
    tag = "maps",
    request_body = crate::models::MapsJobRequest,
    responses(
        (status = 200, description = "Job created and queued", body = crate::models::MapsJobCreated),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(n_queries = req.queries.len()))]
pub async fn enqueue_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<MapsJobRequest>,
) -> Result<Response, ApiError> {
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    // Sanitize : trim queries, dedup, drop vides, cap longueur.
    let mut cleaned: Vec<String> = req
        .queries
        .iter()
        .map(|q| q.trim().to_string())
        .filter(|q| !q.is_empty() && q.len() <= 200)
        .collect();
    cleaned.dedup();
    if cleaned.is_empty() {
        return Err(ApiError::Validation(
            "queries vides après sanitization".to_string(),
        ));
    }
    let total = cleaned.len() as i32;
    let language = req.language.clone();
    let limit_per_query = req.limit_per_query.clamp(1, 50) as i32;

    // Insert pending row.
    let queries_json: JsonValue = serde_json::to_value(&cleaned).unwrap_or(JsonValue::Array(vec![]));
    let id: Uuid = sqlx::query_scalar(
        r#"INSERT INTO maps_jobs
            (owner_user_id, queries, language, limit_per_query, status, total)
            VALUES ($1, $2, $3, $4, 'pending', $5)
            RETURNING id"#,
    )
    .bind(claims.user_id.clone())
    .bind(queries_json)
    .bind(&language)
    .bind(limit_per_query)
    .bind(total)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    info!(
        "maps job {} enqueued: total={} language={} limit={}",
        id, total, language, limit_per_query
    );

    // Spawn worker tokio. Le state est cloné (Arc).
    let state_cl = state.clone();
    let claims_cl = claims.clone();
    tokio::spawn(async move {
        run_job_worker(state_cl, claims_cl, id, cleaned, language, limit_per_query).await;
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(MapsJobCreated {
            id: id.to_string(),
            total: total as usize,
            status: "pending".to_string(),
        }),
    )
        .into_response())
}

/// Worker : process séquentiel des queries d'un job. Mise à jour de la row
/// après chaque query (résultats partiels + completed counter).
async fn run_job_worker(
    state: Arc<AppState>,
    claims: Claims,
    job_id: Uuid,
    queries: Vec<String>,
    language: String,
    limit_per_query: i32,
) {
    // Marque le job comme `running`.
    let _ = sqlx::query("UPDATE maps_jobs SET status = 'running', updated_at = now() WHERE id = $1")
        .bind(job_id)
        .execute(&state.db_pool)
        .await;

    let mut total_cost = 0.0_f64;
    let total = queries.len();
    let mut results: Vec<MapsJobQueryResult> = Vec::with_capacity(total);

    for (i, q) in queries.iter().enumerate() {
        let start = std::time::Instant::now();
        let req = MapsSearchRequest {
            query: q.clone(),
            location: None,
            limit: limit_per_query as u32,
            language: language.clone(),
        };
        let result = match maps::scrape_pois(&req).await {
            Ok(pois) => {
                let cost_q = (pois.len() as f64) * COST_PER_POI;
                total_cost += cost_q;
                MapsJobQueryResult {
                    query: q.clone(),
                    count: pois.len(),
                    pois,
                    latency_ms: start.elapsed().as_millis() as u64,
                    error: None,
                }
            }
            Err(e) => {
                warn!("maps job {} query #{} KO: {}", job_id, i, e);
                MapsJobQueryResult {
                    query: q.clone(),
                    count: 0,
                    pois: Vec::new(),
                    latency_ms: start.elapsed().as_millis() as u64,
                    error: Some(e),
                }
            }
        };
        results.push(result);

        // UPDATE partiel : results + completed + total_cost.
        let results_json: JsonValue = serde_json::to_value(&results).unwrap_or(JsonValue::Array(vec![]));
        let completed = (i + 1) as i32;
        if let Err(e) = sqlx::query(
            r#"UPDATE maps_jobs
               SET results = $1, completed = $2, total_cost = $3, updated_at = now()
               WHERE id = $4"#,
        )
        .bind(results_json)
        .bind(completed)
        .bind(total_cost)
        .bind(job_id)
        .execute(&state.db_pool)
        .await
        {
            warn!("maps job {} update partial KO: {}", job_id, e);
        }
    }

    // Status final.
    let _ = sqlx::query(
        "UPDATE maps_jobs SET status = 'completed', completed_at = now(), updated_at = now() WHERE id = $1",
    )
    .bind(job_id)
    .execute(&state.db_pool)
    .await;

    // Log billing global (1 entrée par job, pas par query — granularité agrégée).
    let total_pois: usize = results.iter().map(|r| r.count).sum();
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/maps/jobs".to_string(),
        total as i32,
        (total_pois * 80) as i32,
        0, // latency déjà tracée par query
        total_cost,
        200,
    );

    info!(
        "maps job {} completed: {}/{} queries, {} POIs total, ${:.4}",
        job_id, total, total, total_pois, total_cost
    );
}

/// `GET /v1/maps/jobs/:id` — status + résultats partiels.
#[utoipa::path(
    get,
    path = "/v1/maps/jobs/{id}",
    tag = "maps",
    params(("id" = String, Path, description = "Job UUID")),
    responses(
        (status = 200, description = "Job status and partial results", body = crate::models::MapsJobStatusDTO),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Job not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn get_job_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let row = sqlx::query(
        r#"SELECT id, owner_user_id, queries, language, limit_per_query, status,
                  total, completed, results, total_cost, created_at, updated_at, completed_at
           FROM maps_jobs WHERE id = $1"#,
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, "job not found").into_response());
    };
    let owner: String = row.try_get("owner_user_id").map_err(ApiError::Database)?;
    if owner != claims.user_id {
        return Ok((StatusCode::FORBIDDEN, "not your job").into_response());
    }
    let dto = row_to_job_status(&row);
    Ok(Json(dto).into_response())
}

#[derive(Debug, serde::Deserialize)]
pub struct ListJobsParams {
    #[serde(default = "default_list_limit")]
    pub limit: i64,
}
fn default_list_limit() -> i64 { 20 }

/// `GET /v1/maps/jobs?limit=20` — liste les jobs du user (récents d'abord).
#[utoipa::path(
    get,
    path = "/v1/maps/jobs",
    tag = "maps",
    params(("limit" = Option<i64>, Query, description = "Max results to return (1-100, default 20)")),
    responses(
        (status = 200, description = "Recent jobs of the authenticated user", body = [crate::models::MapsJobStatusDTO]),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn list_jobs_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(p): Query<ListJobsParams>,
) -> Result<Json<Vec<MapsJobStatusDTO>>, ApiError> {
    let limit = p.limit.clamp(1, 100);
    let rows = sqlx::query(
        r#"SELECT id, owner_user_id, queries, language, limit_per_query, status,
                  total, completed, results, total_cost, created_at, updated_at, completed_at
           FROM maps_jobs
           WHERE owner_user_id = $1
           ORDER BY created_at DESC
           LIMIT $2"#,
    )
    .bind(claims.user_id.clone())
    .bind(limit)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let items: Vec<MapsJobStatusDTO> = rows.iter().map(row_to_job_status).collect();
    Ok(Json(items))
}

fn row_to_job_status(row: &sqlx::postgres::PgRow) -> MapsJobStatusDTO {
    let id: Uuid = row.try_get("id").unwrap_or_else(|_| Uuid::nil());
    let queries_json: JsonValue = row.try_get("queries").unwrap_or(JsonValue::Array(vec![]));
    let results_json: JsonValue = row.try_get("results").unwrap_or(JsonValue::Array(vec![]));
    let queries: Vec<String> = serde_json::from_value(queries_json).unwrap_or_default();
    let results: Vec<MapsJobQueryResult> =
        serde_json::from_value(results_json).unwrap_or_default();
    MapsJobStatusDTO {
        id: id.to_string(),
        status: row.try_get("status").unwrap_or_else(|_| "unknown".to_string()),
        total: row.try_get("total").unwrap_or(0),
        completed: row.try_get("completed").unwrap_or(0),
        language: row.try_get("language").unwrap_or_else(|_| "fr".to_string()),
        limit_per_query: row.try_get("limit_per_query").unwrap_or(20),
        queries,
        results,
        total_cost: row.try_get("total_cost").unwrap_or(0.0),
        created_at: row.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
        updated_at: row.try_get("updated_at").unwrap_or_else(|_| chrono::Utc::now()),
        completed_at: row.try_get("completed_at").ok(),
    }
}
