use axum::{
    extract::{ConnectInfo, Request, State},
    http::{header, HeaderValue, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
};
use once_cell::sync::Lazy;
 
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tracing::warn;

use crate::{
    error::ApiError,
    middleware::auth::Claims,
    state::AppState,
    utils::rate_limits::EndpointRateLimits,
};

/// Configuration des limites de rate limiting.
#[derive(Clone, Debug)]
pub struct RateLimitConfig {
    pub per_ip: u32,
    pub per_user: u32,
    pub login_attempts: u32,
}

impl Default for RateLimitConfig {
    fn default() -> Self {
        Self {
            per_ip: 100,
            per_user: 1000,
            login_attempts: 5,
        }
    }
}

static ENDPOINT_LIMITS: Lazy<EndpointRateLimits> = Lazy::new(EndpointRateLimits::default);

/// Script Lua atomique:
/// - INCR
/// - si key n'existe pas => EXPIRE ttl
/// - retourne {count, ttl}
const LUA_RATE_LIMIT: &str = r#"
local key = KEYS[1]
local ttl = tonumber(ARGV[1])

local count = redis.call('INCR', key)
if count == 1 then
  redis.call('EXPIRE', key, ttl)
end

local key_ttl = redis.call('TTL', key)
if key_ttl < 0 then
  key_ttl = ttl
  redis.call('EXPIRE', key, ttl)
end

return {count, key_ttl}
"#;

static LUA_SHA: Lazy<String> = Lazy::new(|| {
    // sha1 hex du script, calculé à la compilation pour usage EVALSHA
    // Si le sha ne correspond plus (script modifié), Redis renverra NOSCRIPT et on fera fallback sur EVAL.
    use sha1::Digest;
    let mut hasher = sha1::Sha1::new();
    hasher.update(LUA_RATE_LIMIT.as_bytes());
    format!("{:x}", hasher.finalize())
});

async fn eval_rate_limit_script(
    conn: &mut redis::aio::MultiplexedConnection,
    key: &str,
    ttl_seconds: u64,
) -> Result<(u64, u64), redis::RedisError> {
    let ttl_arg = ttl_seconds.to_string();

    // Essai EVALSHA (no network payload)
    let res: Result<(u64, u64), redis::RedisError> = redis::cmd("EVALSHA")
        .arg(LUA_SHA.as_str())
        .arg(1)
        .arg(key)
        .arg(&ttl_arg)
        .query_async(conn)
        .await;

    match res {
        Ok(v) => Ok(v),
        Err(e) if matches!(e.kind(), redis::ErrorKind::NoScriptError) => {
            // Fallback EVAL : le script n'est pas encore chargé dans le cache Redis
            let v: (u64, u64) = redis::cmd("EVAL")
                .arg(LUA_RATE_LIMIT)
                .arg(1)
                .arg(key)
                .arg(&ttl_arg)
                .query_async(conn)
                .await?;
            Ok(v)
        }
        Err(e) => Err(e),
    }
}

fn rate_limit_response(limit: u32, retry_after: u64) -> impl IntoResponse {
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
        .as_secs();
    let window_start = now - (now % 60);
    let ttl = (window_start + 60).saturating_sub(now).max(1);

    let is_login = req.uri().path() == "/auth/login";
    let endpoint_path = req.uri().path().to_string();

    let claims_opt = req.extensions().get::<Claims>().cloned();

    let mut conn = state.redis_conn.clone();

    // Special rate limit for neuro-web endpoints: 3 per day per IP
    if endpoint_path == "/public/neuro-web/stream" || endpoint_path == "/public/neuro-web/chat" {
        let window_start = now - (now % 86400);
        let ttl = (window_start + 86400).saturating_sub(now).max(1);
        let key = format!("rate_limit:ip:{}:{}:{}", ip, endpoint_path, window_start);
        let (count, key_ttl) = match eval_rate_limit_script(&mut conn, &key, ttl).await {
            Ok(v) => v,
            Err(e) => {
                warn!("Redis rate limit error (ip special): {}", e);
                return ApiError::Redis(e).into_response();
            }
        };

        if count > 3 {
            warn!("Limite de taux dépassée pour {} depuis IP: {}", endpoint_path, ip);
            return rate_limit_response(3, key_ttl).into_response();
        }
    }

    let ip_key = format!("rate_limit:ip:{}:{}:{}", ip, endpoint_path, window_start);
    let login_key = format!("rate_limit:login:{}:{}", ip, window_start);

    let user_key = if let Some(ref claims) = claims_opt {
        if let Some(api_key_id) = claims.api_key_id {
            Some(format!(
                "rate_limit:apikey:{}:{}:{}",
                api_key_id, endpoint_path, window_start
            ))
        } else {
            Some(format!(
                "rate_limit:user:{}:{}:{}",
                claims.user_id.clone(), endpoint_path, window_start
            ))
        }
    } else {
        None
    };

    let mut conn = state.redis_conn.clone();

    if is_login {
        let (count, key_ttl) = match eval_rate_limit_script(&mut conn, &login_key, ttl).await {
            Ok(v) => v,
            Err(e) => {
                warn!("Redis rate limit error (login): {}", e);
                return ApiError::Redis(e).into_response();
            }
        };

        if count > config.login_attempts as u64 {
            warn!("Limite de taux dépassée pour login depuis IP: {}", ip);
            return rate_limit_response(config.login_attempts, key_ttl).into_response();
        }

        return next.run(req).await;
    }

    // IP limit
    let (ip_count, ip_ttl) = match eval_rate_limit_script(&mut conn, &ip_key, ttl).await {
        Ok(v) => v,
        Err(e) => {
            warn!("Redis rate limit error (ip): {}", e);
            return ApiError::Redis(e).into_response();
        }
    };

    if ip_count > config.per_ip as u64 {
        warn!("Limite de taux dépassée pour IP: {}", ip);
        return rate_limit_response(config.per_ip, ip_ttl).into_response();
    }

    // Optional user/api-key limit
    if let Some(ref key) = user_key {
        let (user_count, user_ttl) = match eval_rate_limit_script(&mut conn, key, ttl).await {
            Ok(v) => v,
            Err(e) => {
                warn!("Redis rate limit error (user): {}", e);
                return ApiError::Redis(e).into_response();
            }
        };

        let applied_limit = if let Some(claims) = &claims_opt {
            if let Some(rpm) = claims.rate_limit_rpm {
                rpm as u32
            } else {
                ENDPOINT_LIMITS.get_limit(&endpoint_path, claims.credits_total)
            }
        } else {
            config.per_user
        };

        if user_count > applied_limit as u64 {
            warn!("Limite de taux dépassée pour user/apikey");
            return rate_limit_response(applied_limit, user_ttl).into_response();
        }

        let remaining = applied_limit.saturating_sub(user_count as u32);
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

    // Unauthenticated response headers
    let remaining = config.per_ip.saturating_sub(ip_count as u32);
    let reset = window_start + 60;

    let mut response = next.run(req).await;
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
    response
}
