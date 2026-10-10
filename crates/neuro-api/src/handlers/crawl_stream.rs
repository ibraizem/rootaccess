//! Handler `/v1/crawl/stream` — variante SSE du crawl, propulsé par **spider**.
//!
//! Délègue le BFS à `spider::Website` (crates.io, j-mendez/spider-rs, MIT) avec
//! adaptive concurrency, robots.txt natif, etag cache, sitemap discovery, dns
//! cache, rate limit, auto throttle, request coalesce. Les pages stream via
//! `Website::subscribe(64) -> broadcast::Receiver<Page>`.
//!
//! Chaque `spider::Page` reçue est passée à `ra_pilot_core::extract` (webclaw
//! verbatim) pour produire title/markdown/links via Readability-style scoring.

use axum::{
    extract::State,
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse,
    },
    Json,
};
use std::convert::Infallible;
use std::sync::Arc;
use std::time::Instant;
use serde::Serialize;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;
use tracing::{info, warn, instrument};
use url::Url;
use validator::Validate;

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AppState, CrawlPage, CrawlRequest};
use crate::utils::tokens::{count_input_tokens, count_output_tokens};

/// Événements SSE émis par `/v1/crawl/stream`.
#[derive(Debug, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum CrawlSseEvent {
    Started { root_url: String, max_pages: u32, max_depth: u32 },
    Page {
        index: usize,
        page: CrawlPage,
    },
    PageError {
        index: usize,
        url: String,
        error: String,
    },
    Done {
        total_pages: usize,
        latency_ms: u64,
        cost: f64,
    },
    Error { message: String },
}

fn to_sse(evt: &CrawlSseEvent) -> Event {
    Event::default().data(serde_json::to_string(evt).unwrap_or_else(|_| "{}".to_string()))
}

/// Driver complet d'un crawl spider : valide la requête, acquiert le sémaphore
/// global, configure spider, lit le flux de pages, applique le cascade fallback
/// tier 2/3 si nécessaire, débite les crédits, et émet les events sur `tx`.
///
/// Source de vérité unique consommée par :
/// - `crawl_stream_handler` (SSE) — wrap le channel dans une réponse axum SSE.
/// - `crate::handlers::crawl::crawl_handler` (JSON sync) — collecte les events
///   dans un `Vec` et reconstruit `CrawlResponse`.
///
/// L'unification garantit l'invariant prod-ready #6 (sync == async pipeline) :
/// un même domaine retournera les mêmes pages quel que soit l'endpoint appelé.
pub async fn drive_spider_crawl(
    req: CrawlRequest,
    state: Arc<AppState>,
    claims: Claims,
    tx: mpsc::Sender<CrawlSseEvent>,
) {
    // Concurrency limit global
    let _permit = match state.crawl_semaphore.clone().try_acquire_owned() {
        Ok(p) => p,
        Err(_) => {
            let _ = tx
                .send(CrawlSseEvent::Error {
                    message: "Crawl concurrency limit reached".to_string(),
                })
                .await;
            return;
        }
    };

    if let Err(e) = <CrawlRequest as Validate>::validate(&req) {
        let _ = tx.send(CrawlSseEvent::Error { message: e.to_string() }).await;
        return;
    }
    if let Err(e) = crate::security::validate_url_not_internal(&req.url).await {
        let _ = tx.send(CrawlSseEvent::Error { message: e }).await;
        return;
    }
    let root_url = match Url::parse(&req.url) {
        Ok(u) => u,
        Err(_) => {
            let _ = tx
                .send(CrawlSseEvent::Error { message: "URL invalide".to_string() })
                .await;
            return;
        }
    };

    let _ = tx
        .send(CrawlSseEvent::Started {
            root_url: root_url.to_string(),
            max_pages: req.max_pages,
            max_depth: req.max_depth,
        })
        .await;

    let start = Instant::now();
    let max_pages = req.max_pages as usize;
    info!(
        "🕷️ spider crawl démarré: url='{}' depth={} max_pages={}",
        req.url, req.max_depth, max_pages
    );

    // ─── Build spider::Website avec config user ──────────────────────
    // BUG fix : `with_limit` était hardcoded à 20 — spider capait le crawl
    // à 20 pages quel que soit `max_pages` demandé. On utilise maintenant
    // `req.max_pages` (validé 1-500 côté modèle). Le cap UI/abort logique
    // est appliqué côté receive loop ci-dessous.
    let respect_robots = req.respect_robots.unwrap_or(true);
    let allow_subdomains = req.allow_subdomains.unwrap_or(false);

    let mut website = spider::website::Website::new(&req.url);
    website
        .with_limit(req.max_pages)
        .with_depth(req.max_depth as usize)
        .with_respect_robots_txt(respect_robots)
        .with_subdomains(allow_subdomains)
        .with_caching(true)
        .with_stealth(req.stealth);

    info!(
        "🕷️ spider config: limit={} depth={} robots={} subdomains={} stealth={}",
        req.max_pages, req.max_depth, respect_robots, allow_subdomains, req.stealth,
    );

    // Politesse : 250ms entre requêtes (anti-rate-limit côté serveur cible).
    website.with_delay(250);

    // F4 — User-Agent dérivé du profil browser. Priorité :
    // 1. `req.browser_profile` (string : chrome | chrome-macos | firefox | safari | safari-ios | edge)
    // 2. Env `OBSCURA_USER_AGENT` (UA brut, override total)
    // 3. Env `OBSCURA_BROWSER_PROFILE` (profil par défaut serveur)
    let ua_owned: Option<String> = {
        if let Some(profile_str) = req.browser_profile.as_deref() {
            neuro_lib::scrape_pipeline::BrowserProfile::parse(profile_str)
                .map(|p| p.user_agent().to_string())
        } else {
            None
        }
    };
    let ua_env_explicit = std::env::var("OBSCURA_USER_AGENT").ok().filter(|s| !s.is_empty());
    let ua_final = ua_env_explicit.or(ua_owned).unwrap_or_else(|| {
        neuro_lib::scrape_pipeline::BrowserProfile::from_env().user_agent().to_string()
    });
    website.with_user_agent(Some(ua_final.as_str()));

    // F7 — Path filter glob (spider attend `Vec<CompactString>`).
    if let Some(excl) = &req.exclude_patterns {
        if !excl.is_empty() {
            let owned: Vec<compact_str::CompactString> = excl
                .iter()
                .map(|s| compact_str::CompactString::from(s.as_str()))
                .collect();
            website.with_blacklist_url(Some(owned));
        }
    }
    if let Some(incl) = &req.include_patterns {
        if !incl.is_empty() {
            let owned: Vec<compact_str::CompactString> = incl
                .iter()
                .map(|s| compact_str::CompactString::from(s.as_str()))
                .collect();
            website.with_whitelist_url(Some(owned));
        }
    }

    // F1 — Sitemap discovery natif spider.
    if req.use_sitemap.unwrap_or(true) {
        website.with_sitemap(Some("/sitemap.xml"));
    }

    // Proxy par pays si configuré.
    if let Some(cc) = req
        .proxy_country
        .as_deref()
        .filter(|s| !s.trim().is_empty())
    {
        if let Some(proxy_url) = crate::pilot::proxy_for_country(cc) {
            website.with_proxies(Some(vec![proxy_url]));
        }
    }

    // ─── Subscribe au stream de pages AVANT crawl() ──────────────────
    let mut page_rx = website.subscribe(64);

    // ─── Spawn crawl() en background ─────────────────────────────────
    let crawl_handle = tokio::spawn(async move {
        website.crawl().await;
    });

    // ─── Receive boucle : extract + emit SSE ─────────────────────────
    let mut total_crawled = 0usize;
    let mut total_output_text = String::new();

    loop {
        match page_rx.recv().await {
            Ok(page) => {
                if total_crawled >= max_pages {
                    // Cap atteint → drop le reste (spider continuera mais
                    // on n'envoie plus). Le frontend voit `done`.
                    break;
                }

                let url_str = page.get_url().to_string();
                let html = page.get_html();
                let status = page.status_code.as_u16();

                // status 4xx/5xx → PageError
                if status >= 400 {
                    total_crawled += 1;
                    if tx
                        .send(CrawlSseEvent::PageError {
                            index: total_crawled,
                            url: url_str,
                            error: format!("HTTP {status}"),
                        })
                        .await
                        .is_err()
                    {
                        break;
                    }
                    continue;
                }

                // Extract title + content via webclaw-core (Readability +
                // JSON-LD + __NEXT_DATA__ + Open Graph). Fallback V8 si le
                // content est trop court (signal SPA pure : Next.js/React
                // sans SSR — HTML brut vide côté serveur, JS hydrate côté
                // client). Spider seul est HTTP-only depuis le drop des
                // features `chrome*`, d'où la nécessité du fallback.
                const MIN_CONTENT_CHARS: usize = 200;
                let (title, content, links_found) = match ra_pilot_core::extract(&html, Some(&url_str)) {
                    Ok(ext) => {
                        let t = ext.metadata.title.clone().unwrap_or_default();
                        let c = match req.format.as_str() {
                            "html" => html.clone(),
                            "text" => ext.content.plain_text.clone(),
                            _ => ext.content.markdown.clone(),
                        };
                        let n = ext.content.links.len();

                        // Fallback cascade tier 2 V8 → tier 3 Chromium si markdown trop pauvre.
                        // Utilise fetch_with_fallback qui fait la cascade complète
                        // (incluant tier 3 Chromium pour SPA pures comme llmlayer.ai).
                        if c.chars().count() < MIN_CONTENT_CHARS && req.format != "html" {
                            warn!(
                                "spider tier 1 insuffisant ({} chars) pour {url_str} — bascule cascade V8+Chromium",
                                c.chars().count()
                            );
                            match crate::handlers::fetch_strategy::fetch_with_fallback(
                                &url_str,
                                crate::handlers::fetch_strategy::FetchStrategy::default(),
                            ).await {
                                Ok(r) => {
                                    let cascade_content = match req.format.as_str() {
                                        "text" => r.extraction.content.plain_text,
                                        _ => r.content,
                                    };
                                    let cascade_links = r.extraction.content.links.len();
                                    let cascade_title = if r.title.is_empty() { t } else { r.title };
                                    (cascade_title, cascade_content, cascade_links)
                                }
                                Err(e) => {
                                    warn!("cascade fallback KO ({url_str}): {e} — on garde tier 1");
                                    (t, c, n)
                                }
                            }
                        } else {
                            (t, c, n)
                        }
                    }
                    Err(e) => {
                        warn!("ra-pilot-core extract KO ({url_str}): {e}");
                        (String::new(), html.clone(), 0)
                    }
                };

                total_crawled += 1;
                total_output_text.push_str(&content);
                total_output_text.push(' ');

                let sse_page = CrawlPage {
                    url: url_str,
                    title,
                    content,
                    depth: 0,
                    links_found,
                };
                if tx
                    .send(CrawlSseEvent::Page {
                        index: total_crawled,
                        page: sse_page,
                    })
                    .await
                    .is_err()
                {
                    // Client a coupé la connexion.
                    break;
                }
            }
            Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
            Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                warn!("⏩ spider broadcast lagged: {n} pages perdues");
                continue;
            }
        }
    }

    // crawl_handle.abort() pour stopper spider si on a atteint max_pages.
    crawl_handle.abort();
    let _ = crawl_handle.await;

    let latency_ms = start.elapsed().as_millis() as u64;
    let cost = (total_crawled as f64) * crate::pricing::CRAWL_PER_PAGE_EUR;

    let input_tokens = count_input_tokens(&req.url);
    let output_tokens = count_output_tokens(&total_output_text);
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/crawl".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        cost,
        200,
    );

    info!(
        "✅ spider crawl terminé: {} pages, {}ms, ${:.4}",
        total_crawled, latency_ms, cost
    );
    let _ = tx
        .send(CrawlSseEvent::Done {
            total_pages: total_crawled,
            latency_ms,
            cost,
        })
        .await;
}

#[instrument(skip(state))]
pub async fn crawl_stream_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CrawlRequest>,
) -> impl IntoResponse {
    let (tx, rx) = mpsc::channel::<CrawlSseEvent>(64);

    tokio::spawn(drive_spider_crawl(req, state, claims, tx));

    let stream = ReceiverStream::new(rx).map(|evt| Ok::<_, Infallible>(to_sse(&evt)));
    Sse::new(stream).keep_alive(KeepAlive::default())
}

#[allow(dead_code)]
fn _unused_imports(_e: ApiError) {}
