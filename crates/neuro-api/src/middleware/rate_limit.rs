//! Middleware de limitation de taux (rate limiting)
//!
//! Ce module fournit une protection contre les abus en limitant
//! le nombre de requêtes par adresse IP et par utilisateur authentifié.

use axum::{
    extract::{ConnectInfo, Request, State},
    http::{header, HeaderValue, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tracing::warn;

use crate::{
    middleware::auth::Claims,
    state::AppState,
    utils::rate_limits::EndpointRateLimits,
};
use once_cell::sync::Lazy;

/// Configuration de la limitation de taux
///
/// Définit les seuils de limitation pour différents types de requêtes.
/// Les limites sont appliquées par fenêtre d'une minute.
#[derive(Clone, Debug)]
pub struct RateLimitConfig {
    /// Nombre maximum de requêtes par minute par adresse IP
    pub per_ip: u32,
    /// Nombre maximum de requêtes par minute par utilisateur authentifié
    pub per_user: u32,
    /// Nombre maximum de tentatives de connexion par minute
    pub login_attempts: u32,
}

impl Default for RateLimitConfig {
    /// Configuration par défaut
    ///
    /// - 100 requêtes/minute par IP
    /// - 1000 requêtes/minute par utilisateur
    /// - 5 tentatives de connexion/minute
    fn default() -> Self {
        Self {
            per_ip: 100,
            per_user: 1000,
            login_attempts: 5,
        }
    }
}

/// Configuration des limites par endpoint (statique global)
static ENDPOINT_LIMITS: Lazy<EndpointRateLimits> = Lazy::new(EndpointRateLimits::default);

/// Middleware de limitation de taux
///
/// Implémente une limitation de taux basée sur Redis pour prévenir
/// les abus et attaques sur l'API.
///
/// # Stratégie de limitation
/// - **Par IP** : Limite globale pour les utilisateurs anonymes
/// - **Par utilisateur** : Limite plus élevée pour les utilisateurs authentifiés
/// - **Connexions** : Limite stricte pour les tentatives de connexion
/// - **Fenêtrage** : Comptage par minute glissante
///
/// # Headers de réponse
/// Ajoute des headers informatifs :
/// - `X-RateLimit-Limit` : Limite autorisée
/// - `X-RateLimit-Remaining` : Requêtes restantes
/// - `X-RateLimit-Reset` : Timestamp de reset
///
/// # Gestion des dépassements
/// - Code HTTP 429 (Too Many Requests)
/// - Header `Retry-After` avec délai d'attente
/// - Message d'erreur descriptif
pub async fn rate_limit(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    req: Request,
    next: Next,
) -> Response {
    let config = RateLimitConfig::default();
    let ip = addr.ip().to_string();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as u64;
    let window_start = now - (now % 60); // Fenêtre de la minute actuelle

    // Vérifier si c'est un endpoint de connexion
    let is_login = req.uri().path() == "/auth/login";
    let endpoint_path = req.uri().path().to_string();

    let _user_id = req.extensions().get::<Claims>().map(|c| c.user_id.to_string());
    let claims_opt = req.extensions().get::<Claims>().cloned();

    let mut conn = state.redis_conn.clone();

    // Construire les clés de limitation (inclure endpoint_path pour isolation par endpoint)
    let ip_key = format!("rate_limit:ip:{}:{}:{}", ip, endpoint_path, window_start);
    let login_key = format!("rate_limit:login:{}:{}", ip, window_start);

    // Définir la clé utilisateur / API Key (avec endpoint_path pour isolation)
    let user_key = if let Some(ref claims) = claims_opt {
        if let Some(api_key_id) = claims.api_key_id {
            Some(format!("rate_limit:apikey:{}:{}:{}", api_key_id, endpoint_path, window_start))
        } else {
            Some(format!("rate_limit:user:{}:{}:{}", claims.user_id.clone(), endpoint_path, window_start))
        }
    } else {
        None
    };

    // Vérifications des limites
    if is_login {
        // Limite plus stricte pour les tentatives de connexion (Pipeline SOTA)
        let pipeline_result: Result<Vec<u32>, _> = redis::pipe()
            .atomic()
            .cmd("INCR").arg(&login_key)
            .cmd("EXPIRE").arg(&login_key).arg(60)
            .query_async(&mut conn).await;
            
        let count = pipeline_result.ok().and_then(|v| v.first().copied()).unwrap_or(0);

        if count > config.login_attempts {
            warn!("Limite de taux dépassée pour les tentatives de connexion depuis IP: {}", ip);
            return rate_limit_response(config.login_attempts, count, 60).into_response();
        }
    } else {
        // Vérifier la limite par IP et Utilisateur via un seul Pipeline Redis
        let mut pipe = redis::pipe();
        pipe.atomic()
            .cmd("INCR").arg(&ip_key)
            .cmd("EXPIRE").arg(&ip_key).arg(60);

        if let Some(ref key) = user_key {
            pipe.cmd("INCR").arg(key)
                .cmd("EXPIRE").arg(key).arg(60);
        }

        let results: Vec<u32> = pipe.query_async(&mut conn).await.unwrap_or_default();
        let ip_count = results.first().copied().unwrap_or(0);

        if ip_count > config.per_ip {
            warn!("Limite de taux dépassée pour IP: {}", ip);
            return rate_limit_response(config.per_ip, ip_count, 60).into_response();
        }

        // Vérifier la limite par utilisateur si authentifié
        if let Some(_) = user_key {
            let user_count = results.get(2).copied().unwrap_or(0);

            // Calcul dynamique du Rate Limit par endpoint (SOTA V10)
            let applied_limit = if let Some(claims) = &claims_opt {
                if let Some(rpm) = claims.rate_limit_rpm {
                    rpm as u32 // RPM Spécifique de la clé API
                } else {
                    // Utiliser EndpointRateLimits pour limite spécifique par endpoint
                    ENDPOINT_LIMITS.get_limit(&endpoint_path, claims.credits_total)
                }
            } else {
                config.per_user // Fallback configuration réseau standard
            };

            if user_count > applied_limit {
                warn!("Limite de taux dépassée pour l'utilisateur ou la clé API");
                return rate_limit_response(applied_limit, user_count, 60).into_response();
            }

            // Ajouter les headers de limitation pour l'authentification
            let remaining = applied_limit.saturating_sub(user_count);
            let reset = window_start + 60;

            let mut response = next.run(req).await;
            response.headers_mut().insert(
                "X-RateLimit-Limit",
                HeaderValue::from_str(&applied_limit.to_string()).unwrap(),
            );
            response.headers_mut().insert(
                "X-RateLimit-Remaining",
                HeaderValue::from_str(&remaining.to_string()).unwrap(),
            );
            response.headers_mut().insert(
                "X-RateLimit-Reset",
                HeaderValue::from_str(&reset.to_string()).unwrap(),
            );
            return response;
        }

        // Si non authentifié (user_key == None) on return la réponse IP directement SANS refaire un GET
        let remaining = config.per_ip.saturating_sub(ip_count);
        let reset = window_start + 60;
        
        // Continuer avec la requête
        let mut response = next.run(req).await;

        // Ajouter les headers de limitation pour la limitation par IP
        response.headers_mut().insert(
            "X-RateLimit-Limit",
            HeaderValue::from_str(&config.per_ip.to_string()).unwrap(),
        );
        response.headers_mut().insert(
            "X-RateLimit-Remaining",
            HeaderValue::from_str(&remaining.to_string()).unwrap(),
        );
        response.headers_mut().insert(
            "X-RateLimit-Reset",
            HeaderValue::from_str(&reset.to_string()).unwrap(),
        );

        return response;
    }

    // Le fallback pour la connexion
    next.run(req).await
}

/// Génère une réponse d'erreur pour dépassement de limite
///
/// # Arguments
/// * `limit` - Limite autorisée
/// * `current` - Nombre actuel de requêtes (ignoré dans la réponse)
/// * `retry_after` - Délai d'attente en secondes
fn rate_limit_response(limit: u32, _current: u32, retry_after: u64) -> impl IntoResponse {
    let body = serde_json::json!({
        "error": "429",
        "message": format!("Limite de taux dépassée. Limite: {} requêtes par minute.", limit),
    });

    (
        StatusCode::TOO_MANY_REQUESTS,
        [(header::RETRY_AFTER, retry_after.to_string())],
        axum::Json(body),
    )
}
