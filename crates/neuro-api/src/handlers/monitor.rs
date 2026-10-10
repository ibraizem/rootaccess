//! Handler /v1/monitor — trigger-based monitoring (full pipeline).
//!
//! Planifie l'exécution récurrente d'un endpoint RootAccess (search / scrape /
//! map / crawl / answer) et fire un webhook quand un changement est détecté
//! entre deux runs consécutifs.
//!
//! ## Architecture bout-en-bout
//! - **Endpoints CRUD** (this file, sections "Handlers") : POST/GET/PATCH/DELETE
//!   sur `/v1/monitor`.
//! - **Storage** : table `monitor_jobs` (migrations/20260517_create_monitor_jobs.sql).
//! - **Scheduler worker** (section `scheduler` ci-dessous, spawné dans `main.rs`) :
//!   - Boucle toutes les `MONITOR_TICK_SECS` secondes (défaut 60).
//!   - `SELECT` les jobs `status='active'` dont `last_check_at + frequency` ≤ NOW().
//!   - Sémaphore global `MONITOR_MAX_CONCURRENT` (défaut 10) pour borner la charge.
//!   - Exec l'endpoint cible via les modules `executor` correspondants.
//!   - Diff structurel par `kind` (URL set diff pour search/map/crawl,
//!     hash content pour scrape, sources diff pour answer).
//!   - Fire le webhook avec signature HMAC-SHA256 + headers RootAccess.
//!   - Retry exponentiel 5× (1, 2, 4, 8, 16 min) sur 5xx/timeout.
//!   - Update atomique `last_check_at`, `last_state`, `last_fired_at`, `fire_count`.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::types::Uuid;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Semaphore;
use tracing::{info, warn};
use utoipa::ToSchema;
use validator::Validate;

use crate::{
    error::{ApiError, ApiResult},
    middleware::auth::Claims,
    models::AppState,
};

type HmacSha256 = Hmac<Sha256>;

// ── Request / Response DTOs ────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateMonitorRequest {
    /// `search` | `scrape` | `map` | `crawl` | `answer` — endpoint to poll.
    #[validate(length(min = 1, max = 16))]
    pub kind: String,

    /// Query (for search/answer) or URL (for scrape/map/crawl).
    #[validate(length(min = 1, max = 2000))]
    pub query: String,

    /// Endpoint-specific params (search_type, recency, keywords, etc.).
    #[serde(default)]
    #[schema(value_type = Object)]
    pub params: Option<Value>,

    /// Poll cadence in minutes. Range: 5..=1440 (every 5 minutes to once per day).
    #[validate(range(min = 5, max = 1440))]
    pub frequency_minutes: i32,

    /// HTTPS webhook URL to call when the condition matches.
    #[validate(url)]
    pub webhook_url: String,

    /// Optional HMAC secret used to sign the webhook payload (X-RootAccess-Signature header).
    #[serde(default)]
    pub webhook_secret: Option<String>,

    /// Optional detection condition expression. Leave null/empty to fire on any
    /// change between consecutive runs.
    #[serde(default)]
    pub condition: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MonitorJob {
    pub id: Uuid,
    pub kind: String,
    pub query: String,
    #[schema(value_type = Object)]
    pub params: Value,
    pub frequency_minutes: i32,
    pub webhook_url: String,
    pub condition: Option<String>,
    pub status: String,
    pub last_check_at: Option<chrono::DateTime<chrono::Utc>>,
    pub last_fired_at: Option<chrono::DateTime<chrono::Utc>>,
    pub last_error: Option<String>,
    pub fire_count: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateMonitorStatusRequest {
    /// `active` | `paused`.
    pub status: String,
}

// ── Handlers ───────────────────────────────────────────────────────────────

/// POST /v1/monitor — create a recurring monitor job.
#[utoipa::path(
    post,
    path = "/v1/monitor",
    tag = "monitor",
    request_body = CreateMonitorRequest,
    responses(
        (status = 200, description = "Monitor job created", body = MonitorJob),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn create_monitor(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(payload): Json<CreateMonitorRequest>,
) -> ApiResult<Json<MonitorJob>> {
    payload
        .validate()
        .map_err(|e| ApiError::Validation(e.to_string()))?;

    let allowed_kinds = ["search", "scrape", "map", "crawl", "answer"];
    if !allowed_kinds.contains(&payload.kind.as_str()) {
        return Err(ApiError::Validation(format!(
            "kind must be one of: {}",
            allowed_kinds.join(", ")
        )));
    }
    if !payload.webhook_url.starts_with("https://") {
        return Err(ApiError::Validation(
            "webhook_url must use https://".into(),
        ));
    }
    // SSRF — refuse les URLs vers réseaux internes (AWS IMDS 169.254.169.254,
    // localhost, RFC1918, DNS rebinding). Le scheduler monitor fire des webhooks
    // depuis le réseau interne et pourrait exfiltrer des secrets ou attaquer
    // les services internes.
    crate::security::validate_url_not_internal(&payload.webhook_url)
        .await
        .map_err(ApiError::Validation)?;

    let id = Uuid::new_v4();
    let params = payload.params.unwrap_or(Value::Object(serde_json::Map::new()));

    let row: MonitorJob = sqlx::query_as::<_, (
        Uuid,
        String,
        String,
        Value,
        i32,
        String,
        Option<String>,
        String,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<String>,
        i32,
        chrono::DateTime<chrono::Utc>,
        chrono::DateTime<chrono::Utc>,
    )>(
        r#"
        INSERT INTO monitor_jobs
            (id, organization_id, user_id, kind, query, params,
             frequency_minutes, webhook_url, webhook_secret, condition, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active')
        RETURNING id, kind, query, params, frequency_minutes, webhook_url,
                  condition, status, last_check_at, last_fired_at,
                  last_error, fire_count, created_at, updated_at
        "#,
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(&payload.kind)
    .bind(&payload.query)
    .bind(&params)
    .bind(payload.frequency_minutes)
    .bind(&payload.webhook_url)
    .bind(payload.webhook_secret.as_deref())
    .bind(payload.condition.as_deref())
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)
    .map(|t| MonitorJob {
        id: t.0,
        kind: t.1,
        query: t.2,
        params: t.3,
        frequency_minutes: t.4,
        webhook_url: t.5,
        condition: t.6,
        status: t.7,
        last_check_at: t.8,
        last_fired_at: t.9,
        last_error: t.10,
        fire_count: t.11,
        created_at: t.12,
        updated_at: t.13,
    })?;

    info!(
        "monitor job created: id={} kind={} freq={}min user={}",
        row.id, row.kind, row.frequency_minutes, claims.user_id
    );

    Ok(Json(row))
}

/// GET /v1/monitor — list the caller's monitor jobs (most recent first).
#[utoipa::path(
    get,
    path = "/v1/monitor",
    tag = "monitor",
    responses(
        (status = 200, description = "Monitor jobs for the authenticated organization", body = [MonitorJob]),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn list_monitors(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<MonitorJob>>> {
    let rows = sqlx::query_as::<_, (
        Uuid,
        String,
        String,
        Value,
        i32,
        String,
        Option<String>,
        String,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<String>,
        i32,
        chrono::DateTime<chrono::Utc>,
        chrono::DateTime<chrono::Utc>,
    )>(
        r#"
        SELECT id, kind, query, params, frequency_minutes, webhook_url,
               condition, status, last_check_at, last_fired_at,
               last_error, fire_count, created_at, updated_at
        FROM monitor_jobs
        WHERE organization_id = $1
        ORDER BY created_at DESC
        LIMIT 200
        "#,
    )
    .bind(claims.organization_id.clone())
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let jobs: Vec<MonitorJob> = rows
        .into_iter()
        .map(|t| MonitorJob {
            id: t.0,
            kind: t.1,
            query: t.2,
            params: t.3,
            frequency_minutes: t.4,
            webhook_url: t.5,
            condition: t.6,
            status: t.7,
            last_check_at: t.8,
            last_fired_at: t.9,
            last_error: t.10,
            fire_count: t.11,
            created_at: t.12,
            updated_at: t.13,
        })
        .collect();

    Ok(Json(jobs))
}

/// PATCH /v1/monitor/:id — pause or resume a monitor job.
#[utoipa::path(
    patch,
    path = "/v1/monitor/{id}",
    tag = "monitor",
    params(("id" = String, Path, description = "Monitor job UUID")),
    request_body = UpdateMonitorStatusRequest,
    responses(
        (status = 200, description = "Updated monitor job", body = MonitorJob),
        (status = 400, description = "Invalid status"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Job not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn update_monitor_status(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateMonitorStatusRequest>,
) -> ApiResult<Json<MonitorJob>> {
    let new_status = payload.status.as_str();
    if !matches!(new_status, "active" | "paused") {
        return Err(ApiError::Validation(
            "status must be 'active' or 'paused'".into(),
        ));
    }

    let row = sqlx::query_as::<_, (
        Uuid,
        String,
        String,
        Value,
        i32,
        String,
        Option<String>,
        String,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<chrono::DateTime<chrono::Utc>>,
        Option<String>,
        i32,
        chrono::DateTime<chrono::Utc>,
        chrono::DateTime<chrono::Utc>,
    )>(
        r#"
        UPDATE monitor_jobs
        SET status = $1, updated_at = NOW()
        WHERE id = $2 AND organization_id = $3
        RETURNING id, kind, query, params, frequency_minutes, webhook_url,
                  condition, status, last_check_at, last_fired_at,
                  last_error, fire_count, created_at, updated_at
        "#,
    )
    .bind(new_status)
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound(format!("monitor job {} not found", id)))?;

    Ok(Json(MonitorJob {
        id: row.0,
        kind: row.1,
        query: row.2,
        params: row.3,
        frequency_minutes: row.4,
        webhook_url: row.5,
        condition: row.6,
        status: row.7,
        last_check_at: row.8,
        last_fired_at: row.9,
        last_error: row.10,
        fire_count: row.11,
        created_at: row.12,
        updated_at: row.13,
    }))
}

/// DELETE /v1/monitor/:id — permanently remove a monitor job.
#[utoipa::path(
    delete,
    path = "/v1/monitor/{id}",
    tag = "monitor",
    params(("id" = String, Path, description = "Monitor job UUID")),
    responses(
        (status = 204, description = "Job deleted"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Job not found"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn delete_monitor(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id): Path<Uuid>,
) -> ApiResult<StatusCode> {
    let res = sqlx::query(
        "DELETE FROM monitor_jobs WHERE id = $1 AND organization_id = $2",
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    if res.rows_affected() == 0 {
        return Err(ApiError::NotFound(format!("monitor job {} not found", id)));
    }

    Ok(StatusCode::NO_CONTENT)
}

// ═══════════════════════════════════════════════════════════════════════════
// Scheduler worker
// ═══════════════════════════════════════════════════════════════════════════

/// Snapshot d'un job à exécuter, copié hors connexion DB pour pouvoir l'envoyer
/// à une tâche tokio détachée.
#[derive(Debug, Clone)]
struct DueJob {
    id: Uuid,
    organization_id: String,
    kind: String,
    query: String,
    params: Value,
    webhook_url: String,
    webhook_secret: Option<String>,
    last_state: Option<Value>,
    fire_count: i32,
}

/// Spawn le scheduler en background. À appeler UNE seule fois au démarrage,
/// depuis `main.rs`, après initialisation de `AppState`.
///
/// Configuration via env :
///   - `MONITOR_TICK_SECS`        : période de scan (défaut 60).
///   - `MONITOR_MAX_CONCURRENT`   : sémaphore global (défaut 10).
///   - `MONITOR_WEBHOOK_TIMEOUT`  : timeout par tentative webhook (défaut 10s).
///   - `MONITOR_DISABLED=1`       : skip le spawn (utile en test / CI).
pub fn spawn_scheduler(state: Arc<AppState>) {
    if std::env::var("MONITOR_DISABLED")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false)
    {
        info!("monitor scheduler: disabled via MONITOR_DISABLED");
        return;
    }

    let tick_secs: u64 = std::env::var("MONITOR_TICK_SECS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(60);
    let max_concurrent: usize = std::env::var("MONITOR_MAX_CONCURRENT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(10);

    let semaphore = Arc::new(Semaphore::new(max_concurrent.max(1)));
    info!(
        "monitor scheduler: started (tick={}s, max_concurrent={})",
        tick_secs, max_concurrent
    );

    tokio::spawn(async move {
        // Petit délai pour laisser DB / autres workers s'initialiser.
        tokio::time::sleep(Duration::from_secs(5)).await;
        loop {
            match fetch_due_jobs(&state).await {
                Ok(jobs) if !jobs.is_empty() => {
                    info!("monitor tick: {} due job(s)", jobs.len());
                    for job in jobs {
                        let Ok(permit) = semaphore.clone().acquire_owned().await else {
                            break;
                        };
                        let state_cl = state.clone();
                        tokio::spawn(async move {
                            let _permit = permit; // released on drop
                            if let Err(e) = run_one_job(state_cl, job).await {
                                warn!("monitor run_one_job error: {}", e);
                            }
                        });
                    }
                }
                Ok(_) => { /* no jobs due */ }
                Err(e) => warn!("monitor scheduler: fetch_due_jobs error: {}", e),
            }
            tokio::time::sleep(Duration::from_secs(tick_secs)).await;
        }
    });
}

/// Récupère jusqu'à 100 jobs prêts à tourner, ordonnés par `last_check_at`
/// le plus ancien d'abord (NULL = prioritaire, jamais run).
async fn fetch_due_jobs(state: &Arc<AppState>) -> sqlx::Result<Vec<DueJob>> {
    let rows: Vec<(
        Uuid,
        String,
        String,
        String,
        Value,
        String,
        Option<String>,
        Option<Value>,
        i32,
    )> = sqlx::query_as(
        r#"
        SELECT id, organization_id, kind, query, params, webhook_url,
               webhook_secret, last_state, fire_count
        FROM monitor_jobs
        WHERE status = 'active'
          AND (
              last_check_at IS NULL
              OR last_check_at + (frequency_minutes::text || ' minutes')::interval <= NOW()
          )
        ORDER BY last_check_at NULLS FIRST
        LIMIT 100
        "#,
    )
    .fetch_all(&state.db_pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|t| DueJob {
            id: t.0,
            organization_id: t.1,
            kind: t.2,
            query: t.3,
            params: t.4,
            webhook_url: t.5,
            webhook_secret: t.6,
            last_state: t.7,
            fire_count: t.8,
        })
        .collect())
}

/// Exécute un job complet : run endpoint cible → diff → fire webhook → update DB.
async fn run_one_job(state: Arc<AppState>, job: DueJob) -> anyhow::Result<()> {
    // Reserve immédiatement pour éviter une double exec si une autre instance
    // démarre. On set last_check_at=NOW() AVANT d'exécuter.
    sqlx::query("UPDATE monitor_jobs SET last_check_at = NOW(), updated_at = NOW() WHERE id = $1")
        .bind(job.id)
        .execute(&state.db_pool)
        .await?;

    let tick_start = std::time::Instant::now();

    // Exécution de l'endpoint.
    let exec_result = match execute_for_kind(&state, &job).await {
        Ok(v) => v,
        Err(e) => {
            // Mark errored mais NE PAS passer status='errored' : on retentera
            // au prochain tick. On stocke juste last_error pour visibility.
            sqlx::query(
                "UPDATE monitor_jobs SET last_error = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(format!("{}", e))
            .bind(job.id)
            .execute(&state.db_pool)
            .await?;
            warn!("monitor job {} exec failed: {}", job.id, e);
            return Ok(());
        }
    };

    // ─── Billing per tick (anti free-ride) ──────────────────────────────
    // Aligné `crate::pricing::MONITOR_PER_TICK_EUR` (= SCRAPE_EUR par défaut).
    // On débite l'org direct (pas d'API key associée, pas de Claims contexte
    // côté scheduler background) + INSERT api_logs pour traçabilité dashboard.
    let tick_cost = crate::pricing::MONITOR_PER_TICK_EUR;
    let latency_ms = tick_start.elapsed().as_millis() as i32;
    let _ = sqlx::query(
        "UPDATE organizations SET credits_remaining = GREATEST(credits_remaining - $1, 0) WHERE id = $2",
    )
    .bind(tick_cost)
    .bind(job.organization_id.clone())
    .execute(&state.db_pool)
    .await;
    let _ = sqlx::query(
        "INSERT INTO api_logs (organization_id, api_key_id, endpoint, input_tokens, output_tokens, latency_ms, cost, status_code, created_at)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, 200, NOW())",
    )
    .bind(job.organization_id.clone())
    .bind(format!("/v1/monitor:tick/{}", job.kind))
    .bind(0_i32)
    .bind(0_i32)
    .bind(latency_ms)
    .bind(tick_cost)
    .execute(&state.db_pool)
    .await;

    // Hash canonique de l'état actuel (clé de la détection de changement).
    let current_hash = canonical_hash(&exec_result);
    let previous_hash = job
        .last_state
        .as_ref()
        .and_then(|s| s.get("hash").and_then(|h| h.as_str()))
        .unwrap_or("");

    let first_run = job.last_state.is_none();
    let unchanged = !first_run && previous_hash == current_hash;

    // Snapshot persistant : {hash, kind, signals (set d'URLs/hashes pour diff future), result (résumé)}.
    let signals = extract_signals(&exec_result, &job.kind);
    let new_state = json!({
        "hash": current_hash,
        "kind": job.kind,
        "signals": signals,
        "run_at": Utc::now().to_rfc3339(),
    });

    if unchanged {
        sqlx::query(
            "UPDATE monitor_jobs SET last_state = $1, last_error = NULL, updated_at = NOW() WHERE id = $2",
        )
        .bind(&new_state)
        .bind(job.id)
        .execute(&state.db_pool)
        .await?;
        return Ok(());
    }

    // Compute diff structurel.
    let previous_signals = job
        .last_state
        .as_ref()
        .and_then(|s| s.get("signals").cloned())
        .unwrap_or(json!({}));
    let diff = compute_diff(&previous_signals, &signals, &job.kind, first_run);

    // Fire webhook avec retries (5×, 1/2/4/8/16 min backoff).
    let fired = deliver_webhook(
        &job.id,
        &job.kind,
        &job.webhook_url,
        job.webhook_secret.as_deref(),
        &diff,
        &exec_result,
    )
    .await;

    if fired {
        sqlx::query(
            r#"
            UPDATE monitor_jobs
            SET last_state = $1,
                last_fired_at = NOW(),
                fire_count = fire_count + 1,
                last_error = NULL,
                updated_at = NOW()
            WHERE id = $2
            "#,
        )
        .bind(&new_state)
        .bind(job.id)
        .execute(&state.db_pool)
        .await?;
        info!(
            "monitor job {} fired webhook (fire_count={})",
            job.id,
            job.fire_count + 1
        );
    } else {
        sqlx::query(
            "UPDATE monitor_jobs SET last_state = $1, last_error = $2, updated_at = NOW() WHERE id = $3",
        )
        .bind(&new_state)
        .bind("webhook delivery exhausted retries".to_string())
        .bind(job.id)
        .execute(&state.db_pool)
        .await?;
        warn!("monitor job {} webhook delivery failed", job.id);
    }

    Ok(())
}

/// Dispatch sur l'endpoint cible — **appel in-process direct** au handler.
///
/// Retourne le résultat brut sérialisé (`serde_json::Value`) pour pouvoir le
/// hasher / differ entre ticks.
///
/// ## Pourquoi in-process (vs HTTP loopback)
///
/// L'implémentation précédente mintait un JWT signé avec `JWT_SECRET` portant
/// `credits_total: 1_000_000.0` et le passait en `Authorization: Bearer` à
/// `http://127.0.0.1:PORT/v1/<kind>`. Toute fuite de ce token (logs serveur,
/// intercept réseau interne, reverse proxy mal configuré) aurait permis à
/// l'attaquant de bypass entièrement le billing du service.
///
/// En appelant le handler directement avec un `Claims` synthétique non
/// signé, on supprime totalement cette surface d'attaque : aucun token
/// produit, donc rien à faire fuiter. Le débit reste effectif via
/// `ApiLogger::log_usage` que les handlers appellent eux-mêmes (UPDATE
/// atomique `WHERE credits_remaining >= cost`). Le `credits_total` du
/// `Claims` synthétique est ignoré par ce chemin.
async fn execute_for_kind(state: &Arc<AppState>, job: &DueJob) -> anyhow::Result<Value> {
    use anyhow::Context as _;
    use axum::extract::State;

    let claims = Claims {
        user_id: job.organization_id.clone(), // proxy — pas de user dans le scheduler
        organization_id: job.organization_id.clone(),
        role: "user".to_string(),
        credits_total: 0.0, // non utilisé : débit côté handler via WHERE clause SQL
        iss: Some("rootaccess-monitor".to_string()),
        aud: Some("neuro-internal".to_string()),
        jti: None,
        iat: None,
        exp: 0,
        api_key_id: None,
        rate_limit_rpm: None,
        allowed_endpoints: None,
        ip_whitelist: None,
    };

    // Merge job.params (objet JSON) + champ principal extrait de job.query
    // (autoritatif si conflit, le query a été validé à la création du monitor).
    let mut body_map = match &job.params {
        Value::Object(map) => map.clone(),
        _ => serde_json::Map::new(),
    };
    let state_arg = State(state.clone());

    match job.kind.as_str() {
        "search" => {
            body_map.insert("query".into(), Value::String(job.query.clone()));
            let req: crate::models::SearchRequest =
                serde_json::from_value(Value::Object(body_map))
                    .context("invalid search params")?;
            let resp = crate::handlers::search::search_handler(state_arg, claims, Json(req))
                .await
                .map_err(|e| anyhow::anyhow!("search: {:?}", e))?;
            Ok(serde_json::to_value(&resp.0)?)
        }
        "scrape" => {
            body_map.insert("url".into(), Value::String(job.query.clone()));
            let req: crate::models::ScrapeRequest =
                serde_json::from_value(Value::Object(body_map))
                    .context("invalid scrape params")?;
            let resp = crate::handlers::scrape::scrape_handler(state_arg, claims, Json(req))
                .await
                .map_err(|e| anyhow::anyhow!("scrape: {:?}", e))?;
            Ok(serde_json::to_value(&resp.0)?)
        }
        "map" => {
            body_map.insert("domain_url".into(), Value::String(job.query.clone()));
            let req: crate::models::MapRequest =
                serde_json::from_value(Value::Object(body_map))
                    .context("invalid map params")?;
            let resp = crate::handlers::map::map_handler(state_arg, claims, Json(req))
                .await
                .map_err(|e| anyhow::anyhow!("map: {:?}", e))?;
            Ok(serde_json::to_value(&resp.0)?)
        }
        "crawl" => {
            body_map.insert("url".into(), Value::String(job.query.clone()));
            let req: crate::models::CrawlRequest =
                serde_json::from_value(Value::Object(body_map))
                    .context("invalid crawl params")?;
            let resp = crate::handlers::crawl::crawl_handler(state_arg, claims, Json(req))
                .await
                .map_err(|e| anyhow::anyhow!("crawl: {:?}", e))?;
            Ok(serde_json::to_value(&resp.0)?)
        }
        "answer" => {
            body_map.insert("query".into(), Value::String(job.query.clone()));
            // Force JSON sync : le diff inter-tick se fait sur la réponse
            // complète, le stream n'a pas de sens pour un job background.
            body_map.insert("stream".into(), Value::Bool(false));
            let req: crate::models::AnswerRequest =
                serde_json::from_value(Value::Object(body_map))
                    .context("invalid answer params")?;
            let resp = crate::handlers::answer::answer_handler(state_arg, claims, Json(req))
                .await
                .map_err(|e| anyhow::anyhow!("answer: {:?}", e))?;
            let (parts, body) = resp.into_parts();
            if !parts.status.is_success() {
                anyhow::bail!("answer returned HTTP {}", parts.status);
            }
            let bytes = axum::body::to_bytes(body, 16 * 1024 * 1024).await?;
            Ok(serde_json::from_slice(&bytes)?)
        }
        other => anyhow::bail!("unknown monitor kind '{}'", other),
    }
}

/// Hash canonique d'un Value JSON (clés triées récursivement).
fn canonical_hash(v: &Value) -> String {
    let canonical = canonicalize(v);
    let bytes = canonical.as_bytes();
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    format!("{:x}", hasher.finalize())
}

/// Sérialisation déterministe : tous les objets ont leurs clés triées.
fn canonicalize(v: &Value) -> String {
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::String(s) => serde_json::to_string(s).unwrap_or_default(),
        Value::Array(arr) => {
            let parts: Vec<String> = arr.iter().map(canonicalize).collect();
            format!("[{}]", parts.join(","))
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            let parts: Vec<String> = keys
                .iter()
                .map(|k| {
                    let v = canonicalize(&map[*k]);
                    let k_str = serde_json::to_string(*k).unwrap_or_default();
                    format!("{}:{}", k_str, v)
                })
                .collect();
            format!("{{{}}}", parts.join(","))
        }
    }
}

/// Extrait les signaux clés du résultat pour le diff structurel.
///
/// Convention : un set de chaînes par type d'élément suivi (URLs, hashes de
/// contenu, etc.). Permet de comparer "ce qui était là avant" vs "ce qui est
/// là maintenant" sans stocker le payload complet.
fn extract_signals(result: &Value, kind: &str) -> Value {
    match kind {
        "search" | "answer" => {
            // sources[].link
            let urls: Vec<String> = result
                .get("sources")
                .or_else(|| result.get("results"))
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| {
                            x.get("link")
                                .or_else(|| x.get("url"))
                                .and_then(|u| u.as_str())
                                .map(|s| s.to_string())
                        })
                        .collect()
                })
                .unwrap_or_default();
            json!({ "urls": urls })
        }
        "map" => {
            let urls: Vec<String> = result
                .get("urls")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            json!({ "urls": urls })
        }
        "crawl" => {
            // Map url → hash(content) : détecte pages ajoutées/retirées ET contenu changé.
            let mut map = serde_json::Map::new();
            if let Some(arr) = result.get("pages").and_then(|v| v.as_array()) {
                for p in arr {
                    if let (Some(u), Some(c)) = (
                        p.get("url").and_then(|x| x.as_str()),
                        p.get("content").and_then(|x| x.as_str()),
                    ) {
                        let mut hasher = Sha256::new();
                        hasher.update(c.as_bytes());
                        map.insert(
                            u.to_string(),
                            Value::String(format!("{:x}", hasher.finalize())),
                        );
                    }
                }
            }
            json!({ "page_hashes": Value::Object(map) })
        }
        "scrape" => {
            let content = result
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let mut hasher = Sha256::new();
            hasher.update(content.as_bytes());
            json!({ "content_hash": format!("{:x}", hasher.finalize()) })
        }
        _ => Value::Null,
    }
}

/// Compute diff structurel entre deux snapshots de signaux.
fn compute_diff(previous: &Value, current: &Value, kind: &str, first_run: bool) -> Value {
    if first_run {
        return json!({
            "first_run": true,
            "current": current,
        });
    }
    match kind {
        "search" | "answer" | "map" => {
            let prev_urls: HashSet<String> = previous
                .get("urls")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            let curr_urls: HashSet<String> = current
                .get("urls")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            let added: Vec<&String> = curr_urls.difference(&prev_urls).collect();
            let removed: Vec<&String> = prev_urls.difference(&curr_urls).collect();
            json!({
                "added": added,
                "removed": removed,
                "added_count": added.len(),
                "removed_count": removed.len(),
            })
        }
        "crawl" => {
            let empty = serde_json::Map::new();
            let prev = previous
                .get("page_hashes")
                .and_then(|v| v.as_object())
                .unwrap_or(&empty);
            let curr = current
                .get("page_hashes")
                .and_then(|v| v.as_object())
                .unwrap_or(&empty);
            let prev_keys: HashSet<&String> = prev.keys().collect();
            let curr_keys: HashSet<&String> = curr.keys().collect();
            let added: Vec<&&String> = curr_keys.difference(&prev_keys).collect();
            let removed: Vec<&&String> = prev_keys.difference(&curr_keys).collect();
            let common: HashSet<&&String> = curr_keys.intersection(&prev_keys).collect();
            let modified: Vec<&&String> = common
                .iter()
                .filter(|k| prev.get(***k) != curr.get(***k))
                .copied()
                .collect();
            json!({
                "added_pages":    added,
                "removed_pages":  removed,
                "modified_pages": modified,
                "added_count":    added.len(),
                "removed_count":  removed.len(),
                "modified_count": modified.len(),
            })
        }
        "scrape" => {
            let prev = previous
                .get("content_hash")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let curr = current
                .get("content_hash")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            json!({
                "content_changed": prev != curr,
                "previous_hash": prev,
                "current_hash": curr,
            })
        }
        _ => Value::Null,
    }
}

/// Livre le webhook avec retries exponentiels.
///
/// Stratégie :
/// - 5 tentatives max.
/// - Backoff : 60s, 120s, 240s, 480s, 960s (~31 min cumulés au pire).
/// - 2xx → succès, return true immédiatement.
/// - 4xx (client error) → no retry, return false (mauvaise URL, payload trop gros…).
/// - 5xx / timeout / network → retry.
async fn deliver_webhook(
    monitor_id: &Uuid,
    kind: &str,
    webhook_url: &str,
    secret: Option<&str>,
    diff: &Value,
    current_state: &Value,
) -> bool {
    let timeout_secs: u64 = std::env::var("MONITOR_WEBHOOK_TIMEOUT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(10);

    let payload = json!({
        "monitor_id": monitor_id.to_string(),
        "kind":       kind,
        "fired_at":   Utc::now().to_rfc3339(),
        "diff":       diff,
        "current_state": current_state,
    });
    let body = serde_json::to_string(&payload).unwrap_or_default();
    let delivery_id = Uuid::new_v4().to_string();

    let signature = secret.map(|s| {
        let mut mac = HmacSha256::new_from_slice(s.as_bytes())
            .expect("HMAC accepts any key length");
        mac.update(body.as_bytes());
        format!("hmac-sha256={:x}", mac.finalize().into_bytes())
    });

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .expect("reqwest client build");

    let backoffs: [u64; 5] = [60, 120, 240, 480, 960];
    for (attempt, delay) in backoffs.iter().enumerate() {
        let mut req = client
            .post(webhook_url)
            .header("Content-Type", "application/json")
            .header("User-Agent", "RootAccess-Monitor/1.0")
            .header("X-RootAccess-Monitor-Id", monitor_id.to_string())
            .header("X-RootAccess-Delivery", &delivery_id)
            .header("X-RootAccess-Attempt", attempt.to_string());
        if let Some(sig) = &signature {
            req = req.header("X-RootAccess-Signature", sig);
        }
        match req.body(body.clone()).send().await {
            Ok(resp) => {
                let status = resp.status();
                if status.is_success() {
                    return true;
                }
                if status.is_client_error() && status.as_u16() != 429 {
                    warn!(
                        "monitor webhook {} → {} (client error, no retry)",
                        webhook_url, status
                    );
                    return false;
                }
                warn!(
                    "monitor webhook {} → {} (attempt {}/5)",
                    webhook_url, status, attempt + 1
                );
            }
            Err(e) => {
                warn!(
                    "monitor webhook {} → error {} (attempt {}/5)",
                    webhook_url, e, attempt + 1
                );
            }
        }
        if attempt + 1 < backoffs.len() {
            tokio::time::sleep(Duration::from_secs(*delay)).await;
        }
    }
    false
}

// ── Tests unitaires ────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn canonical_hash_stable_under_key_reorder() {
        let a = json!({"a": 1, "b": [1, 2, 3]});
        let b = json!({"b": [1, 2, 3], "a": 1});
        assert_eq!(canonical_hash(&a), canonical_hash(&b));
    }

    #[test]
    fn canonical_hash_detects_change() {
        let a = json!({"a": 1});
        let b = json!({"a": 2});
        assert_ne!(canonical_hash(&a), canonical_hash(&b));
    }

    #[test]
    fn extract_signals_search_pulls_links() {
        let r = json!({
            "sources": [
                { "title": "x", "link": "https://a.com/1" },
                { "title": "y", "link": "https://b.com/2" }
            ]
        });
        let signals = extract_signals(&r, "search");
        let urls = signals.get("urls").unwrap().as_array().unwrap();
        assert_eq!(urls.len(), 2);
    }

    #[test]
    fn extract_signals_map_pulls_urls() {
        let r = json!({ "urls": ["https://a", "https://b"], "total": 2 });
        let signals = extract_signals(&r, "map");
        assert_eq!(signals.get("urls").unwrap().as_array().unwrap().len(), 2);
    }

    #[test]
    fn extract_signals_crawl_hashes_per_page() {
        let r = json!({
            "pages": [
                { "url": "https://a/1", "content": "hello" },
                { "url": "https://a/2", "content": "world" }
            ]
        });
        let signals = extract_signals(&r, "crawl");
        let hashes = signals.get("page_hashes").unwrap().as_object().unwrap();
        assert_eq!(hashes.len(), 2);
        assert!(hashes.contains_key("https://a/1"));
    }

    #[test]
    fn diff_first_run_returns_first_run_marker() {
        let curr = json!({ "urls": ["a", "b"] });
        let d = compute_diff(&Value::Null, &curr, "map", true);
        assert_eq!(d.get("first_run").and_then(|v| v.as_bool()), Some(true));
    }

    #[test]
    fn diff_map_added_removed() {
        let prev = json!({ "urls": ["a", "b", "c"] });
        let curr = json!({ "urls": ["b", "c", "d", "e"] });
        let d = compute_diff(&prev, &curr, "map", false);
        let added: Vec<String> = serde_json::from_value(d["added"].clone()).unwrap();
        let removed: Vec<String> = serde_json::from_value(d["removed"].clone()).unwrap();
        assert!(added.contains(&"d".to_string()));
        assert!(added.contains(&"e".to_string()));
        assert_eq!(removed, vec!["a".to_string()]);
    }

    #[test]
    fn diff_crawl_detects_modified_pages() {
        let prev = json!({ "page_hashes": { "https://a/1": "hash1", "https://a/2": "hash2" } });
        let curr = json!({ "page_hashes": { "https://a/1": "hash1", "https://a/2": "hash2-NEW" } });
        let d = compute_diff(&prev, &curr, "crawl", false);
        assert_eq!(d["modified_count"].as_i64(), Some(1));
        assert_eq!(d["added_count"].as_i64(), Some(0));
        assert_eq!(d["removed_count"].as_i64(), Some(0));
    }

    #[test]
    fn diff_scrape_content_change() {
        let prev = json!({ "content_hash": "abc" });
        let curr = json!({ "content_hash": "xyz" });
        let d = compute_diff(&prev, &curr, "scrape", false);
        assert_eq!(d["content_changed"].as_bool(), Some(true));
    }
}
