//! Auth handlers standalone du RA (LP `rootaccess.io` audience devs).
//!
//! Indépendant de l'auth CRM Allax (better-auth + JWKS). Ce flow est utilisé
//! par les développeurs qui s'inscrivent sur rootaccess.io pour obtenir une
//! clé API et appeler les endpoints publics /v1/* (search, scrape, answer, …).
//!
//! Endpoints :
//!   - POST /auth/register : inscription dev (crée org + user + JWT)
//!   - POST /auth/login    : connexion dev
//!   - GET  /auth/me       : info du user courant (sous JWT)

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{extract::State, http::StatusCode, response::IntoResponse, Extension, Json};
use jsonwebtoken::{encode, EncodingKey, Header};
use secrecy::ExposeSecret;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tracing::{info, warn};
use utoipa::ToSchema;
use validator::Validate;

use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;

/// Durée de vie du JWT émis (7 jours). Le dev refresh via login.
const TOKEN_EXP_SECS: i64 = 7 * 24 * 3600;

/// Tier free par défaut à l'inscription. €2 de crédits offerts (cf. LP).
const DEFAULT_CREDITS: f64 = 2.0;

// ─── DTOs ──────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct RegisterRequest {
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 8, max = 128))]
    pub password: String,
    /// Nom de l'organisation (optionnel — fallback "email-org").
    pub organization_name: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LoginRequest {
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 1, max = 128))]
    pub password: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserResponse,
}

#[derive(Debug, Serialize, ToSchema, Clone)]
pub struct UserResponse {
    pub id: String,
    pub email: String,
    pub role: String,
    pub organization_id: String,
    pub organization_name: String,
    pub credits_remaining: f64,
    pub credits_total: f64,
    pub subscription_tier: String,
}

// ─── POST /auth/register ───────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/auth/register",
    tag = "auth",
    request_body = RegisterRequest,
    responses(
        (status = 201, description = "Compte créé + JWT", body = AuthResponse),
        (status = 400, description = "Validation error (email/password)"),
        (status = 409, description = "Email déjà utilisé"),
    ),
)]
pub async fn register(
    State(state): State<Arc<AppState>>,
    Json(req): Json<RegisterRequest>,
) -> Result<impl IntoResponse, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;

    // Check email unicité
    let existing: Option<String> =
        sqlx::query_scalar("SELECT id FROM users WHERE email = $1")
            .bind(&req.email)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(ApiError::Database)?;
    if existing.is_some() {
        return Err(ApiError::Validation("Email déjà utilisé".to_string()));
    }

    // Hash password Argon2 (recommandé OWASP — bcrypt acceptable mais Argon2id
    // est l'état de l'art).
    let salt = SaltString::generate(&mut OsRng);
    let password_hash = Argon2::default()
        .hash_password(req.password.as_bytes(), &salt)
        .map_err(|e| ApiError::ExternalService(format!("hash password: {e}")))?
        .to_string();

    // Crée organization puis user (transaction pour atomicité).
    let org_id = uuid::Uuid::new_v4().to_string();
    let user_id = uuid::Uuid::new_v4().to_string();
    let org_name = req
        .organization_name
        .clone()
        .unwrap_or_else(|| format!("{}-org", req.email.split('@').next().unwrap_or("user")));
    let org_slug = format!(
        "{}-{}",
        slugify(&org_name),
        &org_id[..8].to_string()
    );

    let mut tx = state.db_pool.begin().await.map_err(ApiError::Database)?;

    sqlx::query(
        "INSERT INTO organizations (id, name, slug, subscription_tier, credits_remaining, credits_total)
         VALUES ($1, $2, $3, 'free', $4, $4)",
    )
    .bind(&org_id)
    .bind(&org_name)
    .bind(&org_slug)
    .bind(DEFAULT_CREDITS)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::Database)?;

    sqlx::query(
        "INSERT INTO users (id, organization_id, email, password_hash, role)
         VALUES ($1, $2, $3, $4, 'user')",
    )
    .bind(&user_id)
    .bind(&org_id)
    .bind(&req.email)
    .bind(&password_hash)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::Database)?;

    tx.commit().await.map_err(ApiError::Database)?;

    let token = generate_token(&user_id, &org_id, "user", DEFAULT_CREDITS, &state)?;
    let user = UserResponse {
        id: user_id,
        email: req.email,
        role: "user".to_string(),
        organization_id: org_id,
        organization_name: org_name,
        credits_remaining: DEFAULT_CREDITS,
        credits_total: DEFAULT_CREDITS,
        subscription_tier: "free".to_string(),
    };

    info!("✅ Inscription dev : {} (€{} crédits offerts)", user.email, DEFAULT_CREDITS);
    Ok((StatusCode::CREATED, Json(AuthResponse { token, user })))
}

// ─── POST /auth/login ──────────────────────────────────────────────────

#[utoipa::path(
    post,
    path = "/auth/login",
    tag = "auth",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "JWT émis", body = AuthResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Email ou password incorrect"),
    ),
)]
pub async fn login(
    State(state): State<Arc<AppState>>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;

    let row: Option<(String, String, String, String, f64, f64, String, String)> = sqlx::query_as(
        "SELECT u.id, u.password_hash, u.role, u.organization_id,
                o.credits_remaining, o.credits_total, o.name, o.subscription_tier
           FROM users u
           JOIN organizations o ON u.organization_id = o.id
          WHERE u.email = $1",
    )
    .bind(&req.email)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let (uid, pwd_hash, role, org_id, credits_rem, credits_tot, org_name, tier) = match row {
        Some(r) => r,
        None => {
            warn!("login KO : email inconnu {}", req.email);
            return Err(ApiError::Auth("Email ou password incorrect".to_string()));
        }
    };

    let parsed = PasswordHash::new(&pwd_hash)
        .map_err(|e| ApiError::ExternalService(format!("parse password hash: {e}")))?;
    if Argon2::default()
        .verify_password(req.password.as_bytes(), &parsed)
        .is_err()
    {
        warn!("login KO : password incorrect pour {}", req.email);
        return Err(ApiError::Auth("Email ou password incorrect".to_string()));
    }

    let token = generate_token(&uid, &org_id, &role, credits_tot, &state)?;

    info!("✅ Connexion dev : {}", req.email);
    Ok(Json(AuthResponse {
        token,
        user: UserResponse {
            id: uid,
            email: req.email,
            role,
            organization_id: org_id,
            organization_name: org_name,
            credits_remaining: credits_rem,
            credits_total: credits_tot,
            subscription_tier: tier,
        },
    }))
}

// ─── GET /auth/me ──────────────────────────────────────────────────────

#[utoipa::path(
    get,
    path = "/auth/me",
    tag = "auth",
    responses(
        (status = 200, description = "Info user courant", body = UserResponse),
        (status = 401, description = "JWT manquant ou invalide"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn me(
    State(state): State<Arc<AppState>>,
    Extension(claims): Extension<Claims>,
) -> Result<Json<UserResponse>, ApiError> {
    let row: Option<(String, String, String, String, f64, f64, String, String)> = sqlx::query_as(
        "SELECT u.id, u.email, u.role, u.organization_id,
                o.credits_remaining, o.credits_total, o.name, o.subscription_tier
           FROM users u
           JOIN organizations o ON u.organization_id = o.id
          WHERE u.id = $1",
    )
    .bind(&claims.user_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    match row {
        Some((id, email, role, org_id, credits_rem, credits_tot, org_name, tier)) => {
            Ok(Json(UserResponse {
                id,
                email,
                role,
                organization_id: org_id,
                organization_name: org_name,
                credits_remaining: credits_rem,
                credits_total: credits_tot,
                subscription_tier: tier,
            }))
        }
        None => Err(ApiError::Auth(
            "User introuvable (token obsolète ?)".to_string(),
        )),
    }
}

// ─── Helpers ───────────────────────────────────────────────────────────

fn generate_token(
    user_id: &str,
    organization_id: &str,
    role: &str,
    credits_total: f64,
    state: &AppState,
) -> Result<String, ApiError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| ApiError::ExternalService(format!("time: {e}")))?
        .as_secs() as i64;
    let exp = (now + TOKEN_EXP_SECS) as usize;
    let iat = now as usize;

    let issuer = std::env::var("JWT_ISSUER").unwrap_or_else(|_| "neuro-api".to_string());
    let audience = std::env::var("JWT_AUDIENCE").unwrap_or_else(|_| "neuro-app".to_string());

    let claims = Claims {
        user_id: user_id.to_string(),
        organization_id: organization_id.to_string(),
        role: role.to_string(),
        credits_total,
        iss: Some(issuer),
        aud: Some(audience),
        jti: None,
        iat: Some(iat),
        exp,
        api_key_id: None,
        rate_limit_rpm: None,
        allowed_endpoints: None,
        ip_whitelist: None,
    };

    let secret = state.config.jwt_secret.expose_secret();
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| ApiError::ExternalService(format!("encode JWT: {e}")))
}

fn slugify(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| {
            if c.is_alphanumeric() {
                c
            } else if c == ' ' || c == '_' {
                '-'
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}
