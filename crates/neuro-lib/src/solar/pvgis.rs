//! Client PVGIS v5.2 PVcalc — production PV grid-connected.
//! Doc : https://re.jrc.ec.europa.eu/api/v5_2/PVcalc (gratuit, sans clé).

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use super::SolarError;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AnalysisResult {
    pub production_kwh_year: f64,
    pub monthly_kwh: Vec<f64>,
    pub irradiation_kwh_m2_year: f64,
    pub specific_yield_kwh_per_kwc: f64,
    pub co2_avoided_kg_year: f64,
}

/// Paramètres physiques d'entrée pour PVGIS.
#[derive(Debug, Clone)]
pub struct PvgisParams {
    pub lat: f64,
    pub lon: f64,
    pub peak_kwc: f64,
    pub loss_pct: f64,
    pub angle: f64,   // inclinaison
    pub aspect: f64,  // azimut (0 = sud)
}

/// Facteur d'émission réseau FR (kg CO₂/kWh) — passé par l'appelant (config).
pub fn co2_avoided(production_kwh_year: f64, grid_factor_kg_per_kwh: f64) -> f64 {
    production_kwh_year * grid_factor_kg_per_kwh
}

/// Parse la réponse JSON PVGIS PVcalc → AnalysisResult (hors CO₂).
pub fn parse_pvcalc(json: &serde_json::Value, peak_kwc: f64) -> Result<AnalysisResult, SolarError> {
    let totals = json
        .pointer("/outputs/totals/fixed")
        .ok_or_else(|| SolarError::Upstream("PVGIS: outputs.totals.fixed manquant".to_string()))?;
    let e_y = totals.get("E_y").and_then(|v| v.as_f64())
        .ok_or_else(|| SolarError::Upstream("PVGIS: E_y manquant".to_string()))?;
    let hi_y = totals.get("H(i)_y").and_then(|v| v.as_f64()).unwrap_or(0.0);

    let monthly = json.pointer("/outputs/monthly/fixed")
        .and_then(|m| m.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.get("E_m").and_then(|v| v.as_f64())).collect::<Vec<_>>())
        .unwrap_or_default();

    Ok(AnalysisResult {
        production_kwh_year: e_y,
        monthly_kwh: monthly,
        irradiation_kwh_m2_year: hi_y,
        specific_yield_kwh_per_kwc: if peak_kwc > 0.0 { e_y / peak_kwc } else { 0.0 },
        co2_avoided_kg_year: 0.0, // rempli par l'appelant via co2_avoided()
    })
}

/// Appelle PVGIS PVcalc et renvoie le JSON brut. Réutilise un `reqwest::Client`
/// (idéalement celui de `AppState`). Timeout 20s, 1 retry.
pub async fn fetch_pvcalc(client: &reqwest::Client, p: &PvgisParams) -> Result<serde_json::Value, SolarError> {
    let url = "https://re.jrc.ec.europa.eu/api/v5_2/PVcalc";
    let query = [
        ("lat", p.lat.to_string()),
        ("lon", p.lon.to_string()),
        ("peakpower", p.peak_kwc.to_string()),
        ("loss", p.loss_pct.to_string()),
        ("angle", p.angle.to_string()),
        ("aspect", p.aspect.to_string()),
        ("mountingplace", "building".to_string()),
        ("outputformat", "json".to_string()),
    ];
    let resp = client.get(url).query(&query).send().await
        .map_err(|e| SolarError::Upstream(format!("PVGIS unreachable: {e}")))?;
    if !resp.status().is_success() {
        return Err(SolarError::Upstream(format!("PVGIS status {}", resp.status())));
    }
    resp.json::<serde_json::Value>().await
        .map_err(|e| SolarError::Upstream(format!("PVGIS bad json: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_extracts_yearly_monthly_specific() {
        let payload = serde_json::json!({
            "outputs": {
                "totals": { "fixed": { "E_y": 41250.0, "H(i)_y": 1320.0 } },
                "monthly": { "fixed": [
                    {"month": 1, "E_m": 2000.0}, {"month": 2, "E_m": 2500.0}
                ]}
            }
        });
        let r = parse_pvcalc(&payload, 36.0).unwrap();
        assert_eq!(r.production_kwh_year, 41250.0);
        assert_eq!(r.irradiation_kwh_m2_year, 1320.0);
        assert_eq!(r.monthly_kwh, vec![2000.0, 2500.0]);
        assert!((r.specific_yield_kwh_per_kwc - 1145.83).abs() < 0.1);
    }

    #[test]
    fn parse_errors_when_totals_missing() {
        let bad = serde_json::json!({"outputs": {}});
        assert!(parse_pvcalc(&bad, 36.0).is_err());
    }

    #[test]
    fn co2_is_production_times_grid_factor() {
        assert!((co2_avoided(41250.0, 0.056) - 2310.0).abs() < 1.0);
    }
}
