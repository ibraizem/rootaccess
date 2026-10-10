use axum::{
    extract::State,
    Json,
};
use std::sync::Arc;
use crate::models::{AppState, ScrapeRequest, ScrapeResponse, ScrapeMetadata};
use crate::middleware::auth::Claims;
use crate::api_log::ApiLogger;
use crate::utils::tokens::count_output_tokens;
use crate::utils::sanitize::{sanitize_html, sanitize_markdown};
use tracing::{info, warn, instrument};
use std::time::Duration;

/// Endpoint /v1/scrape (Lecteur Universel)
#[utoipa::path(
    post,
    path = "/v1/scrape",
    tag = "scrape",
    request_body = ScrapeRequest,
    responses(
        (status = 200, description = "Scraped page content", body = crate::models::ScrapeResponse),
        (status = 400, description = "Invalid URL or parameters"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit / concurrency limit"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn scrape_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<ScrapeRequest>,
) -> Result<Json<ScrapeResponse>, crate::error::ApiError> {
    let _permit = match state.scrape_semaphore.clone().try_acquire_owned() {
        Ok(p) => p,
        Err(_) => {
            return Err(crate::error::ApiError::RateLimited {
                retry_after_secs: 1,
                message: "Scrape concurrency limit reached".to_string(),
            });
        }
    };

    let start = std::time::Instant::now();
    info!(
        "Scraping: url='{}' format='{}' main_only={} images={} links={} proxy={}",
        req.url, req.format, req.main_content_only, req.include_images, req.include_links, req.advanced_proxy
    );

    // 🚫 SSRF Protection: Vérifier que l'URL ne pointe pas vers une IP privée (DNS rebinding inclus)
    if let Err(e) = crate::security::validate_url_not_internal(&req.url).await {
        return Err(crate::error::ApiError::Validation(e));
    }

    // ── 0. Si `stealth=true`, l'utilisateur force le rendu navigateur (anti-bot
    //       dur connu, SPA pures sans SSR). On utilise la cascade aggressive
    //       (min_chars=400) qui escalade plus tôt vers V8 puis tier 3 Chromium
    //       full browser. Important : NE PAS court-circuiter le tier 3, sinon
    //       les SPA pures comme llmlayer.ai retournent vide ou que le JS
    //       inline (cas innerText sur V8 deno_core sans layout).
    if req.stealth {
        info!("stealth=true → cascade aggressive (tier1→tier2→tier3 Chromium) pour {}", req.url);
        let result = crate::handlers::fetch_strategy::fetch_with_fallback(
            &req.url,
            crate::handlers::fetch_strategy::FetchStrategy::aggressive(),
        )
        .await?;
        let raw = result.content.clone();
        let mut content = match req.format.as_str() {
            "text" => result.extraction.content.plain_text.clone(),
            "html" => sanitize_html(&result.html.clone().unwrap_or_default()),
            _ => sanitize_markdown(&raw),
        };
        let title = result.title.clone();
        if !req.include_images && req.format != "html" {
            content = content.lines().filter(|l| !l.trim_start().starts_with("![")).collect::<Vec<_>>().join("\n");
        }
        if !req.include_links && req.format != "html" {
            content = strip_markdown_links(&content);
        }
        let latency = start.elapsed().as_millis() as u64;
        let output_tokens = count_output_tokens(&content);
        let input_tokens = count_output_tokens(&req.url);
        ApiLogger::log_usage(
            state.clone(), claims, "/v1/scrape".to_string(),
            input_tokens, output_tokens, latency as i32, crate::pricing::SCRAPE_EUR, 200,
        );
        return Ok(Json(ScrapeResponse {
            url: req.url,
            title,
            content,
            metadata: ScrapeMetadata { content_type: req.format, token_count: output_tokens as usize, latency_ms: latency },
            tier_used: result.tier_used.as_str().to_string(),
            structured: None,
        }));
    }

    // ── 0bis. Si `proxy_country` est fourni et qu'un proxy résidentiel
    // est configuré (ENV `OBSCURA_PROXY_<CC>`), on bypass ra-pilot et on
    // fetch direct via reqwest + proxy. Le state.scraper est partagé globalement,
    // pas possible de le reconfigurer per-request.
    if let Some(cc) = req.proxy_country.as_deref().filter(|s| !s.trim().is_empty()) {
        if let Some(proxy_url) = crate::pilot::proxy_for_country(cc) {
            info!("scrape: routage via proxy country '{}' → {}", cc, proxy_url);
            match scrape_via_proxy(&req.url, &proxy_url).await {
                Ok((raw, title)) => {
                    let mut content = match req.format.as_str() {
                        "text" => raw.clone(),
                        "html" => sanitize_html(&raw),
                        _ => sanitize_markdown(&raw),
                    };
                    if !req.include_images && req.format != "html" {
                        content = content.lines().filter(|l| !l.trim_start().starts_with("![")).collect::<Vec<_>>().join("\n");
                    }
                    if !req.include_links && req.format != "html" {
                        content = strip_markdown_links(&content);
                    }
                    let latency = start.elapsed().as_millis() as u64;
                    let output_tokens = count_output_tokens(&content);
                    let input_tokens = count_output_tokens(&req.url);
                    ApiLogger::log_usage(
                        state.clone(), claims, "/v1/scrape".to_string(),
                        input_tokens, output_tokens, latency as i32, crate::pricing::SCRAPE_EUR, 200,
                    );
                    return Ok(Json(ScrapeResponse {
                        url: req.url,
                        title,
                        content,
                        metadata: ScrapeMetadata { content_type: req.format, token_count: output_tokens as usize, latency_ms: latency },
                        tier_used: "http".to_string(),
                        structured: None,
                    }));
                }
                Err(e) => {
                    warn!("scrape via proxy '{}' échoué ({}), fallback ra-pilot sans proxy", proxy_url, e);
                }
            }
        } else {
            warn!("scrape: proxy_country='{}' demandé mais aucun OBSCURA_PROXY_{} configuré — fallback direct", cc, cc.to_uppercase());
        }
    }

    // F9 — PDF auto-routing : si l'URL pointe vers un PDF (extension ou
    // Content-Type), on bypass ra-pilot (le navigateur ne sait pas lire les
    // PDF) et on délègue à lopdf via `extract_pdf`.
    if is_likely_pdf(&req.url) {
        match fetch_and_extract_pdf(&req.url).await {
            Ok((title, content)) => {
                let latency = start.elapsed().as_millis() as u64;
                let output_tokens = count_output_tokens(&content);
                let input_tokens = count_output_tokens(&req.url);
                ApiLogger::log_usage(
                    state.clone(), claims, "/v1/scrape".to_string(),
                    input_tokens, output_tokens, latency as i32, crate::pricing::SCRAPE_EUR, 200,
                );
                return Ok(Json(ScrapeResponse {
                    url: req.url,
                    title,
                    content,
                    metadata: ScrapeMetadata {
                        content_type: "text".to_string(),
                        token_count: output_tokens as usize,
                        latency_ms: latency,
                    },
                    tier_used: "http".to_string(),
                    structured: None,
                }));
            }
            Err(e) => {
                warn!("scrape: PDF detect mais extract échoué ({}), fallback ra-pilot", e);
            }
        }
    }

    // ── 1. Pipeline de fetch unifié — cascade tier 1 webclaw → tier 2 V8 ──
    //
    // Toute la logique (timeout, threshold min_content_chars, fallback V8 sur
    // SPA/Cloudflare, choix du HTML brut pour les extracteurs custom) est
    // centralisée dans `fetch_strategy::fetch_with_fallback`. Cf. module pour
    // les détails de cascade.
    info!("scrape: fetch_with_fallback (aggressive preset) pour {}", req.url);
    let fetch_result = crate::handlers::fetch_strategy::fetch_with_fallback(
        &req.url,
        crate::handlers::fetch_strategy::FetchStrategy::aggressive(),
    )
    .await?;
    info!(
        "scrape: tier_used={:?} elapsed={}ms title='{}' chars={}",
        fetch_result.tier_used,
        fetch_result.elapsed_ms,
        fetch_result.title,
        fetch_result.content.chars().count(),
    );

    let title = fetch_result.title.clone();
    let mut content = match req.format.as_str() {
        "text" => fetch_result.extraction.content.plain_text.clone(),
        "html" => sanitize_html(&fetch_result.html.clone().unwrap_or_default()),
        _ => sanitize_markdown(&fetch_result.content),
    };

    // F6 — Structured data extraction depuis le HTML brut récupéré (JSON-LD,
    // __NEXT_DATA__, Open Graph, Twitter, meta). On utilise le HTML du
    // FetchResult au lieu de re-fetcher via PilotClient (qui peut être stale).
    let structured_data = fetch_result
        .html
        .as_deref()
        .map(crate::handlers::structured::extract_structured);

    // ── 2. Post-traitement selon les options ─────────────────────────────

    // include_images = false → supprime les lignes Markdown d'images ![...](...)
    if !req.include_images && req.format != "html" {
        content = content
            .lines()
            .filter(|line| !line.trim_start().starts_with("!["))
            .collect::<Vec<_>>()
            .join("\n");
    }

    // include_links = false → remplace [text](url) par `text` (linkless Markdown)
    if !req.include_links && req.format != "html" {
        // Regex-free SOTA: itération caractère par caractère O(n)
        content = strip_markdown_links(&content);
    }

    // advanced_proxy: flag loggué — le proxy résidentiel est géré côté ra-pilot
    // via la config du pool (en production, injectée via `state.scraper`).
    if req.advanced_proxy {
        info!("Advanced proxy mode activé pour {}", req.url);
    }

    let latency = start.elapsed().as_millis() as u64;
    let output_tokens = count_output_tokens(&content);
    let input_tokens = count_output_tokens(&req.url);

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/scrape".to_string(),
        input_tokens,
        output_tokens,
        latency as i32,
        crate::pricing::SCRAPE_EUR, // Coût SOTA
        200,
    );

    Ok(Json(ScrapeResponse {
        url: req.url,
        title,
        content: content.clone(),
        metadata: ScrapeMetadata {
            content_type: req.format,
            token_count: output_tokens as usize,
            latency_ms: latency,
        },
        tier_used: fetch_result.tier_used.as_str().to_string(),
        structured: structured_data,
    }))
}

/// Détecte une page de challenge anti-bot (Cloudflare, captcha, rate-limit, etc.)
/// dans le HTML retourné par le scrape statique. Si match, on déclenche le
/// fallback ra-pilot stealth (tier-3) qui résout généralement le challenge JS.
/// Fetch HTML via reqwest avec un proxy spécifique (SOCKS5/HTTP/HTTPS supportés
/// par reqwest si compilé avec features `socks`). Convertit en Markdown puis
/// retourne `(markdown, title)`.
async fn scrape_via_proxy(url: &str, proxy_url: &str) -> Result<(String, String), String> {
    let proxy = reqwest::Proxy::all(proxy_url).map_err(|e| format!("proxy invalide: {e}"))?;
    let client = reqwest::Client::builder()
        .proxy(proxy)
        .timeout(Duration::from_secs(20))
        .user_agent("Mozilla/5.0 (RootAccess/scrape)")
        .build()
        .map_err(|e| format!("client build: {e}"))?;
    let resp = client.get(url).send().await.map_err(|e| format!("HTTP: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP status {}", resp.status()));
    }
    let html = resp.text().await.map_err(|e| format!("read body: {e}"))?;
    let title = scraper::Html::parse_document(&html)
        .select(&scraper::Selector::parse("title").unwrap())
        .next()
        .map(|t| t.text().collect::<String>().trim().to_string())
        .unwrap_or_default();
    let markdown = html2md::parse_html(&html);
    Ok((sanitize_markdown(&markdown), title))
}

// `is_anti_bot_page` retiré : ra-pilot gère le bypass anti-bot nativement
// (TLS-fingerprint Chromium + V8 + DOM rendering), pas besoin d'une détection
// heuristique post-fetch comme on faisait avant.

/// Supprime les liens Markdown `[text](url)` → `text` en O(n) sans regex.
fn strip_markdown_links(input: &str) -> String {
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut out = String::with_capacity(len);
    let mut i = 0;

    while i < len {
        if bytes[i] == b'[' {
            // Cherche la fermeture du texte `]`
            if let Some(close_bracket) = input[i..].find("](") {
                let text_end = i + close_bracket;
                let text = &input[i + 1..text_end];
                // Cherche la parenthèse fermante `)`
                let after_open = text_end + 2; // après `](`
                if let Some(close_paren) = input[after_open..].find(')') {
                    out.push_str(text);
                    i = after_open + close_paren + 1;
                    continue;
                }
            }
        }
        // Copie le caractère tel quel
        out.push(bytes[i] as char);
        i += 1;
    }

    out
}

/// Pipeline de scrape pour pages dynamiques :
// Fonctions internes `scrape_dynamic_with_fallbacks`, `scrape_webclaw`,
// `scrape_obscura` supprimées : remplacées par
// `crate::handlers::fetch_strategy::fetch_with_fallback` qui factorise la
// cascade pour scrape + brand + diff + documents (HTML).

/// Détecte si l'URL pointe probablement vers un PDF (extension OU mention).
fn is_likely_pdf(url: &str) -> bool {
    let u = url.to_ascii_lowercase();
    u.ends_with(".pdf")
        || u.contains(".pdf?")
        || u.contains(".pdf#")
        || u.contains("/pdf/")
}

/// F9 — Fetch PDF binaire via reqwest puis extract texte via `extract_pdf` de
/// `handlers::documents`. Retourne (titre, contenu plain-text).
async fn fetch_and_extract_pdf(url: &str) -> Result<(String, String), String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .user_agent(neuro_lib::scrape_pipeline::BrowserProfile::Chrome.user_agent())
        .build()
        .map_err(|e| format!("PDF client: {e}"))?;
    let resp = client.get(url).send().await.map_err(|e| format!("PDF fetch: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("PDF HTTP status {}", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("PDF bytes: {e}"))?;
    // `extract_pdf` retourne `(full_text, title, doc_type, page_count)`.
    let (content, title, _doc_type, _pages) =
        crate::handlers::documents::extract_pdf(&bytes).map_err(|e| format!("PDF parse: {e}"))?;
    Ok((title, content))
}
