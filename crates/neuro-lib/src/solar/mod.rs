//! Solar Intelligence — analyse PVGIS + simulation économique FR.
//!
//! Cœur de calcul PUR (aucune dépendance à `AppState` ni à axum) extrait de
//! `neuro-api` pour être partagé avec `neuro-worker` (batch — Task 8). Le
//! seul IO est un `reqwest::Client` local instancié à la demande.
pub mod economics;
pub mod pvgis;
pub mod footprint;

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use economics::{simulate, Assumptions, Simulation};
use footprint::{estimate_from_footprint, fetch_building_footprint, geocode_ban};
use pvgis::{co2_avoided, fetch_pvcalc, parse_pvcalc, AnalysisResult, PvgisParams};

// ─────────────────────────────────────────────────────────────────────────────
// Erreur partagée (remplace `crate::error::ApiError` côté neuro-api)
// ─────────────────────────────────────────────────────────────────────────────

/// Erreur du moteur solaire, indépendante de la couche HTTP.
///
/// `neuro-api` mappe ces variantes vers son `ApiError` :
/// `Upstream` → 502 `ExternalService`, `BadInput` → 400 `BadRequest`.
#[derive(Debug, thiserror::Error)]
pub enum SolarError {
    /// Service externe (PVGIS / Overpass / BAN) injoignable ou réponse invalide.
    #[error("solar upstream error: {0}")]
    Upstream(String),
    /// Entrée invalide (lat/lon hors bornes, adresse non géocodable, etc.).
    #[error("solar bad input: {0}")]
    BadInput(String),
}

// ─────────────────────────────────────────────────────────────────────────────
// DTOs requête/réponse
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarInput {
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    pub address: Option<String>,
    pub peak_kwc: Option<f64>,
    pub surface_m2: Option<f64>,
    #[serde(default)]
    pub tilt: Option<f64>,
    #[serde(default = "default_aspect")]
    pub azimuth: f64,
    #[serde(default = "default_loss")]
    pub system_loss_pct: f64,
    #[serde(default = "default_exploitable")]
    pub exploitable_factor: f64,
    #[serde(default = "default_kwc_per_m2")]
    pub kwc_per_m2: f64,
    /// Facteur d'émission réseau FR (kg CO₂/kWh).
    #[serde(default = "default_grid_factor")]
    pub grid_factor_kg_per_kwh: f64,
}
fn default_aspect() -> f64 {
    0.0
}
fn default_loss() -> f64 {
    14.0
}
fn default_exploitable() -> f64 {
    0.65
}
fn default_kwc_per_m2() -> f64 {
    0.18
}
fn default_grid_factor() -> f64 {
    0.056
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ResolvedInput {
    pub lat: f64,
    pub lon: f64,
    pub surface_m2: f64,
    pub peak_kwc: f64,
    pub tilt: f64,
    pub azimuth: f64,
    /// "provided" | "geocoded" | "estimated" | "manual_required"
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AnalyzeResponse {
    pub input: ResolvedInput,
    pub analysis: AnalysisResult,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateRequest {
    pub peak_kwc: f64,
    pub production_kwh_year: f64,
    pub surface_m2: f64,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateResponse {
    pub simulation: Simulation,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EstimateRequest {
    #[serde(flatten)]
    pub input: SolarInput,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EstimateResponse {
    pub input: ResolvedInput,
    pub analysis: AnalysisResult,
    pub simulation: Simulation,
}

// ─────────────────────────────────────────────────────────────────────────────
// Résolution des entrées (lat/lon/surface/kWc)
// ─────────────────────────────────────────────────────────────────────────────

/// Résout lat/lon (géocode si besoin) et surface/kWc (estime si besoin).
///
/// PUR : instancie un `reqwest::Client` local (aucun état partagé requis).
pub async fn resolve_input(input: &SolarInput) -> Result<ResolvedInput, SolarError> {
    let client = reqwest::Client::new();

    // 1) lat/lon
    let (lat, lon, mut source) = match (input.lat, input.lon) {
        (Some(la), Some(lo)) => (la, lo, "provided".to_string()),
        _ => {
            let addr = input
                .address
                .as_deref()
                .ok_or_else(|| SolarError::BadInput("lat/lon ou address requis".to_string()))?;
            let (la, lo) = geocode_ban(&client, addr)
                .await?
                .ok_or_else(|| SolarError::BadInput("adresse non géocodable".to_string()))?;
            (la, lo, "geocoded".to_string())
        }
    };
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return Err(SolarError::BadInput("coordonnées hors bornes".to_string()));
    }

    // 2) surface / kWc
    let (surface_m2, peak_kwc) = match (input.surface_m2, input.peak_kwc) {
        (_, Some(kwc)) if kwc > 0.0 => (
            input.surface_m2.unwrap_or(kwc / input.kwc_per_m2.max(0.0001)),
            kwc,
        ),
        (Some(s), _) if s > 0.0 => (s, s * input.kwc_per_m2),
        _ => match fetch_building_footprint(&client, lat, lon).await? {
            Some(fp) => {
                let e = estimate_from_footprint(fp, input.exploitable_factor, input.kwc_per_m2);
                source = "estimated".to_string();
                (e.usable_surface_m2, e.peak_kwc)
            }
            None => {
                source = "manual_required".to_string();
                (0.0, 0.0)
            }
        },
    };

    Ok(ResolvedInput {
        lat,
        lon,
        surface_m2,
        peak_kwc,
        tilt: input
            .tilt
            .unwrap_or(if input.azimuth == 0.0 { 35.0 } else { 30.0 }),
        azimuth: input.azimuth,
        source,
    })
}

// ─────────────────────────────────────────────────────────────────────────────
// Logique d'analyse factorisée (réutilisable par le worker batch — Task 8)
// ─────────────────────────────────────────────────────────────────────────────

/// Cœur de l'analyse PVGIS, sans état HTTP : réutilisable par le handler et par
/// le worker batch (Task 8). Résout les entrées, appelle PVGIS, parse et
/// renseigne le CO₂ évité.
pub async fn analyze_inner(input: SolarInput) -> Result<AnalyzeResponse, SolarError> {
    let resolved = resolve_input(&input).await?;
    if resolved.peak_kwc <= 0.0 {
        return Err(SolarError::BadInput(
            "surface/kWc indéterminés (source manual_required) — fournir surface_m2 ou peak_kwc"
                .to_string(),
        ));
    }
    let params = PvgisParams {
        lat: resolved.lat,
        lon: resolved.lon,
        peak_kwc: resolved.peak_kwc,
        loss_pct: input.system_loss_pct,
        angle: resolved.tilt,
        aspect: resolved.azimuth,
    };
    let client = reqwest::Client::new();
    let raw = fetch_pvcalc(&client, &params).await?;
    let mut analysis = parse_pvcalc(&raw, resolved.peak_kwc)?;
    analysis.co2_avoided_kg_year =
        co2_avoided(analysis.production_kwh_year, input.grid_factor_kg_per_kwh);
    Ok(AnalyzeResponse {
        input: resolved,
        analysis,
    })
}

/// Compose analyse + simulation + score (utilisé par le handler `estimate` et
/// réutilisable par le worker batch).
pub async fn estimate(
    input: SolarInput,
    assumptions: &Assumptions,
) -> Result<EstimateResponse, SolarError> {
    use economics::apply_score;
    let analyze = analyze_inner(input).await?;
    let mut sim = simulate(
        analyze.input.peak_kwc,
        analyze.analysis.production_kwh_year,
        assumptions,
    );
    apply_score(
        &mut sim,
        analyze.analysis.production_kwh_year,
        analyze.input.surface_m2,
        assumptions,
    );
    Ok(EstimateResponse {
        input: analyze.input,
        analysis: analyze.analysis,
        simulation: sim,
    })
}
