//! Google Maps POI scraper via **HTTP direct** — port Rust de
//! `gosom/google-maps-scraper` (Go, MIT, 7k+ stars).
//!
//! # Pourquoi cette approche
//!
//! Google Maps expose un endpoint interne non-officiel :
//! ```
//! GET https://maps.google.com/search?tbm=map&authuser=0&hl=<lang>&q=<query>&pb=<encoded>
//! ```
//!
//! Le param `pb=` est une chaîne **protobuf-encoded-as-text** qui encode
//! lat/lon/zoom/viewport + 50+ flags binaires. La réponse est un JSON
//! géant imbriqué (~200 indices) qui contient TOUTES les places de la
//! recherche, leurs reviews inline, hours, etc.
//!
//! Vs notre plan initial (PilotClient V8 navigate + scroll + DOM extract) :
//! - **10× plus rapide** : ~300-500ms vs 5-10s
//! - **Parallèle natif** : pas de singleton actor V8
//! - **Reviews inline** : pas besoin d'un 2e fetch par POI
//! - **Stable** : le format `pb=` change rarement (gosom maintient depuis 2020)
//!
//! # Structure de la réponse parsée
//!
//! ```text
//! root = [
//!   container = [
//!     0: metadata,
//!     1: [
//!       0: list_meta,
//!       1: { business_1 dans index 14 },
//!       2: { business_2 dans index 14 },
//!       ...
//!     ]
//!   ],
//!   ...
//! ]
//! ```
//!
//! Chaque business à `items[i][14]` contient un array de ~200 indices :
//! - `[11]` = title, `[13]` = categories[], `[18]` = address
//! - `[4][7]` = rating, `[4][8]` = review_count, `[4][2]` = price_range
//! - `[7][0]` = website (URL encoded)
//! - `[9][2]` = latitude, `[9][3]` = longitude
//! - `[178][0][0]` = phone
//! - `[34][4][4]` = status
//! - `[30]` = timezone
//! - `[10]` = data_id, `[78]` = place_id, `[27]` = link
//! - `[57][1..2]` = owner (name + id)
//! - `[175][3][0..4]` = reviews_per_rating (1-5 étoiles)
//! - `[175][9][0]` = reviews inline

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Instant;
use tracing::{info, warn};

use crate::error::ApiError;

/// Coordonnées + zoom pour cibler une zone géographique.
/// `zoom_level` typique : 12 (ville), 14 (quartier), 16 (rue).
#[derive(Debug, Clone, Copy)]
pub struct MapLocation {
    pub lat: f64,
    pub lon: f64,
    pub zoom_level: f64,
}

impl Default for MapLocation {
    fn default() -> Self {
        // Centre par défaut : Paris (équilibre pour requêtes francophones).
        // Google retournera quand même les résultats les plus pertinents pour
        // la query, le zoom influence surtout la pertinence locale.
        Self { lat: 48.8566, lon: 2.3522, zoom_level: 12.0 }
    }
}

/// Résultat d'une recherche Google Maps. Aligne le DTO frontend `Poi`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Poi {
    pub title: String,
    pub category: Option<String>,
    pub categories: Vec<String>,
    pub address: Option<String>,
    pub rating: Option<f64>,
    pub review_count: Option<i64>,
    pub phone: Option<String>,
    pub website: Option<String>,
    pub hours_text: Option<String>,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub google_url: String,
    pub price_range: Option<String>,
    pub thumbnail_url: Option<String>,
    /// Identifiant unique stable (place_id ou data_id selon disponibilité).
    pub place_id: Option<String>,
    pub status: Option<String>,
    pub timezone: Option<String>,
}

/// Réponse complète d'une recherche : POIs + métadonnées.
#[derive(Debug, Clone, Serialize)]
pub struct MapsSearchResult {
    pub pois: Vec<Poi>,
    pub query: String,
    pub elapsed_ms: u64,
}

/// Review individuelle extraite via l'endpoint RPC `/maps/rpc/listugcposts`.
/// Aligne le DTO `ReviewDTO` du frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Review {
    pub author: Option<String>,
    pub profile_picture: Option<String>,
    pub rating: Option<i64>,
    pub text: String,
    pub date_text: Option<String>,
    pub owner_response: Option<String>,
}

/// Résultat d'un fetch reviews paginé.
#[derive(Debug, Clone, Serialize)]
pub struct ReviewsResult {
    pub reviews: Vec<Review>,
    pub elapsed_ms: u64,
}

/// Endpoint racine Google Maps (non-officiel, utilisé par gosom + scrap.io + autres).
const BASE_URL: &str = "https://maps.google.com/search";

/// Endpoint RPC reviews — paginé, retourne 20 reviews par page + next_page_token.
const REVIEWS_RPC_URL: &str = "https://www.google.com/maps/rpc/listugcposts";

/// User-Agent Chrome récent : Google bloque les UA exotiques sur cet endpoint.
const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36";

/// Limite haute de reviews fetchés (cap dur pour éviter une boucle infinie sur
/// les POIs avec 10k+ reviews — Google ne retourne plus de next_token après
/// ~1000 reviews de toute façon).
const REVIEWS_MAX_CAP: usize = 200;

/// Reviews par page côté Google (paramètre `2i20` dans le pb).
const REVIEWS_PAGE_SIZE: usize = 20;

/// Recherche Google Maps : query + location → Vec<Poi>.
///
/// # Garanties
/// - Ne panic jamais (toutes les navigations d'indices sont safe via `get_at`).
/// - Si Google renvoie une page d'erreur / captcha, retourne `Err(Scraping(...))`.
/// - Latence typique : 200-500ms (1 HTTP request).
pub async fn search_pois(
    query: &str,
    location: Option<MapLocation>,
    language: &str,
) -> Result<MapsSearchResult, ApiError> {
    let start = Instant::now();
    let loc = location.unwrap_or_default();

    info!(
        "🗺️ maps search: query='{}' lat={:.4} lon={:.4} zoom={:.1} hl={}",
        query, loc.lat, loc.lon, loc.zoom_level, language
    );

    let pb = build_pb_param(loc);
    let client = reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .timeout(std::time::Duration::from_secs(30))
        .gzip(true)
        .build()
        .map_err(|e| ApiError::Http(format!("maps client build: {e}")))?;

    let resp = client
        .get(BASE_URL)
        .query(&[
            ("tbm", "map"),
            ("authuser", "0"),
            ("hl", language),
            ("q", query),
            ("pb", &pb),
        ])
        .send()
        .await
        .map_err(|e| ApiError::Http(format!("maps GET: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(ApiError::Scraping(format!(
            "maps HTTP {} — peut-être un block IP ou un captcha",
            status
        )));
    }

    let body = resp
        .text()
        .await
        .map_err(|e| ApiError::Http(format!("maps body read: {e}")))?;

    // Google préfixe le JSON avec une ligne anti-XSSI (souvent `)]}'` ou une
    // ligne de length-prefix). On strip jusqu'à la première newline.
    let json_str = match body.split_once('\n') {
        Some((_first, rest)) => rest,
        None => &body,
    };

    let root: Value = serde_json::from_str(json_str)
        .map_err(|e| ApiError::Parse(format!("maps JSON: {e}")))?;

    let pois = parse_search_results(&root);

    let elapsed_ms = start.elapsed().as_millis() as u64;
    info!(
        "🗺️ maps search done: {} POIs in {}ms",
        pois.len(),
        elapsed_ms
    );

    Ok(MapsSearchResult {
        pois,
        query: query.to_string(),
        elapsed_ms,
    })
}

/* ─────────────────────────────────────────────────────────────────────── */
/*               /v1/maps/reviews — fetch paginé via RPC                    */
/* ─────────────────────────────────────────────────────────────────────── */

/// Fetch les reviews d'un POI Google Maps en paginé. Utilise l'endpoint RPC
/// non-officiel `/maps/rpc/listugcposts` qui retourne 20 reviews + un
/// `next_page_token` à passer au call suivant.
///
/// Le `place_id` est extrait de l'URL via regex (`!1s<place_id>` ou
/// `place_id=...`). Si l'URL ne contient pas de place_id parsable, retourne
/// `Err(Validation)`.
///
/// # Limites
/// - Cap dur `REVIEWS_MAX_CAP=200` pour éviter les boucles infinies.
/// - Google arrête de fournir `next_token` après ~1000 reviews (limite leur).
/// - Sleep 200ms entre les pages pour rester poli (anti rate-limit).
pub async fn fetch_reviews(google_url: &str, max_reviews: usize) -> Result<ReviewsResult, ApiError> {
    let start = Instant::now();
    let cap = max_reviews.min(REVIEWS_MAX_CAP).max(1);

    let place_id = extract_place_id(google_url)
        .ok_or_else(|| ApiError::Validation(format!(
            "Impossible d'extraire le place_id de l'URL : {} (attendu format /maps/place/.../!1s...)",
            google_url
        )))?;

    let request_id = generate_random_id();
    let client = reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .timeout(std::time::Duration::from_secs(20))
        .gzip(true)
        .build()
        .map_err(|e| ApiError::Http(format!("reviews client: {e}")))?;

    let mut all_reviews: Vec<Review> = Vec::with_capacity(cap);
    let mut next_token = String::new();
    let mut page_idx = 0_usize;

    while all_reviews.len() < cap {
        let url = build_reviews_url(&place_id, &next_token, REVIEWS_PAGE_SIZE, &request_id);

        let resp = client
            .get(&url)
            .send()
            .await
            .map_err(|e| ApiError::Http(format!("reviews GET page {}: {e}", page_idx)))?;
        if !resp.status().is_success() {
            return Err(ApiError::Scraping(format!(
                "reviews HTTP {} sur page {} — peut-être un block ou un place_id invalide",
                resp.status(), page_idx
            )));
        }
        let body = resp.text().await.map_err(|e| ApiError::Http(format!("reviews body: {e}")))?;
        let stripped = strip_anti_xssi(&body);

        let root: Value = match serde_json::from_str(stripped) {
            Ok(v) => v,
            Err(e) => {
                warn!("reviews page {} JSON KO ({}) — arrêt pagination", page_idx, e);
                break;
            }
        };

        let page_reviews = parse_reviews_page(&root);
        if page_reviews.is_empty() {
            // Google a retourné une page vide → fin de stream.
            break;
        }
        let want = cap.saturating_sub(all_reviews.len());
        all_reviews.extend(page_reviews.into_iter().take(want));

        // Extraction du token de page suivante. Vide = fin.
        next_token = extract_next_page_token(&root).unwrap_or_default();
        if next_token.is_empty() {
            break;
        }

        // Politesse anti-rate-limit côté Google (200ms entre pages).
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        page_idx += 1;
    }

    let elapsed_ms = start.elapsed().as_millis() as u64;
    info!(
        "🌟 maps reviews: place_id='{}' fetched={} ({}ms, {} pages)",
        place_id,
        all_reviews.len(),
        elapsed_ms,
        page_idx + 1,
    );

    Ok(ReviewsResult {
        reviews: all_reviews,
        elapsed_ms,
    })
}

/// Extrait le `place_id` depuis une URL Google Maps. Patterns supportés
/// (essai dans cet ordre, premier match gagne) :
/// - `!1s<id>` (format standard dans le data param)
/// - `place_id=<id>` (query param explicite)
/// - `0x...:0x...` (format hex `cid:place`)
fn extract_place_id(map_url: &str) -> Option<String> {
    // Pattern 1 : !1s<place_id>!
    if let Some(start) = map_url.find("!1s") {
        let after = &map_url[start + 3..];
        let end = after.find('!').unwrap_or(after.len());
        let id = &after[..end];
        if !id.is_empty() {
            // URL-decode si nécessaire (Google encode parfois en %2F).
            return Some(urlencoding::decode(id).map(|c| c.into_owned()).unwrap_or_else(|_| id.to_string()));
        }
    }
    // Pattern 2 : place_id=...
    if let Some(start) = map_url.find("place_id=") {
        let after = &map_url[start + 9..];
        let end = after.find('&').unwrap_or(after.len());
        let id = &after[..end];
        if !id.is_empty() {
            return Some(urlencoding::decode(id).map(|c| c.into_owned()).unwrap_or_else(|_| id.to_string()));
        }
    }
    // Pattern 3 : 0x<hex>:0x<hex>
    let hex_re = regex::Regex::new(r"0x[0-9a-fA-F]+:0x[0-9a-fA-F]+").ok()?;
    hex_re.find(map_url).map(|m| m.as_str().to_string())
}

/// Construit l'URL RPC reviews avec le bon format `pb=` (gosom Dec 2025).
fn build_reviews_url(place_id: &str, page_token: &str, page_size: usize, request_id: &str) -> String {
    let encoded_place = urlencoding::encode(place_id);
    let encoded_token = urlencoding::encode(page_token);
    let pb = format!(
        "!1m6!1s{}!6m4!4m1!1e1!4m1!1e3!2m2!1i{}!2s{}!5m2!1s{}!7e81!8m9!2b1!3b1!5b1!7b1!12m4!1b1!2b1!4m1!1e1!11m0!13m1!1e1",
        encoded_place, page_size, encoded_token, request_id
    );
    format!("{}?authuser=0&hl=en&pb={}", REVIEWS_RPC_URL, pb)
}

/// Génère un request_id base64-url 21 chars (format attendu par Google).
fn generate_random_id() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    // Base64 URL-safe sans padding.
    let mut s = base64::Engine::encode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, bytes);
    s.truncate(21);
    s
}

/// Strip la ligne anti-XSSI préfixant la réponse JSON Google (`)]}'`).
fn strip_anti_xssi(body: &str) -> &str {
    match body.split_once('\n') {
        Some((_first, rest)) => rest,
        None => body,
    }
}

/// Extrait le `next_page_token` de la réponse RPC reviews.
/// Structure : `root[1]` = string token (vide ou null = pas de page suivante).
fn extract_next_page_token(root: &Value) -> Option<String> {
    let arr = root.as_array()?;
    let token = arr.get(1)?.as_str()?;
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

/// Parse une page de reviews (~20 entries). Robuste : si la structure est
/// changée par Google (cas observé en 2024-2025), on essaie plusieurs paths
/// (logique fallback chain identique à gosom).
fn parse_reviews_page(root: &Value) -> Vec<Review> {
    // Structure : root[2] = array de reviews
    let reviews_arr = match get_at(root, &[2]).and_then(|v| v.as_array()) {
        Some(a) => a,
        None => return Vec::new(),
    };

    let mut out = Vec::with_capacity(reviews_arr.len());
    for entry in reviews_arr {
        // Chaque entry est un array. La review est dans entry[0].
        let el = match get_at(entry, &[0]) {
            Some(e) if e.is_array() => e,
            _ => entry, // fallback : utiliser entry directement
        };

        // Author : el[1][4][5][0] (path principal) puis fallbacks.
        let author = nonempty_or_fallbacks(&[
            get_string(el, &[1, 4, 5, 0]),
            get_string(el, &[1, 4, 4]),
            get_string(el, &[0, 1]),
        ]);

        // Profile picture : el[1][4][5][1] puis fallbacks.
        let profile_picture = nonempty_or_fallbacks(&[
            get_string(el, &[1, 4, 5, 1]),
            get_string(el, &[1, 2, 0]),
            get_string(el, &[0, 2, 0]),
        ]);

        // Rating (int 1-5) : el[2][0][0] puis fallbacks.
        let rating_i = get_i64(el, &[2, 0, 0]);
        let rating_v = if rating_i == 0 { get_i64(el, &[2, 0]) } else { rating_i };
        let rating_v = if rating_v == 0 { get_i64(el, &[1, 0, 0]) } else { rating_v };
        let rating = if rating_v > 0 { Some(rating_v) } else { None };

        // Texte du commentaire : el[2][15][0][0] puis fallbacks.
        let text = nonempty_or_fallbacks(&[
            get_string(el, &[2, 15, 0, 0]),
            get_string(el, &[2, 15, 0]),
            get_string(el, &[3, 0]),
        ])
        .unwrap_or_default();

        // Date relative texte ("il y a 3 mois", "2 weeks ago") : el[1][6] généralement.
        let date_text = nonempty_or_fallbacks(&[
            get_string(el, &[1, 6]),
            get_string(el, &[1, 2, 2, 0, 1, 21, 6, 8, 0]),
        ]);

        // Owner response (réponse du propriétaire au review) : el[3][14][0][0].
        let owner_response = nonempty_or_fallbacks(&[
            get_string(el, &[3, 14, 0, 0]),
            get_string(el, &[3, 14, 0]),
        ]);

        // Skip les reviews vides (pas de texte ni de note).
        if text.is_empty() && rating.is_none() && author.is_none() {
            continue;
        }

        out.push(Review {
            author,
            profile_picture,
            rating,
            text,
            date_text,
            owner_response,
        });
    }

    out
}

/// Retourne `Some(s)` pour la première string non-vide de la liste, ou `None`.
fn nonempty_or_fallbacks(candidates: &[String]) -> Option<String> {
    for c in candidates {
        if !c.trim().is_empty() {
            return Some(c.clone());
        }
    }
    None
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                         Builder du param `pb=`                            */
/* ─────────────────────────────────────────────────────────────────────── */

/// Construit la chaîne `pb=...` qui encode location + viewport + flags.
///
/// Format reverse-engineered par gosom. Les `!Xt<val>` sont des `tag-type-value`
/// d'un protobuf textualisé (1d=double, 2d/3d=coords, etc.). Les flags `XbY`
/// activent des sections de réponse (reviews, hours, etc.).
fn build_pb_param(loc: MapLocation) -> String {
    // Viewport hardcoded à 600×800 (comme gosom). Suffisant pour 20 POIs/page.
    let viewport_w = 600;
    let viewport_h = 800;

    format!(
        "!4m12!1m3!1d3826.902183192154!2d{:.4}!3d{:.4}!2m3!1f0!2f0!3f0!3m2!1i{}!2i{}!4f{:.1}!7i20!8i0\
        !10b1!12m22!1m3!18b1!30b1!34e1!2m3!5m1!6e2!20e3!4b0!10b1!12b1!13b1!16b1!17m1!3e1!20m3!5e2!6b1!14b1!46m1!1b0\
        !96b1!19m4!2m3!1i360!2i120!4i8",
        loc.lon, loc.lat, viewport_w, viewport_h, loc.zoom_level,
    )
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                              Parser darray                                */
/* ─────────────────────────────────────────────────────────────────────── */

/// Parse le JSON complet de la réponse search et retourne la liste des POIs.
fn parse_search_results(root: &Value) -> Vec<Poi> {
    // root est un array. root[0] = container.
    let container = match root.as_array().and_then(|a| a.first()) {
        Some(c) => c,
        None => return Vec::new(),
    };

    // container[1] = items[]
    let items = match get_at(container, &[1]).and_then(|v| v.as_array()) {
        Some(items) => items,
        None => return Vec::new(),
    };

    // items[0] = list metadata. items[1..] = businesses.
    if items.len() < 2 {
        return Vec::new();
    }

    let mut pois = Vec::with_capacity(items.len() - 1);
    for item in items.iter().skip(1) {
        // business data à items[i][14]
        let business = match get_at(item, &[14]) {
            Some(b) => b,
            None => continue,
        };
        if let Some(poi) = parse_business(business) {
            pois.push(poi);
        }
    }
    pois
}

/// Parse un business individuel depuis sa structure imbriquée.
fn parse_business(b: &Value) -> Option<Poi> {
    let title = get_string(b, &[11]);
    if title.is_empty() {
        // Pas de titre = entry invalide (skip).
        return None;
    }

    let categories: Vec<String> = get_at(b, &[13])
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();
    let category = categories.first().cloned();

    let address_raw = get_string(b, &[18]);
    let address = if address_raw.is_empty() {
        None
    } else {
        // Google préfixe parfois l'adresse avec "{title}, " — on strip.
        let prefix = format!("{}, ", title);
        let cleaned = address_raw.strip_prefix(&prefix).unwrap_or(&address_raw).trim();
        Some(cleaned.to_string())
    };

    let rating = get_f64(b, &[4, 7]);
    let rating = if rating > 0.0 { Some(rating) } else { None };

    let review_count = get_i64(b, &[4, 8]);
    let review_count = if review_count > 0 { Some(review_count) } else { None };

    let phone = {
        let p = get_string(b, &[178, 0, 0]);
        if p.is_empty() { None } else { Some(p) }
    };

    let website = {
        let w = get_string(b, &[7, 0]);
        if w.is_empty() { None } else { Some(extract_actual_url(&w)) }
    };

    let lat = get_f64(b, &[9, 2]);
    let lng = get_f64(b, &[9, 3]);
    let (lat_opt, lng_opt) = if lat != 0.0 || lng != 0.0 {
        (Some(lat), Some(lng))
    } else {
        (None, None)
    };

    let google_url = {
        let link = get_string(b, &[27]);
        if link.is_empty() {
            // Fallback : construit une URL search depuis le titre.
            format!("https://www.google.com/maps/search/{}", urlencoding::encode(&title))
        } else if link.starts_with("http") {
            link
        } else {
            format!("https://www.google.com{}", link)
        }
    };

    let price_range = {
        let p = get_string(b, &[4, 2]);
        if p.is_empty() { None } else { Some(p) }
    };

    let thumbnail_url = {
        let t = get_string(b, &[72, 0, 1, 6, 0]);
        if t.is_empty() { None } else { Some(t) }
    };

    let place_id = {
        let pid = get_string(b, &[78]);
        let did = get_string(b, &[10]);
        // Préfère place_id, fallback data_id.
        if !pid.is_empty() {
            Some(pid)
        } else if !did.is_empty() {
            Some(did)
        } else {
            None
        }
    };

    let status = {
        let s = get_string(b, &[34, 4, 4]);
        if s.is_empty() { None } else { Some(s) }
    };

    let timezone = {
        let t = get_string(b, &[30]);
        if t.is_empty() { None } else { Some(t) }
    };

    // hours_text : on construit une string "Mon: 9am-5pm | Tue: ..." depuis le
    // tableau hours pour rester compat avec le DTO frontend.
    let hours_text = build_hours_text(b);

    Some(Poi {
        title,
        category,
        categories,
        address,
        rating,
        review_count,
        phone,
        website,
        hours_text,
        lat: lat_opt,
        lng: lng_opt,
        google_url,
        price_range,
        thumbnail_url,
        place_id,
        status,
        timezone,
    })
}

/// Extrait les heures d'ouverture depuis la structure imbriquée.
///
/// Format gosom : `darray[34][1]` = array de jours, chaque jour =
/// `[day_name_array, [hour_ranges]]`. On construit une string compacte
/// "Mon: 9am-5pm | Tue: closed | ...".
fn build_hours_text(b: &Value) -> Option<String> {
    let days = get_at(b, &[34, 1])?.as_array()?;
    if days.is_empty() {
        return None;
    }

    let mut parts = Vec::with_capacity(7);
    for day in days {
        let day_arr = match day.as_array() {
            Some(a) => a,
            None => continue,
        };
        let day_name = day_arr
            .first()
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_default();
        let ranges = day_arr.get(1).and_then(|v| v.as_array());

        let hours_str = match ranges {
            Some(rs) if !rs.is_empty() => rs
                .iter()
                .filter_map(|r| r.as_array())
                .filter_map(|r| r.first()?.as_str())
                .collect::<Vec<_>>()
                .join(", "),
            _ => String::new(),
        };

        if !day_name.is_empty() {
            parts.push(if hours_str.is_empty() {
                format!("{}: closed", day_name)
            } else {
                format!("{}: {}", day_name, hours_str)
            });
        }
    }

    if parts.is_empty() {
        None
    } else {
        Some(parts.join(" | "))
    }
}

/// Google encode parfois les URLs externes comme `https://www.google.com/url?q=...&sa=...`.
/// On extrait l'URL réelle depuis le param `q=`.
fn extract_actual_url(google_url: &str) -> String {
    if let Some(rest) = google_url.strip_prefix("https://www.google.com/url?") {
        for kv in rest.split('&') {
            if let Some(q) = kv.strip_prefix("q=") {
                if let Ok(decoded) = urlencoding::decode(q) {
                    return decoded.into_owned();
                }
            }
        }
    }
    google_url.to_string()
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                  Helpers de navigation dans serde_json::Value             */
/* ─────────────────────────────────────────────────────────────────────── */

/// Navigue `v` par une suite d'indices d'arrays. Retourne `None` à la première
/// indirection invalide (out-of-bounds, pas un array, etc.). Safe.
fn get_at<'a>(v: &'a Value, path: &[usize]) -> Option<&'a Value> {
    let mut cur = v;
    for &idx in path {
        cur = cur.as_array()?.get(idx)?;
    }
    Some(cur)
}

/// Cast à string. Retourne "" si pas trouvé ou type incorrect.
fn get_string(v: &Value, path: &[usize]) -> String {
    get_at(v, path)
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string()
}

/// Cast à f64. Retourne 0.0 si pas trouvé.
fn get_f64(v: &Value, path: &[usize]) -> f64 {
    get_at(v, path).and_then(|x| x.as_f64()).unwrap_or(0.0)
}

/// Cast à i64 (accepte int et float-truncated).
fn get_i64(v: &Value, path: &[usize]) -> i64 {
    get_at(v, path)
        .and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                              Tests                                        */
/* ─────────────────────────────────────────────────────────────────────── */

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pb_param_format() {
        let pb = build_pb_param(MapLocation {
            lat: 48.8566,
            lon: 2.3522,
            zoom_level: 14.0,
        });
        // Vérifie que les valeurs sont substituées au bon endroit.
        assert!(pb.contains("2d2.3522"));
        assert!(pb.contains("3d48.8566"));
        assert!(pb.contains("4f14.0"));
        assert!(pb.starts_with("!4m12!"));
    }

    #[test]
    fn get_at_safe_navigation() {
        let v = serde_json::json!([1, [2, 3, [4, 5]], "hello"]);
        assert_eq!(get_at(&v, &[]).unwrap(), &v);
        assert_eq!(get_at(&v, &[0]).unwrap().as_i64().unwrap(), 1);
        assert_eq!(get_at(&v, &[1, 2, 0]).unwrap().as_i64().unwrap(), 4);
        assert!(get_at(&v, &[99]).is_none());
        assert!(get_at(&v, &[2, 0]).is_none()); // string, pas array
    }

    #[test]
    fn get_string_fallback_empty() {
        let v = serde_json::json!([null, "abc"]);
        assert_eq!(get_string(&v, &[0]), "");
        assert_eq!(get_string(&v, &[1]), "abc");
        assert_eq!(get_string(&v, &[99]), "");
    }

    #[test]
    fn extract_actual_url_decodes_google_redirect() {
        let google = "https://www.google.com/url?q=https%3A%2F%2Fexample.com%2Fpath&sa=U";
        assert_eq!(extract_actual_url(google), "https://example.com/path");

        let direct = "https://example.com/direct";
        assert_eq!(extract_actual_url(direct), "https://example.com/direct");
    }
}
