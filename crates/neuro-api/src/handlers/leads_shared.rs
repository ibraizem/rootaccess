//! Module partagé entre `/v1/leads/*` et `/v2/leads/*` — Pipeline Lead-Gen.
//!
//! Centralise les DTOs (union v1+v2), helpers, et handlers internes pour
//! éliminer le copy-paste entre `leads.rs` et `leads_v2.rs`.
//!
//! ## Différences v1 ↔ v2
//!
//! | Aspect                | v1                               | v2                            |
//! |-----------------------|----------------------------------|-------------------------------|
//! | Coût par contact      | `LEADS_PER_CONTACT_EUR` (0.02)   | `PREMIUM_LEADS_PER_CONTACT_EUR` (0.25) | `PREMIUM_PLUS_LEADS_PER_CONTACT_EUR` (0.40) |
//! | API prefix            | `/v1/leads`                      | `/v2/leads`                   |
//! | Redis `api_version`   | absent                           | `"v2"`                        |
//! | Pipeline extra        | —                                | value_proposition, key_decision_makers, LinkedIn dorking |
//! | `CompanyEnriched`     | sans `value_proposition`         | avec `value_proposition`      |
//! | `LeadContact`         | sans `role`                      | avec `role`                   |
//!
//! ## Architecture
//!
//! ```ignore
//! leads_shared.rs          ← DTOs union + helpers + inner handlers
//!     ↕ appels internes
//! leads.rs / leads_v2.rs  ← thin wrappers utoipa + LeadsConfig
//! ```

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::handlers::fetch_strategy::{fetch_with_fallback, FetchStrategy};
use crate::handlers::maps;
use crate::middleware::auth::Claims;
use crate::models::{AppState, MapsSearchRequest};
use neuro_lib::web_search::SearchQuery;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use neuro_lib::lead_extractor::LeadExtractor;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::Row;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Instant;
use tracing::{info, instrument, warn};
use url::Url;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

// ─────────────────────────────────────────────────────────────────────────────
// LeadsConfig — paramètres de différenciation v1 / v2
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy)]
pub struct LeadsConfig {
    pub per_contact_cost: f64,
    pub api_prefix: &'static str,
    pub is_premium: bool,
    pub api_version: Option<&'static str>,
}

impl LeadsConfig {
    pub const fn v1() -> Self {
        Self {
            per_contact_cost: crate::pricing::LEADS_PER_CONTACT_EUR,
            api_prefix: "/v1/leads",
            is_premium: false,
            api_version: None,
        }
    }

    pub const fn v2() -> Self {
        Self {
            per_contact_cost: crate::pricing::PREMIUM_LEADS_PER_CONTACT_EUR,
            api_prefix: "/v2/leads",
            is_premium: true,
            api_version: Some("v2"),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// DTOs — Discover
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LeadsDiscoverRequest {
    #[validate(length(min = 2, max = 120))]
    pub industry: String,
    #[validate(length(max = 120))]
    pub location: Option<String>,
    #[serde(default)]
    pub keywords: Option<Vec<String>>,
    #[serde(default = "default_discover_limit")]
    pub limit: u32,
    #[serde(default = "default_country")]
    pub language: String,
    #[serde(default)]
    pub include_web: bool,
}

fn default_discover_limit() -> u32 { 30 }
fn default_country() -> String { "fr".to_string() }

#[derive(Debug, Serialize, ToSchema)]
pub struct DiscoverSources {
    pub maps_count: usize,
    pub search_count: usize,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct DiscoverDomain {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub google_maps: Option<GoogleMapsData>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct LeadsDiscoverResponse {
    pub domains: Vec<DiscoverDomain>,
    pub total: usize,
    pub sources: DiscoverSources,
    pub latency_ms: u64,
}

// ─────────────────────────────────────────────────────────────────────────────
// DTOs — Extract
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LeadsExtractRequest {
    #[validate(url)]
    pub domain: String,
    #[serde(default)]
    pub contact_types: Option<Vec<String>>,
    #[serde(default = "default_max_pages")]
    pub max_pages_to_crawl: u32,
    pub country: Option<String>,
    #[serde(default)]
    pub stealth: bool,
    #[serde(default)]
    pub score_context: Option<crate::scoring::ScoreContext>,
    #[serde(default = "default_use_dedup")]
    pub use_dedup: bool,
    #[serde(default = "default_max_cache_age_secs")]
    pub max_cache_age_secs: i64,
    #[serde(default)]
    pub export_to: Option<LeadsExportTarget>,
    /// Rôles ciblés à chasser via recherche publique (v2 premium), ex ["directeur technique"].
    #[serde(default)]
    pub target_roles: Option<Vec<String>>,
}

fn default_use_dedup() -> bool { true }
fn default_max_cache_age_secs() -> i64 { 7 * 24 * 3600 }

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct LeadsExportTarget {
    pub connector_id: Uuid,
    #[serde(default)]
    pub format: Option<crate::connectors::config::Format>,
    #[serde(default)]
    pub filename: Option<String>,
}

impl LeadsExtractRequest {
    fn check_proxy_hint(&self) {
        if let Some(cc) = self.country.as_deref().filter(|c| !c.is_empty()) {
            if crate::pilot::proxy_for_country(cc).is_none() {
                warn!(
                    "leads/extract: country='{}' demandé mais OBSCURA_PROXY_{} non configuré — fallback direct",
                    cc, cc.to_uppercase()
                );
            }
        }
    }
}

fn default_max_pages() -> u32 { 8 }

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct CompanyEnriched {
    pub name: Option<String>,
    pub website: Option<String>,
    pub industry: Option<String>,
    pub size_hint: Option<String>,
    pub logo_url: Option<String>,
    pub favicon_url: Option<String>,
    pub og_image: Option<String>,
    pub brand_colors: Vec<String>,
    pub fonts: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legal_form: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capital: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub google_rating: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub google_review_count: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub siren: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub denomination_legale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dirigeant: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code_naf: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tranche_effectifs: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub categorie_entreprise: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date_creation: Option<String>,
    /// Proposition de valeur extraite par LLM (v2 premium).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value_proposition: Option<String>,
}

/// Un champ enrichi avec sa provenance et sa confiance.
#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct EnrichedField {
    pub value: String,
    /// Source : mentions_legales | google_maps | insee | pappers | societe_com | pjpro | datalegal
    pub source: String,
    /// 0.0..1.0 — confiance dans la valeur (1.0 = autoritaire INSEE/SIREN exact).
    pub confidence: f32,
}

/// Bloc d'enrichissement firmographique (V2 premium uniquement).
#[derive(Debug, Serialize, Deserialize, ToSchema, Clone, Default)]
pub struct EnrichmentBlock {
    /// `true` si le SIREN est confirmé (exact), `false` si match flou non garanti.
    pub siren_confirmed: bool,
    /// Sources effectivement consultées et ayant contribué.
    pub sources_used: Vec<String>,
    /// Champs clés avec provenance : siren, dirigeant, email, telephone, denomination_legale…
    pub fields: std::collections::BTreeMap<String, EnrichedField>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone, Default)]
pub struct LeadContact {
    pub name: Option<String>,
    /// Rôle / poste dans l'entreprise (v2 premium).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub linkedin: Option<String>,
    pub social_links: Vec<String>,
    pub siret: Option<String>,
    pub siren: Option<String>,
    pub address: Option<String>,
    pub activity_code: Option<String>,
    pub activity_label: Option<String>,
    pub source_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legal_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legal_form: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rcs_number: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tva_number: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capital: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub director_name: Option<String>,
    /// Statut de délivrabilité (v2 premium) : deliverable | risky | invalid | unknown.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_confidence: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_is_role: Option<bool>,
    /// `true` si ce contact est un décideur résolu (v2 premium).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub is_decision_maker: bool,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct GoogleMapsData {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub rating: Option<f32>,
    pub review_count: Option<u32>,
    pub google_maps_url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub categories: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verified_address: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verified_phone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lat: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lng: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hours_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price_range: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub place_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub top_reviews: Vec<ReviewSummary>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct ReviewSummary {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rating: Option<f32>,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub date_text: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct LeadSignals {
    pub tech_stack: Vec<String>,
    pub is_hiring: bool,
    pub social_links: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub intent_score: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub industry_fit_score: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size_fit_score: Option<f32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub intent_signals: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub signals_evidence: Vec<SignalEvidence>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub timed_signals: Vec<TimedSignal>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signal_freshness: Option<Recency>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct SignalEvidence {
    pub signal: String,
    pub snippet: String,
}

/// Un numéro de téléphone trouvé pour un lead, avec sa provenance.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PhoneHit {
    pub number: String,
    /// google_maps | pagesjaunes | pagesblanches | site
    pub source: String,
    /// etablissement | standard | direct_annuaire
    pub kind: String,
    pub confidence: f32,
    /// `true` si attaché après garde anti-homonyme (nom+ville cohérents).
    pub confirmed: bool,
}

/// Récence d'un signal d'intention daté.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Recency { Hot, Warm, Aging, RecentUnknown, Cold }

/// Signal d'intention daté, issu du fan-out de recherche (v2 premium).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct TimedSignal {
    /// Type de signal (taxonomie IntentSignal, stringifiée) : funding|acquisition|hiring|…
    pub signal: String,
    pub snippet: String,
    pub source_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    pub recency: Recency,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ExtractStats {
    pub pages_discovered: usize,
    pub pages_crawled: usize,
    pub contacts_found: usize,
    pub latency_ms: u64,
    pub cost: f64,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct LeadsExtractResponse {
    pub domain: String,
    pub company: CompanyEnriched,
    pub contacts: Vec<LeadContact>,
    pub signals: LeadSignals,
    pub stats: ExtractStats,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub google_maps: Option<GoogleMapsData>,
    #[serde(default)]
    pub from_cache: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cache_age_seconds: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub export_result: Option<crate::connectors::PushResult>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enrichment: Option<EnrichmentBlock>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub already_in_crm: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority_score: Option<f32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub phones: Vec<PhoneHit>,
}

// ─────────────────────────────────────────────────────────────────────────────
// DTOs — Jobs
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, Serialize, Clone, ToSchema)]
pub struct LeadJobQuery {
    #[validate(length(min = 2, max = 200))]
    pub query: String,
    pub city: Option<String>,
    pub activity: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LeadsJobCreateRequest {
    #[validate(length(min = 1, max = 200))]
    pub queries: Vec<LeadJobQuery>,
    #[serde(default = "default_max_leads_per_query")]
    pub max_leads_per_query: u32,
    #[serde(default = "default_country")]
    pub language: String,
    #[serde(default)]
    pub export_to: Option<LeadsExportTarget>,
    /// ICP optionnel (parité avec `/v2/leads/extract`). Propagé dans
    /// `leads.data.score_context` par le worker, puis lu par le
    /// `leads_export_sweeper` (branche premium) pour orienter le scoring.
    #[serde(default)]
    pub score_context: Option<crate::scoring::ScoreContext>,
    /// Rôles cibles pour le harvest par rôle (cap 3, parité avec
    /// `/v2/leads/extract`). Propagé dans `leads.data.target_roles` par le
    /// worker, puis consommé par le sweeper premium.
    #[serde(default)]
    pub target_roles: Option<Vec<String>>,
}

fn default_max_leads_per_query() -> u32 { 20 }

#[derive(Debug, Serialize, ToSchema)]
pub struct LeadsJobCreated {
    pub id: String,
    pub total: usize,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct LeadsJobQueryProgress {
    pub query: String,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub activity: Option<String>,
    #[serde(default)]
    pub contacts_count: i64,
    #[serde(default)]
    pub finished_at: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct LeadsJobStatusDTO {
    pub id: String,
    pub status: String,
    pub total: i32,
    pub completed: i32,
    pub language: String,
    pub max_leads_per_query: i32,
    pub queries: Vec<LeadJobQuery>,
    pub results: Vec<LeadsJobQueryProgress>,
    pub total_cost: f64,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct LeadRowDTO {
    pub id: String,
    pub search_id: String,
    pub source_url: String,
    #[schema(value_type = serde_json::Value)]
    pub data: serde_json::Value,
    pub status: String,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub already_in_crm: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority_score: Option<f32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub phones: Vec<PhoneHit>,
}

#[derive(Debug, Deserialize)]
pub struct ListJobsParams {
    #[serde(default = "default_list_limit")]
    pub limit: i64,
}
fn default_list_limit() -> i64 { 20 }

#[derive(Debug, Deserialize)]
pub struct DrillLeadsParams {
    #[serde(default = "default_drill_page")]
    pub page: i64,
    #[serde(default = "default_drill_size")]
    pub page_size: i64,
}
fn default_drill_page() -> i64 { 1 }
fn default_drill_size() -> i64 { 50 }

// ─────────────────────────────────────────────────────────────────────────────
// Helpers internes
// ─────────────────────────────────────────────────────────────────────────────

fn row_to_job_status(row: &sqlx::postgres::PgRow) -> LeadsJobStatusDTO {
    let id: Uuid = row.try_get("id").unwrap_or_else(|_| Uuid::nil());
    let queries_json: JsonValue = row.try_get("queries").unwrap_or(JsonValue::Array(vec![]));
    let results_json: JsonValue = row.try_get("results").unwrap_or(JsonValue::Array(vec![]));
    let queries: Vec<LeadJobQuery> = serde_json::from_value(queries_json).unwrap_or_default();
    let results: Vec<LeadsJobQueryProgress> = serde_json::from_value(results_json).unwrap_or_default();
    let created: chrono::DateTime<chrono::Utc> = row.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now());
    let updated: chrono::DateTime<chrono::Utc> = row.try_get("updated_at").unwrap_or_else(|_| chrono::Utc::now());
    let completed_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("completed_at").ok();
    LeadsJobStatusDTO {
        id: id.to_string(),
        status: row.try_get("status").unwrap_or_else(|_| "unknown".to_string()),
        total: row.try_get("total").unwrap_or(0),
        completed: row.try_get("completed").unwrap_or(0),
        language: row.try_get("language").unwrap_or_else(|_| "fr".to_string()),
        max_leads_per_query: row.try_get("max_leads_per_query").unwrap_or(20),
        queries,
        results,
        total_cost: row.try_get("total_cost").unwrap_or(0.0),
        created_at: created.to_rfc3339(),
        updated_at: updated.to_rfc3339(),
        completed_at: completed_at.map(|d| d.to_rfc3339()),
    }
}

fn infer_size_hint(
    capital: Option<&str>,
    review_count: Option<u32>,
    is_hiring: bool,
) -> Option<String> {
    let capital_amount = capital.and_then(|c| {
        let digits: String = c.chars()
            .filter(|ch| ch.is_ascii_digit() || *ch == '.')
            .collect();
        digits.parse::<f64>().ok()
    });

    let mut score = 0u32;

    if let Some(cap) = capital_amount {
        if cap >= 1_000_000.0 {
            score += 4;
        } else if cap >= 100_000.0 {
            score += 3;
        } else if cap >= 10_000.0 {
            score += 2;
        } else if cap > 0.0 {
            score += 1;
        }
    }

    if let Some(reviews) = review_count {
        if reviews >= 500 {
            score += 3;
        } else if reviews >= 100 {
            score += 2;
        } else if reviews >= 20 {
            score += 1;
        }
    }

    if is_hiring {
        score += 1;
    }

    match score {
        0 => None,
        1..=2 => Some("1-10".to_string()),
        3..=4 => Some("10-50".to_string()),
        5..=6 => Some("50-200".to_string()),
        _ => Some("200+".to_string()),
    }
}

fn normalize_host(url: &str) -> Option<String> {
    let url = if url.starts_with("http") {
        url.to_string()
    } else {
        format!("https://{}", url)
    };
    let parsed = Url::parse(&url).ok()?;
    let host = parsed.host_str()?.to_lowercase();
    let host = host.strip_prefix("www.").unwrap_or(&host).to_string();
    Some(host)
}

async fn rank_contact_pages(
    state: &Arc<AppState>,
    targets: &[&str],
    candidates: &[String],
    top_k: usize,
) -> anyhow::Result<Vec<usize>> {
    use crate::embeddings::{embed_texts, cosine};
    let mut all_texts: Vec<&str> = Vec::with_capacity(targets.len() + candidates.len());
    all_texts.extend_from_slice(targets);
    for c in candidates.iter() {
        all_texts.push(c.as_str());
    }
    let vecs = embed_texts(state, &all_texts).await?;
    let target_vecs = &vecs[..targets.len()];
    let candidate_vecs = &vecs[targets.len()..];

    let mut scored: Vec<(usize, f32)> = candidate_vecs
        .iter()
        .enumerate()
        .map(|(i, v)| {
            let score = target_vecs
                .iter()
                .map(|t| cosine(v, t))
                .fold(f32::NEG_INFINITY, f32::max);
            (i, score)
        })
        .collect();
    scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    Ok(scored.into_iter().take(top_k).map(|(i, _)| i).collect())
}

fn heuristic_rank(candidates: &[String], top_k: usize) -> Vec<usize> {
    let keywords = [
        "team", "about", "contact", "leadership", "people", "staff", "career",
        "equipe", "qui-sommes-nous", "nous-contacter", "mentions",
    ];
    let mut scored: Vec<(usize, i32)> = candidates
        .iter()
        .enumerate()
        .map(|(i, c)| {
            let lc = c.to_lowercase();
            let score = keywords.iter().filter(|k| lc.contains(*k)).count() as i32;
            (i, score)
        })
        .collect();
    scored.sort_by(|a, b| b.1.cmp(&a.1));
    scored
        .into_iter()
        .filter(|(_, s)| *s > 0)
        .take(top_k)
        .map(|(i, _)| i)
        .collect()
}

async fn push_extract_to_connector(
    state: &Arc<AppState>,
    claims: &Claims,
    target: &LeadsExportTarget,
    response: &LeadsExtractResponse,
) -> Result<crate::connectors::PushResult, ApiError> {
    let records: Vec<serde_json::Value> = response.contacts.iter().map(|c| {
        let mut m = serde_json::Map::new();
        m.insert("domain".into(), serde_json::to_value(&response.domain).unwrap_or_default());
        m.insert("company_name".into(), serde_json::to_value(&response.company.name).unwrap_or_default());
        m.insert("company_website".into(), serde_json::to_value(&response.company.website).unwrap_or_default());
        m.insert("company_industry".into(), serde_json::to_value(&response.company.industry).unwrap_or_default());
        m.insert("company_size_hint".into(), serde_json::to_value(&response.company.size_hint).unwrap_or_default());
        m.insert("company_logo_url".into(), serde_json::to_value(&response.company.logo_url).unwrap_or_default());
        m.insert("company_legal_form".into(), serde_json::to_value(&response.company.legal_form).unwrap_or_default());
        m.insert("company_capital".into(), serde_json::to_value(&response.company.capital).unwrap_or_default());
        m.insert("company_google_rating".into(), serde_json::to_value(&response.company.google_rating).unwrap_or_default());
        m.insert("company_google_review_count".into(), serde_json::to_value(&response.company.google_review_count).unwrap_or_default());
        m.insert("company_value_proposition".into(), serde_json::to_value(&response.company.value_proposition).unwrap_or_default());
        m.insert("name".into(), serde_json::to_value(&c.name).unwrap_or_default());
        m.insert("role".into(), serde_json::to_value(&c.role).unwrap_or_default());
        m.insert("email".into(), serde_json::to_value(&c.email).unwrap_or_default());
        m.insert("phone".into(), serde_json::to_value(&c.phone).unwrap_or_default());
        m.insert("linkedin".into(), serde_json::to_value(&c.linkedin).unwrap_or_default());
        m.insert("social_links".into(), serde_json::to_value(&c.social_links).unwrap_or_default());
        m.insert("siret".into(), serde_json::to_value(&c.siret).unwrap_or_default());
        m.insert("siren".into(), serde_json::to_value(&c.siren).unwrap_or_default());
        m.insert("address".into(), serde_json::to_value(&c.address).unwrap_or_default());
        m.insert("activity_code".into(), serde_json::to_value(&c.activity_code).unwrap_or_default());
        m.insert("activity_label".into(), serde_json::to_value(&c.activity_label).unwrap_or_default());
        m.insert("source_url".into(), serde_json::to_value(&c.source_url).unwrap_or_default());
        m.insert("legal_name".into(), serde_json::to_value(&c.legal_name).unwrap_or_default());
        m.insert("legal_form".into(), serde_json::to_value(&c.legal_form).unwrap_or_default());
        m.insert("rcs_number".into(), serde_json::to_value(&c.rcs_number).unwrap_or_default());
        m.insert("tva_number".into(), serde_json::to_value(&c.tva_number).unwrap_or_default());
        m.insert("capital".into(), serde_json::to_value(&c.capital).unwrap_or_default());
        m.insert("director_name".into(), serde_json::to_value(&c.director_name).unwrap_or_default());
        m.insert("intent_score".into(), serde_json::to_value(&response.signals.intent_score).unwrap_or_default());
        m.insert("industry_fit_score".into(), serde_json::to_value(&response.signals.industry_fit_score).unwrap_or_default());
        m.insert("size_fit_score".into(), serde_json::to_value(&response.signals.size_fit_score).unwrap_or_default());
        m.insert("is_hiring".into(), serde_json::to_value(&response.signals.is_hiring).unwrap_or_default());
        m.insert("intent_signals".into(), serde_json::to_value(&response.signals.intent_signals).unwrap_or_default());
        if let Some(ref gm) = response.google_maps {
            m.insert("google_maps_url".into(), serde_json::to_value(&gm.google_maps_url).unwrap_or_default());
            m.insert("google_maps_category".into(), serde_json::to_value(&gm.category).unwrap_or_default());
            m.insert("google_maps_verified_address".into(), serde_json::to_value(&gm.verified_address).unwrap_or_default());
            m.insert("google_maps_verified_phone".into(), serde_json::to_value(&gm.verified_phone).unwrap_or_default());
            m.insert("google_maps_lat".into(), serde_json::to_value(&gm.lat).unwrap_or_default());
            m.insert("google_maps_lng".into(), serde_json::to_value(&gm.lng).unwrap_or_default());
            m.insert("google_maps_hours".into(), serde_json::to_value(&gm.hours_text).unwrap_or_default());
            m.insert("google_maps_price_range".into(), serde_json::to_value(&gm.price_range).unwrap_or_default());
        }
        serde_json::Value::Object(m)
    }).collect();

    let filename = target.filename.clone().unwrap_or_else(|| {
        format!("leads-{}-{}", response.domain.replace(['/', ':', '?', '#'], "_"),
                chrono::Utc::now().format("%Y%m%dT%H%M%SZ"))
    });

    let req = crate::connectors::PushRequest {
        format: target.format,
        filename,
        records,
        job_id: None,
        job_kind: "leads_extract_sync".to_string(),
    };

    crate::connectors::push(
        &state.db_pool,
        claims.organization_id.clone(),
        target.connector_id,
        state.byok_encryption_key.as_deref(),
        req,
    ).await.map_err(|e| ApiError::ExternalService(e.to_string()))
}

// ─────────────────────────────────────────────────────────────────────────────
// Inner handlers (sans annotations utoipa)
// ─────────────────────────────────────────────────────────────────────────────

pub async fn leads_discover_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsDiscoverRequest>,
    config: LeadsConfig,
) -> Result<Json<LeadsDiscoverResponse>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;
    let start = Instant::now();
    let limit = req.limit.clamp(1, 200);
    let keywords = req.keywords.clone().unwrap_or_default().join(" ");
    let q = if keywords.is_empty() {
        format!("\"{}\" -careers -jobs", req.industry)
    } else {
        format!("\"{}\" {} -careers -jobs", req.industry, keywords.trim())
    };
    let mut domains: Vec<DiscoverDomain> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut maps_count = 0usize;
    let mut search_count = 0usize;

    if let Some(loc) = req.location.as_deref().filter(|l| !l.is_empty()) {
        let map_query = if keywords.is_empty() {
            req.industry.clone()
        } else {
            format!("{} {}", req.industry, keywords)
        };
        let map_req = MapsSearchRequest {
            query: map_query.clone(),
            location: Some(loc.to_string()),
            limit: limit.min(50),
            language: req.language.clone(),
        };
        match maps::scrape_pois(&map_req).await {
            Ok(pois) => {
                maps_count = pois.len();
                for p in pois {
                    let domain_host = p.website.as_deref().and_then(normalize_host);
                    let dedup_key = domain_host.clone().unwrap_or_else(|| p.google_url.clone());
                    if !seen.insert(dedup_key) {
                        if domains.len() >= limit as usize { break; }
                        continue;
                    }
                    let maps_data = GoogleMapsData {
                        name: Some(p.title.clone()),
                        rating: p.rating,
                        review_count: p.review_count,
                        google_maps_url: p.google_url.clone(),
                        category: p.category.clone(),
                        categories: Vec::new(),
                        verified_address: p.address.clone(),
                        verified_phone: p.phone.clone(),
                        lat: p.lat,
                        lng: p.lng,
                        hours_text: p.hours_text.clone(),
                        price_range: p.price_range.clone(),
                        thumbnail_url: p.thumbnail_url.clone(),
                        place_id: None,
                        status: None,
                        top_reviews: Vec::new(),
                    };
                    domains.push(DiscoverDomain { domain: domain_host, google_maps: Some(maps_data) });
                    if domains.len() >= limit as usize { break; }
                }
            }
            Err(e) => warn!("leads/discover: maps tier KO: {}", e),
        }
    }

    if req.include_web && domains.len() < limit as usize {
        let remaining = (limit - domains.len() as u32).min(30) as u8;
        let sq = SearchQuery {
            query: q.clone(),
            location: req.location.clone(),
            count: remaining.max(1),
            time_range: None,
            language: Some(req.language.clone()),
        };
        match state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await {
            Ok(results) => {
                search_count = results.len();
                for r in results {
                    if let Some(host) = normalize_host(&r.url) {
                        if seen.insert(host.clone()) {
                            domains.push(DiscoverDomain {
                                domain: Some(host),
                                google_maps: None,
                            });
                        }
                    }
                    if domains.len() >= limit as usize {
                        break;
                    }
                }
            }
            Err(e) => warn!("leads/discover: search tier KO: {}", e),
        }
    }

    let latency = start.elapsed().as_millis() as u64;
    info!(
        "{}/discover: industry={:?} loc={:?} → {} domains ({} maps, {} search) en {}ms",
        config.api_prefix, req.industry, req.location, domains.len(), maps_count, search_count, latency
    );

    ApiLogger::log_usage(
        state.clone(),
        claims,
        format!("{}/discover", config.api_prefix),
        0,
        0,
        latency as i32,
        0.0,
        200,
    );

    Ok(Json(LeadsDiscoverResponse {
        total: domains.len(),
        sources: DiscoverSources { maps_count, search_count },
        domains,
        latency_ms: latency,
    }))
}

#[instrument(skip(state, claims, req), fields(domain = %req.domain))]
pub async fn leads_extract_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsExtractRequest>,
    config: LeadsConfig,
) -> Result<Json<LeadsExtractResponse>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;
    crate::security::validate_url_not_internal(&req.domain)
        .await
        .map_err(ApiError::Validation)?;
    req.check_proxy_hint();

    if let Some(target) = &req.export_to {
        crate::connectors::assert_connector_exists_and_enabled(
            &state.db_pool,
            claims.organization_id.clone(),
            target.connector_id,
        ).await.map_err(|_| ApiError::Validation(format!(
            "connector_id {} introuvable ou désactivé pour cette organisation",
            target.connector_id
        )))?;
    }

    let start = Instant::now();
    let max_pages = req.max_pages_to_crawl.clamp(1, 20) as usize;
    let normalized = crate::dedup::normalize_domain(&req.domain);
    let dedup_key = crate::dedup::key_with_context(&normalized, req.score_context.as_ref());

    if req.use_dedup {
        match crate::dedup::check_or_insert(
            &state.db_pool,
            &dedup_key,
            claims.organization_id.clone(),
            req.max_cache_age_secs,
        ).await {
            Ok(crate::dedup::DedupHit::Fresh(hit)) => {
                let age = (chrono::Utc::now() - hit.last_seen_at).num_seconds();
                info!(
                    "{}/extract: cache HIT {} (age={}s, hits={}, distinct_orgs={})",
                    config.api_prefix, normalized, age, hit.hit_count, hit.distinct_orgs
                );
                if let Ok(mut cached) = serde_json::from_value::<LeadsExtractResponse>(hit.payload.clone()) {
                    cached.from_cache = true;
                    cached.cache_age_seconds = Some(age);
                    if let Some(target) = &req.export_to {
                        let pushed = push_extract_to_connector(&state, &claims, target, &cached).await;
                        cached.export_result = pushed.ok();
                    }
                    let billed_count = cached.contacts.len() as i32;
                    let cost = (billed_count as f64) * config.per_contact_cost * 0.5;
                    ApiLogger::log_usage(
                        state.clone(),
                        claims,
                        format!("{}/extract", config.api_prefix),
                        0, billed_count,
                        start.elapsed().as_millis() as i32,
                        cost, 200,
                    );
                    return Ok(Json(cached));
                }
                warn!("{}/extract: cache hit mais payload mal-formé pour {}, re-scrape", config.api_prefix, normalized);
            }
            Ok(crate::dedup::DedupHit::Stale(_)) => {
                info!("{}/extract: cache STALE pour {}, re-scrape", config.api_prefix, normalized);
            }
            Ok(crate::dedup::DedupHit::Miss) => {}
            Err(e) => warn!("{}/extract: dedup check KO ({}), pipeline normal", config.api_prefix, e),
        }
    }

    let strategy = if req.stealth {
        FetchStrategy {
            min_content_chars: 800,
            ..FetchStrategy::aggressive()
        }
    } else {
        FetchStrategy::aggressive()
    };
    let homepage = fetch_with_fallback(&req.domain, strategy).await?;

    let base_url = Url::parse(&homepage.url)
        .map_err(|e| ApiError::Validation(format!("URL homepage invalide: {e}")))?;
    let base_host = base_url.host_str().unwrap_or("").to_string();

    let mut internal_links: Vec<(String, String)> = Vec::new();
    let mut seen_links: HashSet<String> = HashSet::new();
    for link in homepage.extraction.content.links.iter() {
        let abs = match Url::parse(&link.href) {
            Ok(u) => u,
            Err(_) => match base_url.join(&link.href) {
                Ok(u) => u,
                Err(_) => continue,
            },
        };
        if abs.host_str().unwrap_or("") != base_host {
            continue;
        }
        let url_str = abs.as_str().to_string();
        if url_str.contains('#') {
            continue;
        }
        if url_str.ends_with(".pdf") || url_str.ends_with(".jpg") || url_str.ends_with(".png")
            || url_str.ends_with(".css") || url_str.ends_with(".js")
        {
            continue;
        }
        if !seen_links.insert(url_str.clone()) {
            continue;
        }
        let label = if link.text.trim().is_empty() {
            abs.path().to_string()
        } else {
            link.text.trim().to_string()
        };
        internal_links.push((url_str, label));
    }

    info!(
        "{}/extract: homepage {} → {} liens internes (tier={:?}, {} chars)",
        config.api_prefix,
        req.domain,
        internal_links.len(),
        homepage.tier_used,
        homepage.content.chars().count()
    );

    let targets: Vec<&str> = vec![
        "team page about people leadership staff",
        "contact email phone address get in touch",
        "about us company who we are",
        "careers hiring jobs",
        "leadership executives founders management",
    ];
    let candidate_labels: Vec<String> = internal_links
        .iter()
        .map(|(url, label)| format!("{} {}", label, url))
        .collect();

    let ranked_indices: Vec<usize> = rank_contact_pages(&state, &targets, &candidate_labels, max_pages)
        .await
        .unwrap_or_else(|e| {
            warn!("leads/extract: embed rank fallback heuristic ({})", e);
            heuristic_rank(&candidate_labels, max_pages)
        });

    let mut top_urls: Vec<String> = ranked_indices
        .into_iter()
        .filter_map(|i| internal_links.get(i).map(|(u, _)| u.clone()))
        .collect();

    let mut extra_legal_added = 0;
    for (url, _) in &internal_links {
        let u_lower = url.to_lowercase();
        if u_lower.contains("mentions-legales")
            || u_lower.contains("mentions_legales")
            || u_lower.contains("/legal")
            || u_lower.contains("/cgv")
            || u_lower.contains("/cgu")
            || u_lower.contains("/terms")
            || u_lower.contains("/privacy")
            || u_lower.contains("confidentialite")
        {
            if !top_urls.contains(url) {
                top_urls.push(url.clone());
                extra_legal_added += 1;
                if extra_legal_added >= 4 {
                    break;
                }
            }
        }
    }

    let scrape_fut = futures::future::join_all(top_urls.iter().map(|u| async {
        let _permit = state.scrape_semaphore.clone().acquire_owned().await.ok();
        let r = fetch_with_fallback(u, FetchStrategy::aggressive()).await;
        (u.clone(), r)
    }));
    let brand_fut = async {
        let html = homepage.html.as_deref().unwrap_or("");
        ra_pilot_core::brand::extract_brand(html, Some(&req.domain))
    };
    let (scraped, brand) = tokio::join!(scrape_fut, brand_fut);

    let extractor = LeadExtractor::new();
    let mut contacts: Vec<LeadContact> = Vec::new();
    let mut seen_emails: HashSet<String> = HashSet::new();
    let mut all_tech: HashSet<String> = HashSet::new();
    let mut social: HashSet<String> = HashSet::new();
    let mut is_hiring = false;
    let mut accumulated_content = String::with_capacity(16_384);

    let mut pages_processed = 0usize;
    let homepage_pair = (req.domain.clone(), Ok::<_, ApiError>(homepage.clone()));
    let all_pages = std::iter::once(homepage_pair).chain(scraped.into_iter());

    for (url, fetch_res) in all_pages {
        let page = match fetch_res {
            Ok(p) => p,
            Err(e) => {
                warn!("leads/extract: scrape KO {} → {:?}", url, e);
                continue;
            }
        };
        pages_processed += 1;

        let html = page.html.as_deref().unwrap_or("");
        let text = if page.content.is_empty() {
            &page.extraction.content.plain_text
        } else {
            &page.content
        };

        let url_lc = url.to_lowercase();
        let text_lc = text.to_lowercase();
        if url_lc.contains("career") || url_lc.contains("/jobs") || text_lc.contains("we're hiring")
            || text_lc.contains("nous recrutons") || text_lc.contains("rejoignez")
        {
            is_hiring = true;
        }

        if accumulated_content.len() < 12_000 {
            accumulated_content.push_str("\n---\n");
            accumulated_content.push_str(&url);
            accumulated_content.push('\n');
            let remaining = 12_000usize.saturating_sub(accumulated_content.len());
            let chunk: String = text.chars().take(remaining).collect();
            accumulated_content.push_str(&chunk);
        }

        let data = match extractor.extract(html, text).await {
            Ok(d) => d,
            Err(e) => {
                warn!("leads/extract: LeadExtractor KO {} → {}", url, e);
                continue;
            }
        };

        if let Some(tech) = &data.extracted_technologies {
            all_tech.extend(tech.iter().cloned());
        }
        if let Some(links) = &data.social_links {
            social.extend(links.iter().cloned());
        }

        let email_key = data
            .email
            .clone()
            .unwrap_or_else(|| format!("page:{}", url));
        if !seen_emails.insert(email_key) {
            continue;
        }

        let linkedin = data
            .social_links
            .as_ref()
            .and_then(|v| v.iter().find(|l| l.contains("linkedin.com")).cloned());

        let socials = data.social_links.clone().unwrap_or_default();

        if let Some(filter) = &req.contact_types {
            let has_email = data.email.is_some();
            let has_phone = data.phone.is_some();
            let has_li = linkedin.is_some();
            let has_siret = data.siret.is_some();
            let pass = filter.iter().any(|t| match t.as_str() {
                "email" => has_email,
                "phone" => has_phone,
                "linkedin" => has_li,
                "siret" => has_siret,
                _ => false,
            });
            if !pass {
                continue;
            }
        }

        if data.email.is_none() && data.phone.is_none() && linkedin.is_none()
            && data.siret.is_none() && socials.is_empty()
        {
            continue;
        }

        contacts.push(LeadContact {
            name: data.name,
            role: data.role,
            email: data.email,
            phone: data.phone,
            linkedin,
            social_links: socials,
            siret: data.siret,
            siren: data.siren,
            address: data.address,
            activity_code: data.activity_code,
            activity_label: data.activity_label,
            source_url: url,
            legal_name: data.legal_name,
            legal_form: data.legal_form,
            rcs_number: data.rcs_number,
            tva_number: data.tva_number,
            capital: data.capital,
            director_name: data.director_name,
            email_status: None,
            email_confidence: None,
            email_is_role: None,
            is_decision_maker: false,
        });
    }

    let agg_legal_form = contacts.iter().find_map(|c| c.legal_form.clone());
    let agg_capital = contacts.iter().find_map(|c| c.capital.clone());

    let maps_data = {
        let company_name = brand.name.clone()
            .or_else(|| homepage.extraction.metadata.site_name.clone())
            .unwrap_or_else(|| req.domain.clone());
        let maps_req = MapsSearchRequest {
            query: company_name,
            location: None,
            limit: 5,
            language: "fr".to_string(),
        };
        match maps::scrape_pois(&maps_req).await {
            Ok(pois) => {
                let domain_host = normalize_host(&req.domain).unwrap_or_default();
                let matched_poi = pois.into_iter().find(|p| {
                    p.website.as_ref()
                        .and_then(|w| normalize_host(w))
                        .map(|h| h == domain_host)
                        .unwrap_or(false)
                });
                matched_poi.map(|p| {
                    GoogleMapsData {
                        name: Some(p.title.clone()),
                        rating: p.rating,
                        review_count: p.review_count,
                        google_maps_url: p.google_url.clone(),
                        category: p.category,
                        categories: Vec::new(),
                        verified_address: p.address,
                        verified_phone: p.phone,
                        lat: p.lat,
                        lng: p.lng,
                        hours_text: p.hours_text,
                        price_range: p.price_range,
                        thumbnail_url: p.thumbnail_url,
                        place_id: None,
                        status: None,
                        top_reviews: Vec::new(),
                    }
                })
            }
            Err(e) => {
                warn!("{}/extract: Maps lookup KO ({}), skip enrichissement", config.api_prefix, e);
                None
            }
        }
    };

    let industry = maps_data.as_ref().and_then(|m| m.category.clone())
        .or_else(|| contacts.iter().find_map(|c| c.activity_label.clone()));

    let size_hint = infer_size_hint(
        agg_capital.as_deref(),
        maps_data.as_ref().and_then(|m| m.review_count),
        is_hiring,
    );

    let mut company = CompanyEnriched {
        name: brand.name.clone().or_else(|| homepage.extraction.metadata.site_name.clone()),
        website: Some(req.domain.clone()),
        industry,
        size_hint,
        logo_url: brand.logo_url.clone(),
        favicon_url: brand.favicon_url.clone(),
        og_image: brand.og_image.clone(),
        brand_colors: brand.colors.iter().map(|c| c.hex.clone()).collect(),
        fonts: brand.fonts.clone(),
        legal_form: agg_legal_form,
        capital: agg_capital,
        google_rating: maps_data.as_ref().and_then(|m| m.rating),
        google_review_count: maps_data.as_ref().and_then(|m| m.review_count),
        siren: None,
        denomination_legale: None,
        dirigeant: None,
        code_naf: None,
        tranche_effectifs: None,
        categorie_entreprise: None,
        date_creation: None,
        value_proposition: None,
    };

    let mut signals = LeadSignals {
        tech_stack: all_tech.into_iter().collect(),
        is_hiring,
        social_links: social.into_iter().collect(),
        intent_score: None,
        industry_fit_score: None,
        size_fit_score: None,
        intent_signals: Vec::new(),
        signals_evidence: Vec::new(),
        timed_signals: Vec::new(),
        signal_freshness: None,
    };

    let lead_summary = serde_json::json!({
        "company": company.name,
        "domain": req.domain,
        "contacts_found": contacts.len(),
        "tech_stack_preview": signals.tech_stack.iter().take(10).cloned().collect::<Vec<_>>(),
        "social_links": signals.social_links,
    }).to_string();
    let mut enrichment_block: Option<EnrichmentBlock> = None;
    let mut resp_already_in_crm: Option<bool> = None;
    let mut resp_priority: Option<f32> = None;
    let mut resp_phones: Vec<PhoneHit> = Vec::new();

    let scoring_fut = crate::scoring::score_lead_with_backend(
        &state,
        &lead_summary,
        &accumulated_content,
        req.score_context.as_ref(),
    );
    let scoring_result = match tokio::time::timeout(
        std::time::Duration::from_secs(12),
        scoring_fut,
    ).await {
        Ok(r) => r,
        Err(_) => {
            warn!("{}/extract: scoring LLM timeout (12s), fallback neutre", config.api_prefix);
            Ok(crate::scoring::LeadScore::neutral())
        }
    };
    match scoring_result {
        Ok(score) => {
            signals.intent_score = Some(score.intent_score);
            signals.industry_fit_score = Some(score.industry_fit_score);
            signals.size_fit_score = Some(score.size_fit_score);
            signals.is_hiring = score.is_hiring;
            signals.intent_signals = score.intent_signals.iter().map(|s| {
                serde_json::to_value(s).ok().and_then(|v| v.as_str().map(String::from))
                    .unwrap_or_else(|| "other".to_string())
            }).collect();
            signals.signals_evidence = score.signals_evidence.into_iter().map(|e| SignalEvidence {
                signal: serde_json::to_value(&e.signal).ok()
                    .and_then(|v| v.as_str().map(String::from))
                    .unwrap_or_else(|| "other".to_string()),
                snippet: e.snippet,
            }).collect();

            // v2 premium extras
            if config.is_premium {
                company.value_proposition = score.value_proposition;
                // Décideurs LLM, fusionnés/enrichis plus bas par resolve_and_enrich (Cluster C).
                let mut llm_dms = score.key_decision_makers;
                if let Some(roles) = req.target_roles.clone() {
                    let cn = company.name.clone().unwrap_or_else(|| req.domain.clone());
                    for role in roles.iter().take(3) {
                        let harvested = crate::handlers::leads_role_harvest::harvest_people_by_role(&state, &cn, &req.domain, role).await;
                        llm_dms.extend(harvested);
                    }
                }

                // ── Téléphones (établissement Maps + annuaire du dirigeant) ──
                if let Some(p) = maps_data
                    .as_ref()
                    .and_then(|gm| gm.verified_phone.as_ref())
                    .filter(|s| !s.is_empty())
                {
                    resp_phones.push(PhoneHit {
                        number: p.clone(),
                        source: "google_maps".into(),
                        kind: "etablissement".into(),
                        confidence: 0.8,
                        confirmed: true,
                    });
                }
                if let Some(dm) = llm_dms.first() {
                    let city = maps_data
                        .as_ref()
                        .and_then(|gm| gm.verified_address.as_deref())
                        .and_then(crate::handlers::leads_phone_finder::locality_from_address)
                        .unwrap_or_default();
                    if !dm.name.trim().is_empty() && !city.is_empty() {
                        let dphones = crate::handlers::leads_phone_finder::find_director_phones(
                            &state, &dm.name, &city,
                        )
                        .await;
                        resp_phones.extend(dphones);
                    }
                }

                // Enrichissement base locale (B2C/B2B) — cascade société→personne.
                {
                    let addr_opt = maps_data.as_ref().and_then(|gm| gm.verified_address.clone());
                    let cp = addr_opt.as_deref().and_then(|a| {
                        regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string()))
                    });
                    let city = addr_opt.as_deref().and_then(crate::handlers::leads_phone_finder::locality_from_address);
                    let dm_name = llm_dms.first().map(|d| d.name.clone());
                    let (pre, no) = match dm_name.as_deref().and_then(|s| s.split_once(' ')) {
                        Some((p, n)) => (Some(p.to_string()), Some(n.to_string())),
                        None => (None, dm_name.clone()),
                    };
                    let raison_sociale: Option<String> = company.name.clone();
                    let hits = crate::handlers::leads_contacts_db::enrich_lookup(
                        &state.db_pool, None, None, raison_sociale.as_deref(),
                        no.as_deref(), pre.as_deref(), cp.as_deref(), city.as_deref(),
                    ).await;
                    for h in &hits { resp_phones.extend(h.phones.clone()); }
                }

                // ── Enrichissement firmographique V2 (Spec 1) ──
                {
                    use crate::handlers::leads_enrich::{enrich_company, EnrichInput, FieldCandidate};
                    let mut seed: Vec<FieldCandidate> = Vec::new();
                    for c in &contacts {
                        if let Some(s) = c.siren.as_ref().filter(|s| !s.is_empty()) {
                            seed.push(FieldCandidate { field: "siren".into(), value: s.clone(), source: "mentions_legales".into(), confidence: 1.0 });
                        }
                        if let Some(e) = c.email.as_ref().filter(|s| !s.is_empty()) {
                            seed.push(FieldCandidate { field: "email".into(), value: e.clone(), source: "mentions_legales".into(), confidence: 0.9 });
                        }
                        if let Some(p) = c.phone.as_ref().filter(|s| !s.is_empty()) {
                            seed.push(FieldCandidate { field: "telephone".into(), value: p.clone(), source: "mentions_legales".into(), confidence: 0.9 });
                        }
                        if let Some(d) = c.director_name.as_ref().filter(|s| !s.is_empty()) {
                            seed.push(FieldCandidate { field: "dirigeant".into(), value: d.clone(), source: "mentions_legales".into(), confidence: 0.8 });
                        }
                    }
                    if let Some(gm) = &maps_data {
                        if let Some(p) = gm.verified_phone.as_ref().filter(|s| !s.is_empty()) {
                            seed.push(FieldCandidate { field: "telephone".into(), value: p.clone(), source: "google_maps".into(), confidence: 0.85 });
                        }
                    }
                    let locality = maps_data.as_ref().and_then(|gm| gm.verified_address.clone());
                    let input = EnrichInput {
                        company_name: company.name.clone(),
                        siren: seed.iter().find(|c| c.field == "siren").map(|c| c.value.clone()),
                        locality,
                    };
                    let block = enrich_company(&state, input, seed).await;

                    if let Some(f) = block.fields.get("siren")               { company.siren = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("denomination_legale") { company.denomination_legale = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("dirigeant")           { company.dirigeant = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("code_naf")            { company.code_naf = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("tranche_effectifs")   { company.tranche_effectifs = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("categorie_entreprise"){ company.categorie_entreprise = Some(f.value.clone()); }
                    if let Some(f) = block.fields.get("date_creation")       { company.date_creation = Some(f.value.clone()); }

                    enrichment_block = Some(block);
                }

                // ── Décideurs nommés garantis (Cluster C) ──
                crate::handlers::leads_decision_makers::resolve_and_enrich(
                    &state,
                    &mut contacts,
                    llm_dms,
                    company.dirigeant.clone(),
                    &req.domain,
                ).await;

                let company_name = company
                    .name
                    .clone()
                    .unwrap_or_else(|| req.domain.clone());
                let (found, attempted) =
                    crate::handlers::leads_dorking::dork_decision_makers(
                        &mut contacts,
                        &company_name,
                    )
                    .await;
                info!(
                    "{}/extract: dorking LinkedIn {}/{} décideurs enrichis",
                    config.api_prefix, found, attempted
                );

                // ── Vérification de contactabilité des emails (Cluster B) ──
                crate::handlers::leads_enrich::verify_and_annotate_contacts(&state, &mut contacts).await;

                // ── Signaux d'intention datés (Cluster D) ──
                {
                    let cn = company.name.clone().unwrap_or_else(|| req.domain.clone());
                    let timed = crate::handlers::leads_intent::detect_timed_signals(&state, &cn, &req.domain).await;
                    let (boost, freshness) = crate::handlers::leads_intent::freshness_boost(&timed);
                    if let Some(base) = signals.intent_score {
                        signals.intent_score = Some((base + boost).min(1.0));
                    }
                    signals.signal_freshness = freshness;
                    signals.timed_signals = timed;
                }

                // ── Dédup CRM + priorité ICP (Cluster E) ──
                {
                    let dom = crate::dedup::normalize_domain(&req.domain);
                    let siren_opt = company.siren.clone();
                    let sirens: Vec<String> = siren_opt.iter().cloned().collect();
                    let existing = crate::handlers::leads_crm_dedup::check_against_crm(
                        &state, &claims.organization_id, &[dom.clone()], &sirens,
                    ).await;
                    resp_already_in_crm = Some(existing.contains(&dom, siren_opt.as_deref()));

                    let contactability = crate::handlers::leads_crm_dedup::best_contactability(&contacts);
                    resp_priority = Some(crate::handlers::leads_crm_dedup::priority_score(
                        signals.intent_score, signals.industry_fit_score, signals.size_fit_score, contactability,
                    ));
                }
            }
        }
        Err(e) => warn!("{}/extract: scoring LLM KO ({}), fallback heuristique", config.api_prefix, e),
    }

    let latency = start.elapsed().as_millis() as u64;
    let billable = if resp_already_in_crm == Some(true) {
        0
    } else {
        crate::handlers::leads_enrich::billable_contacts(&contacts)
    };
    let cost = (billable as f64) * config.per_contact_cost;

    info!(
        "{}/extract: {} → {} contacts en {}ms (cost €{:.4})",
        config.api_prefix, req.domain, contacts.len(), latency, cost
    );

    ApiLogger::log_usage(
        state.clone(),
        claims.clone(),
        format!("{}/extract", config.api_prefix),
        0,
        billable as i32,
        latency as i32,
        cost,
        200,
    );

    let mut resp = LeadsExtractResponse {
        domain: req.domain.clone(),
        company,
        signals,
        stats: ExtractStats {
            pages_discovered: internal_links.len(),
            pages_crawled: pages_processed,
            contacts_found: billable,
            latency_ms: latency,
            cost,
        },
        contacts,
        google_maps: maps_data,
        from_cache: false,
        cache_age_seconds: None,
        export_result: None,
        enrichment: enrichment_block,
        already_in_crm: resp_already_in_crm,
        priority_score: resp_priority,
        phones: std::mem::take(&mut resp_phones),
    };

    if req.use_dedup {
        if let Ok(payload) = serde_json::to_value(&resp) {
            if let Err(e) = crate::dedup::record_scrape(
                &state.db_pool,
                &dedup_key,
                claims.organization_id.clone(),
                &payload,
                &req.domain,
                None,
            ).await {
                warn!("{}/extract: dedup record KO ({}), pas grave", config.api_prefix, e);
            }
        }
    }

    if let Some(target) = &req.export_to {
        match push_extract_to_connector(&state, &claims, target, &resp).await {
            Ok(push_result) => { resp.export_result = Some(push_result); }
            Err(e) => warn!("{}/extract: connector push KO ({}), ignoré", config.api_prefix, e),
        }
    }

    if !resp.from_cache {
        if let Ok(lead_json) = serde_json::to_value(&resp) {
            neuro_lib::crm_webhook::spawn_push(
                claims.organization_id.clone(),
                None,
                vec![lead_json],
            );
        }
    }

    Ok(Json(resp))
}

#[instrument(skip(state, claims, req), fields(n_queries = req.queries.len()))]
pub async fn leads_jobs_create_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<LeadsJobCreateRequest>,
    config: LeadsConfig,
) -> Result<Response, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;
    let max_leads = req.max_leads_per_query.clamp(1, 100) as i32;
    let total = req.queries.len() as i32;
    let queries_json: JsonValue = serde_json::to_value(&req.queries)
        .map_err(|e| ApiError::Validation(format!("queries serialize: {}", e)))?;

    if let Some(target) = &req.export_to {
        crate::connectors::assert_connector_exists_and_enabled(
            &state.db_pool,
            claims.organization_id.clone(),
            target.connector_id,
        ).await.map_err(|_| ApiError::Validation(format!(
            "connector_id {} introuvable ou désactivé pour cette organisation",
            target.connector_id
        )))?;
    }

    let export_config_json: Option<JsonValue> = match &req.export_to {
        Some(target) => Some(
            serde_json::to_value(target)
                .map_err(|e| ApiError::Validation(format!("export_to serialize: {}", e)))?
        ),
        None => None,
    };

    let id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO leads_jobs
            (organization_id, user_id, queries, max_leads_per_query, language, status, total, export_config)
        VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7)
        RETURNING id
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(queries_json)
    .bind(max_leads)
    .bind(&req.language)
    .bind(total)
    .bind(&export_config_json)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let stream = std::env::var("NEURO_WORKER_STREAM").unwrap_or_else(|_| "neuro:lead-gen:search".to_string());
    let mut conn = state.redis_conn.clone();
    let mut publish_errors = 0usize;
    for (idx, q) in req.queries.iter().enumerate() {
        let search_id = Uuid::new_v4();
        let mut job = serde_json::json!({
            "type": "search",
            "search_id": search_id,
            "organization_id": claims.organization_id.clone(),
            "query": q.query,
            "city": q.city,
            "activity": q.activity,
            "max_leads": max_leads,
            "attempt": 1,
            "max_attempts": 3,
            "leads_job_id": id,
            "leads_job_query_index": idx as i32,
        });
        if let Some(ver) = config.api_version {
            job["api_version"] = serde_json::json!(ver);
        }
        // ICP + rôles cibles : propagés tels quels dans le payload de chaque
        // sous-tâche. Le worker les réinjecte dans `leads.data` au moment de
        // l'INSERT ; le `leads_export_sweeper` (branche premium) les lit pour
        // orienter le scoring (`score_context`) et lancer le harvest par rôle
        // (`target_roles`). Parité avec le pipeline sync `/v2/leads/extract`.
        if let Some(ctx) = &req.score_context {
            job["score_context"] = serde_json::to_value(ctx).unwrap_or(JsonValue::Null);
        }
        if let Some(roles) = &req.target_roles {
            job["target_roles"] = serde_json::to_value(roles).unwrap_or(JsonValue::Null);
        }
        let payload = job.to_string();
        let res: Result<String, _> = redis::cmd("XADD")
            .arg(&stream)
            .arg("MAXLEN")
            .arg("~")
            .arg(100_000)
            .arg("*")
            .arg("data")
            .arg(&payload)
            .query_async(&mut conn)
            .await;
        if let Err(e) = res {
            warn!("leads_jobs: XADD KO query #{}: {}", idx, e);
            publish_errors += 1;
        }
    }

    if publish_errors == req.queries.len() {
        let _ = sqlx::query("UPDATE leads_jobs SET status = 'failed', updated_at = NOW() WHERE id = $1")
            .bind(id)
            .execute(&state.db_pool)
            .await;
        warn!(
            "leads_jobs {}: aucune query publiée sur Redis stream={} (errors={}/{})",
            id, stream, publish_errors, req.queries.len()
        );
        return Err(ApiError::Scraping(format!(
            "Redis publish failed for stream={}", stream
        )));
    }

    let _ = sqlx::query("UPDATE leads_jobs SET status = 'running', updated_at = NOW() WHERE id = $1")
        .bind(id)
        .execute(&state.db_pool)
        .await;

    info!(
        "{}/jobs created id={} total={} stream={} errors={}",
        config.api_prefix, id, total, stream, publish_errors
    );

    Ok((
        StatusCode::ACCEPTED,
        Json(LeadsJobCreated {
            id: id.to_string(),
            total: total as usize,
            status: if publish_errors == 0 { "running".to_string() } else { "partial".to_string() },
        }),
    )
        .into_response())
}

pub async fn leads_jobs_list_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Query(p): Query<ListJobsParams>,
) -> Result<Json<Vec<LeadsJobStatusDTO>>, ApiError> {
    let limit = p.limit.clamp(1, 100);
    let rows = sqlx::query(
        r#"
        SELECT id, queries, language, max_leads_per_query, status, total, completed,
               results, total_cost, created_at, updated_at, completed_at
        FROM leads_jobs
        WHERE organization_id = $1
        ORDER BY created_at DESC
        LIMIT $2
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(limit)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let items: Vec<LeadsJobStatusDTO> = rows.iter().map(row_to_job_status).collect();
    Ok(Json(items))
}

pub async fn leads_jobs_get_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let row = sqlx::query(
        r#"
        SELECT id, organization_id, queries, language, max_leads_per_query, status, total,
               completed, results, total_cost, created_at, updated_at, completed_at
        FROM leads_jobs WHERE id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, "job not found").into_response());
    };
    let org: String = row.try_get("organization_id").map_err(ApiError::Database)?;
    if org != claims.organization_id {
        return Ok((StatusCode::FORBIDDEN, "not your job").into_response());
    }
    let dto = row_to_job_status(&row);
    Ok(Json(dto).into_response())
}

pub async fn leads_jobs_drill_inner(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Query(p): Query<DrillLeadsParams>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let exists: bool = sqlx::query_scalar(
        r#"SELECT EXISTS(SELECT 1 FROM leads_jobs WHERE id = $1 AND organization_id = $2)"#,
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    if !exists {
        return Ok((StatusCode::NOT_FOUND, "job not found").into_response());
    }

    let page = p.page.max(1);
    let size = p.page_size.clamp(1, 200);
    let offset = (page - 1) * size;

    let rows = sqlx::query(
        r#"
        SELECT id, search_id, source_url, data, status::text AS status_txt, created_at
        FROM leads
        WHERE organization_id = $1
          AND leads_job_id = $2
        ORDER BY COALESCE((data->>'priority_score')::float8, 0) DESC, created_at DESC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(claims.organization_id.clone())
    .bind(id)
    .bind(size)
    .bind(offset)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let items: Vec<LeadRowDTO> = rows
        .iter()
        .map(|r| {
            let data_json: JsonValue = r.try_get("data").unwrap_or(JsonValue::Null);
            let id_u: Uuid = r.try_get("id").unwrap_or_else(|_| Uuid::nil());
            let sid: Uuid = r.try_get("search_id").unwrap_or_else(|_| Uuid::nil());
            let url: String = r.try_get("source_url").unwrap_or_default();
            let status: String = r.try_get("status_txt").unwrap_or_else(|_| "new".to_string());
            let created: chrono::DateTime<chrono::Utc> = r.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now());
            let already_in_crm = data_json.get("already_in_crm").and_then(JsonValue::as_bool);
            let priority_score = data_json
                .get("priority_score")
                .and_then(JsonValue::as_f64)
                .map(|v| v as f32);
            let phones = data_json
                .get("phones")
                .and_then(|v| serde_json::from_value::<Vec<PhoneHit>>(v.clone()).ok())
                .unwrap_or_default();
            LeadRowDTO {
                id: id_u.to_string(),
                search_id: sid.to_string(),
                source_url: url,
                data: data_json,
                status,
                created_at: created.to_rfc3339(),
                already_in_crm,
                priority_score,
                phones,
            }
        })
        .collect();

    Ok(Json(items).into_response())
}
