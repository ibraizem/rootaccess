//! `/v2/leads/*` — Premium AI Lead Generation Pipeline (wrapping `leads_shared`).
//!
//! Thin wrapper avec annotations utoipa + `LeadsConfig::v2()`.

// Les types DTOs sont re-exportés pour utoipa mais détectés "unused" par rustc
// car utilisés uniquement dans la sortie du proc-macro #[utoipa::path].
#![allow(unused_imports)]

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
    path = "/v2/leads/discover",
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
    leads_shared::leads_discover_inner(State(state), claims, Json(req), LeadsConfig::v2()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — EXTRACT
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v2/leads/extract",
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
    leads_shared::leads_extract_inner(State(state), claims, Json(req), LeadsConfig::v2()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS CREATE
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v2/leads/jobs",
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
    leads_shared::leads_jobs_create_inner(State(state), claims, Json(req), LeadsConfig::v2()).await
}

// ─────────────────────────────────────────────────────────────────────────────
// Handler — JOBS LIST
// ─────────────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v2/leads/jobs",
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
    path = "/v2/leads/jobs/{id}",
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
    path = "/v2/leads/jobs/{id}/leads",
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

// ─────────────────────────────────────────────────────────────────────────────
// Handler — ENRICH PHONE (annuaire : Pages Blanches / PagesJaunes via nom+ville)
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, serde::Deserialize, utoipa::ToSchema)]
pub struct EnrichPhoneRequest {
    pub name: String,
    #[serde(default)] pub address: Option<String>,
    #[serde(default)] pub city: Option<String>,
    #[serde(default)] pub company: Option<String>,
    #[serde(default)] pub siren: Option<String>,
    #[serde(default)] pub siret: Option<String>,
}

#[derive(Debug, serde::Serialize, utoipa::ToSchema)]
pub struct EnrichPhoneResponse {
    pub phones: Vec<PhoneHit>,
    pub contacts: Vec<crate::handlers::leads_contacts_db::ContactHit>,
}

#[utoipa::path(
    post, path = "/v2/leads/enrich-phone", tag = "leads",
    request_body = EnrichPhoneRequest,
    responses(
        (status = 200, description = "Contacts/numéros (base locale + fallback annuaire)", body = EnrichPhoneResponse),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_enrich_phone_handler(
    State(state): State<Arc<AppState>>,
    _claims: Claims,
    Json(req): Json<EnrichPhoneRequest>,
) -> Result<Json<EnrichPhoneResponse>, ApiError> {
    let city = req.city.clone()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| req.address.as_deref().and_then(crate::handlers::leads_phone_finder::locality_from_address));
    let cp = req.address.as_deref().and_then(|a| {
        regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string()))
    });
    let nom_split = req.name.trim();
    let (prenom, nom) = match nom_split.split_once(' ') {
        Some((p, n)) => (Some(p), n), None => (None, nom_split),
    };
    let contacts = crate::handlers::leads_contacts_db::enrich_lookup(
        &state.db_pool, req.siren.as_deref(), req.siret.as_deref(), req.company.as_deref(),
        Some(nom), prenom, cp.as_deref(), city.as_deref(),
    ).await;
    let mut phones: Vec<PhoneHit> = contacts.iter().flat_map(|c| c.phones.clone()).collect();
    if phones.is_empty() {
        if let Some(c) = city.as_deref().filter(|s| !s.trim().is_empty()) {
            if !req.name.trim().is_empty() {
                phones = crate::handlers::leads_phone_finder::find_director_phones(&state, &req.name, c).await;
            }
        }
    }
    Ok(Json(EnrichPhoneResponse { phones, contacts }))
}
