//! `/v1/leads/*` — Lead Generation Pipeline (wrapping `leads_shared`).
//!
//! Thin wrapper avec annotations utoipa. La logique réelle est dans
//! `leads_shared` avec `LeadsConfig::v1()`.

pub use crate::handlers::leads_shared::{
    LeadsDiscoverRequest, LeadsDiscoverResponse, DiscoverSources, DiscoverDomain,
    LeadsExtractRequest, LeadsExportTarget, CompanyEnriched, LeadContact, GoogleMapsData,
    ReviewSummary, LeadSignals, SignalEvidence, PhoneHit, ExtractStats, LeadsExtractResponse,
    LeadJobQuery, LeadsJobCreateRequest, LeadsJobCreated, LeadsJobQueryProgress,
    LeadsJobStatusDTO, LeadRowDTO, ListJobsParams, DrillLeadsParams,
    EnrichedField, EnrichmentBlock, Recency, TimedSignal,
};

use crate::handlers::leads_shared::{self, LeadsConfig};
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{
    extract::{Path, Query, State},
    response::Response,
    Json,
};
use std::sync::Arc;

// ─────────────────────────────────────────────────────────────────────────────
// Handler — DISCOVER
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/leads/discover",
    tag = "leads",
    request_body = LeadsDiscoverRequest,
    responses(
        (status = 200, description = "List of candidate domains", body = LeadsDiscoverResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_discover_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsDiscoverRequest>,
) -> Result<Json<LeadsDiscoverResponse>, ApiError> {
    leads_shared::leads_discover_inner(State(state), claims, Json(req), LeadsConfig::v1()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — EXTRACT
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/leads/extract",
    tag = "leads",
    request_body = LeadsExtractRequest,
    responses(
        (status = 200, description = "Contacts extracted with brand enrichment", body = LeadsExtractResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_extract_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsExtractRequest>,
) -> Result<Json<LeadsExtractResponse>, ApiError> {
    leads_shared::leads_extract_inner(State(state), claims, Json(req), LeadsConfig::v1()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS CREATE
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/leads/jobs",
    tag = "leads",
    request_body = LeadsJobCreateRequest,
    responses(
        (status = 202, description = "Job created and queued", body = LeadsJobCreated),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_jobs_create_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsJobCreateRequest>,
) -> Result<Response, ApiError> {
    leads_shared::leads_jobs_create_inner(State(state), claims, Json(req), LeadsConfig::v1()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS LIST
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v1/leads/jobs",
    tag = "leads",
    params(("limit" = Option<i64>, Query, description = "Max results (1-100, default 20)")),
    responses(
        (status = 200, description = "Recent jobs of the authenticated organization", body = [LeadsJobStatusDTO]),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_jobs_list_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(p): Query<ListJobsParams>,
) -> Result<Json<Vec<LeadsJobStatusDTO>>, ApiError> {
    leads_shared::leads_jobs_list_inner(State(state), claims, Query(p)).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS GET
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v1/leads/jobs/{id}",
    tag = "leads",
    params(("id" = String, Path, description = "Job UUID")),
    responses(
        (status = 200, description = "Job status and partial results", body = LeadsJobStatusDTO),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Job not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_jobs_get_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    leads_shared::leads_jobs_get_inner(State(state), claims, Path(id_str)).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS DRILL
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v1/leads/jobs/{id}/leads",
    tag = "leads",
    params(
        ("id" = String, Path, description = "Job UUID"),
        ("page" = Option<i64>, Query, description = "Page number (default 1)"),
        ("page_size" = Option<i64>, Query, description = "Items per page (1-200, default 50)"),
    ),
    responses(
        (status = 200, description = "Paginated leads attached to this job", body = [LeadRowDTO]),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Job not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_jobs_drill_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Query(p): Query<DrillLeadsParams>,
) -> Result<Response, ApiError> {
    leads_shared::leads_jobs_drill_inner(State(state), claims, Path(id_str), Query(p)).await
}
