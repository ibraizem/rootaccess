//! Middleware `Idempotency-Key` — replay safety à la Stripe.
//!
//! Honore le header HTTP standard `Idempotency-Key` sur les requêtes
//! `POST`, `PATCH`, `DELETE`. La première réponse JSON `2xx` est cachée en
//! Redis pendant 24h, scopée par `(organization_id, method, path, key)`. Les
//! retries portant la même clé reçoivent la réponse cachée verbatim avec un
//! header `Idempotent-Replayed: true`, sans réexécuter le handler donc sans
//! re-débiter les crédits.
//!
//! ## Protection mismatch (Stripe-style)
//!
//! Le hash SHA-256 du body de la requête est stocké avec la réponse cachée.
//! Si un client réutilise la même `Idempotency-Key` avec un body différent,
//! l'API renvoie `422 Unprocessable Entity` (`idempotency_key_in_use`)
//! plutôt qu'une réponse cachée qui ne correspondrait pas à la nouvelle
//! requête. Comportement identique à `stripe-mock` / API Stripe officielle.

use axum::{
    body::{to_bytes, Body},
    extract::{Request, State},
    http::{header, HeaderValue, Method, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::Arc;
use tracing::{debug, warn};

use crate::middleware::auth::Claims;
use crate::models::AppState;

const IDEMPOTENCY_TTL_SECONDS: u64 = 86_400;
const MAX_KEY_LEN: usize = 255;
const MAX_BODY_BYTES: usize = 1024 * 1024;

#[derive(Serialize, Deserialize)]
struct CachedResponse {
    status: u16,
    content_type: String,
    body: String,
    request_body_hash: String,
}

fn hash_body(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

fn mismatch_response() -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        axum::Json(serde_json::json!({
            "error": "idempotency_key_in_use",
            "message": "This Idempotency-Key was previously used with a different request payload. Use a new key, or replay the exact same request body."
        })),
    )
        .into_response()
}

pub async fn idempotency(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    let method = req.method().clone();
    if !matches!(method, Method::POST | Method::PATCH | Method::DELETE) {
        return next.run(req).await;
    }

    let key = match req
        .headers()
        .get("idempotency-key")
        .and_then(|v| v.to_str().ok())
    {
        Some(s) if !s.is_empty() && s.len() <= MAX_KEY_LEN => s.to_string(),
        _ => return next.run(req).await,
    };

    let org_id = match req.extensions().get::<Claims>() {
        Some(c) => c.organization_id.clone(),
        None => return next.run(req).await,
    };

    let path = req.uri().path().to_string();
    let redis_key = format!("idem:{}:{}:{}:{}", org_id, method, path, key);

    let (parts, body) = req.into_parts();
    let body_bytes = match to_bytes(body, MAX_BODY_BYTES).await {
        Ok(b) => b,
        Err(e) => {
            warn!("idempotency request body buffer failed: {}", e);
            return StatusCode::PAYLOAD_TOO_LARGE.into_response();
        }
    };
    let req_body_hash = hash_body(&body_bytes);

    let mut conn = state.redis_conn.clone();

    match conn.get::<_, Option<Vec<u8>>>(&redis_key).await {
        Ok(Some(bytes)) => {
            if let Ok(cached) = serde_json::from_slice::<CachedResponse>(&bytes) {
                if cached.request_body_hash != req_body_hash {
                    debug!(
                        "idempotency mismatch org={} method={} path={}",
                        org_id, method, path
                    );
                    return mismatch_response();
                }
                debug!(
                    "idempotency replay org={} method={} path={}",
                    org_id, method, path
                );
                let mut builder = Response::builder().status(
                    StatusCode::from_u16(cached.status).unwrap_or(StatusCode::OK),
                );
                if let Ok(ct) = HeaderValue::from_str(&cached.content_type) {
                    builder = builder.header(header::CONTENT_TYPE, ct);
                }
                builder = builder.header("idempotent-replayed", "true");
                return builder
                    .body(Body::from(cached.body))
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
            }
            warn!("idempotency cache entry malformed, falling through");
        }
        Ok(None) => {}
        Err(e) => warn!("idempotency redis GET failed: {}", e),
    }

    let req = Request::from_parts(parts, Body::from(body_bytes));
    let resp = next.run(req).await;

    let status = resp.status().as_u16();
    let content_type = resp
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let cacheable =
        (200..300).contains(&status) && content_type.starts_with("application/json");
    if !cacheable {
        return resp;
    }

    let (parts, body) = resp.into_parts();
    let bytes = match to_bytes(body, MAX_BODY_BYTES).await {
        Ok(b) => b,
        Err(e) => {
            warn!(
                "idempotency response body buffer failed (>1MB or stream error): {}",
                e
            );
            return StatusCode::INTERNAL_SERVER_ERROR.into_response();
        }
    };

    let body_string = String::from_utf8_lossy(&bytes).into_owned();
    let entry = CachedResponse {
        status,
        content_type,
        body: body_string,
        request_body_hash: req_body_hash,
    };
    if let Ok(payload) = serde_json::to_vec(&entry) {
        if let Err(e) = conn
            .set_ex::<_, _, ()>(&redis_key, payload, IDEMPOTENCY_TTL_SECONDS)
            .await
        {
            warn!("idempotency redis SET failed: {}", e);
        }
    }

    Response::from_parts(parts, Body::from(bytes))
}
