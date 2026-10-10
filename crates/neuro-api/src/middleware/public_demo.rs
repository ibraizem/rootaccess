//! Middleware pour les routes publiques `/public/*` (démos sans auth).
//!
//! Combine :
//!  - **Injection Claims anonymes** : permet aux handlers `/v1/*` existants
//!    d'être réutilisés tel quel (ils attendent un `Claims` dans les extensions).
//!    Le Claims injecté a `user_id == Uuid::nil()` → l'`ApiLogger` skip
//!    silencieusement le tracking + déduction crédits (cf. `api_log.rs`).
//!  - **Rate-limit IP strict** : INCR Redis par IP, fenêtre glissante 60s,
//!    limit `PUBLIC_RATE_LIMIT_PER_MIN` (défaut 10). Si dépassé → 429.
//!
//! Body size limit (50KB) est appliqué séparément via `RequestBodyLimitLayer`
//! au niveau du router pour les routes `/public/*`.

use axum::{
    extract::{ConnectInfo, Request, State},
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tracing::warn;

use crate::middleware::auth::Claims;
use crate::state::AppState;

/// Nombre max de requêtes par IP par fenêtre 60s sur les routes /public/*.
/// Surchargeable via env `PUBLIC_RATE_LIMIT_PER_MIN`.
const DEFAULT_RATE_LIMIT_PER_MIN: u32 = 10;

fn rate_limit_per_min() -> u32 {
    std::env::var("PUBLIC_RATE_LIMIT_PER_MIN")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(DEFAULT_RATE_LIMIT_PER_MIN)
}

/// Construit un `Claims` anonyme pour les requêtes publiques. Les IDs sont
/// des strings vides → l'`ApiLogger` skip le tracking sans FK violation.
fn anonymous_claims() -> Claims {
    Claims {
        user_id: String::new(),
        organization_id: String::new(),
        role: "anonymous".to_string(),
        credits_total: 0.0,
        iss: None,
        aud: None,
        jti: None,
        iat: None,
        exp: usize::MAX, // jamais expiré, on n'utilise pas exp pour les /public/*
        api_key_id: None,
        rate_limit_rpm: None,
        allowed_endpoints: None,
        ip_whitelist: None,
    }
}

/// Middleware combiné : rate-limit IP + injection Claims anonymes.
///
/// Appliqué sur toutes les routes `/public/*` via `axum::middleware::from_fn_with_state`.
pub async fn public_demo_gate(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    mut req: Request,
    next: Next,
) -> Response {
    let ip = addr.ip().to_string();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let window_start = now - (now % 60);
    let endpoint_path = req.uri().path().to_string();
    let limit = rate_limit_per_min();

    // ── Rate-limit IP ─────────────────────────────────────────────────────
    let key = format!("rl:public:{}:{}:{}", ip, endpoint_path, window_start);
    let mut conn = state.redis_conn.clone();
    let pipeline_result: Result<(u32, i32), _> = redis::pipe()
        .atomic()
        .cmd("INCR")
        .arg(&key)
        .cmd("EXPIRE")
        .arg(&key)
        .arg(70_u32)
        .query_async(&mut conn)
        .await;
    let count: u32 = match pipeline_result {
        Ok((c, _)) => c,
        Err(e) => {
            warn!("public rate-limit Redis KO ({}): on laisse passer", e);
            0
        }
    };

    if count > limit {
        let retry_after = 60 - (now % 60);
        return (
            StatusCode::TOO_MANY_REQUESTS,
            [("Retry-After", retry_after.to_string())],
            Json(json!({
                "error": "rate_limited",
                "detail": format!(
                    "Limite démo publique atteinte ({} req/min/IP). Sign up pour un accès API complet sans limite IP.",
                    limit
                ),
                "retry_after_seconds": retry_after,
            })),
        )
            .into_response();
    }

    // ── Injection Claims anonymes ─────────────────────────────────────────
    req.extensions_mut().insert(anonymous_claims());

    next.run(req).await
}
