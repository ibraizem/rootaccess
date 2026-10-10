//! Middleware d'authentification JWT
//!
//! Ce module fournit l'authentification basée sur les tokens JWT
//! pour protéger les routes API de Neuro API's.

use axum::{
    extract::{FromRequestParts, Request, State},
    http::{request::Parts},
    middleware::Next,
    response::{IntoResponse, Response},
};
// use headers::{Authorization, authorization::Bearer, HeaderMapExt};
use std::sync::Arc;
use tracing::warn;

use crate::{
    error::{ApiError, ApiResult},
    state::AppState,
};
use serde::{Serialize, Deserialize};

/// Claims JWT extraits du token
///
/// Structure contenant les informations utilisateur extraites
/// du token JWT après validation.
///
/// **Note** : `user_id` et `organization_id` sont des **String** (cuid Prisma
/// émis par better-auth côté `crm-backend`), pas des UUID. Les colonnes DB RA
/// correspondantes ont été migrées en TEXT via `20260524_uuid_to_text.sql`.
/// Les bindings sqlx restent identiques (`String` se sérialise comme TEXT).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    /// ID unique de l'utilisateur (cuid Prisma better-auth)
    pub user_id: String,
    /// ID de l'organisation de l'utilisateur (= workspace cuid côté CRM)
    pub organization_id: String,
    /// Rôle utilisateur : 'user' | 'admin' | 'super_admin'
    #[serde(default = "default_role")]
    pub role: String,
    /// Total de crédits (Détermine le Rate Limit)
    #[serde(default)]
    pub credits_total: f64,

    /// Issuer JWT (validation optionnelle via env)
    #[serde(default)]
    pub iss: Option<String>,

    /// Audience JWT (validation optionnelle via env)
    #[serde(default)]
    pub aud: Option<String>,

    /// JWT ID (permet blacklist/rotation)
    #[serde(default)]
    pub jti: Option<String>,

    /// Issued-at (Unix timestamp)
    #[serde(default)]
    pub iat: Option<usize>,
    /// Timestamp d'expiration du token (Unix timestamp)
    pub exp: usize,
    /// ID de la clé d'API (uniquement si via X-API-Key)
    #[serde(default)]
    pub api_key_id: Option<sqlx::types::Uuid>,
    /// Limite de taux spécifique à cette session 
    #[serde(default)]
    pub rate_limit_rpm: Option<i32>,
    /// Liste des endpoints autorisés
    #[serde(default)]
    pub allowed_endpoints: Option<Vec<String>>,
    /// Plages IP autorisées
    #[serde(default)]
    pub ip_whitelist: Option<Vec<String>>,
}

fn default_role() -> String { "user".to_string() }

#[axum::async_trait]
impl<S> FromRequestParts<S> for Claims
where
    S: Send + Sync,
{
    type Rejection = ApiError;

    /// Extrait les claims depuis les extensions de la requête
    ///
    /// Cette implémentation permet d'utiliser `Claims` comme extracteur
    /// Axum dans les handlers qui nécessitent l'authentification.
    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        parts.extensions.get::<Claims>().cloned().ok_or(ApiError::Unauthorized)
    }
}

/// Middleware d'authentification JWT
///
/// Valide les tokens JWT dans l'en-tête Authorization et ajoute
/// les claims utilisateur aux extensions de la requête.
///
/// # Processus d'authentification
/// 1. Extraction du token Bearer depuis l'en-tête Authorization
/// 2. Validation de la signature JWT avec la clé secrète
/// 3. Vérification de l'expiration du token
/// 4. Injection des claims dans les extensions de la requête
///
/// # Sécurité
/// - Tokens expirés sont rejetés automatiquement
/// - Clés secrètes invalides sont rejetées
/// - Tokens malformés sont rejetés avec erreur détaillée
/// - Logging des tentatives d'accès non autorisées
pub async fn jwt_auth(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    // 1. Vérification par Clé d'API (X-API-Key)
    if let Some(api_key) = req.headers().get("X-API-Key").and_then(|h| h.to_str().ok()) {
        use sqlx::Row;
        
        // Utilisation du L1 Cache in-memory Moka
        let claims = match state.api_keys_cache.get(api_key).await {
            Some(cached_claims) => cached_claims,
            None => {
                let record = sqlx::query(
                    r#"
                    SELECT k.id as key_id, u.id as user_id, u.organization_id,
                           k.rate_limit_rpm, k.allowed_endpoints, k.ip_whitelist,
                           o.credits_total::FLOAT8 as credits_total
                    FROM api_keys k
                    JOIN users u ON u.id = k.user_id
                    JOIN organizations o ON u.organization_id = o.id
                    WHERE k.secret_key = $1 AND k.status = 'active'
                    "#
                )
                .bind(api_key)
                .fetch_optional(&state.db_pool)
                .await;

                match record {
                    Ok(Some(row)) => {
                        let key_id: sqlx::types::Uuid = row.get("key_id");
                        let new_claims = Claims {
                            user_id: row.get("user_id"),
                            organization_id: row.get("organization_id"),
                            role: "api".to_string(),
                            credits_total: row.try_get("credits_total").unwrap_or(0.0),
                            iss: None,
                            aud: None,
                            jti: None,
                            iat: None,
                            exp: usize::MAX,
                            api_key_id: Some(key_id),
                            rate_limit_rpm: row.get("rate_limit_rpm"),
                            allowed_endpoints: row.get("allowed_endpoints"),
                            ip_whitelist: row.get("ip_whitelist"),
                        };
                        
                        // Insertion dans le L1 Cache
                        state.api_keys_cache.insert(api_key.to_string(), new_claims.clone()).await;
                        new_claims
                    }
                    _ => {
                        warn!("Tentative d'accès avec une clé X-API-Key invalide ou révoquée");
                        return ApiError::Unauthorized.into_response();
                    }
                }
            }
        };

        // IP Whitelisting Validation
        if let Some(ref allowed_ips) = claims.ip_whitelist {
            if let Some(client_ip) = req.headers().get("X-Forwarded-For").and_then(|h| h.to_str().ok()).map(|s| s.split(',').next().unwrap_or("").trim()) {
                if !allowed_ips.is_empty() && !allowed_ips.contains(&client_ip.to_string()) {
                    warn!("Accès refusé par IP Whitelist. IP: {}", client_ip);
                    return ApiError::Unauthorized.into_response();
                }
            }
        }

        let mut req = req;
        let key_id = claims.api_key_id.unwrap();
        req.extensions_mut().insert(claims);

        // Zero-cost async update de la clé (last_used)
        let pool = state.db_pool.clone();
        tokio::spawn(async move {
            let _ = sqlx::query("UPDATE api_keys SET last_used_at = NOW() WHERE id = $1")
                .bind(key_id)
                .execute(&pool)
                .await;
        });

        return next.run(req).await;
    }

    // 2. Vérification par JWT (Authorization: Bearer)
    // Extraction de l'en-tête Authorization
    let auth_header_str = req
        .headers()
        .get("Authorization")
        .and_then(|h| h.to_str().ok());

    let token = match auth_header_str {
        Some(auth) if auth.starts_with("Bearer ") => auth.trim_start_matches("Bearer ").to_string(),
        _ => {
            warn!("Aucun en-tête Authorization valide ni X-API-Key fourni");
            return ApiError::Unauthorized.into_response();
        }
    };

    // Validation du token JWT.
    //
    // Priorité 1 : JwksClient (better-auth émet via /api/auth/token, on valide
    //              via les public keys exposées par /api/auth/jwks).
    // Priorité 2 : fallback HS256 sur secret partagé (mode dev sans CRM).
    let claims = {
        use secrecy::ExposeSecret;
        // Path JWKS si client dispo + token a un kid (= JWT moderne better-auth).
        // Fallback HS256 si pas de kid ou si JWKS échoue → couvre les JWT
        // legacy émis avant la migration vers JWKS et l'admin RA standalone.
        let jwks_result = if let Some(jwks) = state.jwks_client.as_ref() {
            Some(jwks.decode(&token).await)
        } else {
            None
        };
        match jwks_result {
            Some(Ok(crm_claims)) => Claims {
                user_id: crm_claims.user_id,
                organization_id: crm_claims.workspace_id.unwrap_or_default(),
                role: crm_claims.role,
                credits_total: 0.0,
                iss: Some(crm_claims.iss),
                aud: Some(crm_claims.aud.to_string()),
                jti: None,
                iat: crm_claims.iat,
                exp: crm_claims.exp,
                api_key_id: None,
                rate_limit_rpm: None,
                allowed_endpoints: None,
                ip_whitelist: None,
            },
            Some(Err(jwks_err)) => {
                // JWKS a rejeté (souvent : `JWT sans kid`, kid inconnu après
                // reset DB CRM, signature invalide). On retombe sur HS256
                // legacy avec le secret partagé — utile pour l'admin RA
                // standalone qui n'utilise pas le flow better-auth.
                match decode_token(&token, state.config.jwt_secret.expose_secret()) {
                    Ok(claims) => claims,
                    Err(hs_err) => {
                        warn!(
                            "Validation JWT échouée : JWKS={} | HS256={}",
                            jwks_err, hs_err
                        );
                        return ApiError::Auth("Token invalide".to_string()).into_response();
                    }
                }
            }
            None => match decode_token(&token, state.config.jwt_secret.expose_secret()) {
                Ok(claims) => claims,
                Err(e) => {
                    warn!("Validation JWT HS256 échouée: {}", e);
                    return ApiError::Auth("Token invalide".to_string()).into_response();
                }
            },
        }
    };

    // Vérification de l'expiration (le path JWKS la fait déjà via Validation,
    // on garde un check explicite pour le path HS256 et pour clarté).
    let now = chrono::Utc::now().timestamp() as usize;
    if claims.exp < now {
        warn!("Token JWT expiré");
        return ApiError::Auth("Token expiré".to_string()).into_response();
    }

    // Injection des claims dans les extensions pour les handlers suivants
    let mut req = req;
    req.extensions_mut().insert(claims);

    next.run(req).await
}

/// Décode et valide un token JWT
///
/// # Arguments
/// * `token` - Le token JWT à décoder
/// * `secret` - La clé secrète pour validation de signature
///
/// # Erreurs
/// Retourne une erreur si :
/// - Le token est malformé
/// - La signature est invalide
/// - Les claims ne peuvent pas être désérialisés
pub(crate) fn decode_token(token: &str, secret: &str) -> ApiResult<Claims> {
    use jsonwebtoken::{decode, DecodingKey, Validation};

    let mut validation = Validation::new(jsonwebtoken::Algorithm::HS256);
    validation.leeway = 10; // tolérance clock skew

    // Issuer — cohérent avec generate_token() dans auth/handlers.rs
    let issuer = std::env::var("JWT_ISSUER").unwrap_or_else(|_| "neuro-api".to_string());
    if !issuer.trim().is_empty() {
        validation.set_issuer(&[issuer]);
    }

    // Audience — jsonwebtoken v9.x exige set_audience() car validate_aud=true par défaut.
    // DOIT utiliser le même fallback "neuro-app" que generate_token().
    let audience = std::env::var("JWT_AUDIENCE").unwrap_or_else(|_| "neuro-app".to_string());
    if !audience.trim().is_empty() {
        validation.set_audience(&[audience]);
    }

    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .map_err(|e| ApiError::Auth(format!("Validation du token échouée: {}", e)))?;

    Ok(token_data.claims)
}
