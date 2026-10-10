//! Estimation de la surface de toiture exploitable + kWc, et géocodage repli.
//! Source emprise : OSM Overpass (polygone bâtiment au point lat/lon).
//! Source géocodage repli : BAN (api-adresse.data.gouv.fr), gratuit FR.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use super::SolarError;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct FootprintEstimate {
    pub footprint_m2: f64,
    pub usable_surface_m2: f64,
    pub peak_kwc: f64,
    /// "osm" | "manual_required"
    pub source: String,
}

/// Aire d'un polygone lat/lon (m²) via formule du lacet + correction
/// cosinus de latitude (approx. equirectangulaire, suffisante à l'échelle bât.).
pub fn polygon_area_m2(coords: &[(f64, f64)]) -> f64 {
    if coords.len() < 3 { return 0.0; }
    let lat0 = coords[0].0.to_radians();
    let m_per_deg_lat = 111_320.0;
    let m_per_deg_lon = 111_320.0 * lat0.cos();
    let pts: Vec<(f64, f64)> = coords.iter()
        .map(|(la, lo)| (lo * m_per_deg_lon, la * m_per_deg_lat))
        .collect();
    let mut area = 0.0;
    for i in 0..pts.len() {
        let (x1, y1) = pts[i];
        let (x2, y2) = pts[(i + 1) % pts.len()];
        area += x1 * y2 - x2 * y1;
    }
    (area / 2.0).abs()
}

/// footprint → surface exploitable → kWc.
pub fn estimate_from_footprint(footprint_m2: f64, exploitable_factor: f64, kwc_per_m2: f64) -> FootprintEstimate {
    let usable = footprint_m2 * exploitable_factor;
    FootprintEstimate {
        footprint_m2,
        usable_surface_m2: usable,
        peak_kwc: usable * kwc_per_m2,
        source: "osm".to_string(),
    }
}

/// Récupère le 1er polygone bâtiment OSM contenant/à proximité du point.
/// Renvoie None si rien trouvé (→ l'appelant met source = "manual_required").
pub async fn fetch_building_footprint(client: &reqwest::Client, lat: f64, lon: f64) -> Result<Option<f64>, SolarError> {
    // Overpass : bâtiments dans un rayon de 30 m, on prend le plus grand.
    let q = format!(
        "[out:json][timeout:15];way(around:30,{lat},{lon})[\"building\"];out geom;"
    );
    // Overpass public exige un GET avec Accept JSON + User-Agent : un POST sans
    // ces headers est rejeté en 406. On reste tolérant : l'endpoint public est
    // capricieux (406/429/504, parfois HTML), et un échec d'emprise n'est PAS
    // fatal — on renvoie None (→ l'appelant met source = "manual_required")
    // plutôt que de faire échouer toute l'estimation.
    let resp = client
        .get("https://overpass-api.de/api/interpreter")
        .query(&[("data", q.as_str())])
        .header(reqwest::header::ACCEPT, "application/json")
        .header(reqwest::header::USER_AGENT, "Allax-Solar/1.0 (+https://allax.fr)")
        .send().await;
    let resp = match resp {
        Ok(r) if r.status().is_success() => r,
        _ => return Ok(None), // unreachable / 406 / 504 / HTML → pas d'emprise
    };
    let json = match resp.json::<serde_json::Value>().await {
        Ok(v) => v,
        Err(_) => return Ok(None), // corps non-JSON → pas d'emprise
    };
    let mut best = 0.0_f64;
    if let Some(elems) = json.get("elements").and_then(|e| e.as_array()) {
        for el in elems {
            if let Some(geom) = el.get("geometry").and_then(|g| g.as_array()) {
                let coords: Vec<(f64, f64)> = geom.iter()
                    .filter_map(|p| Some((p.get("lat")?.as_f64()?, p.get("lon")?.as_f64()?)))
                    .collect();
                let a = polygon_area_m2(&coords);
                if a > best { best = a; }
            }
        }
    }
    Ok(if best > 0.0 { Some(best) } else { None })
}

/// Géocodage repli BAN : adresse → (lat, lon). None si non résolu.
pub async fn geocode_ban(client: &reqwest::Client, address: &str) -> Result<Option<(f64, f64)>, SolarError> {
    let resp = client.get("https://api-adresse.data.gouv.fr/search/")
        .query(&[("q", address), ("limit", "1")])
        .send().await
        .map_err(|e| SolarError::Upstream(format!("BAN unreachable: {e}")))?;
    let json = resp.json::<serde_json::Value>().await
        .map_err(|e| SolarError::Upstream(format!("BAN bad json: {e}")))?;
    let coords = json.pointer("/features/0/geometry/coordinates")
        .and_then(|c| c.as_array())
        .and_then(|c| Some((c.get(1)?.as_f64()?, c.get(0)?.as_f64()?))); // GeoJSON = [lon, lat]
    Ok(coords)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn square_100m_side_is_about_10000m2() {
        // carré ~100m de côté autour de lat 48.85
        let d_lat = 100.0 / 111_320.0;
        let d_lon = 100.0 / (111_320.0 * 48.85_f64.to_radians().cos());
        let sq = vec![
            (48.85, 2.35),
            (48.85, 2.35 + d_lon),
            (48.85 + d_lat, 2.35 + d_lon),
            (48.85 + d_lat, 2.35),
        ];
        let a = polygon_area_m2(&sq);
        assert!((a - 10_000.0).abs() < 50.0, "got {a}");
    }

    #[test]
    fn estimate_applies_factors() {
        let e = estimate_from_footprint(1000.0, 0.65, 0.18);
        assert_eq!(e.usable_surface_m2, 650.0);
        assert!((e.peak_kwc - 117.0).abs() < 0.01);
        assert_eq!(e.source, "osm");
    }
}
