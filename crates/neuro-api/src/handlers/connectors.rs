//! Handler `/v1/connectors/*` — CRUD + test + push.
//!
//! Routes :
//!   - `POST   /v1/connectors`              → create
//!   - `GET    /v1/connectors`              → list
//!   - `GET    /v1/connectors/:id`          → get
//!   - `PATCH  /v1/connectors/:id`          → update partiel
//!   - `DELETE /v1/connectors/:id`          → delete
//!   - `POST   /v1/connectors/:id/test`     → test connection
//!   - `POST   /v1/connectors/:id/push`     → push manuel (typique : tests UI)
//!
//! Tous les endpoints sont scoped par `organization_id` (jamais cross-org).

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::instrument;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::connectors::{
    self,
    config::{ConnectorConfig, ConnectorCredentials, Format},
    PushRequest, PushResult, TestResult,
};
use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::Claims;
use crate::models::AppState;

// ─────────────────────────────────────────────────────────────────────
// CREATE
// ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateConnectorRequest {
    pub name: String,
    pub config: ConnectorConfig,
    /// Credentials chiffrés en DB (AES-256-GCM via BYOK master key).
    /// Optionnel pour `kind=webhook` sans authentification.
    #[serde(default)]
    pub credentials: Option<ConnectorCredentials>,
    #[serde(default = "default_format")]
    pub default_format: Format,
}

fn default_format() -> Format { Format::Jsonl }

#[utoipa::path(
    post,
    path = "/v1/connectors",
    tag = "connectors",
    request_body = CreateConnectorRequest,
    responses(
        (status = 200, description = "Created", body = ConnectorRowDto),
        (status = 400, description = "Invalid config"),
        (status = 503, description = "Encryption disabled (BYOK_ENCRYPTION_KEY absent)"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, req))]
pub async fn create_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CreateConnectorRequest>,
) -> ApiResult<Json<ConnectorRowDto>> {
    let row = connectors::create_connector(
        &state.db_pool,
        claims.organization_id.clone(),
        &req.name,
        &req.config,
        req.credentials.as_ref(),
        req.default_format,
        state.byok_encryption_key.as_deref(),
    )
    .await
    .map_err(map_err)?;

    Ok(Json(ConnectorRowDto::from(row)))
}

// ─────────────────────────────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v1/connectors",
    tag = "connectors",
    responses(
        (status = 200, description = "List of connectors for this org", body = Vec<ConnectorRowDto>),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn list_connectors(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<ConnectorRowDto>>> {
    let rows = connectors::list_connectors(&state.db_pool, claims.organization_id.clone())
        .await
        .map_err(map_err)?;
    Ok(Json(rows.into_iter().map(ConnectorRowDto::from).collect()))
}

// ─────────────────────────────────────────────────────────────────────
// GET
// ─────────────────────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/v1/connectors/{id}",
    tag = "connectors",
    params(("id" = Uuid, Path, description = "Connector ID")),
    responses(
        (status = 200, description = "Connector", body = ConnectorRowDto),
        (status = 404, description = "Not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn get_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> ApiResult<Json<ConnectorRowDto>> {
    let row = connectors::get_connector(&state.db_pool, claims.organization_id.clone(), id)
        .await
        .map_err(map_err)?;
    Ok(Json(ConnectorRowDto::from(row)))
}

// ─────────────────────────────────────────────────────────────────────
// UPDATE
// ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateConnectorRequest {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub config: Option<ConnectorConfig>,
    /// Si fourni, remplace les credentials existantes. Si absent, on garde.
    #[serde(default)]
    pub credentials: Option<ConnectorCredentials>,
    #[serde(default)]
    pub default_format: Option<Format>,
    #[serde(default)]
    pub enabled: Option<bool>,
}

#[utoipa::path(
    patch,
    path = "/v1/connectors/{id}",
    tag = "connectors",
    params(("id" = Uuid, Path, description = "Connector ID")),
    request_body = UpdateConnectorRequest,
    responses(
        (status = 200, description = "Updated", body = ConnectorRowDto),
        (status = 404, description = "Not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, req))]
pub async fn update_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateConnectorRequest>,
) -> ApiResult<Json<ConnectorRowDto>> {
    let row = connectors::update_connector(
        &state.db_pool,
        claims.organization_id.clone(),
        id,
        req.name.as_deref(),
        req.config.as_ref(),
        req.credentials.as_ref(),
        req.default_format,
        req.enabled,
        state.byok_encryption_key.as_deref(),
    )
    .await
    .map_err(map_err)?;
    Ok(Json(ConnectorRowDto::from(row)))
}

// ─────────────────────────────────────────────────────────────────────
// DELETE
// ─────────────────────────────────────────────────────────────────────

#[utoipa::path(
    delete,
    path = "/v1/connectors/{id}",
    tag = "connectors",
    params(("id" = Uuid, Path, description = "Connector ID")),
    responses(
        (status = 204, description = "Deleted"),
        (status = 404, description = "Not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn delete_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> ApiResult<impl IntoResponse> {
    connectors::delete_connector(&state.db_pool, claims.organization_id.clone(), id)
        .await
        .map_err(map_err)?;
    Ok(StatusCode::NO_CONTENT)
}

// ─────────────────────────────────────────────────────────────────────
// TEST
// ─────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/connectors/{id}/test",
    tag = "connectors",
    params(("id" = Uuid, Path, description = "Connector ID")),
    responses(
        (status = 200, description = "Test result", body = TestResult),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn test_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> ApiResult<Json<TestResult>> {
    let res = connectors::test_connector(
        &state.db_pool,
        claims.organization_id.clone(),
        id,
        state.byok_encryption_key.as_deref(),
    )
    .await
    .map_err(map_err)?;
    Ok(Json(res))
}

// ─────────────────────────────────────────────────────────────────────
// PUSH (manuel — pour test UI ou job custom)
// ─────────────────────────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/v1/connectors/{id}/push",
    tag = "connectors",
    params(("id" = Uuid, Path, description = "Connector ID")),
    request_body = PushRequest,
    responses(
        (status = 200, description = "Push result", body = PushResult),
        (status = 404, description = "Not found"),
        (status = 502, description = "Backend error"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, req))]
pub async fn push_to_connector(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(req): Json<PushRequest>,
) -> ApiResult<Json<PushResult>> {
    let res = connectors::push(
        &state.db_pool,
        claims.organization_id.clone(),
        id,
        state.byok_encryption_key.as_deref(),
        req,
    )
    .await
    .map_err(map_err)?;
    Ok(Json(res))
}

// ─────────────────────────────────────────────────────────────────────
// DTO (sans credentials_cipher !)
// ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ConnectorRowDto {
    pub id: Uuid,
    pub name: String,
    pub kind: connectors::config::Kind,
    pub config: ConnectorConfig,
    pub default_format: Format,
    pub enabled: bool,
    pub has_credentials: bool,
    pub last_test_at: Option<chrono::DateTime<chrono::Utc>>,
    pub last_test_ok: Option<bool>,
    pub last_test_error: Option<String>,
    pub last_push_at: Option<chrono::DateTime<chrono::Utc>>,
    pub push_count: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

impl From<connectors::ConnectorRow> for ConnectorRowDto {
    fn from(r: connectors::ConnectorRow) -> Self {
        Self {
            id: r.id,
            name: r.name,
            kind: r.kind,
            config: r.config,
            default_format: r.default_format,
            enabled: r.enabled,
            has_credentials: r.has_credentials,
            last_test_at: r.last_test_at,
            last_test_ok: r.last_test_ok,
            last_test_error: r.last_test_error,
            last_push_at: r.last_push_at,
            push_count: r.push_count,
            created_at: r.created_at,
            updated_at: r.updated_at,
        }
    }
}

// ─────────────────────────────────────────────────────────────────────
// Mapping erreurs → ApiError
// ─────────────────────────────────────────────────────────────────────

fn map_err(e: connectors::Error) -> ApiError {
    use connectors::Error as E;
    match e {
        E::NotFound => ApiError::NotFound("connector".to_string()),
        E::EncryptionDisabled => ApiError::ExternalService(
            "BYOK_ENCRYPTION_KEY non configurée — impossible de stocker/lire les credentials".to_string(),
        ),
        E::InvalidConfig { reason, .. } => ApiError::Validation(reason),
        E::DecryptionFailed(_) => ApiError::Internal,
        E::Backend { message, .. } => ApiError::ExternalService(message),
        E::Format(msg) => ApiError::Validation(format!("format: {msg}")),
        E::Db(_) => ApiError::Internal,
        E::Http(msg) => ApiError::ExternalService(format!("http: {msg}")),
    }
}
