use axum::{
    extract::State,
    Json,
};
use std::sync::Arc;
use crate::models::{AppState, MapRequest, MapResponse};
use crate::utils::tokens::{count_input_tokens, count_output_tokens};
use tracing::{info, warn, instrument};
use crate::middleware::auth::Claims;
use crate::api_log::ApiLogger;
use reqwest::Client;
use std::collections::HashSet;
use url::Url;
use std::time::Instant; // Keep this import as it's used for `start` and `latency_ms`

/// Endpoint /v1/map (Découverte Sitemap & Crawl)
#[utoipa::path(
    post,
    path = "/v1/map",
    tag = "map",
    request_body = MapRequest,
    responses(
        (status = 200, description = "URL discovery result", body = crate::models::MapResponse),
        (status = 400, description = "Invalid URL or parameters"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn map_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<MapRequest>,
) -> Result<Json<MapResponse>, crate::error::ApiError> {
    let start = Instant::now();
    info!("Mapping domain: {} (limit={}, timeout={}ms, sitemap={}, subdomains={})", 
        req.domain_url, req.url_limit, req.timeout, !req.ignore_sitemap, req.include_subdomains);

    // 🚫 SSRF Protection: Vérifier que l'URL ne pointe pas vers une IP privée (DNS rebinding inclus)
    if let Err(e) = crate::security::validate_url_not_internal(&req.domain_url).await {
        return Err(crate::error::ApiError::Validation(e));
    }

    let base_url = Url::parse(&req.domain_url)
        .map_err(|_| crate::error::ApiError::Validation("Invalid URL".into()))?;

    let _domain = base_url.domain()
        .ok_or_else(|| crate::error::ApiError::Validation("No domain found".into()))?;
    
    // Configurer le client avec le timeout demandé.
    // Si `proxy_country` est fourni et qu'un proxy résident pour ce pays est
    // configuré (`OBSCURA_PROXY_<CC>` env), on route la requête sortante au
    // travers. Sinon, fail-soft : on part en direct + log warning.
    let proxy_url_opt = req
        .proxy_country
        .as_deref()
        .and_then(|cc| crate::pilot::proxy_for_country(cc));

    let mut client_builder = Client::builder()
        .timeout(std::time::Duration::from_millis(req.timeout))
        .user_agent("NeuroGraph/1.0");

    if let Some(proxy_url) = &proxy_url_opt {
        match reqwest::Proxy::all(proxy_url.as_str()) {
            Ok(p) => {
                client_builder = client_builder.proxy(p);
                info!(
                    "🌍 Proxy country '{}' → {}",
                    req.proxy_country.as_deref().unwrap_or(""),
                    proxy_url
                );
            }
            Err(e) => warn!(
                "proxy '{}' invalide pour country '{}': {} — fallback direct",
                proxy_url,
                req.proxy_country.as_deref().unwrap_or(""),
                e
            ),
        }
    } else if let Some(cc) = &req.proxy_country {
        warn!(
            "proxy_country='{}' demandé mais OBSCURA_PROXY_{} non configuré — fallback direct",
            cc,
            cc.to_uppercase()
        );
    }

    let client = client_builder.build()?;

    let mut urls = Vec::new();
    let mut source = "sitemap";

    // 1. Stratégie Sitemaps (si pas ignorée)
    if !req.ignore_sitemap {
        // Tentative Robots.txt -> Sitemap
        let robots_url = base_url.join("/robots.txt").unwrap_or(base_url.clone());
        let sitemap_url = base_url.join("/sitemap.xml").unwrap_or(base_url.clone());
        
        let mut sitemaps_to_check = vec![sitemap_url.to_string()];
        
        if let Ok(resp) = client.get(robots_url).send().await {
            if resp.status().is_success() {
                let text = resp.text().await.unwrap_or_default();
                for line in text.lines() {
                    if line.to_lowercase().starts_with("sitemap:") {
                        if let Some(url) = line.split_once(':').map(|x| x.1) {
                            sitemaps_to_check.push(url.trim().to_string());
                        }
                    }
                }
            }
        }

        // Parsing Sitemap(s)
        for map_url in sitemaps_to_check {
            if urls.len() >= req.url_limit { break; }
            
            if let Ok(map_urls) = fetch_sitemap_recursive(&client, &map_url, 0, req.url_limit - urls.len()).await {
                if !map_urls.is_empty() {
                    urls.extend(map_urls);
                }
            }
        }
    }

    // 2. Fallback Crawl (si ignore_sitemap OU si sitemap vide)
    let found_in_sitemap = !urls.is_empty();
    if req.ignore_sitemap || !found_in_sitemap {
        source = "crawl";
        if !req.ignore_sitemap {
            info!("Pas de sitemap trouvé, lancement crawl BFS");
        } else {
            info!("Sitemap ignoré, lancement crawl BFS direct");
        }
        
        // Crawl BFS paramétrable avec gestion sous-domaines (SOTA V10)
        let crawled = bfs_crawl(
            &client, 
            base_url.clone(), 
            req.max_depth as usize,
            req.url_limit,
            req.include_subdomains
        ).await;
        urls = crawled;
    }

    // 3. Filtrage & Déduplication
    urls.sort();
    urls.dedup();

    // Application du search_filter si présent
    if let Some(filter) = &req.search_filter {
        if !filter.is_empty() {
            let filter_lower = filter.to_lowercase();
            urls.retain(|u| u.to_lowercase().contains(&filter_lower));
        }
    }

    // Application stricte de la limite finale
    if urls.len() > req.url_limit {
        urls.truncate(req.url_limit);
    }

    let latency_ms = start.elapsed().as_millis() as u64;
    let input_tokens = count_input_tokens(&req.domain_url);
    let output_text = urls.join(" ");
    let output_tokens = count_output_tokens(&output_text);

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/map".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32, // Used latency_ms
        crate::pricing::MAP_EUR,
        200,
    ); 

    Ok(Json(MapResponse {
        total: urls.len(),
        urls,
        source: source.to_string(),
    }))
}

/// Récupère récursivement les URLs depuis un sitemap.
///
/// Stratégie de parsing : regex sur `<loc>...</loc>` (vs quick_xml event-based)
/// car les namespaces XML (`<urlset xmlns="...">`) faisaient échouer le match
/// par tag name sur certains sites comme `llmlayer.ai` (vérifié : sitemap valide
/// retournait 0 URLs avec l'ancien parser).
///
/// Distinction sitemapindex (nested) vs urlset (urls finales) : on regarde si
/// la racine est `<sitemapindex>` (alors les `<loc>` pointent vers d'autres
/// sitemaps à fetch récursivement) ou `<urlset>` (les `<loc>` sont des URLs).
#[async_recursion::async_recursion]
async fn fetch_sitemap_recursive(client: &Client, url: &str, depth: usize, limit: usize) -> anyhow::Result<Vec<String>> {
    if depth > 3 {
        warn!("Sitemap recursion limit reached for {}", url);
        return Ok(Vec::new());
    }
    if limit == 0 {
        return Ok(Vec::new());
    }

    let resp = client.get(url).send().await?;
    if !resp.status().is_success() {
        return Err(anyhow::anyhow!("Status {}", resp.status()));
    }

    let xml = resp.text().await?;

    // Détection du type de sitemap : si <sitemapindex> est présent dans les
    // 500 premiers chars, c'est un index pointant vers d'autres sitemaps.
    let is_index = xml.get(..xml.len().min(500))
        .map(|head| head.contains("<sitemapindex"))
        .unwrap_or(false);

    // Extraction de toutes les URLs entre <loc>...</loc> (tolère whitespace +
    // CDATA wrapping). Regex pré-compilée via OnceLock (init once).
    use std::sync::OnceLock;
    static LOC_RE: OnceLock<regex::Regex> = OnceLock::new();
    let re = LOC_RE.get_or_init(|| {
        regex::Regex::new(r"<loc[^>]*>\s*(?:<!\[CDATA\[)?\s*([^<\s]+)\s*(?:\]\]>)?\s*</loc>").unwrap()
    });

    let all_locs: Vec<String> = re
        .captures_iter(&xml)
        .filter_map(|cap| cap.get(1).map(|m| m.as_str().to_string()))
        .collect();

    info!(
        "📄 sitemap {}: {} <loc> entries trouvées (is_index={})",
        url, all_locs.len(), is_index
    );

    let (urls, nested_sitemaps): (Vec<String>, Vec<String>) = if is_index {
        // Toutes les loc pointent vers d'autres sitemaps à fetch.
        (Vec::new(), all_locs)
    } else {
        // Sitemap final : toutes les loc sont des URLs de pages.
        (all_locs.into_iter().take(limit).collect(), Vec::new())
    };

    let mut urls = urls;
    
    if is_index {
        use futures::{stream, StreamExt};
        const CONCURRENT_REQUESTS: usize = 5;

        // On ne peut pas facilement passer 'limit' dynamique aux streams parallèles
        // Donc on fetch, et on coupe après. Optimisation 'best effort'.
        let remaining_limit = if limit > urls.len() { limit - urls.len() } else { 0 };

        if remaining_limit > 0 {
            let results: Vec<anyhow::Result<Vec<String>>> = stream::iter(nested_sitemaps)
                .map(|sub_map| {
                    let client = client.clone();
                    async move {
                        fetch_sitemap_recursive(&client, &sub_map, depth + 1, remaining_limit).await
                    }
                })
                .buffer_unordered(CONCURRENT_REQUESTS)
                .collect()
                .await;

            for sub_urls in results.into_iter().flatten() {
                urls.extend(sub_urls);
                if urls.len() >= limit { break; }
            }
        }
    }
    
    Ok(urls)
}

async fn bfs_crawl(
    client: &Client, 
    start_url: Url, 
    max_depth: usize, 
    limit: usize,
    include_subdomains: bool
) -> Vec<String> {
    let mut visited = HashSet::new();
    let mut queue = std::collections::VecDeque::new();
    let mut results = Vec::new();
    
    let root_domain = start_url.domain().unwrap_or("").to_string();

    queue.push_back((start_url.clone(), 0));
    visited.insert(start_url.to_string());
    
    while let Some((url, depth)) = queue.pop_front() {
        if results.len() >= limit { break; }
        if depth >= max_depth { continue; }

        // 1) Fetch HTTP brut + extract_links (rapide, marche pour SSR/static).
        let mut links: Vec<String> = Vec::new();
        if let Ok(resp) = client.get(url.clone()).send().await {
            let is_html = resp.headers().get("content-type")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.contains("text/html"))
                .unwrap_or(true);
            if is_html {
                if let Ok(html) = resp.text().await {
                    links = extract_links(&html, &url);
                }
            }
        }

        // 2) Fallback cascade tier 2 V8 → tier 3 Chromium si HTTP brut n'a rien.
        //    Cas SPA Next.js/React où le HTML SSR = `<div id="__next"></div>`
        //    sans liens hardcodés. Le tier 3 Chromium rend vraiment la page
        //    (fetch bundles JS externes) ce que V8 deno_core ne fait pas.
        if links.is_empty() {
            if let Ok(result) = crate::handlers::fetch_strategy::fetch_with_fallback(
                url.as_str(),
                crate::handlers::fetch_strategy::FetchStrategy::default(),
            ).await {
                // ra-pilot-core::extract a déjà collecté les links absolus.
                links = result.extraction.content.links.into_iter().map(|l| l.href).collect();
                // Si extract n'a pas trouvé de links (cas Readability fail),
                // on re-parse le HTML rendu via extract_links comme dernier recours.
                if links.is_empty() {
                    if let Some(html) = result.html.as_deref() {
                        links = extract_links(html, &url);
                    }
                }
            }
        }

        for link in links {
            if results.len() >= limit { break; }
            if visited.contains(&link) { continue; }
            let Ok(u) = Url::parse(&link) else { continue };
            let Some(d) = u.domain() else { continue };
            let is_allowed = if include_subdomains {
                d.ends_with(&root_domain)
            } else {
                d == root_domain
            };
            if !is_allowed { continue; }
            visited.insert(link.clone());
            results.push(link.clone());
            queue.push_back((u, depth + 1));
        }
    }
    results
}

fn extract_links(html: &str, base: &Url) -> Vec<String> {
    use scraper::{Html, Selector};
    let document = Html::parse_document(html);
    let selector = Selector::parse("a").unwrap();
    let mut links = Vec::new();
    
    for element in document.select(&selector) {
        if let Some(href) = element.value().attr("href") {
            if let Ok(url) = base.join(href) {
                links.push(url.to_string());
            }
        }
    }
    links
}
