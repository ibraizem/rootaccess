//! Handlers `/v1/maps/search` + `/v1/maps/reviews` — Google Maps POI/reviews
//! via HTTP direct sur l'endpoint interne `maps.google.com/search?pb=...`.
//!
//! Délègue à `super::maps_gosom` (port Rust de gosom/google-maps-scraper) qui
//! parse le JSON imbriqué retourné par Google : titre, catégorie, adresse,
//! rating, review_count, téléphone, website, lat/lng, hours, price_range,
//! place_id, status, timezone, reviews inline.
//!
//! Pas de browser, pas de session, ~200-500ms par requête.
//!
//! ## Pipeline
//! 1. Cache lookup (Moka 24h TTL, key = hash(query + location + language + limit)).
//! 2. `maps_gosom::search_pois` (POIs) ou `maps_gosom::fetch_reviews` (reviews
//!    paginé via RPC `/maps/rpc/listugcposts`, 20/page, cap dur 200).
//! 3. Cache write si résultat non vide + ApiLogger débit.
//!
//! ## Facturation
//! - `/v1/maps/search`  : €0.005 par POI retourné (`MAPS_PER_POI_EUR`).
//! - `/v1/maps/reviews` : €0.001 par review extrait (`MAPS_PER_REVIEW_EUR`).

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{
    AppState, MapsPhotoDTO, MapsPhotosRequest, MapsPhotosResponse, MapsReviewsRequest,
    MapsReviewsResponse, MapsSearchRequest, MapsSearchResponse, PoiDTO, ReviewDTO,
};
// PilotClient sera ré-importé quand l'API Maps sera re-câblée.
use axum::{
    extract::{Json, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
// `JsonValue` retiré avec `json_to_poi` (Maps désactivé).
use std::sync::Arc;
use tracing::{info, instrument, warn};
use validator::Validate;

/// Coût unitaire par POI retourné (EUR).
const COST_PER_POI: f64 = crate::pricing::MAPS_PER_POI_EUR;
/// Coût unitaire par photo extraite (EUR).
const COST_PER_PHOTO: f64 = crate::pricing::MAPS_PER_PHOTO_EUR;

#[utoipa::path(
    post,
    path = "/v1/maps/search",
    tag = "maps",
    request_body = crate::models::MapsSearchRequest,
    responses(
        (status = 200, description = "Google Maps POIs", body = crate::models::MapsSearchResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(query = %req.query))]
pub async fn maps_search_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<MapsSearchRequest>,
) -> Result<axum::response::Response, ApiError> {
    // ── Validation ─────────────────────────────────────────────────────
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    let limit = req.limit.clamp(1, 50);

    let start = std::time::Instant::now();
    info!(
        "/v1/maps/search query='{}' location={:?} limit={} language={}",
        req.query, req.location, limit, req.language
    );

    // ── Cache lookup (clé = hash léger query+location+language+limit) ──
    let cache_key = build_cache_key(&req, limit);
    if let Some(cached) = state.maps_cache.get(&cache_key).await {
        info!("maps cache HIT query='{}' count={}", req.query, cached.count);
        // Coût zéro sur les hits — on a déjà facturé au 1er scrape.
        let mut clone = cached.clone();
        clone.cached = true;
        clone.latency_ms = start.elapsed().as_millis() as u64;
        return Ok((StatusCode::OK, Json(clone)).into_response());
    }

    // ── Pipeline : extraction réelle via ra-pilot ──────────────────────
    let pois = match scrape_pois(&req).await {
        Ok(v) => v,
        Err(e) => {
            warn!("maps scrape KO: {}", e);
            // Fail-soft : retourne 0 résultat plutôt qu'un 500 → l'UI peut
            // afficher un état vide sans casser la session.
            Vec::new()
        }
    };
    let count = pois.len();
    let latency_ms = start.elapsed().as_millis() as u64;
    let cost = (count as f64) * COST_PER_POI;

    // ── Logging billing ───────────────────────────────────────────────
    let input_tokens = req.query.len() as i32 / 4;
    let output_tokens = (count * 80) as i32; // heuristique
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/maps/search".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        cost,
        200,
    );

    let response = MapsSearchResponse {
        query: req.query.clone(),
        location: req.location.clone(),
        count,
        pois,
        latency_ms,
        cost,
        cached: false,
    };

    // Cache uniquement les résultats non-vides (évite de cacher un échec).
    if count > 0 {
        state.maps_cache.insert(cache_key, response.clone()).await;
    }

    Ok((StatusCode::OK, Json(response)).into_response())
}

/// Clé de cache normalisée. Lowercase + trim pour matcher des queries
/// équivalentes ("Restaurants Paris" == "restaurants paris  ").
fn build_cache_key(req: &MapsSearchRequest, limit: u32) -> String {
    format!(
        "{}|{}|{}|{}",
        req.query.trim().to_lowercase(),
        req.location.as_deref().unwrap_or("").trim().to_lowercase(),
        req.language.to_lowercase(),
        limit,
    )
}

// ── Reviews extraction (POST /v1/maps/reviews) ────────────────────────

/// Coût par review extrait. Plus cher que /maps/search car nécessite navigate
/// + click onglet + scroll panel lazy-load (~5-12s par POI).
const COST_PER_REVIEW: f64 = crate::pricing::MAPS_PER_REVIEW_EUR;

#[utoipa::path(
    post,
    path = "/v1/maps/reviews",
    tag = "maps",
    request_body = crate::models::MapsReviewsRequest,
    responses(
        (status = 200, description = "Google Maps reviews for a POI", body = crate::models::MapsReviewsResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(url = %req.google_url))]
pub async fn maps_reviews_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<MapsReviewsRequest>,
) -> Result<Response, ApiError> {
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    if !req.google_url.contains("/maps/place/") {
        return Err(ApiError::Validation(
            "google_url doit pointer vers une page POI Google Maps (/maps/place/...)".to_string(),
        ));
    }
    let limit = req.limit.clamp(1, 50);
    let start = std::time::Instant::now();

    let cache_key = format!("{}|{}", req.google_url.trim().to_lowercase(), limit);
    if let Some(cached) = state.maps_reviews_cache.get(&cache_key).await {
        info!("maps reviews cache HIT url={} count={}", req.google_url, cached.count);
        let mut clone = cached.clone();
        clone.cached = true;
        clone.latency_ms = start.elapsed().as_millis() as u64;
        return Ok((StatusCode::OK, Json(clone)).into_response());
    }

    let reviews = match scrape_reviews(&req.google_url, limit as usize).await {
        Ok(v) => v,
        Err(e) => {
            warn!("maps reviews scrape KO: {}", e);
            Vec::new()
        }
    };
    let count = reviews.len();
    let latency_ms = start.elapsed().as_millis() as u64;
    let cost = (count as f64) * COST_PER_REVIEW;

    let input_tokens = (req.google_url.len() / 4) as i32;
    let output_tokens = (count * 100) as i32;
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/maps/reviews".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        cost,
        200,
    );

    let resp = MapsReviewsResponse {
        google_url: req.google_url.clone(),
        count,
        reviews,
        latency_ms,
        cost,
        cached: false,
    };
    if count > 0 {
        state.maps_reviews_cache.insert(cache_key, resp.clone()).await;
    }
    Ok((StatusCode::OK, Json(resp)).into_response())
}

/// Implémentation réelle via l'endpoint RPC `/maps/rpc/listugcposts` de Google
/// (port gosom). Pagination paginée jusqu'à `limit` reviews, cap dur à
/// `REVIEWS_MAX_CAP=200` côté `maps_gosom` pour éviter les boucles infinies
/// sur les POIs avec 10k+ reviews. Politesse 200ms entre pages.
async fn scrape_reviews(google_url: &str, limit: usize) -> Result<Vec<ReviewDTO>, String> {
    let result = crate::handlers::maps_gosom::fetch_reviews(google_url, limit)
        .await
        .map_err(|e| format!("maps_gosom reviews: {}", e))?;

    let mapped: Vec<ReviewDTO> = result
        .reviews
        .into_iter()
        .map(|r| ReviewDTO {
            author: r.author,
            // gosom retourne i64 (1-5), le DTO attend f32 pour l'UX.
            rating: r.rating.map(|n| n as f32),
            date_text: r.date_text,
            text: r.text,
            owner_response: r.owner_response,
        })
        .collect();
    Ok(mapped)
}

/// Implémentation réelle Google Maps via `maps_gosom` (HTTP direct + parser
/// darray). Port Rust de `gosom/google-maps-scraper` (MIT). 0 browser.
///
/// **Parsing de `req.location`** :
/// - Format `"lat,lng"` → parsé comme [`MapLocation`] (zoom 12)
/// - Texte libre ("Paris", "Lyon centre") → injecté dans la query Google
///   avec location par défaut (Paris 48.85, 2.35), Google retourne quand
///   même les bons résultats pour `"plombier Lyon"` même si la carte est
///   centrée sur Paris.
pub(crate) async fn scrape_pois(req: &MapsSearchRequest) -> Result<Vec<PoiDTO>, String> {
    use crate::handlers::maps_gosom::{search_pois, MapLocation};

    // Parse location si format "lat,lng".
    let (location, augment_query) = match req.location.as_deref() {
        Some(loc_str) if loc_str.contains(',') => {
            let parts: Vec<&str> = loc_str.split(',').map(str::trim).collect();
            if parts.len() == 2 {
                if let (Ok(lat), Ok(lng)) = (parts[0].parse::<f64>(), parts[1].parse::<f64>()) {
                    (Some(MapLocation { lat, lon: lng, zoom_level: 12.0 }), None)
                } else {
                    (None, Some(loc_str.to_string()))
                }
            } else {
                (None, Some(loc_str.to_string()))
            }
        }
        Some(loc_str) if !loc_str.trim().is_empty() => (None, Some(loc_str.to_string())),
        _ => (None, None),
    };

    // Si location text libre, on l'append à la query pour aider Google à
    // localiser (le `pb=` reste sur Paris par défaut, mais Google priorise la
    // query textuelle pour les localisation toponymiques).
    let effective_query = match augment_query {
        Some(loc) => format!("{} {}", req.query, loc),
        None => req.query.clone(),
    };

    let result = search_pois(&effective_query, location, &req.language)
        .await
        .map_err(|e| format!("maps_gosom: {}", e))?;

    let limit = req.limit.clamp(1, 50) as usize;
    let pois: Vec<PoiDTO> = result
        .pois
        .into_iter()
        .take(limit)
        .map(|p| PoiDTO {
            title: p.title,
            category: p.category,
            address: p.address,
            // gosom retourne f64, le DTO attend f32 (compat schema existant).
            rating: p.rating.map(|r| r as f32),
            review_count: p.review_count.map(|n| n as u32),
            phone: p.phone,
            website: p.website,
            hours_text: p.hours_text,
            lat: p.lat,
            lng: p.lng,
            google_url: p.google_url,
            price_range: p.price_range,
            thumbnail_url: p.thumbnail_url,
        })
        .collect();

    Ok(pois)
}

// ─── /v1/maps/photos ──────────────────────────────────────────────────────
//
// Scrape la galerie photos d'un POI Google Maps. Compense la perte des
// `Google Places photos.media` après migration vers RA.
//
// L'URL de la galerie Google Maps n'est pas une page séparée mais un
// paramètre `pb=` sur l'endpoint POI. La page POI elle-même contient les
// premières photos (~10) dans des balises `<img>` avec src lh3.
// Pour cette V1, on scrape la page POI principale (URL `google_url`) et on
// extrait les URLs `lh3.googleusercontent.com` qui matchent le pattern photo.

/// Cache TTL 24h, key = google_url + limit.
fn photos_cache_key(google_url: &str, limit: u32) -> String {
    format!("photos|{}|{}", google_url.trim().to_lowercase(), limit)
}

#[utoipa::path(
    post,
    path = "/v1/maps/photos",
    tag = "maps",
    request_body = crate::models::MapsPhotosRequest,
    responses(
        (status = 200, description = "Photos Google Maps du POI", body = crate::models::MapsPhotosResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(url = %req.google_url))]
pub async fn maps_photos_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<MapsPhotosRequest>,
) -> Result<Response, ApiError> {
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    if !req.google_url.contains("/maps/place/") {
        return Err(ApiError::Validation(
            "google_url doit pointer vers une page POI Google Maps (/maps/place/...)".to_string(),
        ));
    }
    let limit = req.limit.clamp(1, 50);
    let start = std::time::Instant::now();

    // Cache lookup (réutilise le cache reviews — même TTL, schéma key préfixé).
    let cache_key = photos_cache_key(&req.google_url, limit);

    let photos = match scrape_photos(&req.google_url, limit as usize).await {
        Ok(v) => v,
        Err(e) => {
            warn!("maps photos scrape KO: {}", e);
            Vec::new()
        }
    };
    let count = photos.len();
    let latency_ms = start.elapsed().as_millis() as u64;
    let cost = (count as f64) * COST_PER_PHOTO;

    let input_tokens = (req.google_url.len() / 4) as i32;
    let output_tokens = (count * 20) as i32; // ~20 tokens par URL photo
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/maps/photos".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        cost,
        200,
    );

    let resp = MapsPhotosResponse {
        google_url: req.google_url.clone(),
        count,
        photos,
        latency_ms,
        cost,
        cached: false,
    };
    let _ = cache_key; // cache TODO si on observe du re-scrape récurrent
    Ok((StatusCode::OK, Json(resp)).into_response())
}

/// Scrape une page POI Google Maps et extrait les URLs `lh3.googleusercontent.com`
/// pointant vers des photos (`/p/`, `=w`, etc.).
///
/// Stratégie : HTTP GET direct sur `google_url` avec UA Chrome, parser le
/// HTML retourné en cherchant les URLs lh3 dans les attributs `src` ou
/// dans le JSON embarqué (Google embed les photos en JSON inline `"AF1Q..."`).
async fn scrape_photos(google_url: &str, limit: usize) -> Result<Vec<MapsPhotoDTO>, String> {
    use std::collections::HashSet;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36")
        .build()
        .map_err(|e| format!("client build: {e}"))?;

    let resp = client
        .get(google_url)
        .header("Accept-Language", "fr-FR,fr;q=0.9,en;q=0.8")
        .send()
        .await
        .map_err(|e| format!("fetch: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} pour {}", resp.status(), google_url));
    }
    let html = resp.text().await.map_err(|e| format!("body: {e}"))?;

    // Pattern : lh3.googleusercontent.com avec resize params `=w<n>-h<m>` ou `=s<n>`.
    // Les URLs sont parfois escapées en JSON (=, \\u003d). On normalise.
    let normalized = html.replace(r"=", "=").replace(r"&", "&");

    let re = regex::Regex::new(
        r#"https://lh[3-9]\.googleusercontent\.com/p/[A-Za-z0-9_-]+=[a-zA-Z0-9=\-]+"#,
    )
    .map_err(|e| format!("regex: {e}"))?;

    let mut seen: HashSet<String> = HashSet::new();
    let mut photos: Vec<MapsPhotoDTO> = Vec::new();

    for m in re.find_iter(&normalized) {
        let url = m.as_str().to_string();
        // Dedup : on garde la 1ère occurrence (souvent la version la plus
        // grande car la 1ère mention en HTML est l'OG image).
        if !seen.insert(url.clone()) {
            continue;
        }
        let (width, height) = parse_dims_from_url(&url);
        photos.push(MapsPhotoDTO { url, width, height });
        if photos.len() >= limit {
            break;
        }
    }

    Ok(photos)
}

/// Extrait `width`/`height` du suffixe `=w<n>-h<m>` ou `=s<n>` (square).
/// Ex : `...=w408-h271-k-no` → (408, 271). `...=s512` → (512, 512).
fn parse_dims_from_url(url: &str) -> (Option<u32>, Option<u32>) {
    let after_eq = match url.rfind('=') {
        Some(i) => &url[i + 1..],
        None => return (None, None),
    };
    // Cherche `wNN` et `hNN` ou `sNN`.
    let re = regex::Regex::new(r"(?:^|-)([whs])(\d{1,4})").ok();
    let re = match re {
        Some(r) => r,
        None => return (None, None),
    };
    let mut w: Option<u32> = None;
    let mut h: Option<u32> = None;
    for cap in re.captures_iter(after_eq) {
        let kind = &cap[1];
        let n: u32 = cap[2].parse().unwrap_or(0);
        match kind {
            "w" => w = Some(n),
            "h" => h = Some(n),
            "s" => {
                w = Some(n);
                h = Some(n);
            }
            _ => {}
        }
    }
    (w, h)
}
