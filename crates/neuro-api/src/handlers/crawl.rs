//! Handler Crawl API `/v1/crawl` — version JSON sync.
//!
//! Délègue au **même moteur que `/v1/crawl/stream`** (`crawl_stream::drive_spider_crawl`)
//! pour garantir l'invariant prod-ready #6 (sync == async pipeline) : un même
//! domaine doit retourner exactement les mêmes pages quel que soit l'endpoint
//! appelé. La seule différence est le transport (JSON one-shot vs SSE).
//!
//! - **Map** : découverte d'URLs uniquement (sitemap + BFS sans contenu).
//! - **Crawl** : exploration complète avec extraction du contenu Markdown.
//!
//! Le module conserve aussi les helpers partagés `shared_fetch_client_*` et
//! `tidy_markdown` consommés par `batch`, `documents`, `sources_fetch`,
//! `fetch_strategy` — ce sont des singletons d'infrastructure pas spécifiques
//! au crawl.

use axum::{extract::State, Json};
use std::sync::Arc;
use tokio::sync::mpsc;
use tracing::{info, instrument};

use crate::error::ApiError;
use crate::handlers::crawl_stream::{drive_spider_crawl, CrawlSseEvent};
use crate::middleware::auth::Claims;
use crate::models::{AppState, CrawlPage, CrawlRequest, CrawlResponse};

/// Endpoint /v1/crawl — Exploration web avec extraction de contenu
///
/// Wrapper JSON sync autour de `drive_spider_crawl`. Démarre le driver dans
/// une tâche tokio détachée, collecte les events `Page` / `PageError` /
/// `Done` / `Error` via un channel local, et reconstruit `CrawlResponse`.
/// Applique le filtre `keywords` post-crawl (la facturation reste basée sur
/// le nombre de pages effectivement crawlées, pas sur le nombre retenu après
/// filtre — c'est le comportement déjà appliqué côté driver via `ApiLogger`).
#[utoipa::path(
    post,
    path = "/v1/crawl",
    tag = "crawl",
    request_body = CrawlRequest,
    responses(
        (status = 200, description = "Crawled pages with extracted content", body = crate::models::CrawlResponse),
        (status = 400, description = "Invalid URL or parameters"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit / concurrency limit"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn crawl_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CrawlRequest>,
) -> Result<Json<CrawlResponse>, ApiError> {
    let root_url = req.url.clone();
    let keywords = req.keywords.clone();

    let (tx, mut rx) = mpsc::channel::<CrawlSseEvent>(64);
    let driver = tokio::spawn(drive_spider_crawl(req, state, claims, tx));

    let mut pages: Vec<CrawlPage> = Vec::new();
    let mut latency_ms: u64 = 0;
    let mut driver_error: Option<String> = None;

    while let Some(evt) = rx.recv().await {
        match evt {
            CrawlSseEvent::Page { page, .. } => pages.push(page),
            CrawlSseEvent::Done {
                latency_ms: ms, ..
            } => latency_ms = ms,
            CrawlSseEvent::Error { message } => driver_error = Some(message),
            // Started / PageError ignorés : la sync API ne propage pas l'évènement
            // Started (la requête est par essence one-shot, pas de progression),
            // et les PageError n'apparaissent pas dans le payload final (les pages
            // en erreur sont déjà absentes de `pages`, comme dans l'implémentation
            // précédente).
            _ => {}
        }
    }
    let _ = driver.await;

    if let Some(msg) = driver_error {
        // Cas d'arrêt précoce : sémaphore saturé, validation, SSRF, URL parse.
        return Err(ApiError::Scraping(msg));
    }

    // Filtre par mots-clés (case-insensitive, OR logic).
    let filtered_pages: Vec<CrawlPage> = match keywords.as_ref() {
        Some(kws) => {
            let lc: Vec<String> = kws
                .iter()
                .map(|k| k.trim().to_lowercase())
                .filter(|k| !k.is_empty())
                .collect();
            if lc.is_empty() {
                pages
            } else {
                pages
                    .into_iter()
                    .filter(|p| {
                        let title_lc = p.title.to_lowercase();
                        let content_lc = p.content.to_lowercase();
                        lc.iter()
                            .any(|kw| title_lc.contains(kw) || content_lc.contains(kw))
                    })
                    .collect()
            }
        }
        None => pages,
    };

    let total = filtered_pages.len();
    info!("✅ /v1/crawl JSON: {} pages retenues en {}ms", total, latency_ms);

    Ok(Json(CrawlResponse {
        total_pages: total,
        root_url,
        pages: filtered_pages,
        latency_ms,
    }))
}

// ============================================================================
// Helpers partagés (utilisés par d'autres handlers)
// ============================================================================

/// Singleton du `FetchClient` webclaw, initialisé une fois (heavy: wreq client
/// builder, TLS fingerprint, cookie jar). Browser profile défaut Chrome (peut
/// être overridé via env `OBSCURA_BROWSER_PROFILE`).
///
/// Retourne un `&'static Arc<FetchClient>` car `fetch_batch` nécessite
/// `self: &Arc<Self>` pour spawn ses tâches concurrentes.
pub(crate) fn shared_fetch_client_arc() -> &'static std::sync::Arc<ra_pilot_fetch::FetchClient> {
    use std::sync::{Arc, OnceLock};
    static CLIENT: OnceLock<Arc<ra_pilot_fetch::FetchClient>> = OnceLock::new();
    CLIENT.get_or_init(|| Arc::new(build_fetch_client()))
}

fn build_fetch_client() -> ra_pilot_fetch::FetchClient {
    let profile = std::env::var("OBSCURA_BROWSER_PROFILE")
        .ok()
        .and_then(|s| match s.to_ascii_lowercase().as_str() {
            "chrome" => Some(ra_pilot_fetch::BrowserProfile::Chrome),
            "firefox" => Some(ra_pilot_fetch::BrowserProfile::Firefox),
            "safari" | "safari-ios" => Some(ra_pilot_fetch::BrowserProfile::SafariIos),
            _ => None,
        })
        .unwrap_or(ra_pilot_fetch::BrowserProfile::Chrome);
    let proxy_pool = std::env::var("OBSCURA_PROXY_POOL")
        .ok()
        .map(|s| {
            s.split(',')
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty())
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let config = ra_pilot_fetch::FetchConfig {
        browser: profile,
        proxy: std::env::var("OBSCURA_PROXY").ok().filter(|s| !s.is_empty()),
        proxy_pool,
        timeout: std::time::Duration::from_secs(30),
        follow_redirects: true,
        ..Default::default()
    };
    ra_pilot_fetch::FetchClient::new(config).expect("FetchClient init failed")
}

/// Compacte les lignes vides multiples (>2 → 1 simple) et trim global.
/// Utilisé en post-pass après html2md pour limiter les pages-vide-au-milieu
/// quand le HTML a beaucoup d'éléments décoratifs.
pub(crate) fn tidy_markdown(md: &str) -> String {
    use std::sync::OnceLock;
    static MANY_NL: OnceLock<regex::Regex> = OnceLock::new();
    let many_nl = MANY_NL.get_or_init(|| regex::Regex::new(r"\n{3,}").unwrap());
    many_nl.replace_all(md.trim(), "\n\n").into_owned()
}
