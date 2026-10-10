//! Handler GET /dashboard/usage
//!
//! Usage mensuel de l'organisation courante, scoped par org_id (JWT).
//! Filtres : month (YYYY-MM), api_key_id, model (endpoint pattern).

use axum::{
    extract::{Query, State},
    Json,
};
use std::sync::Arc;
use serde::{Deserialize, Serialize};
use tracing::instrument;
use chrono::{NaiveDate, Datelike};

use crate::middleware::auth::Claims;
use crate::error::ApiError;
use crate::models::AppState;

// ── Request / Response types ──────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct UsageQuery {
    /// Format YYYY-MM (ex: "2026-02")
    pub month: Option<String>,
    /// UUID d'une clé API spécifique (optionnel)
    #[allow(dead_code)]
    pub api_key_id: Option<String>,
    /// Filtre sur l'endpoint (ex: "answer", "scrape", etc.)
    pub model: Option<String>,
}

#[derive(Debug, Serialize, Default)]
pub struct DailyUsage {
    pub date: String,          // YYYY-MM-DD
    pub models_cost: f64,
    pub rootaccess_cost: f64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub requests: i64,
}

#[derive(Debug, Serialize)]
pub struct ModelBreakdown {
    pub model: String,
    pub cost: f64,
    pub requests: i64,
    pub pct: f64,
}

#[derive(Debug, Serialize)]
pub struct UserUsageResponse {
    pub total_cost: f64,
    pub models_cost: f64,
    pub rootaccess_cost: f64,
    pub total_requests: i64,
    pub daily: Vec<DailyUsage>,
    pub by_model: Vec<ModelBreakdown>,
    pub last_updated: String,
}

// ── Handler ───────────────────────────────────────────────────────────────────

/// GET /dashboard/usage — Usage mensuel de l'organisation
#[instrument(skip(state))]
pub async fn usage_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(q): Query<UsageQuery>,
) -> Result<Json<UserUsageResponse>, ApiError> {
    // ── 1. Parse du filtre mois ───────────────────────────────────────────
    let now = chrono::Utc::now();
    let (year, month) = q.month
        .as_deref()
        .and_then(|s| {
            let parts: Vec<&str> = s.split('-').collect();
            if parts.len() == 2 {
                let y: i32 = parts[0].parse().ok()?;
                let m: u32 = parts[1].parse().ok()?;
                if (1..=12).contains(&m) { Some((y, m)) } else { None }
            } else { None }
        })
        .unwrap_or((now.year(), now.month()));

    // Borne inférieure et supérieure du mois
    let start_date = NaiveDate::from_ymd_opt(year, month, 1)
        .ok_or_else(|| ApiError::Validation("Mois invalide".into()))?;
    let end_date = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1)
    }.ok_or_else(|| ApiError::Validation("Mois invalide".into()))?;

    let org_id = claims.organization_id.clone();

    // Filtre endpoint optionnel
    let endpoint_filter = q.model.as_deref().map(|m| format!("%{}%", m));

    // Total requêtes sur le mois
    // Total requêtes et coûts sur le mois
    let (total_requests_opt, total_cost_opt) = sqlx::query_as::<_, (Option<i64>, Option<f64>)>(r#"
        SELECT COUNT(*), SUM(cost) FROM api_logs
        WHERE organization_id = $1
          AND DATE(created_at) >= $2
          AND DATE(created_at) < $3
          AND ($4::text IS NULL OR endpoint ILIKE $4)
    "#)
    .bind(org_id.clone())
    .bind(start_date)
    .bind(end_date)
    .bind(&endpoint_filter)
    .fetch_one(&state.db_pool)
    .await
    .unwrap_or((Some(0), Some(0.0)));

    let total_requests = total_requests_opt.unwrap_or(0);
    let total_cost = total_cost_opt.unwrap_or(0.0);

    // ── 3. Agrégat journalier ─────────────────────────────────────────────
    #[derive(sqlx::FromRow)]
    struct DailyRow {
        day: NaiveDate,
        requests: Option<i64>,
        cost: Option<f64>,
        input: Option<i64>,
        output: Option<i64>,
    }

    let daily_rows: Vec<DailyRow> = sqlx::query_as(r#"
        SELECT
            DATE(created_at) AS day,
            COUNT(*) AS requests,
            SUM(cost) AS cost,
            SUM(input_tokens) AS input,
            SUM(output_tokens) AS output
        FROM api_logs
        WHERE organization_id = $1
          AND DATE(created_at) >= $2
          AND DATE(created_at) < $3
          AND ($4::text IS NULL OR endpoint ILIKE $4)
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    "#)
    .bind(org_id.clone())
    .bind(start_date)
    .bind(end_date)
    .bind(&endpoint_filter)
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default();

    let daily: Vec<DailyUsage> = daily_rows.into_iter().map(|row| {
        let req_count = row.requests.unwrap_or(0);
        let models_c = row.cost.unwrap_or(0.0);
        
        DailyUsage {
            date: row.day.to_string(),
            models_cost: models_c,
            rootaccess_cost: 0.0, // Tout est centralisé dans models_cost ou cost_usd
            input_tokens: row.input.unwrap_or(0),
            output_tokens: row.output.unwrap_or(0),
            requests: req_count,
        }
    }).collect();

    // ── 4. Breakdown par endpoint ("model") ───────────────────────────────
    #[derive(sqlx::FromRow)]
    struct EndpointRow {
        endpoint: String,
        requests: Option<i64>,
        cost: Option<f64>,
    }

    let endpoint_rows: Vec<EndpointRow> = sqlx::query_as(r#"
        SELECT
            endpoint,
            COUNT(*) AS requests,
            SUM(cost) AS cost
        FROM api_logs
        WHERE organization_id = $1
          AND DATE(created_at) >= $2
          AND DATE(created_at) < $3
        GROUP BY endpoint
        ORDER BY requests DESC
        LIMIT 20
    "#)
    .bind(org_id.clone())
    .bind(start_date)
    .bind(end_date)
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default();

    let by_model: Vec<ModelBreakdown> = endpoint_rows.into_iter().map(|row| {
        let reqs = row.requests.unwrap_or(0);
        let cst = row.cost.unwrap_or(0.0);
        let pct = if total_requests > 0 { reqs as f64 / total_requests as f64 * 100.0 } else { 0.0 };
        ModelBreakdown {
            model: row.endpoint.trim_start_matches("/v1/").to_string(),
            cost: cst,
            requests: reqs,
            pct,
        }
    }).collect();

    // ── 5. Totaux ─────────────────────────────────────────────────────────

    Ok(Json(UserUsageResponse {
        total_cost,
        models_cost: total_cost,
        rootaccess_cost: 0.0,
        total_requests,
        daily,
        by_model,
        last_updated: now.to_rfc3339(),
    }))
}
