//! `POST /public/leads/sample` — Free tool LP Allax : 3 leads gratuit.
//!
//! Routes PUBLIQUES (sans JWT, sans billing). Trois gates Redis cumulatifs
//! avant exécution :
//!   - `free_leads:fp:<sha256(fingerprint)>`    TTL 24h,  max 1 hit
//!   - `free_leads:email:<sha256(email)>`       TTL 7d,   max 1 hit
//!   - `free_leads:ip:<ip>`                     TTL 2h,   max 3 hits
//!
//! Si l'une des 3 keys est saturée → 429 avec `error.code` explicite
//! (`fp_exhausted` / `email_exhausted` / `ip_exhausted`).
//!
//! Pipeline (~3-6 secondes) :
//!   1. Recherche web : `{industry} {location}` via WebSearchClient.
//!   2. Déduplication par host, top 3 domaines distincts.
//!   3. Pour chaque domaine, on extrait un sample léger (nom + snippet + URL).
//!
//! Audit complet INSERT dans `free_leads_attempts` (table Postgres) pour
//! analytics / conversion / abus tracking.

use axum::{
    extract::{ConnectInfo, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use neuro_lib::web_search::SearchQuery;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::net::SocketAddr;
use std::sync::Arc;
use tracing::warn;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;
use crate::models::AppState;

/// Body POST `/public/leads/sample`.
#[derive(Debug, Deserialize, ToSchema)]
pub struct PublicLeadsSampleRequest {
    /// Secteur d'activité ciblé (ex: `"SaaS B2B"`, `"agences marketing"`).
    pub industry: String,
    /// Ville / région (optionnel). Si présent, biaise le ranking géographique.
    #[serde(default)]
    pub location: Option<String>,
    /// Email du prospect pour recevoir un magic-link de signup ensuite.
    pub email: String,
    /// Empreinte navigateur (sha256 hex) calculée côté frontend
    /// (canvas + WebGL + fonts + timezone + screen + audio).
    pub fingerprint: String,
    /// Cookie persistant UUIDv4 (1 an) côté frontend.
    pub cookie_id: String,
    /// Code langue (`fr` / `en`). Détermine la locale de l'email de bienvenue.
    #[serde(default = "default_locale")]
    pub locale: String,
}

fn default_locale() -> String {
    "en".to_string()
}

/// Un sample retourné dans la réponse free tool.
#[derive(Debug, Serialize, ToSchema)]
pub struct LeadSample {
    pub domain: String,
    pub name: String,
    pub snippet: String,
    pub source_url: String,
}

/// Réponse `200 OK`.
#[derive(Debug, Serialize, ToSchema)]
pub struct PublicLeadsSampleResponse {
    pub leads: Vec<LeadSample>,
    pub welcome_sent: bool,
    pub latency_ms: u64,
}

const GATE_FP_TTL: u32 = 24 * 60 * 60;
const GATE_EMAIL_TTL: u32 = 7 * 24 * 60 * 60;
const GATE_IP_TTL: u32 = 2 * 60 * 60;
const GATE_FP_MAX: u32 = 1;
const GATE_EMAIL_MAX: u32 = 1;
const GATE_IP_MAX: u32 = 3;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    format!("{:x}", h.finalize())
}

fn sha256_bytes(s: &str) -> Vec<u8> {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    h.finalize().to_vec()
}

fn is_valid_email(s: &str) -> bool {
    // Validation rapide : exactement 1 `@`, parts non-vides, point dans la partie domain.
    let mut parts = s.split('@');
    let (Some(local), Some(domain), None) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    !local.is_empty() && !domain.is_empty() && domain.contains('.') && s.len() <= 254
}

fn normalize_host(url: &str) -> Option<String> {
    let url = url.trim();
    let no_proto = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .unwrap_or(url);
    let host = no_proto.split('/').next()?;
    let host = host.split('?').next()?;
    let host = host.strip_prefix("www.").unwrap_or(host);
    if host.is_empty() || !host.contains('.') {
        return None;
    }
    Some(host.to_lowercase())
}

/// Resultat retourné par l'étape gate. `None` = tous les gates ouverts.
async fn check_gates(
    state: &Arc<AppState>,
    fp: &str,
    email_lower: &str,
    ip: &str,
) -> Result<Option<&'static str>, redis::RedisError> {
    let mut conn = state.redis_conn.clone();
    let fp_key = format!("free_leads:fp:{}", sha256_hex(fp));
    let email_key = format!("free_leads:email:{}", sha256_hex(email_lower));
    let ip_key = format!("free_leads:ip:{}", ip);

    // Lecture atomique des compteurs courants (avant INCR).
    let (fp_count, email_count, ip_count): (Option<u32>, Option<u32>, Option<u32>) =
        redis::pipe()
            .atomic()
            .cmd("GET")
            .arg(&fp_key)
            .cmd("GET")
            .arg(&email_key)
            .cmd("GET")
            .arg(&ip_key)
            .query_async(&mut conn)
            .await?;

    if fp_count.unwrap_or(0) >= GATE_FP_MAX {
        return Ok(Some("fp_exhausted"));
    }
    if email_count.unwrap_or(0) >= GATE_EMAIL_MAX {
        return Ok(Some("email_exhausted"));
    }
    if ip_count.unwrap_or(0) >= GATE_IP_MAX {
        return Ok(Some("ip_exhausted"));
    }

    // Tous les gates ouverts → INCR + EXPIRE atomique.
    let _: ((), (), (), (), (), ()) = redis::pipe()
        .atomic()
        .cmd("INCR")
        .arg(&fp_key)
        .ignore()
        .cmd("EXPIRE")
        .arg(&fp_key)
        .arg(GATE_FP_TTL)
        .ignore()
        .cmd("INCR")
        .arg(&email_key)
        .ignore()
        .cmd("EXPIRE")
        .arg(&email_key)
        .arg(GATE_EMAIL_TTL)
        .ignore()
        .cmd("INCR")
        .arg(&ip_key)
        .ignore()
        .cmd("EXPIRE")
        .arg(&ip_key)
        .arg(GATE_IP_TTL)
        .ignore()
        .query_async(&mut conn)
        .await?;

    Ok(None)
}

async fn audit_log(
    state: &Arc<AppState>,
    email_lower: &str,
    fp: &str,
    ip: Option<&str>,
    cookie_id: Option<Uuid>,
    industry: &str,
    location: Option<&str>,
    status: &str,
    leads_returned: i32,
    welcome_sent: bool,
) {
    let email_hash = sha256_bytes(email_lower);
    let fp_hash = sha256_bytes(fp);
    let ip_param: Option<String> = ip.map(|s| s.to_string()).filter(|s| !s.is_empty());
    let res = sqlx::query(
        r#"INSERT INTO free_leads_attempts
           (email_hash, fp_hash, ip, cookie_id, industry, location, status, leads_returned, welcome_sent)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)"#,
    )
    .bind(&email_hash)
    .bind(&fp_hash)
    .bind(ip_param.as_deref())
    .bind(cookie_id)
    .bind(industry)
    .bind(location)
    .bind(status)
    .bind(leads_returned)
    .bind(welcome_sent)
    .execute(&state.db_pool)
    .await;
    if let Err(e) = res {
        warn!("free_leads_attempts audit insert KO: {}", e);
    }
}

/// `POST /public/leads/sample` — handler.
#[utoipa::path(
    post,
    path = "/public/leads/sample",
    request_body = PublicLeadsSampleRequest,
    responses(
        (status = 200, description = "Up to 3 lead samples + welcome email queued", body = PublicLeadsSampleResponse),
        (status = 400, description = "Invalid request body"),
        (status = 429, description = "One of the 3 gates is exhausted (fp / email / ip)"),
    ),
    tag = "leads"
)]
pub async fn public_leads_sample_handler(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(req): Json<PublicLeadsSampleRequest>,
) -> Result<Response, ApiError> {
    let start = std::time::Instant::now();
    let ip = addr.ip().to_string();

    // ── Validation body ────────────────────────────────────────────────
    let industry = req.industry.trim();
    if industry.is_empty() || industry.len() > 200 {
        return Err(ApiError::BadRequest("industry 1-200 chars".into()));
    }
    let location = req
        .location
        .as_deref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty());
    let email_lower = req.email.trim().to_lowercase();
    if !is_valid_email(&email_lower) {
        return Err(ApiError::BadRequest("email format invalid".into()));
    }
    if req.fingerprint.len() < 16 || req.fingerprint.len() > 256 {
        return Err(ApiError::BadRequest("fingerprint length invalid".into()));
    }
    let cookie_id = Uuid::parse_str(req.cookie_id.trim())
        .map_err(|_| ApiError::BadRequest("cookie_id must be a UUID v4".into()))?;

    // ── Gates Redis ────────────────────────────────────────────────────
    let gate_block = check_gates(&state, &req.fingerprint, &email_lower, &ip)
        .await
        .map_err(ApiError::Redis)?;
    if let Some(code) = gate_block {
        audit_log(
            &state,
            &email_lower,
            &req.fingerprint,
            Some(&ip),
            Some(cookie_id),
            industry,
            location,
            code,
            0,
            false,
        )
        .await;
        let retry_after = match code {
            "fp_exhausted" => GATE_FP_TTL,
            "email_exhausted" => GATE_EMAIL_TTL,
            _ => GATE_IP_TTL,
        };
        return Ok((
            StatusCode::TOO_MANY_REQUESTS,
            [("Retry-After", retry_after.to_string())],
            Json(serde_json::json!({
                "error": "rate_limited",
                "code": code,
                "retry_after_seconds": retry_after,
            })),
        )
            .into_response());
    }

    // ── Pipeline : websurfx → top 3 distinct domains ────────────────────
    let mut q = industry.to_string();
    if let Some(loc) = location {
        q.push(' ');
        q.push_str(loc);
    }
    let lang = if req.locale == "fr" { "fr" } else { "en" };
    let sq = SearchQuery {
        query: format!("\"{}\" -careers -jobs", q.trim()),
        location: location.map(|s| s.to_string()),
        count: 12,
        time_range: None,
        language: Some(lang.to_string()),
    };
    let results = state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await.map_err(|e| {
        ApiError::ExternalService(format!("search KO: {}", e))
    })?;

    let mut leads: Vec<LeadSample> = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    for r in results {
        if leads.len() >= 3 {
            break;
        }
        let Some(host) = normalize_host(&r.url) else { continue };
        if !seen.insert(host.clone()) {
            continue;
        }
        let snippet = if r.description.len() > 240 {
            r.description.chars().take(240).collect::<String>()
        } else {
            r.description.clone()
        };
        leads.push(LeadSample {
            domain: host.clone(),
            name: r.title.trim().to_string(),
            snippet,
            source_url: r.url.clone(),
        });
    }

    let latency_ms = start.elapsed().as_millis() as u64;
    let leads_returned = leads.len() as i32;

    // ── Audit + welcome email (placeholder pour le moment) ──────────────
    // L'envoi de l'email de bienvenue est asynchrone — placeholder pour wiring
    // ultérieur (Resend, Postmark, ou queue interne). On le marque `false`
    // tant que l'intégration n'est pas en place. La row audit garde la trace.
    let welcome_sent = false;
    audit_log(
        &state,
        &email_lower,
        &req.fingerprint,
        Some(&ip),
        Some(cookie_id),
        industry,
        location,
        if leads_returned > 0 { "ok" } else { "pipeline_failed" },
        leads_returned,
        welcome_sent,
    )
    .await;

    Ok(Json(PublicLeadsSampleResponse {
        leads,
        welcome_sent,
        latency_ms,
    })
    .into_response())
}
