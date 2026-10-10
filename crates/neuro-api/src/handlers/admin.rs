//! Handler Admin `/admin/*`
//! Endpoints protégés par rôle `admin` uniquement.
//! Gestion des utilisateurs, organisations, activité API, rate-limits Redis, Stripe.

use axum::{
    extract::{Path, Query, State, Multipart},
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::instrument;
use sqlx::types::Uuid;
use chrono::{DateTime, Utc};

use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::Claims;
use crate::models::AppState;
// V2 — imports nc_runtime/nc_model retirés (FFI oul-c remplace l'inférence
// Rust pure). nc_convert reste utilisable mais son API a changé : les routes
// admin/lab/* sont stubbées en 501 pour cette session de migration.
use neuro_models::entities::ModelStatus;

// ============================================================================
// DTOs
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct PaginationQuery {
    #[serde(default = "default_page")]
    pub page: i64,
    #[serde(default = "default_per_page")]
    pub per_page: i64,
}
fn default_page() -> i64 { 1 }
fn default_per_page() -> i64 { 25 }

#[derive(Debug, Serialize)]
pub struct AdminUser {
    pub id: String,
    pub email: String,
    pub role: String,
    pub organization_id: String,
    pub organization_name: String,
    pub subscription_tier: String,
    pub credits_remaining: f64,
    pub credits_total: f64,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct AdminUsersResponse {
    pub users: Vec<AdminUser>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}

#[derive(Debug, Serialize)]
pub struct AdminOrg {
    pub id: String,
    pub name: String,
    pub slug: String,
    pub subscription_tier: String,
    pub credits_remaining: f64,
    pub credits_total: f64,
    pub user_count: i64,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct AdminOrgsResponse {
    pub orgs: Vec<AdminOrg>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}

#[derive(Debug, Serialize)]
pub struct ApiLogEntry {
    pub id: Uuid,
    pub user_id: Option<String>,
    pub org_id: Option<String>,
    pub endpoint: String,
    pub method: String,
    pub status_code: i32,
    pub latency_ms: i32,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct UsageResponse {
    pub logs: Vec<ApiLogEntry>,
    pub total: i64,
    pub requests_today: i64,
    pub avg_latency_ms: f64,
    pub error_rate: f64,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCreditsBody {
    pub credits_remaining: f64,
    pub credits_total: f64,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTierBody {
    pub tier: String, // 'free' | 'pro' | 'enterprise'
}

#[derive(Debug, Serialize)]
pub struct RateLimitEntry {
    pub key: String,
    pub requests_remaining: i64,
    pub reset_at_seconds: i64,
}

#[derive(Debug, Serialize)]
pub struct RateLimitsResponse {
    pub entries: Vec<RateLimitEntry>,
    pub total_keys: usize,
}

#[derive(Debug, Serialize)]
pub struct AdminStats {
    pub total_users: i64,
    pub total_orgs: i64,
    pub requests_today: i64,
    pub requests_this_month: i64,
    pub avg_latency_ms: f64,
    pub error_rate_pct: f64,
    pub free_tier_count: i64,
    pub pro_tier_count: i64,
    pub enterprise_tier_count: i64,
}

#[derive(Debug, Serialize)]
pub struct ModelListItem {
    pub id: Uuid,
    pub name: String,
    pub target: String,
    pub quantization: String,
    pub status: String,
    pub base_path: String,
    pub aic_path: String,
    pub created_at: String,
}

// ============================================================================
// Middleware helper — vérification rôle admin
// ============================================================================

fn require_admin(claims: &Claims) -> ApiResult<()> {
    if claims.role != "admin" && claims.role != "super_admin" {
        return Err(ApiError::Forbidden);
    }
    Ok(())
}

fn require_super_admin(claims: &Claims) -> ApiResult<()> {
    if claims.role != "super_admin" {
        return Err(ApiError::Forbidden);
    }
    Ok(())
}

// ============================================================================
// TmpDir guard — RAII cleanup pour `admin_import_model`
// ============================================================================

/// Garde RAII qui supprime un dossier à la sortie du scope. Garantit qu'un
/// `_import_<uuid>/` ne fuit jamais sur disque même si la conversion plante
/// ou si un `?` early-return court-circuite le cleanup explicite.
struct TmpDirGuard {
    path: PathBuf,
    armed: bool,
}

impl TmpDirGuard {
    fn new(path: &std::path::Path) -> Self {
        Self {
            path: path.to_path_buf(),
            armed: true,
        }
    }

    /// Désarme le guard — utile si on veut intentionnellement conserver le
    /// dossier (pas utilisé pour l'instant, le tmp_dir doit toujours être
    /// nettoyé, mais utile pour debug futur).
    #[allow(dead_code)]
    fn disarm(&mut self) {
        self.armed = false;
    }
}

impl Drop for TmpDirGuard {
    fn drop(&mut self) {
        if !self.armed {
            return;
        }
        // std::fs::* en Drop : OK car synchrone et best-effort. On ignore
        // l'erreur — si le dossier est déjà parti ou si une autre erreur FS
        // se produit, le log warn suffit.
        if let Err(e) = std::fs::remove_dir_all(&self.path) {
            if self.path.exists() {
                tracing::warn!("TmpDirGuard: cleanup {} a échoué: {}", self.path.display(), e);
            }
        }
    }
}

/// Sweep au démarrage : supprime tous les `models/_import_*` orphelins
/// laissés par des conversions interrompues (kill du process, panic, etc.).
/// Appelé une fois par `main.rs` au boot.
pub async fn sweep_import_tmpdirs() {
    let models_dir = PathBuf::from("models");
    let mut rd = match tokio::fs::read_dir(&models_dir).await {
        Ok(r) => r,
        Err(_) => return, // pas de dossier models → rien à faire
    };
    let mut swept = 0usize;
    while let Ok(Some(entry)) = rd.next_entry().await {
        let path = entry.path();
        let is_tmp = path
            .file_name()
            .and_then(|s| s.to_str())
            .map(|n| n.starts_with("_import_"))
            .unwrap_or(false);
        let is_dir = entry.file_type().await.map(|t| t.is_dir()).unwrap_or(false);
        if is_tmp && is_dir {
            if let Err(e) = tokio::fs::remove_dir_all(&path).await {
                tracing::warn!("sweep_import_tmpdirs: {}: {}", path.display(), e);
            } else {
                swept += 1;
            }
        }
    }
    if swept > 0 {
        tracing::info!("🧹 {} dossier(s) _import_*/ orphelin(s) supprimé(s) au boot", swept);
    }
}

// ============================================================================
// Handlers
// ============================================================================

/// GET /admin/stats — Vue d'ensemble globale
#[instrument(skip(state))]
pub async fn admin_stats(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<AdminStats>> {
    require_admin(&claims)?;

    let total_users = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM users")
        .fetch_one(&state.db_pool).await.map_err(ApiError::Database)?;

    let total_orgs = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM organizations")
        .fetch_one(&state.db_pool).await.map_err(ApiError::Database)?;

    // Stats depuis api_logs (si la table existe)
    let (requests_today, requests_month, avg_latency, error_rate) =
        sqlx::query_as::<_, (i64, i64, f64, f64)>(r#"
            SELECT
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '1 day'),
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days'),
                COALESCE(AVG(latency_ms), 0),
                COALESCE(
                    COUNT(*) FILTER (WHERE status_code >= 500)::float / NULLIF(COUNT(*), 0) * 100,
                    0
                )
            FROM api_logs
        "#).fetch_one(&state.db_pool).await.unwrap_or((0, 0, 0.0, 0.0));

    let tier_counts = sqlx::query_as::<_, (String, i64)>(
        "SELECT subscription_tier, COUNT(*) FROM organizations GROUP BY subscription_tier"
    ).fetch_all(&state.db_pool).await.unwrap_or_default();

    let mut free = 0i64; let mut pro = 0i64; let mut ent = 0i64;
    for (tier, count) in &tier_counts {
        match tier.as_str() {
            "free" => free = *count,
            "pro" => pro = *count,
            "enterprise" => ent = *count,
            _ => {}
        }
    }

    Ok(Json(AdminStats {
        total_users,
        total_orgs,
        requests_today,
        requests_this_month: requests_month,
        avg_latency_ms: avg_latency,
        error_rate_pct: error_rate,
        free_tier_count: free,
        pro_tier_count: pro,
        enterprise_tier_count: ent,
    }))
}

/// GET /admin/users — Liste paginée
#[instrument(skip(state))]
pub async fn admin_list_users(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(pagination): Query<PaginationQuery>,
) -> ApiResult<Json<AdminUsersResponse>> {
    require_admin(&claims)?;

    let offset = (pagination.page - 1) * pagination.per_page;

    let total = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM users")
        .fetch_one(&state.db_pool).await.map_err(ApiError::Database)?;

    let rows = sqlx::query_as::<_, (String, String, String, String, String, String, f64, f64, chrono::DateTime<chrono::Utc>)>(r#"
        SELECT u.id, u.email, COALESCE(u.role, 'user'), u.organization_id,
               o.name, o.subscription_tier, o.credits_remaining, o.credits_total, u.created_at
        FROM users u
        JOIN organizations o ON u.organization_id = o.id
        ORDER BY u.created_at DESC
        LIMIT $1 OFFSET $2
    "#)
    .bind(pagination.per_page)
    .bind(offset)
    .fetch_all(&state.db_pool).await.map_err(ApiError::Database)?;

    let users = rows.into_iter().map(|(id, email, role, org_id, org_name, tier, cr, ct, created_at)| AdminUser {
        id, email, role, organization_id: org_id, organization_name: org_name,
        subscription_tier: tier, credits_remaining: cr, credits_total: ct,
        created_at: created_at.to_rfc3339(),
    }).collect();

    Ok(Json(AdminUsersResponse { users, total, page: pagination.page, per_page: pagination.per_page }))
}

/// PATCH /admin/users/:id/credits — Ajuster crédits
#[instrument(skip(state))]
pub async fn admin_update_credits(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(user_id): Path<Uuid>,
    Json(body): Json<UpdateCreditsBody>,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&claims)?;

    sqlx::query(r#"
        UPDATE organizations o
        SET credits_remaining = $1, credits_total = $2
        FROM users u
        WHERE u.organization_id = o.id AND u.id = $3
    "#)
    .bind(body.credits_remaining)
    .bind(body.credits_total)
    .bind(user_id)
    .execute(&state.db_pool).await.map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({"ok": true})))
}

/// PATCH /admin/users/:id/role — Changer le rôle (user/admin)
#[instrument(skip(state))]
pub async fn admin_update_role(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(user_id): Path<Uuid>,
    Json(body): Json<serde_json::Value>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?; // Seul le super_admin peut promouvoir/muter les rôles
    let role = body.get("role").and_then(|v| v.as_str()).unwrap_or("user");
    if !["user", "admin", "super_admin"].contains(&role) {
        return Err(ApiError::Validation("Rôle invalide: doit être 'user', 'admin' ou 'super_admin'".into()));
    }

    sqlx::query("UPDATE users SET role = $1 WHERE id = $2")
        .bind(role).bind(user_id)
        .execute(&state.db_pool).await.map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({"ok": true, "role": role})))
}

/// GET /admin/orgs — Liste des organisations
#[instrument(skip(state))]
pub async fn admin_list_orgs(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(pagination): Query<PaginationQuery>,
) -> ApiResult<Json<AdminOrgsResponse>> {
    require_admin(&claims)?;

    let offset = (pagination.page - 1) * pagination.per_page;
    let total = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM organizations")
        .fetch_one(&state.db_pool).await.map_err(ApiError::Database)?;

    let rows = sqlx::query_as::<_, (String, String, String, String, f64, f64, i64, chrono::DateTime<chrono::Utc>)>(r#"
        SELECT o.id, o.name, o.slug, o.subscription_tier,
               o.credits_remaining, o.credits_total,
               COUNT(u.id) as user_count,
               o.created_at
        FROM organizations o
        LEFT JOIN users u ON u.organization_id = o.id
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT $1 OFFSET $2
    "#)
    .bind(pagination.per_page)
    .bind(offset)
    .fetch_all(&state.db_pool).await.map_err(ApiError::Database)?;

    let orgs = rows.into_iter().map(|(id, name, slug, tier, cr, ct, uc, created_at)| AdminOrg {
        id, name, slug, subscription_tier: tier,
        credits_remaining: cr, credits_total: ct, user_count: uc,
        created_at: created_at.to_rfc3339(),
    }).collect();

    Ok(Json(AdminOrgsResponse { orgs, total, page: pagination.page, per_page: pagination.per_page }))
}

/// PATCH /admin/orgs/:id/tier — Changer le tier
#[instrument(skip(state))]
pub async fn admin_update_tier(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(org_id): Path<Uuid>,
    Json(body): Json<UpdateTierBody>,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&claims)?;

    if !["free", "pro", "enterprise"].contains(&body.tier.as_str()) {
        return Err(ApiError::Validation("Tier invalide: doit être free, pro ou enterprise".into()));
    }

    // Mise à jour du tier + ajustement des crédits selon le plan
    let new_credits = match body.tier.as_str() {
        "free" => 100.0,
        "pro" => 10_000.0,
        "enterprise" => 1_000_000.0,
        _ => unreachable!(),
    };

    sqlx::query("UPDATE organizations SET subscription_tier = $1, credits_total = $2 WHERE id = $3")
        .bind(&body.tier).bind(new_credits).bind(org_id.clone())
        .execute(&state.db_pool).await.map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({"ok": true, "tier": body.tier, "credits_total": new_credits})))
}

/// GET /admin/usage — Logs d'activité API
#[instrument(skip(state))]
pub async fn admin_usage(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(pagination): Query<PaginationQuery>,
) -> ApiResult<Json<UsageResponse>> {
    require_admin(&claims)?;

    let offset = (pagination.page - 1) * pagination.per_page;

    // Graceful degradation si la table api_logs n'existe pas encore
    let total = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM api_logs")
        .fetch_one(&state.db_pool).await.unwrap_or(0);

    let (requests_today, avg_lat, err_rate) = sqlx::query_as::<_, (i64, f64, f64)>(r#"
        SELECT
            COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '1 day'),
            COALESCE(AVG(latency_ms), 0),
            COALESCE(COUNT(*) FILTER (WHERE status_code >= 500)::float / NULLIF(COUNT(*), 0) * 100, 0)
        FROM api_logs
    "#).fetch_one(&state.db_pool).await.unwrap_or((0, 0.0, 0.0));

    let rows = sqlx::query_as::<_, (Uuid, Option<String>, Option<String>, String, String, i32, i32, chrono::DateTime<chrono::Utc>)>(r#"
        SELECT id, user_id, org_id, endpoint, method, status_code, latency_ms, created_at
        FROM api_logs
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2
    "#)
    .bind(pagination.per_page).bind(offset)
    .fetch_all(&state.db_pool).await.unwrap_or_default();

    let logs = rows.into_iter().map(|(id, uid, oid, ep, method, sc, lat, ca)| ApiLogEntry {
        id, user_id: uid, org_id: oid, endpoint: ep, method,
        status_code: sc, latency_ms: lat, created_at: ca.to_rfc3339(),
    }).collect();

    Ok(Json(UsageResponse { logs, total, requests_today, avg_latency_ms: avg_lat, error_rate: err_rate }))
}

/// GET /admin/rate-limits — État des rate-limits Redis
#[instrument(skip(state))]
pub async fn admin_rate_limits(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<RateLimitsResponse>> {
    require_admin(&claims)?;

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();

    // Scan des clés governor (tower_governor stocke sous "governor_*" par IP)
    let keys: Vec<String> = conn.keys("governor_*").await.unwrap_or_default();
    let total_keys = keys.len();

    let mut entries = Vec::new();
    for key in keys.iter().take(100) { // Max 100 entrées pour éviter surcharge
        let ttl: i64 = conn.ttl(key).await.unwrap_or(-1);
        let val: Option<i64> = conn.get(key).await.unwrap_or(None);
        entries.push(RateLimitEntry {
            key: key.clone(),
            requests_remaining: val.unwrap_or(0),
            reset_at_seconds: ttl,
        });
    }

    Ok(Json(RateLimitsResponse { entries, total_keys }))
}

// ============================================================================
// Paramètres Système Globaux & Diagnostics (Super Admin uniquement)
// ============================================================================

#[derive(Debug, Serialize)]
pub struct SystemDiagnostics {
    pub cpu_arch: String,
    pub simd_active: bool,
    pub avx512_support: bool,
    pub avx2_support: bool,
    pub total_memory_mb: u64,
    pub used_memory_mb: u64,
    pub gpu_detected: bool,
    pub uptime_seconds: u64,
    /// Path GGUF du modèle marqué comme default (legacy display). Préfère
    /// `/admin/engines` pour la liste exhaustive.
    pub active_main_model: Option<String>,
    pub conversion_status: std::collections::HashMap<String, f32>,

    // ── V2 : multi-engine + continuous batching ──────────────────────────
    /// Nombre de schedulers actuellement chargés.
    pub engines_loaded_count: usize,
    /// Nom du modèle par défaut (cible quand le client ne précise pas `model`).
    pub default_model_name: Option<String>,
    /// Somme des slots actifs sur tous les moteurs (live).
    pub total_active_seqs: usize,
    /// Somme des capacités CB (n_seq_max × nb moteurs).
    pub total_seq_capacity: usize,
}

/// GET /admin/system/diagnostics
#[instrument(skip(state))]
pub async fn admin_system_diagnostics(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<SystemDiagnostics>> {
    require_super_admin(&claims)?;

    #[cfg(any(target_arch = "x86", target_arch = "x86_64"))]
    let avx512 = std::arch::is_x86_feature_detected!("avx512f");
    #[cfg(not(any(target_arch = "x86", target_arch = "x86_64")))]
    let avx512 = false;

    #[cfg(any(target_arch = "x86", target_arch = "x86_64"))]
    let avx2 = std::arch::is_x86_feature_detected!("avx2");
    #[cfg(not(any(target_arch = "x86", target_arch = "x86_64")))]
    let avx2 = false;

    // Utilisation de sysinfo (SOTA pour lire mem/uptime sans overhead C FFI complexes)
    use sysinfo::System;
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_usage();
    
    let total_memory_mb = sys.total_memory() / 1024 / 1024;
    let used_memory_mb = sys.used_memory() / 1024 / 1024;
    let uptime_seconds = System::uptime();

    // Agrège les stats live de tous les schedulers chargés.
    let engine_names: Vec<String> = state
        .engines
        .read()
        .map(|g| g.keys().cloned().collect())
        .unwrap_or_default();
    let mut total_active_seqs = 0usize;
    let mut total_seq_capacity = 0usize;
    for name in &engine_names {
        let sched = state.engines.read().ok().and_then(|g| g.get(name).cloned());
        if let Some(s) = sched {
            total_seq_capacity += s.n_seq_max();
            if let Some(stats) = s.stats().await {
                total_active_seqs += stats.active_seqs;
            }
        }
    }
    // Déduplication (ra_rapide + ra_equilibre pointent vers le même Arc en
    // mode single-model — on ne double-compte pas la capacité).
    let unique_engines: usize = {
        let mut seen: std::collections::HashSet<usize> = std::collections::HashSet::new();
        if let Ok(g) = state.engines.read() {
            for arc in g.values() {
                seen.insert(Arc::as_ptr(arc) as usize);
            }
        }
        seen.len()
    };

    Ok(Json(SystemDiagnostics {
        cpu_arch: std::env::consts::ARCH.to_string(),
        simd_active: avx2 || avx512,
        avx512_support: avx512,
        avx2_support: avx2,
        total_memory_mb,
        used_memory_mb,
        gpu_detected: false,
        uptime_seconds,
        active_main_model: state.active_main_model.lock().await.clone(),
        conversion_status: state.conversion_status.lock().await.clone(),
        engines_loaded_count: unique_engines,
        default_model_name: state.default_model_name_snapshot(),
        total_active_seqs,
        total_seq_capacity,
    }))
}

// ============================================================================
// GET /admin/engines — liste des moteurs chargés avec leurs stats live.
// DELETE /admin/engines/:name — unload un moteur (libère RAM/KV).
// ============================================================================

/// Snapshot d'un scheduler exposé via `/admin/engines`.
#[derive(Debug, Serialize)]
pub struct EngineInfo {
    pub name: String,
    pub is_default: bool,
    /// Continuous batching : nombre max de seqs concurrents.
    pub n_seq_max: usize,
    /// Seqs actuellement actifs (live).
    pub active_seqs: usize,
    /// Soumissions en attente de slot libre.
    pub pending_submits: usize,
    /// Requêtes vision en attente du drain barrier.
    pub pending_vision: usize,
    /// Requêtes speculative decoding en attente du drain barrier.
    pub pending_spec: usize,
    /// Contexte max (tokens).
    pub n_ctx: u32,
    /// Vocab size.
    pub vocab_size: i32,
    /// Total seqs servis depuis le boot du scheduler.
    pub total_seqs_served: u64,
    /// Total decode ticks (1 forward pass = 1 tick, peut servir 1-K seqs).
    pub total_decode_ticks: u64,
    /// Nombre de fois où le drain barrier a bloqué un dispatch CB pour
    /// laisser passer une vision/spec. Pic = contention vision/CB élevée.
    pub drain_barrier_ticks: u64,
    /// p99 (sur fenêtre 64 samples) du temps d'attente vision queue→dispatch.
    pub vision_wait_p99_ms: u64,
    /// `true` si un vision encoder (mmproj) est attaché.
    pub has_vision: bool,
    /// `true` si un draft model est attaché (speculative decoding).
    pub has_draft: bool,
    /// Stats spec decoding : (drafted, accepted, requests). Acceptance rate
    /// = accepted / drafted (ratio sur les tokens proposés par le draft).
    pub spec_drafted: u64,
    pub spec_accepted: u64,
    pub spec_requests: u64,
}

#[derive(Debug, Serialize)]
pub struct EnginesListResponse {
    pub engines: Vec<EngineInfo>,
    pub default_model_name: Option<String>,
}

/// GET /admin/engines
#[instrument(skip(state))]
pub async fn admin_list_engines(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<EnginesListResponse>> {
    require_super_admin(&claims)?;

    let default_name = state.default_model_name_snapshot();
    // Snapshot des entrées (name → Arc) sous read lock court.
    let entries: Vec<(String, Arc<crate::engine::CbScheduler>)> = state
        .engines
        .read()
        .map(|g| {
            g.iter()
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect()
        })
        .unwrap_or_default();

    let mut out: Vec<EngineInfo> = Vec::with_capacity(entries.len());
    for (name, sched) in entries {
        let has_vision = sched.has_mmproj().await;
        let (drafted, accepted, requests) = sched.spec_stats();
        let stats = sched.stats().await;
        let (active, pending, pending_vision, pending_spec, served, ticks, drain_ticks, p99) = match stats {
            Some(s) => (
                s.active_seqs, s.pending_submits, s.pending_vision, s.pending_spec,
                s.total_seqs_served, s.total_decode_ticks,
                s.drain_barrier_ticks, s.vision_wait_p99_ms,
            ),
            None => (0, 0, 0, 0, 0, 0, 0, 0),
        };
        out.push(EngineInfo {
            is_default: default_name.as_deref() == Some(name.as_str()),
            name,
            n_seq_max: sched.n_seq_max(),
            active_seqs: active,
            pending_submits: pending,
            pending_vision,
            pending_spec,
            n_ctx: sched.n_ctx(),
            vocab_size: sched.vocab_size(),
            total_seqs_served: served,
            total_decode_ticks: ticks,
            drain_barrier_ticks: drain_ticks,
            vision_wait_p99_ms: p99,
            has_vision,
            has_draft: sched.has_draft(),
            spec_drafted: drafted,
            spec_accepted: accepted,
            spec_requests: requests,
        });
    }
    // Tri : default en tête, puis ordre alpha.
    out.sort_by(|a, b| match (a.is_default, b.is_default) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.cmp(&b.name),
    });

    Ok(Json(EnginesListResponse {
        engines: out,
        default_model_name: default_name,
    }))
}

/// DELETE /admin/engines/:name — unload un moteur.
///
/// L'`Arc<CbScheduler>` est retiré du HashMap sous write lock. Les requêtes
/// en vol qui détiennent déjà un clone Arc termineront sur l'ancien moteur,
/// puis quand toutes les Arc seront droppées, le scheduler thread sortira de
/// sa loop (cmd_tx déconnecté), libérera l'Engine (Drop → llama_free + model_free).
#[instrument(skip(state))]
pub async fn admin_unload_engine(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(name): Path<String>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let was_default = state
        .default_model_name_snapshot()
        .as_deref()
        == Some(name.as_str());

    let removed = {
        let mut engines = state
            .engines
            .write()
            .map_err(|_| ApiError::Inference("engines lock poisoned".into()))?;
        engines.remove(&name).is_some()
    };

    if !removed {
        return Err(ApiError::NotFound(format!(
            "Moteur '{}' inconnu (déjà déchargé ?)",
            name
        )));
    }

    // Maj available_models.
    if let Ok(mut list) = state.available_models.write() {
        list.retain(|n| n != &name);
    }

    // Si le default vient d'être unload, fallback sur le premier restant.
    if was_default {
        let first = state
            .engines
            .read()
            .ok()
            .and_then(|g| g.keys().next().cloned());
        *state
            .default_model_name
            .write()
            .map_err(|_| ApiError::Inference("default lock poisoned".into()))? = first.clone();
        *state
            .engine
            .write()
            .map_err(|_| ApiError::Inference("engine lock poisoned".into()))? = first
            .as_ref()
            .and_then(|n| state.engines.read().ok().and_then(|g| g.get(n).cloned()));
    }

    Ok(Json(serde_json::json!({
        "status": "unloaded",
        "name": name,
        "was_default": was_default,
        "new_default": state.default_model_name_snapshot(),
    })))
}

/// PUT /admin/engines/:name/default — promote un moteur chargé comme default.
#[instrument(skip(state))]
pub async fn admin_set_default_engine(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(name): Path<String>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let sched = state
        .engines
        .read()
        .ok()
        .and_then(|g| g.get(&name).cloned())
        .ok_or_else(|| ApiError::NotFound(format!("Moteur '{}' non chargé", name)))?;

    *state
        .default_model_name
        .write()
        .map_err(|_| ApiError::Inference("default lock poisoned".into()))? = Some(name.clone());
    *state
        .engine
        .write()
        .map_err(|_| ApiError::Inference("engine lock poisoned".into()))? = Some(sched);

    Ok(Json(serde_json::json!({
        "status": "default_updated",
        "name": name,
    })))
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SystemSettings {
    pub llm_model: String,
    pub llm_max_context: i32,
    pub scraper_retries: i32,
    pub scraper_timeout_sec: i32,
    pub proxy_pool_active: bool,
    pub proxy_rotation_rate: String,

    // ─── LLM runtime (FFI oul-c) ──────────────────────────────────────
    #[serde(default = "default_llm_threads")]
    pub llm_threads: i32,
    #[serde(default = "default_llm_kv_mode")]
    pub llm_kv_mode: String,
    #[serde(default = "default_llm_n_seq_max")]
    pub llm_n_seq_max: u32,

    // ─── ra-pilot (navigateur stealth in-process) ──────────────────────
    #[serde(default = "default_true_obs")]
    pub obscura_stealth: bool,
    #[serde(default)]
    pub obscura_primary: bool,
    #[serde(default)]
    pub obscura_proxy: String,
    #[serde(default)]
    pub obscura_user_agent: String,

    // ─── ra-pilot-fetch (webclaw HTTP) ─────────────────────────────────
    /// Browser TLS fingerprint profile : "chrome" | "chrome-macos" | "firefox" |
    /// "safari-ios" | "edge". Default "chrome".
    #[serde(default = "default_fetch_browser_profile")]
    pub fetch_browser_profile: String,
    #[serde(default = "default_true_obs")]
    pub fetch_follow_redirects: bool,
    #[serde(default = "default_fetch_timeout")]
    pub fetch_timeout_sec: u32,

    // ─── spider (BFS crawl engine) ─────────────────────────────────────
    #[serde(default = "default_spider_max_limit")]
    pub spider_default_limit: u32,
    #[serde(default = "default_true_obs")]
    pub spider_respect_robots: bool,
    #[serde(default)]
    pub spider_allow_subdomains: bool,
    #[serde(default = "default_spider_delay")]
    pub spider_delay_ms: u32,

    // ─── Embeddings (candle BGE-m3) ────────────────────────────────────
    /// HuggingFace model ID. Default "BAAI/bge-m3" (XLM-RoBERTa-large, 1024-dim,
    /// 100+ langues). Alternative : "BAAI/bge-small-en-v1.5" (rapide, EN-only).
    #[serde(default = "default_embedding_model")]
    pub embedding_model: String,
}

fn default_fetch_browser_profile() -> String { "chrome".to_string() }
fn default_fetch_timeout() -> u32 { 30 }
fn default_spider_max_limit() -> u32 { 50 }
fn default_spider_delay() -> u32 { 250 }
fn default_embedding_model() -> String { "BAAI/bge-m3".to_string() }

fn default_llm_threads() -> i32 {
    std::thread::available_parallelism().map(|n| n.get() as i32).unwrap_or(4)
}
fn default_llm_kv_mode() -> String { "q8_0".to_string() }
fn default_llm_n_seq_max() -> u32 { 1 }
fn default_true_obs() -> bool { true }

impl Default for SystemSettings {
    fn default() -> Self {
        Self {
            llm_model: "ra_equilibre".to_string(),
            llm_max_context: 128000,
            scraper_retries: 3,
            scraper_timeout_sec: 15,
            proxy_pool_active: true,
            proxy_rotation_rate: "per_request".to_string(),
            llm_threads: default_llm_threads(),
            llm_kv_mode: default_llm_kv_mode(),
            llm_n_seq_max: default_llm_n_seq_max(),
            obscura_stealth: true,
            obscura_primary: false,
            obscura_proxy: String::new(),
            obscura_user_agent: String::new(),
            fetch_browser_profile: default_fetch_browser_profile(),
            fetch_follow_redirects: true,
            fetch_timeout_sec: default_fetch_timeout(),
            spider_default_limit: default_spider_max_limit(),
            spider_respect_robots: true,
            spider_allow_subdomains: false,
            spider_delay_ms: default_spider_delay(),
            embedding_model: default_embedding_model(),
        }
    }
}

/// GET /admin/system/settings
#[instrument(skip(state))]
pub async fn admin_get_system_settings(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<SystemSettings>> {
    require_super_admin(&claims)?;

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    
    let settings_str: Option<String> = conn.get("system:settings").await.unwrap_or(None);
    
    let settings = match settings_str {
        Some(s) => serde_json::from_str(&s).unwrap_or_default(),
        None => SystemSettings::default(),
    };

    Ok(Json(settings))
}

/// PATCH /admin/system/settings
#[instrument(skip(state))]
pub async fn admin_update_system_settings(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(body): Json<SystemSettings>,
) -> ApiResult<Json<SystemSettings>> {
    require_super_admin(&claims)?;

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    
    let settings_str = serde_json::to_string(&body).map_err(|e| {
        ApiError::Validation(format!("Invalid settings: {}", e))
    })?;
    
    let _: () = conn.set("system:settings", settings_str).await.map_err(|e| {
        tracing::error!("Redis error: {}", e);
        ApiError::Internal
    })?;

    Ok(Json(body))
}

// ============================================================================
// Laboratoire : Importation et Chargement de Modèles (Super Admin)
// ============================================================================

use tokio::fs::{File, create_dir_all};
use tokio::io::AsyncWriteExt;
use std::path::PathBuf;

#[derive(Debug, Deserialize)]
pub struct ModelLoadRequest {
    /// Chemin GGUF (relatif au cwd ou absolu).
    pub gguf_path: String,
    /// Nom d'enregistrement dans le multi-engine. Si absent → basename du fichier
    /// (sans extension). Si déjà présent dans `engines` → swap (l'ancien Arc
    /// se libère quand les requêtes en vol terminent).
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub n_ctx: Option<u32>,
    #[serde(default)]
    pub n_threads: Option<i32>,
    #[serde(default)]
    pub kv_mode: Option<String>,
    /// Concurrence continuous batching pour ce modèle. Défaut 16.
    #[serde(default)]
    pub n_seq_max: Option<u32>,
    /// Path optionnel vers un fichier mmproj (vision). Si présent, vision activée.
    #[serde(default)]
    pub mmproj_path: Option<String>,
    /// Path optionnel vers un GGUF de draft model pour speculative decoding.
    /// Si présent, le scheduler expose `submit_with_draft` pour ce modèle.
    /// Le draft doit partager le même tokenizer/vocab que le main.
    #[serde(default)]
    pub draft_gguf_path: Option<String>,
    /// Si `true`, ce modèle devient le `default_model_name` après chargement.
    #[serde(default)]
    pub set_as_default: bool,
}

/// POST /admin/lab/model/import
///
/// Upload multipart de poids `safetensors` + `config.json` (+ optionnel
/// `tokenizer.json`) puis conversion via `nc-convert::safetensors_to_gguf`
/// vers un GGUF chargeable directement par l'engine FFI oul-c.
///
/// Champs multipart attendus :
/// - `weights` (binary)    : `.safetensors` (peut être multiple pour le sharded HF)
/// - `config` (json)       : `config.json` HuggingFace
/// - `tokenizer` (json)    : optionnel, `tokenizer.json` (sinon le pipeline cherche dans le dossier des weights)
/// - `name` (text)         : nom interne (slug), défaut = uuid
/// - `target` (text)       : "main" (défaut) | "draft"
/// - `precision` (text)    : "f16" (défaut) | "bf16" | "f32"
///
/// Note : la quantization Q-format (Q8_0, Q4_K, …) n'est PAS faite ici. Pour
/// quantizer, post-process avec `llama-quantize <in.gguf> <out.gguf> Q8_0`
/// (binaire fourni par `third_party/oul-c` quand build avec
/// `-DLLAMA_BUILD_TOOLS=ON`).
#[instrument(skip(state, multipart))]
pub async fn admin_import_model(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    mut multipart: Multipart,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    use nc_convert::pipeline::{safetensors_to_gguf, GgufConvertOpts};
    use nc_convert::writer::WriteDtype;
    use nc_convert::ModelConfig;

    let import_uuid = Uuid::new_v4();
    let tmp_dir = PathBuf::from("models").join(format!("_import_{}", import_uuid));
    create_dir_all(&tmp_dir)
        .await
        .map_err(|e| ApiError::Inference(format!("mkdir tmp: {}", e)))?;
    // Guard RAII : supprime le tmp_dir au scope exit (succès, erreur, panic).
    // Sans ça, chaque `?` early-return laisse `models/_import_<uuid>/` orphelin
    // sur disque → fuite de disque + scan inventory pollué.
    let _tmp_guard = TmpDirGuard::new(&tmp_dir);

    let mut name = String::new();
    let mut target = "main".to_string();
    // Précision GGUF de sortie (pas de Q-format ici, voir post-process llama-quantize).
    let mut precision_str = "f16".to_string();
    let mut weights_files: Vec<PathBuf> = Vec::new();
    let mut config_path: Option<PathBuf> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::BadRequest(e.to_string()))?
    {
        let field_name = field.name().unwrap_or("").to_string();
        let file_name = field.file_name().map(|s| s.to_string());
        let bytes = field
            .bytes()
            .await
            .map_err(|e| ApiError::BadRequest(format!("read {}: {}", field_name, e)))?
            .to_vec();

        match field_name.as_str() {
            "name" => name = String::from_utf8_lossy(&bytes).trim().to_string(),
            "target" => target = String::from_utf8_lossy(&bytes).trim().to_string(),
            // Accepte "precision" (nouveau nom) et "quantization" (legacy UI).
            "precision" | "quantization" => {
                precision_str = String::from_utf8_lossy(&bytes).trim().to_string();
            }
            "weights" => {
                let fname = file_name.unwrap_or_else(|| format!("model-{}.safetensors", weights_files.len()));
                let path = tmp_dir.join(&fname);
                let mut f = File::create(&path)
                    .await
                    .map_err(|e| ApiError::Inference(format!("create weights: {}", e)))?;
                f.write_all(&bytes)
                    .await
                    .map_err(|e| ApiError::Inference(format!("write weights: {}", e)))?;
                f.flush().await.ok();
                weights_files.push(path);
            }
            "config" => {
                let path = tmp_dir.join("config.json");
                let mut f = File::create(&path)
                    .await
                    .map_err(|e| ApiError::Inference(format!("create config: {}", e)))?;
                f.write_all(&bytes)
                    .await
                    .map_err(|e| ApiError::Inference(format!("write config: {}", e)))?;
                f.flush().await.ok();
                config_path = Some(path);
            }
            "tokenizer" => {
                let path = tmp_dir.join("tokenizer.json");
                let mut f = File::create(&path)
                    .await
                    .map_err(|e| ApiError::Inference(format!("create tokenizer: {}", e)))?;
                f.write_all(&bytes)
                    .await
                    .map_err(|e| ApiError::Inference(format!("write tokenizer: {}", e)))?;
                f.flush().await.ok();
            }
            _ => tracing::warn!("Champ multipart inconnu : {}", field_name),
        }
    }

    if weights_files.is_empty() {
        return Err(ApiError::BadRequest("champ `weights` requis (safetensors)".into()));
    }
    let config_path = config_path
        .ok_or_else(|| ApiError::BadRequest("champ `config` requis (config.json)".into()))?;
    if name.is_empty() {
        name = format!("model-{}", import_uuid);
    }

    let model_config = ModelConfig::from_file(&config_path)
        .map_err(|e| ApiError::BadRequest(format!("config.json invalide: {}", e)))?;

    // Mapping précision → WriteDtype GGUF. Les variants quantifiés sont
    // désormais branchés au writer via `nc_convert::quant::*` (Q4_0, Q8_0,
    // Q4_K, Q5_K, Q6_K, Q3_K, Q2_K — toutes lisibles par llama.cpp).
    let dtype = match precision_str.to_lowercase().as_str() {
        "f16" | "fp16" => WriteDtype::F16,
        "bf16" => WriteDtype::Bf16,
        "f32" | "fp32" | "none" => WriteDtype::F32,
        "q4_0" | "q4" => WriteDtype::Q4_0,
        "q8_0" | "q8" => WriteDtype::Q8_0,
        "q4_k" | "q4km" | "q4_k_m" => WriteDtype::Q4_K,
        "q5_k" | "q5km" | "q5_k_m" => WriteDtype::Q5_K,
        "q6_k" => WriteDtype::Q6_K,
        "q3_k" | "q3km" | "q3_k_m" => WriteDtype::Q3_K,
        "q2_k" => WriteDtype::Q2_K,
        other => {
            return Err(ApiError::BadRequest(format!(
                "precision '{}' inconnue (attendu: f16, bf16, f32, q4_0, q8_0, q4_k, q5_k, q6_k, q3_k, q2_k)",
                other
            )));
        }
    };

    // L'entrée du convertisseur : dossier (sharded) ou fichier unique.
    let model_input = if weights_files.len() > 1 {
        tmp_dir.clone()
    } else {
        weights_files[0].clone()
    };

    let model_id = Uuid::new_v4();
    let output_rel = PathBuf::from("models").join(format!("{}.gguf", model_id));

    // Conversion CPU-bound → spawn_blocking. safetensors_to_gguf lit via mmap,
    // injecte le tokenizer (HF tokenizer.json), écrit l'header GGUF complet.
    let output_for_task = output_rel.clone();
    let convert_result = tokio::task::spawn_blocking(move || -> Result<(), String> {
        let opts = GgufConvertOpts { dtype, include_tokenizer: true };
        safetensors_to_gguf(&model_input, &model_config, opts, &output_for_task)
            .map_err(|e| format!("safetensors_to_gguf: {}", e))
    })
    .await
    .map_err(|e| ApiError::Inference(format!("join: {}", e)))?;

    if let Err(e) = convert_result {
        // Conversion partielle → supprimer le GGUF tronqué pour ne pas polluer
        // l'inventory avec un fichier corrompu.
        let _ = tokio::fs::remove_file(&output_rel).await;
        return Err(ApiError::Inference(e));
    }
    // tmp_dir nettoyé automatiquement par _tmp_guard à la sortie du scope.

    let output_str = output_rel.to_string_lossy().to_string();
    let size_bytes = tokio::fs::metadata(&output_rel)
        .await
        .map(|m| m.len())
        .unwrap_or(0);

    // `aic_path` est le nom de colonne legacy — on y stocke le path GGUF.
    sqlx::query(
        "INSERT INTO models (id, name, target, quantization, status, base_path, aic_path, config_path, tokenizer_path) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, '', '')",
    )
    .bind(model_id)
    .bind(&name)
    .bind(&target)
    .bind(&precision_str)
    .bind(ModelStatus::Ready)
    .bind(&output_str)
    .bind(&output_str)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({
        "status": "converted",
        "model_id": model_id,
        "name": name,
        "target": target,
        "precision": precision_str,
        "gguf_path": output_str,
        "size_bytes": size_bytes,
    })))
}

/// GET /admin/lab/models — liste les modèles enregistrés en DB.
#[instrument(skip(state))]
pub async fn admin_list_models(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<ModelListItem>>> {
    require_admin(&claims)?;

    let rows = sqlx::query_as::<_, (Uuid, String, String, String, ModelStatus, String, String, DateTime<Utc>)>(
        "SELECT id, name, target, quantization, status, base_path, aic_path, created_at \
         FROM models ORDER BY created_at DESC"
    )
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let list = rows
        .into_iter()
        .map(|(id, name, target, quantization, status, base_path, aic_path, ca)| ModelListItem {
            id,
            name,
            target,
            quantization,
            base_path,
            aic_path,
            status: format!("{:?}", status).to_lowercase(),
            created_at: ca.to_rfc3339(),
        })
        .collect();

    Ok(Json(list))
}

/// DELETE /admin/lab/models/:id — retire de la DB. Ne touche pas au fichier
/// disque pour éviter les corruptions accidentelles.
#[instrument(skip(state))]
pub async fn admin_delete_model(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(model_id): Path<Uuid>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let res = sqlx::query("DELETE FROM models WHERE id = $1")
        .bind(model_id)
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;

    if res.rows_affected() == 0 {
        return Err(ApiError::NotFound(format!("model {} introuvable", model_id)));
    }

    Ok(Json(serde_json::json!({
        "status": "deleted",
        "model_id": model_id,
        "note": "Le fichier sur disque n'est pas supprimé. Le retirer manuellement si nécessaire."
    })))
}

/// POST /admin/lab/model/load — charge ou remplace un modèle dans le
/// multi-engine. Le chargement est synchrone et bloquant (le serveur reste
/// dispo : on charge dans `tokio::task::spawn_blocking` pour libérer le runtime).
///
/// - Si `name` existe déjà → l'ancien `Arc<CbScheduler>` est remplacé dans le
///   HashMap. Les requêtes en vol terminent sur l'ancien (Arc partagé) puis
///   son thread + engine sont libérés.
/// - Sinon → nouvelle entrée ajoutée à `available_models`.
/// - `set_as_default=true` → fait du nouveau modèle le `default_model_name`.
#[instrument(skip(state))]
pub async fn admin_load_model(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(mut body): Json<ModelLoadRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let path = std::path::Path::new(&body.gguf_path);
    if !path.exists() {
        return Err(ApiError::NotFound(format!(
            "GGUF introuvable : {}",
            body.gguf_path
        )));
    }
    if let Some(mmproj) = &body.mmproj_path {
        if !std::path::Path::new(mmproj).exists() {
            return Err(ApiError::NotFound(format!(
                "mmproj introuvable : {}",
                mmproj
            )));
        }
    }
    if let Some(draft) = &body.draft_gguf_path {
        if !std::path::Path::new(draft).exists() {
            return Err(ApiError::NotFound(format!(
                "draft GGUF introuvable : {}",
                draft
            )));
        }
    }

    let n_threads = body
        .n_threads
        .unwrap_or_else(|| std::thread::available_parallelism().map(|n| n.get() as i32).unwrap_or(4));
    let n_ctx = body.n_ctx.unwrap_or(4096);
    let n_seq_max = body.n_seq_max.unwrap_or(16).max(1);
    let kv_mode = body.kv_mode.clone();
    let name = body
        .name
        .clone()
        .unwrap_or_else(|| {
            path.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("model")
                .to_string()
        });

    // ── Auto-fill draft depuis le preset si absent ────────────────────────
    if body.draft_gguf_path.is_none() {
        if let Some(preset) = crate::llm_slots::get_slot_preset(&name) {
            if let Some(draft_name) = preset.recommended_draft {
                let draft_path = format!("/models/{}", draft_name);
                if std::path::Path::new(&draft_path).exists() {
                    body.draft_gguf_path = Some(draft_path);
                }
            }
        }
    }
    let gguf_path = body.gguf_path.clone();
    let mmproj_path = body.mmproj_path.clone();
    let draft_gguf_path = body.draft_gguf_path.clone();
    let set_as_default = body.set_as_default;

    let opts = crate::engine::LoadOpts {
        path: gguf_path.clone(),
        n_ctx,
        n_threads,
        kv_mode: kv_mode.clone(),
        embeddings: false,
        n_seq_max,
    };
    let draft_opts = draft_gguf_path.clone().map(|p| crate::engine::LoadOpts {
        path: p,
        n_ctx,
        n_threads,
        kv_mode: kv_mode.clone(),
        embeddings: false,
        n_seq_max: 1, // draft = 1 seq, exclusif côté scheduler
    });

    // Chargement en blocking pour ne pas bloquer le runtime tokio.
    let state_for_swap = state.clone();
    let name_for_swap = name.clone();
    let result: Result<(String, usize), ApiError> = tokio::task::spawn_blocking(move || {
        let mut engine = crate::engine::Engine::load(&opts)
            .map_err(|e| ApiError::Inference(format!("load GGUF: {}", e)))?;
        if let Some(mmproj) = &mmproj_path {
            engine
                .load_mmproj(mmproj, n_threads)
                .map_err(|e| ApiError::Inference(format!("load mmproj: {}", e)))?;
        }
        let draft_engine = if let Some(dopts) = draft_opts {
            match crate::engine::Engine::load(&dopts) {
                Ok(d) => Some(d),
                Err(e) => {
                    return Err(ApiError::Inference(format!("load draft GGUF: {}", e)));
                }
            }
        } else {
            None
        };
        state_for_swap
            .hot_swap_engine(
                &name_for_swap,
                engine,
                draft_engine,
                n_seq_max as usize,
                set_as_default,
            )
            .map_err(ApiError::Inference)?;
        Ok((name_for_swap, n_seq_max as usize))
    })
    .await
    .map_err(|e| ApiError::Inference(format!("join blocking: {}", e)))?;

    let (loaded_name, n_seq) = result?;

    let mut active = state.active_main_model.lock().await;
    *active = Some(gguf_path.clone());

    Ok(Json(serde_json::json!({
        "status": "loaded",
        "name": loaded_name,
        "path": gguf_path,
        "n_seq_max": n_seq,
        "set_as_default": set_as_default,
        "vision": body.mmproj_path.is_some(),
        "speculative": body.draft_gguf_path.is_some(),
    })))
}

/// POST /admin/lab/model/import-direct
/// Importe un modèle .aic déjà compilé sans passer par le pipeline nc-convert.
#[instrument(skip(state))]
/// POST /admin/lab/model/import-direct
/// Upload multipart d'un GGUF déjà compilé (champ `gguf`, optionnel `name` et
/// `target`). Sauvegarde sous `models/<uuid>.gguf` et enregistre en DB.
pub async fn admin_import_aic_direct(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    mut multipart: Multipart,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let mut gguf_bytes: Vec<u8> = Vec::new();
    let mut model_name = String::new();
    let mut target = "main".to_string();
    let mut quantization = "unknown".to_string();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::BadRequest(e.to_string()))?
    {
        match field.name().unwrap_or("") {
            "gguf" => {
                gguf_bytes = field
                    .bytes()
                    .await
                    .map_err(|e| ApiError::BadRequest(format!("read gguf: {}", e)))?
                    .to_vec();
            }
            "name" => {
                model_name = field.text().await.unwrap_or_default();
            }
            "target" => {
                target = field.text().await.unwrap_or_else(|_| "main".to_string());
            }
            "quantization" => {
                quantization = field.text().await.unwrap_or_else(|_| "unknown".to_string());
            }
            _ => {}
        }
    }

    if gguf_bytes.is_empty() {
        return Err(ApiError::BadRequest(
            "champ `gguf` requis (multipart binaire)".to_string(),
        ));
    }
    if model_name.is_empty() {
        model_name = format!("model-{}", Uuid::new_v4());
    }

    let model_id = Uuid::new_v4();
    let rel_path = format!("models/{}.gguf", model_id);
    create_dir_all("models")
        .await
        .map_err(|e| ApiError::Inference(format!("mkdir: {}", e)))?;
    let mut file = File::create(&rel_path)
        .await
        .map_err(|e| ApiError::Inference(format!("create: {}", e)))?;
    file.write_all(&gguf_bytes)
        .await
        .map_err(|e| ApiError::Inference(format!("write: {}", e)))?;
    file.flush().await.ok();
    drop(file);

    sqlx::query(
        "INSERT INTO models (id, name, target, quantization, status, base_path, aic_path, config_path, tokenizer_path) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, '', '')",
    )
    .bind(model_id)
    .bind(&model_name)
    .bind(&target)
    .bind(&quantization)
    .bind(ModelStatus::Ready)
    .bind(&rel_path)
    .bind(&rel_path)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({
        "status": "imported",
        "model_id": model_id,
        "name": model_name,
        "path": rel_path,
        "size_bytes": gguf_bytes.len(),
    })))
}

/// GET /admin/lab/scan — scanne `models/*.gguf` sur disque et croise avec la DB.
/// Retourne `{registered: [...models DB...], orphans: [{path, size, mtime}]}`.
/// Permet de découvrir les GGUF déposés à la main qui n'ont pas été enregistrés.
#[instrument(skip(state))]
pub async fn admin_scan_models(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&claims)?;

    let models_dir = PathBuf::from("models");
    let mut on_disk: Vec<(String, u64, Option<i64>)> = Vec::new();
    if let Ok(mut rd) = tokio::fs::read_dir(&models_dir).await {
        while let Ok(Some(entry)) = rd.next_entry().await {
            let path = entry.path();
            // Skip les dossiers temporaires de conversion en cours.
            if path
                .file_name()
                .and_then(|s| s.to_str())
                .map(|n| n.starts_with("_import_"))
                .unwrap_or(false)
            {
                continue;
            }
            if path.extension().and_then(|s| s.to_str()) != Some("gguf") {
                continue;
            }
            let meta = match entry.metadata().await {
                Ok(m) => m,
                Err(_) => continue,
            };
            let path_str = path.to_string_lossy().to_string();
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs() as i64);
            on_disk.push((path_str, meta.len(), mtime));
        }
    }

    // Set des paths déjà enregistrés en DB (champ aic_path = chemin GGUF en V2).
    let registered_paths: Vec<String> =
        sqlx::query_scalar::<_, String>("SELECT aic_path FROM models")
            .fetch_all(&state.db_pool)
            .await
            .map_err(ApiError::Database)?;
    let registered_set: std::collections::HashSet<&str> =
        registered_paths.iter().map(|s| s.as_str()).collect();

    let orphans: Vec<_> = on_disk
        .into_iter()
        .filter(|(p, _, _)| !registered_set.contains(p.as_str()))
        .map(|(path, size, mtime)| {
            serde_json::json!({
                "path": path,
                "size_bytes": size,
                "mtime": mtime,
                "name_hint": std::path::Path::new(&path)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(""),
            })
        })
        .collect();

    Ok(Json(serde_json::json!({
        "orphans": orphans,
        "models_dir": models_dir.to_string_lossy(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct RegisterOrphanRequest {
    pub path: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default = "default_target")]
    pub target: String,
    #[serde(default = "default_precision")]
    pub precision: String,
}

fn default_target() -> String { "main".to_string() }
fn default_precision() -> String { "unknown".to_string() }

/// POST /admin/lab/scan/register — enregistre en DB un GGUF orphan détecté
/// par le scan filesystem. Idempotent : refuse si le path est déjà connu.
#[instrument(skip(state))]
pub async fn admin_register_orphan(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(body): Json<RegisterOrphanRequest>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let path = std::path::Path::new(&body.path);
    if !path.exists() {
        return Err(ApiError::NotFound(format!("fichier introuvable: {}", body.path)));
    }
    if path.extension().and_then(|s| s.to_str()) != Some("gguf") {
        return Err(ApiError::BadRequest("le fichier doit avoir l'extension .gguf".into()));
    }

    let existing: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM models WHERE aic_path = $1 LIMIT 1",
    )
    .bind(&body.path)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    if let Some(id) = existing {
        return Ok(Json(serde_json::json!({
            "status": "already_registered",
            "model_id": id,
            "path": body.path,
        })));
    }

    let model_id = Uuid::new_v4();
    let name = body.name.clone().unwrap_or_else(|| {
        path.file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("orphan")
            .to_string()
    });

    sqlx::query(
        "INSERT INTO models (id, name, target, quantization, status, base_path, aic_path, config_path, tokenizer_path) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, '', '')",
    )
    .bind(model_id)
    .bind(&name)
    .bind(&body.target)
    .bind(&body.precision)
    .bind(ModelStatus::Ready)
    .bind(&body.path)
    .bind(&body.path)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({
        "status": "registered",
        "model_id": model_id,
        "name": name,
        "path": body.path,
    })))
}

// ============================================================================
// ra-pilot proxy pool — monitoring + blacklist manuel
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct BlacklistProxyBody {
    pub proxy: String,
}

/// GET /admin/pilot/proxies — Snapshot du pool de proxies sortants.
///
/// Retourne `{enabled, total, active, blacklisted}`. Si le pool n'est pas
/// configuré (`OBSCURA_PROXY_POOL` absent), `enabled=false` et les compteurs
/// sont à 0.
pub async fn admin_pilot_proxies_stats(
    State(_state): State<Arc<AppState>>,
) -> ApiResult<Json<serde_json::Value>> {
    let pool_opt = crate::pilot::shared_proxy_pool();
    let enabled = pool_opt.map(|p| !p.is_empty()).unwrap_or(false);
    let (active, total) = pool_opt.map(|p| p.stats()).unwrap_or((0, 0));
    let blacklisted = total.saturating_sub(active);
    Ok(Json(serde_json::json!({
        "enabled": enabled,
        "total": total,
        "active": active,
        "blacklisted": blacklisted,
    })))
}

/// POST /admin/pilot/proxies/blacklist — Blacklist manuel d'un proxy.
///
/// Body : `{proxy: "socks5://..."}` doit correspondre exactement à une
/// entrée du pool. Le proxy est blacklisté pendant 5 min (TTL pool).
pub async fn admin_pilot_blacklist_proxy(
    State(_state): State<Arc<AppState>>,
    Json(body): Json<BlacklistProxyBody>,
) -> ApiResult<Json<serde_json::Value>> {
    let pool = crate::pilot::shared_proxy_pool()
        .ok_or_else(|| ApiError::Validation("OBSCURA_PROXY_POOL non configuré".to_string()))?;
    pool.mark_blacklisted(&body.proxy);
    let (active, total) = pool.stats();
    Ok(Json(serde_json::json!({
        "status": "blacklisted",
        "proxy": body.proxy,
        "active": active,
        "total": total,
    })))
}

// ============================================================================
// Bull Board-équivalent : visualisation des queues (Redis Streams + DB jobs)
// ============================================================================

#[derive(Debug, Serialize)]
pub struct AdminQueuesSnapshot {
    pub streams: Vec<RedisStreamInfo>,
    pub dead_letter: Vec<RedisStreamInfo>,
    pub monitor_jobs: JobsByStatus,
    pub maps_jobs: JobsByStatus,
    pub recent_monitor: Vec<RecentJob>,
    pub recent_maps: Vec<RecentJob>,
}

#[derive(Debug, Serialize)]
pub struct RedisStreamInfo {
    pub name: String,
    pub length: i64,
    pub groups: Vec<RedisGroupInfo>,
}

#[derive(Debug, Serialize)]
pub struct RedisGroupInfo {
    pub name: String,
    pub consumers: i64,
    pub pending: i64,
    pub last_delivered_id: String,
}

#[derive(Debug, Serialize, Default)]
pub struct JobsByStatus {
    pub pending: i64,
    pub running: i64,
    pub completed: i64,
    pub failed: i64,
    pub total: i64,
}

#[derive(Debug, Serialize)]
pub struct RecentJob {
    pub id: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: Option<DateTime<Utc>>,
    pub label: Option<String>,
}

/// GET /admin/queues — Snapshot Bull Board-équivalent.
///
/// Agrège :
///  - Redis Streams `neuro:search:jobs` + DLQ `neuro:search:dead_letter`
///    (length + groupes consommateurs + pending count).
///  - `monitor_jobs` : counts par status (pending/running/completed/failed).
///  - `maps_jobs` : idem.
///  - 10 derniers jobs de chaque table (status + timestamp).
///
/// Fail-soft : un stream/table manquant renvoie length=0 / counts=0 plutôt
/// qu'une erreur — utile en dev où le worker n'est pas forcément lancé.
#[instrument(skip(state))]
pub async fn admin_queues(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<AdminQueuesSnapshot>> {
    require_admin(&claims)?;

    let mut conn = state.redis_conn.clone();

    // Helper : récupère XLEN + XINFO GROUPS pour un stream donné.
    async fn inspect_stream(
        conn: &mut redis::aio::MultiplexedConnection,
        name: &str,
    ) -> RedisStreamInfo {
        let length: i64 = redis::cmd("XLEN")
            .arg(name)
            .query_async(conn)
            .await
            .unwrap_or(0);

        // XINFO GROUPS retourne un array de hashes — mais redis-rs ne fournit pas
        // de parser direct, on lit en `Value` brut et on extrait à la main.
        let raw: redis::Value = redis::cmd("XINFO")
            .arg("GROUPS")
            .arg(name)
            .query_async(conn)
            .await
            .unwrap_or(redis::Value::Array(vec![]));

        let mut groups = Vec::new();
        if let redis::Value::Array(items) = raw {
            for item in items {
                if let redis::Value::Array(kv) = item {
                    let mut group_name = String::new();
                    let mut consumers = 0i64;
                    let mut pending = 0i64;
                    let mut last_delivered_id = String::new();
                    // XINFO GROUPS retourne flat [key, value, key, value, ...]
                    let mut iter = kv.into_iter();
                    while let (Some(k), Some(v)) = (iter.next(), iter.next()) {
                        let key = if let redis::Value::BulkString(b) = &k {
                            String::from_utf8_lossy(b).to_string()
                        } else {
                            continue;
                        };
                        match key.as_str() {
                            "name" => {
                                if let redis::Value::BulkString(b) = &v {
                                    group_name = String::from_utf8_lossy(b).to_string();
                                }
                            }
                            "consumers" => {
                                if let redis::Value::Int(i) = &v {
                                    consumers = *i;
                                }
                            }
                            "pending" => {
                                if let redis::Value::Int(i) = &v {
                                    pending = *i;
                                }
                            }
                            "last-delivered-id" => {
                                if let redis::Value::BulkString(b) = &v {
                                    last_delivered_id = String::from_utf8_lossy(b).to_string();
                                }
                            }
                            _ => {}
                        }
                    }
                    groups.push(RedisGroupInfo {
                        name: group_name,
                        consumers,
                        pending,
                        last_delivered_id,
                    });
                }
            }
        }

        RedisStreamInfo {
            name: name.to_string(),
            length,
            groups,
        }
    }

    let search_stream = std::env::var("SEARCH_STREAM_NAME")
        .unwrap_or_else(|_| "neuro:search:jobs".to_string());
    let dlq_stream = std::env::var("DEAD_LETTER_STREAM_NAME")
        .unwrap_or_else(|_| "neuro:search:dead_letter".to_string());

    let streams = vec![inspect_stream(&mut conn, &search_stream).await];
    let dead_letter = vec![inspect_stream(&mut conn, &dlq_stream).await];

    // Helper : agrège counts par status pour une table donnée. Renvoie defaults
    // si la table n'existe pas (fail-soft).
    async fn count_jobs(
        pool: &sqlx::PgPool,
        table: &str,
    ) -> JobsByStatus {
        let sql = format!(
            "SELECT status, COUNT(*)::bigint FROM {} GROUP BY status",
            table
        );
        let rows: Vec<(String, i64)> = sqlx::query_as(&sql)
            .fetch_all(pool)
            .await
            .unwrap_or_default();
        let mut out = JobsByStatus::default();
        for (status, count) in rows {
            out.total += count;
            match status.as_str() {
                "pending" | "queued" => out.pending += count,
                "running" | "in_progress" => out.running += count,
                "completed" | "done" | "success" => out.completed += count,
                "failed" | "error" => out.failed += count,
                _ => {}
            }
        }
        out
    }

    let monitor_jobs_counts = count_jobs(&state.db_pool, "monitor_jobs").await;
    let maps_jobs_counts = count_jobs(&state.db_pool, "maps_jobs").await;

    // 10 derniers monitor_jobs
    let recent_monitor: Vec<RecentJob> = sqlx::query_as::<_, (Uuid, String, DateTime<Utc>, Option<DateTime<Utc>>, Option<String>)>(
        r#"
        SELECT id, status, created_at, updated_at, name
        FROM monitor_jobs
        ORDER BY created_at DESC
        LIMIT 10
        "#
    )
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .map(|(id, status, created_at, updated_at, name)| RecentJob {
        id: id.to_string(),
        status,
        created_at,
        updated_at,
        label: name,
    })
    .collect();

    // 10 derniers maps_jobs
    let recent_maps: Vec<RecentJob> = sqlx::query_as::<_, (Uuid, String, DateTime<Utc>, Option<DateTime<Utc>>)>(
        r#"
        SELECT id, status, created_at, updated_at
        FROM maps_jobs
        ORDER BY created_at DESC
        LIMIT 10
        "#
    )
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .map(|(id, status, created_at, updated_at)| RecentJob {
        id: id.to_string(),
        status,
        created_at,
        updated_at,
        label: None,
    })
    .collect();

    Ok(Json(AdminQueuesSnapshot {
        streams,
        dead_letter,
        monitor_jobs: monitor_jobs_counts,
        maps_jobs: maps_jobs_counts,
        recent_monitor,
        recent_maps,
    }))
}

/// POST /admin/queues/streams/:name/trim — Tronque un stream à N entrées max.
///
/// Body : `{maxlen: N}` (default 10000). Utile pour purger un stream qui a
/// explosé en taille suite à un worker down (XADD continue, XACK ne suit pas).
#[derive(Debug, Deserialize)]
pub struct TrimStreamBody {
    #[serde(default = "default_trim_maxlen")]
    pub maxlen: usize,
}
fn default_trim_maxlen() -> usize { 10_000 }

#[instrument(skip(state))]
pub async fn admin_queues_trim_stream(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(name): Path<String>,
    Json(body): Json<TrimStreamBody>,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&claims)?;

    let mut conn = state.redis_conn.clone();
    let removed: i64 = redis::cmd("XTRIM")
        .arg(&name)
        .arg("MAXLEN")
        .arg("~") // approximate trim, plus performant
        .arg(body.maxlen)
        .query_async(&mut conn)
        .await
        .map_err(|e| ApiError::ExternalService(format!("XTRIM failed: {}", e)))?;

    Ok(Json(serde_json::json!({
        "stream": name,
        "removed": removed,
        "target_maxlen": body.maxlen,
    })))
}

// ============================================================================
// /admin/apis — Kill-switch + métadonnées pricing/rate-limits/cache pour
// les 19 endpoints facturables. Backed by Redis pour le toggle, `pricing.rs`
// pour les tarifs, `pricing::tier_caps` pour les rate-limits par tier.
// ============================================================================

/// Métadonnées d'un endpoint /v1/* exposées dans le panneau admin Apis.
#[derive(Debug, Serialize)]
pub struct ApiEndpointInfo {
    /// Identifiant canonique utilisé par le middleware `api_enabled` (ex: "scrape").
    pub key: String,
    /// Path public (ex: "/v1/scrape").
    pub path: String,
    /// Méthode HTTP (toujours POST pour les primitives Spider-aligned).
    pub method: &'static str,
    /// Prix unitaire en EUR + unité (ex: "0.0005€ / page").
    pub pricing: String,
    /// True si l'endpoint accepte les requêtes (clé Redis absente ou "true").
    pub enabled: bool,
    /// Description courte (1 ligne).
    pub description: &'static str,
}

#[instrument(skip(state))]
pub async fn admin_list_apis(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<ApiEndpointInfo>>> {
    require_admin(&claims)?;

    use crate::pricing;
    let definitions: Vec<(&str, &str, &str, String, &str)> = vec![
        ("search",       "/v1/search",            "POST", format!("{}€ / call",  pricing::SEARCH_EUR), "Recherche web multi-moteurs avec denoise + cluster"),
        ("scrape",       "/v1/scrape",            "POST", format!("{}€ / page",  pricing::SCRAPE_EUR), "Extraction page unique (HTTP + JS fallback)"),
        ("crawl",        "/v1/crawl",             "POST", format!("{}€ / page",  pricing::CRAWL_PER_PAGE_EUR), "BFS multi-pages depuis URL racine"),
        ("map",          "/v1/map",               "POST", format!("{}€ / site",  pricing::MAP_EUR), "Sitemap discovery (URLs uniquement, pas de contenu)"),
        ("maps_search",  "/v1/maps/search",       "POST", format!("{}€ / POI",   pricing::MAPS_PER_POI_EUR), "Google Maps POI scraper"),
        ("maps_reviews", "/v1/maps/reviews",      "POST", format!("{}€ / review",pricing::MAPS_PER_REVIEW_EUR), "Google Maps reviews pour un POI"),
        ("answer",       "/v1/answer",            "POST", format!("{}–{}€",      pricing::ANSWER_STANDARD_FAST_EUR, pricing::ANSWER_PRO_EUR), "Q/A RAG avec sources cliquables"),
        ("transcript",   "/v1/transcript",        "POST", format!("{}€ / vidéo", pricing::TRANSCRIPT_EUR), "Transcript YouTube/Vimeo avec timestamps"),
        ("documents",    "/v1/documents/parse",   "POST", format!("{}€ / doc",   pricing::DOCUMENTS_EUR), "Parser PDF/HTML/text → markdown"),
        ("embed",        "/v1/embed",             "POST", format!("{}€ / 1k tok",pricing::EMBED_PER_1K_TOKENS_EUR), "Embeddings BGE-m3 multilingue 1024-dim"),
        ("route",        "/v1/route/classify",    "POST", format!("{}€ / call",  pricing::ROUTE_EUR), "Routing/classification zéro-shot"),
        ("brand",        "/v1/brand",             "POST", format!("{}€ / call",  pricing::BRAND_EUR), "Extraction identité de marque (palette, fonts, logo)"),
        ("diff",         "/v1/diff",              "POST", format!("{}€ / diff",  pricing::DIFF_EUR), "Diff vs snapshot précédent (URL ou content)"),
        ("batch",        "/v1/batch",             "POST", format!("{}€ / succès",pricing::BATCH_PER_SUCCESS_EUR), "Scrape parallèle de N URLs"),
        ("translate",    "/v1/translate",         "POST", format!("{}€ / 1k chars", pricing::TRANSLATE_PER_1K_CHARS_EUR), "Traduction multi-langues"),
        ("rephrase",     "/v1/rephrase",          "POST", format!("{}€ / 1k chars", pricing::REPHRASE_PER_1K_CHARS_EUR), "Reformulation tone/style"),
        ("monitor",      "/v1/monitor",           "POST", format!("{}€ / tick",  pricing::MONITOR_PER_TICK_EUR), "Surveillance scheduled + webhook"),
    ];

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    let mut out = Vec::with_capacity(definitions.len());
    for (key, path, method, pricing_str, desc) in definitions {
        let redis_key = format!("admin:api:{}:enabled", key);
        let val: Option<String> = conn.get(&redis_key).await.unwrap_or(None);
        let enabled = !matches!(val.as_deref(), Some("false"));
        out.push(ApiEndpointInfo {
            key: key.to_string(),
            path: path.to_string(),
            method,
            pricing: pricing_str,
            enabled,
            description: desc,
        });
    }
    Ok(Json(out))
}

#[derive(Debug, Deserialize)]
pub struct ToggleApiBody {
    pub enabled: bool,
}

#[instrument(skip(state))]
pub async fn admin_toggle_api(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(endpoint): Path<String>,
    Json(body): Json<ToggleApiBody>,
) -> ApiResult<Json<serde_json::Value>> {
    require_admin(&claims)?;

    // Validation : on n'autorise que les 17 endpoints connus du middleware.
    // Évite un admin malveillant de polluer Redis avec des clés arbitraires.
    const VALID_KEYS: &[&str] = &[
        "search", "scrape", "crawl", "map", "maps_search", "maps_reviews",
        "answer", "transcript", "documents", "embed", "route", "brand",
        "diff", "batch", "translate", "rephrase", "monitor",
    ];
    if !VALID_KEYS.contains(&endpoint.as_str()) {
        return Err(ApiError::Validation(format!(
            "endpoint inconnu '{}'. Endpoints valides : {}",
            endpoint,
            VALID_KEYS.join(", ")
        )));
    }

    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    let redis_key = format!("admin:api:{}:enabled", endpoint);
    let _: () = conn
        .set(&redis_key, if body.enabled { "true" } else { "false" })
        .await
        .map_err(|e| ApiError::ExternalService(format!("Redis SET: {}", e)))?;

    // Invalide le cache Moka pour que le toggle prenne effet immédiatement
    // (sinon délai jusqu'à 5s = TTL du cache).
    crate::middleware::api_enabled::invalidate_cache(&endpoint).await;

    tracing::info!(
        "🔌 admin toggle: endpoint={} enabled={} by_user={}",
        endpoint, body.enabled, claims.user_id
    );

    Ok(Json(serde_json::json!({
        "endpoint": endpoint,
        "enabled": body.enabled,
    })))
}

// ============================================================================
// Anciens endpoints `/admin/embeddings/{status,reload}` — RETIRÉS.
//
// Remplacés par les slots embedding V3 dans `handlers::admin_embedding_slots` :
//   - GET    /admin/embedding/slots
//   - POST   /admin/embedding/slots/:slot_name
//   - DELETE /admin/embedding/slots/:slot_name
//   - POST   /admin/embedding/default
//
// Les slots `allax_embed_fast` / `allax_embed_multi` sont configurés par
// l'admin via la console (tab Embeddings) avec un repo HuggingFace + révision
// optionnelle. Le default est utilisé transparentement par tous les callers
// internes (search rerank, leads rank, route classify, RAG sources, /v1/embed).
// ============================================================================

// ============================================================================
// /admin/providers/* — Clés API providers remote chiffrées (Cerebras, Groq,
// Gemini, OpenAI, Anthropic). Réutilise BYOK encryption (AES-256-GCM).
//
// Stockage : table `admin_provider_keys` (provider VARCHAR PK, ciphertext BYTEA,
// nonce BYTEA, default_model VARCHAR, last_test_at TIMESTAMPTZ, last_test_ok
// BOOLEAN, last_ping_ms INT, updated_at TIMESTAMPTZ DEFAULT now()).
//
// La migration SQL est appliquée par scripts/run_migrations.sh — voir
// migrations/004_admin_provider_keys.sql.
// ============================================================================

#[derive(Debug, Serialize)]
pub struct ProviderKeyInfo {
    pub provider: String,
    pub configured: bool,
    pub default_model: Option<String>,
    pub last_test_at: Option<DateTime<Utc>>,
    pub last_test_ok: Option<bool>,
    pub last_ping_ms: Option<i32>,
}

const VALID_PROVIDERS: &[&str] = &["cerebras", "groq", "gemini", "openai", "anthropic"];

#[instrument(skip(state))]
pub async fn admin_list_providers(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<Vec<ProviderKeyInfo>>> {
    require_admin(&claims)?;

    // Lit les rows existantes en DB + force toujours les 5 entrées (même
    // non-configurées) pour que l'UI affiche tous les providers.
    // `sqlx::query` (non-macro) car le schema n'est pas vérifiable à
    // compile-time tant que la migration `20260519_admin_provider_keys.sql`
    // n'a pas été appliquée à la DB de dev.
    use sqlx::Row;
    let rows = sqlx::query(
        "SELECT provider, default_model, last_test_at, last_test_ok, last_ping_ms
         FROM admin_provider_keys"
    )
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let mut by_provider: std::collections::HashMap<String, ProviderKeyInfo> = rows
        .into_iter()
        .map(|r| {
            let provider: String = r.get("provider");
            (provider.clone(), ProviderKeyInfo {
                provider,
                configured: true,
                default_model: r.try_get("default_model").ok(),
                last_test_at: r.try_get("last_test_at").ok(),
                last_test_ok: r.try_get("last_test_ok").ok(),
                last_ping_ms: r.try_get("last_ping_ms").ok(),
            })
        })
        .collect();

    let mut out = Vec::with_capacity(VALID_PROVIDERS.len());
    for p in VALID_PROVIDERS {
        out.push(by_provider.remove(*p).unwrap_or(ProviderKeyInfo {
            provider: p.to_string(),
            configured: false,
            default_model: None,
            last_test_at: None,
            last_test_ok: None,
            last_ping_ms: None,
        }));
    }
    Ok(Json(out))
}

#[derive(Debug, Deserialize)]
pub struct UpsertProviderKeyBody {
    pub api_key: String,
    pub default_model: Option<String>,
}

#[instrument(skip(state, body))]
pub async fn admin_upsert_provider_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(provider): Path<String>,
    Json(body): Json<UpsertProviderKeyBody>,
) -> ApiResult<Json<ProviderKeyInfo>> {
    require_super_admin(&claims)?;

    if !VALID_PROVIDERS.contains(&provider.as_str()) {
        return Err(ApiError::Validation(format!(
            "provider inconnu '{}'. Valides : {}",
            provider,
            VALID_PROVIDERS.join(", ")
        )));
    }
    if body.api_key.trim().is_empty() {
        return Err(ApiError::Validation("api_key vide".to_string()));
    }

    let enc_key = state
        .byok_encryption_key
        .as_ref()
        .ok_or_else(|| ApiError::Validation(
            "BYOK_ENCRYPTION_KEY non configurée — impossible de chiffrer les clés providers".to_string()
        ))?;
    let (ciphertext, nonce) = enc_key
        .encrypt(body.api_key.trim())
        .map_err(|e| ApiError::Validation(format!("encryption: {}", e)))?;

    sqlx::query(
        "INSERT INTO admin_provider_keys (provider, ciphertext, nonce, default_model, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (provider) DO UPDATE SET
             ciphertext = EXCLUDED.ciphertext,
             nonce = EXCLUDED.nonce,
             default_model = EXCLUDED.default_model,
             updated_at = now()",
    )
    .bind(&provider)
    .bind(&ciphertext)
    .bind(nonce.as_slice())
    .bind(&body.default_model)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(ProviderKeyInfo {
        provider,
        configured: true,
        default_model: body.default_model,
        last_test_at: None,
        last_test_ok: None,
        last_ping_ms: None,
    }))
}

#[instrument(skip(state))]
pub async fn admin_delete_provider_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(provider): Path<String>,
) -> ApiResult<Json<serde_json::Value>> {
    require_super_admin(&claims)?;

    let rows = sqlx::query("DELETE FROM admin_provider_keys WHERE provider = $1")
        .bind(&provider)
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;

    Ok(Json(serde_json::json!({
        "provider": provider,
        "deleted": rows.rows_affected() > 0,
    })))
}

#[instrument(skip(state))]
pub async fn admin_test_provider_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(provider): Path<String>,
) -> ApiResult<Json<ProviderKeyInfo>> {
    require_admin(&claims)?;

    use sqlx::Row;
    let row = sqlx::query(
        "SELECT ciphertext, nonce, default_model FROM admin_provider_keys WHERE provider = $1"
    )
    .bind(&provider)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound(format!("clé provider '{}' non configurée", provider)))?;

    let ciphertext: Vec<u8> = row.get("ciphertext");
    let nonce: Vec<u8> = row.get("nonce");
    let default_model_db: Option<String> = row.try_get("default_model").ok();

    let enc_key = state
        .byok_encryption_key
        .as_ref()
        .ok_or_else(|| ApiError::Validation(
            "BYOK_ENCRYPTION_KEY non configurée — impossible de déchiffrer les clés providers".to_string()
        ))?;
    let api_key = enc_key
        .decrypt(&ciphertext, &nonce)
        .map_err(|_| ApiError::Internal)?;

    // Test ping minimal : appelle l'endpoint /models du provider (OpenAI-compat
    // pour cerebras/groq/openai/gemini, /v1/messages pour anthropic) avec un
    // timeout 10s. On mesure la latence.
    let start = std::time::Instant::now();
    use secrecy::ExposeSecret;
    let test_url = match provider.as_str() {
        "cerebras" => "https://api.cerebras.ai/v1/models",
        "groq" => "https://api.groq.com/openai/v1/models",
        "openai" => "https://api.openai.com/v1/models",
        "gemini" => "https://generativelanguage.googleapis.com/v1beta/models",
        "anthropic" => "https://api.anthropic.com/v1/models",
        _ => return Err(ApiError::Validation("provider inconnu".to_string())),
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| ApiError::ExternalService(format!("http client: {}", e)))?;
    let mut req = client.get(test_url);
    req = if provider == "anthropic" {
        req.header("x-api-key", api_key.expose_secret())
            .header("anthropic-version", "2023-06-01")
    } else if provider == "gemini" {
        req.query(&[("key", api_key.expose_secret())])
    } else {
        req.bearer_auth(api_key.expose_secret())
    };

    let res = req.send().await;
    let elapsed = start.elapsed().as_millis() as i32;
    let ok = matches!(&res, Ok(r) if r.status().is_success());

    sqlx::query(
        "UPDATE admin_provider_keys
            SET last_test_at = now(), last_test_ok = $2, last_ping_ms = $3
            WHERE provider = $1"
    )
    .bind(&provider)
    .bind(ok)
    .bind(elapsed)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(ProviderKeyInfo {
        provider: provider.clone(),
        configured: true,
        default_model: default_model_db,
        last_test_at: Some(Utc::now()),
        last_test_ok: Some(ok),
        last_ping_ms: Some(elapsed),
    }))
}
