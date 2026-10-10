//! Chasse de numéros pour le directeur de magasin (V2) : extraction tél FR,
//! requêtes annuaire (Pages Blanches / PagesJaunes), garde anti-homonyme.

use crate::handlers::leads_decision_makers::normalize_name;

/// Extrait les numéros de téléphone français d'un texte (formats 0X… et +33…).
pub fn extract_phones_fr(text: &str) -> Vec<String> {
    let re = regex::Regex::new(r"(?:(?:\+33|0033)\s?[1-9]|0[1-9])(?:[\s.\-]?\d{2}){4}").unwrap();
    let mut out: Vec<String> = Vec::new();
    for m in re.find_iter(text) {
        let raw = m.as_str();
        let digits: String = raw.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
        if !out.contains(&digits) { out.push(digits); }
    }
    out
}

/// Extrait la localité (commune) d'une adresse postale française.
/// Heuristique : la ville suit le code postal à 5 chiffres
/// (`"12 Rue X, 69003 Lyon, France"` → `"Lyon"`). À défaut, prend l'avant-dernier
/// segment séparé par virgule (en ignorant un éventuel `"France"` final).
pub fn locality_from_address(addr: &str) -> Option<String> {
    // 1) ville après un code postal 5 chiffres
    if let Ok(re) = regex::Regex::new(r"\b\d{5}\s+([^,]+)") {
        if let Some(c) = re.captures(addr) {
            let city = c.get(1).map(|m| m.as_str().trim()).unwrap_or("");
            if !city.is_empty() {
                return Some(city.to_string());
            }
        }
    }
    // 2) fallback : dernier segment non-"France"
    let segs: Vec<&str> = addr.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
    for s in segs.iter().rev() {
        if !s.eq_ignore_ascii_case("france") {
            return Some(s.to_string());
        }
    }
    None
}

/// Requête annuaire : `site:<site> "<nom>" <ville>`.
pub fn build_annuaire_query(site: &str, name: &str, city: &str) -> String {
    format!("site:{} \"{}\" {}", site, name, city)
}

/// Garde anti-homonyme : `confirmed` seulement si le texte contient le nom
/// (tokens normalisés >2 chars) ET la ville.
pub fn phone_confirmed(director_name: &str, store_city: &str, page_text: &str) -> bool {
    let page = normalize_name(page_text);
    let name_norm = normalize_name(director_name);
    let name_ok = name_norm.split_whitespace().filter(|t| t.len() > 2).all(|t| page.contains(t));
    let c = normalize_name(store_city);
    let city_ok = !c.is_empty() && page.contains(&c);
    name_ok && city_ok
}

use crate::handlers::leads_shared::PhoneHit;
use crate::handlers::fetch_strategy::fetch_with_fallback;
use crate::models::AppState;
use neuro_lib::scrape_pipeline::FetchStrategy;
use neuro_lib::web_search::SearchQuery;
use std::sync::Arc;
use tracing::warn;

const ANNUAIRE_TTL_SECS: usize = 30 * 24 * 3600;
const ANNUAIRE_SITES: &[&str] = &["pagesblanches.fr", "pagesjaunes.fr"];

fn annuaire_cache_key(name: &str, city: &str) -> String {
    format!("annuaire:{}:{}", normalize_name(name), normalize_name(city))
}

/// Cherche les numéros du directeur via les annuaires (nom+ville), garde
/// anti-homonyme. Best-effort (erreurs tolérées). Caché 30j.
pub async fn find_director_phones(state: &Arc<AppState>, name: &str, city: &str) -> Vec<PhoneHit> {
    if name.trim().is_empty() || city.trim().is_empty() { return Vec::new(); }
    let key = annuaire_cache_key(name, city);
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<Vec<PhoneHit>>(&raw) { return v; }
        }
    }
    let mut hits: Vec<PhoneHit> = Vec::new();
    for site in ANNUAIRE_SITES {
        let sq = SearchQuery {
            query: build_annuaire_query(site, name, city),
            location: None, count: 3, time_range: None, language: Some("fr".to_string()),
        };
        let results = match state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await { Ok(r) => r, Err(_) => continue };
        for r in results.into_iter().take(2) {
            if !r.url.contains(site) { continue; }
            let page = match fetch_with_fallback(&r.url, FetchStrategy::aggressive()).await { Ok(p) => p, Err(_) => continue };
            let text = if page.content.is_empty() { r.description.clone() } else { page.content.clone() };
            let confirmed = phone_confirmed(name, city, &text);
            for number in extract_phones_fr(&text) {
                if hits.iter().any(|h| h.number == number) { continue; }
                hits.push(PhoneHit {
                    number, source: (*site).to_string(), kind: "direct_annuaire".to_string(),
                    confidence: if confirmed { 0.7 } else { 0.3 }, confirmed,
                });
            }
        }
    }
    if let Ok(json) = serde_json::to_string(&hits) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX").arg(&key).arg(ANNUAIRE_TTL_SECS).arg(json).query_async(&mut conn).await;
        if let Err(e) = res { warn!("annuaire: SETEX KO ({}): {}", key, e); }
    }
    hits
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn extracts_fr_phones() {
        let t = "Tel : 04 78 12 34 56 ou +33 6 12 34 56 78. standard 01.69.64.10.72";
        let p = extract_phones_fr(t);
        assert!(p.iter().any(|n| n == "0478123456"));
        assert!(p.iter().any(|n| n == "+33612345678"));
        assert!(p.iter().any(|n| n == "0169641072"));
    }
    #[test]
    fn annuaire_query_scoped() {
        let q = build_annuaire_query("pagesblanches.fr", "Jean Dupont", "Lyon");
        assert!(q.contains("site:pagesblanches.fr") && q.contains("Jean Dupont") && q.contains("Lyon"));
    }
    #[test]
    fn guard_requires_name_and_city() {
        let page = "Jean DUPONT — Lyon 69003 — 04 78 12 34 56";
        assert!(phone_confirmed("Jean Dupont", "Lyon", page));
        assert!(!phone_confirmed("Jean Dupont", "Marseille", page));
        assert!(!phone_confirmed("Paul Martin", "Lyon", page));
    }
    #[test]
    fn locality_extracted_from_address() {
        assert_eq!(locality_from_address("12 Rue de la Paix, 69003 Lyon, France").as_deref(), Some("Lyon"));
        assert_eq!(locality_from_address("69003 Lyon").as_deref(), Some("Lyon"));
        assert_eq!(locality_from_address("Avenue des Champs, Paris, France").as_deref(), Some("Paris"));
        assert_eq!(locality_from_address("").as_deref(), None);
    }
}
