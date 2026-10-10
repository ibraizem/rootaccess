use axum::{
    extract::{Path, State},
    Json,
};
use std::sync::Arc;
use crate::{
    models::AppState,
    error::{ApiError, ApiResult},
    middleware::auth::Claims,
};
use serde::{Deserialize, Serialize};
use sqlx::types::Uuid;
use rand::Rng;

// ── DTOs ──────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ApiKeyDto {
    pub id:                Uuid,
    pub name:              String,
    pub prefix:            String,
    pub status:            String,
    pub created_at:        chrono::DateTime<chrono::Utc>,
    pub last_used_at:      Option<chrono::DateTime<chrono::Utc>>,
    pub rate_limit_rpm:    Option<i32>,
    pub allowed_endpoints: Option<Vec<String>>,
    pub ip_whitelist:      Option<Vec<String>>,
    pub expires_at:        Option<chrono::DateTime<chrono::Utc>>,
}

/// Requête de création d'une clé API enrichie
#[derive(Debug, Deserialize)]
pub struct CreateKeyRequest {
    pub name:              String,
    /// RPM personnalisé — None = héritage du tier de l'organisation
    pub rate_limit_rpm:    Option<i32>,
    /// Liste d'endpoints autorisés (ex. ["scrape","search"]). None = tous.
    pub allowed_endpoints: Option<Vec<String>>,
    /// Liste d'IPs/CIDRs autorisés. None = toutes.
    pub ip_whitelist:      Option<Vec<String>>,
    /// Date d'expiration ISO-8601. None = jamais.
    pub expires_at:        Option<chrono::DateTime<chrono::Utc>>,
}

/// Requête de mise à jour partielle d'une clé
#[derive(Debug, Deserialize)]
pub struct UpdateKeyRequest {
    pub name:              Option<String>,
    pub rate_limit_rpm:    Option<Option<i32>>,
    pub allowed_endpoints: Option<Option<Vec<String>>>,
    pub ip_whitelist:      Option<Option<Vec<String>>>,
    pub expires_at:        Option<Option<chrono::DateTime<chrono::Utc>>>,
}

#[derive(Debug, Serialize)]
pub struct CreateKeyResponse {
    pub id:         Uuid,
    pub name:       String,
    pub secret_key: String, // Affiché une seule fois
    pub created_at: chrono::DateTime<chrono::Utc>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// Liste toutes les clés API de l'utilisateur courant
pub async fn list_keys(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<ApiKeyDto>>> {
    let keys = sqlx::query_as::<_, ApiKeyDto>(
        r#"
        SELECT
            id,
            name,
            LEFT(secret_key, 8) || '...' || RIGHT(secret_key, 4) AS prefix,
            status,
            created_at,
            last_used_at,
            rate_limit_rpm,
            allowed_endpoints,
            ip_whitelist,
            expires_at
        FROM api_keys
        WHERE user_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .bind(claims.user_id.clone())
    .fetch_all(&state.db_pool)
    .await?;

    Ok(Json(keys))
}

/// Crée une clé API avec configuration avancée
pub async fn create_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CreateKeyRequest>,
) -> ApiResult<Json<CreateKeyResponse>> {
    // Validation du nom
    let name = req.name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::BadRequest("Le nom de la clé est requis".into()));
    }
    if name.len() > 120 {
        return Err(ApiError::BadRequest("Nom trop long (max 120 chars)".into()));
    }

    // Validation des endpoints autorisés.
    // Synchronisé avec frontend/src/components/dashboard/ApiKeys.tsx::ALL_ENDPOINTS.
    const VALID_ENDPOINTS: &[&str] = &[
        "scrape", "search", "crawl", "map", "answer", "transcript", "documents",
        "maps", "mcp", "route", "translate", "rephrase", "monitor",
        "embed", "brand", "diff", "batch",
    ];
    if let Some(ref eps) = req.allowed_endpoints {
        for ep in eps {
            if !VALID_ENDPOINTS.contains(&ep.as_str()) {
                return Err(ApiError::BadRequest(
                    format!("Endpoint inconnu: '{}'. Valeurs valides: {:?}", ep, VALID_ENDPOINTS)
                ));
            }
        }
    }

    // Validation du rate_limit_rpm
    if let Some(rpm) = req.rate_limit_rpm {
        if !(1..=10_000).contains(&rpm) {
            return Err(ApiError::BadRequest("rate_limit_rpm doit être entre 1 et 10 000".into()));
        }
    }

    let secret = generate_secret_key();

    let rec = sqlx::query_as::<_, (Uuid, chrono::DateTime<chrono::Utc>)>(
        r#"
        INSERT INTO api_keys
            (organization_id, user_id, name, secret_key, status, rate_limit_rpm, allowed_endpoints, ip_whitelist, expires_at)
        VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8)
        RETURNING id, created_at
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(&name)
    .bind(&secret)
    .bind(req.rate_limit_rpm)
    .bind(req.allowed_endpoints)
    .bind(req.ip_whitelist)
    .bind(req.expires_at)
    .fetch_one(&state.db_pool)
    .await?;

    Ok(Json(CreateKeyResponse {
        id: rec.0,
        name,
        secret_key: secret,
        created_at: rec.1,
    }))
}

/// Met à jour les paramètres d'une clé existante (PATCH)
pub async fn update_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(key_id): Path<Uuid>,
    Json(req): Json<UpdateKeyRequest>,
) -> ApiResult<Json<ApiKeyDto>> {
    // Construire dynamiquement la mise à jour
    let mut set_clauses: Vec<String> = Vec::new();
    let mut param_idx = 3usize; // $1 = key_id, $2 = user_id, $3+ = values

    if req.name.is_some()              { set_clauses.push(format!("name = ${}", { param_idx += 1; param_idx })); }
    if req.rate_limit_rpm.is_some()    { set_clauses.push(format!("rate_limit_rpm = ${}", { param_idx += 1; param_idx })); }
    if req.allowed_endpoints.is_some() { set_clauses.push(format!("allowed_endpoints = ${}", { param_idx += 1; param_idx })); }
    if req.ip_whitelist.is_some()      { set_clauses.push(format!("ip_whitelist = ${}", { param_idx += 1; param_idx })); }
    if req.expires_at.is_some()        { set_clauses.push(format!("expires_at = ${}", { param_idx += 1; param_idx })); }

    if set_clauses.is_empty() {
        return Err(ApiError::BadRequest("Aucun champ à mettre à jour".into()));
    }

    let query_str = format!(
        r#"
        UPDATE api_keys
        SET {}
        WHERE id = $1 AND user_id = $2 AND status = 'active'
        RETURNING
            id, name,
            LEFT(secret_key, 8) || '...' || RIGHT(secret_key, 4) AS prefix,
            status, created_at, last_used_at,
            rate_limit_rpm, allowed_endpoints, ip_whitelist, expires_at
        "#,
        set_clauses.join(", ")
    );

    // Binder dynamiquement les valeurs
    let mut q = sqlx::query_as::<_, ApiKeyDto>(&query_str)
        .bind(key_id)
        .bind(claims.user_id.clone());

    if let Some(v) = req.name              { q = q.bind(v); }
    if let Some(v) = req.rate_limit_rpm   { q = q.bind(v); }
    if let Some(v) = req.allowed_endpoints { q = q.bind(v); }
    if let Some(v) = req.ip_whitelist     { q = q.bind(v); }
    if let Some(v) = req.expires_at       { q = q.bind(v); }

    let updated = q.fetch_optional(&state.db_pool).await?
        .ok_or_else(|| ApiError::NotFound("Clé non trouvée ou accès refusé".into()))?;

    Ok(Json(updated))
}

/// Révoque une clé API
pub async fn revoke_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(key_id): Path<Uuid>,
) -> ApiResult<()> {
    let result = sqlx::query(
        r#"
        UPDATE api_keys
        SET status = 'revoked'
        WHERE id = $1 AND user_id = $2 AND status = 'active'
        "#,
    )
    .bind(key_id)
    .bind(claims.user_id.clone())
    .execute(&state.db_pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound("Clé non trouvée ou déjà révoquée".into()));
    }

    Ok(())
}

// ── Helper ────────────────────────────────────────────────────────────────────

fn generate_secret_key() -> String {
    use rand::distributions::Alphanumeric;
    let s: String = rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(40)
        .map(char::from)
        .collect();
    format!("nk_{}", s)
}
