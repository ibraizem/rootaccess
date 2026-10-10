use crate::api_log::ApiLogger;
use crate::middleware::auth::Claims;
use crate::models::{
    AppState, SearchCluster, SearchMetadata, SearchRequest, SearchResponse, SearchResultItem,
};
use crate::utils::cache_keys::search_cache_key;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};
use axum::{
    extract::State,
    Json,
};
use chrono::NaiveDate;
use futures::future::join_all;
use neuro_lib::web_search::SearchQuery;
use once_cell::sync::Lazy;
use regex::Regex;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use tracing::{debug, info, instrument};

// ── Concurrency & timeouts ────────────────────────────────────────────────
const SEARCH_MAX_CONCURRENT_SCRAPES: usize = 12; // ↑ from 8 — multi-engine
static SEARCH_SCRAPE_SEM: Lazy<tokio::sync::Semaphore> =
    Lazy::new(|| tokio::sync::Semaphore::new(SEARCH_MAX_CONCURRENT_SCRAPES));

/// Endpoint /v1/search — Moteur de recherche multi-engine gratuit
///
/// Cascade 3-tier gratuit : Race(V8, DDG) → Google → Bing
/// P4: expand queries parallélisées
/// P6: content verifier (anti-spam amélioré)
/// P7: cache intelligent TTL variable
#[utoipa::path(
    post,
    path = "/v1/search",
    tag = "search",
    request_body = SearchRequest,
    responses(
        (status = 200, description = "Search results", body = crate::models::SearchResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn search_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<SearchRequest>,
) -> Result<Json<SearchResponse>, crate::error::ApiError> {
    let start = std::time::Instant::now();
    info!(
        "🔍 Search: query='{}' type='{}' country='{}' freshness='{:?}'",
        req.query, req.search_type, req.country, req.freshness
    );

    // === Flags ===
    let is_pro_mode = req.mode.as_deref() == Some("pro");
    let enable_expand = req.expand.unwrap_or(false) || is_pro_mode;
    let enable_denoise = req.denoise.unwrap_or(false) || is_pro_mode;
    let enable_cluster = req.cluster.unwrap_or(false) || is_pro_mode;
    let enable_rerank = req.rerank.unwrap_or(false) || is_pro_mode;

    // === 0. Cache Hit ===
    let cache_key = search_cache_key(&req);

    if let Some(cached) = state.search_cache.get(&cache_key).await {
        info!("🎯 CACHE HIT (Moka) for '{}'", req.query);
        log_cache_hit(state.clone(), claims, &req.query, &cached, start);
        return Ok(Json(cached));
    }

    // P7: TTL adaptatif selon freshness/type
    let cache_ttl = compute_cache_ttl(&req.freshness, &req.search_type);
    {
        use sqlx::Row;
        let row = sqlx::query(
            "SELECT response FROM search_cache \
             WHERE query_hash = $1 AND created_at > NOW() - INTERVAL '1 second' * $2::int"
        )
        .bind(&cache_key)
        .bind(cache_ttl as i32)
        .fetch_optional(&state.db_pool)
        .await;
        if let Ok(Some(r)) = row {
            if let Ok(json_val) = r.try_get::<serde_json::Value, _>("response") {
                if let Ok(cached) = serde_json::from_value::<SearchResponse>(json_val) {
                    info!("🎯 CACHE HIT (Postgres) for '{}' (ttl={}s)", req.query, cache_ttl);
                    state.search_cache.insert(cache_key.clone(), cached.clone()).await;
                    log_cache_hit(state.clone(), claims, &req.query, &cached, start);
                    return Ok(Json(cached));
                }
            }
        }
    }

    // === 1. Query expansion (optionnel) ===
    let queries = build_queries(&state, &req.query, enable_expand).await;

    let location_name = map_country_code_to_name(&req.country);
    let fetch_count = (req.limit * 4).clamp(20, 200) as u8;

    // === 2. Multi-engine search (parallélisé) ===
    let _scrape_permit = SEARCH_SCRAPE_SEM.acquire().await.ok();

    // P4: Lancer toutes les queries en parallèle (max 4 concurrentes)
    let mut merged_raw = parallel_search(
        &state,
        &queries,
        &location_name,
        &req.search_type,
        fetch_count,
        &req.freshness,
        &req.lang,
    )
    .await;

    // Si 0 résultat, retry avec la query originale seule (dernier recours)
    if merged_raw.is_empty() && queries.len() > 1 {
        tracing::warn!("Multi-query = 0 résultat, retry query unique");
        merged_raw = parallel_search(
            &state,
            &queries[..1.min(queries.len())],
            &location_name,
            &req.search_type,
            fetch_count,
            &req.freshness,
            &req.lang,
        )
        .await;
    }

    // === 3. Post-traitement ===
    let mut items: Vec<SearchResultItem> = merged_raw
        .into_iter()
        .map(|r| {
            let url_clone = r.url.clone();
            SearchResultItem {
                title: r.title,
                link: r.url,
                snippet: html2md::parse_html(&r.description),
                source: "hybrid".to_string(),
                published_date: extract_date_from_text(&r.description)
                    .or_else(|| extract_date_from_url(&url_clone))
                    .map(|d| d.to_string()),
            }
        })
        .filter(|item| filter_by_type(&item.link, &req.search_type))
        .filter(|item| filter_by_domains(&item.link, req.domains.as_deref()))
        .collect();

    // === 4. Tri spécifique par type ===
    match req.search_type.as_str() {
        "news" => items.sort_by(|a, b| b.published_date.cmp(&a.published_date)),
        "academic" => items.sort_by(|a, b| b.snippet.len().cmp(&a.snippet.len())),
        _ => {}
    }

    // === 4bis. Cross-encoder rerank (BGE-reranker-v2-m3) ===
    if enable_rerank && !items.is_empty() {
        items = rerank_cross_encoder(&req.query, items).await;
    }

    // === 5. Scoring + Denoise + Cluster + Pagination ===
    let scored = score_results(&req.query, items);

    let denoised = if enable_denoise {
        denoise_results(scored)
    } else {
        scored
    };

    // P6: Content verifier — filtrer les résultats soft-blockés
    let verified = content_verify(denoised);

    let total_filtered = verified.len();

    let clusters = if enable_cluster {
        Some(cluster_results(&req.query, &verified))
    } else {
        None
    };

    let limit = req.limit as usize;
    let offset = ((req.page.saturating_sub(1)) * req.limit) as usize;
    let paginated: Vec<SearchResultItem> = verified.into_iter().skip(offset).take(limit).collect();

    let latency = start.elapsed().as_millis() as u64;
    debug!(
        "✅ Search done: type='{}' → {} results (of {}) in {}ms",
        req.search_type,
        paginated.len(),
        total_filtered,
        latency
    );

    let output_text = paginated
        .iter()
        .map(|item| item.snippet.as_str())
        .collect::<Vec<_>>()
        .join(" ");
    let output_tokens = count_output_tokens(&output_text);
    let input_tokens = count_input_tokens(&req.query);

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/search".to_string(),
        input_tokens,
        output_tokens,
        latency as i32,
        crate::pricing::SEARCH_EUR,
        200,
    );

    let response = SearchResponse {
        results: paginated,
        metadata: SearchMetadata {
            query: req.query.clone(),
            total_results: total_filtered,
            latency_ms: latency,
            page: req.page,
            limit: req.limit,
            search_type: req.search_type.clone(),
            language_used: req.lang.clone(),
        },
        clusters,
    };

    // Cache write-back
    state.search_cache.insert(cache_key.clone(), response.clone()).await;
    let response_json = serde_json::to_value(&response).unwrap_or(serde_json::Value::Null);
    let _ = sqlx::query(
        "INSERT INTO search_cache (query_hash, response, created_at) \
         VALUES ($1, $2, NOW()) \
         ON CONFLICT (query_hash) DO UPDATE SET \
            response = EXCLUDED.response, created_at = EXCLUDED.created_at"
    )
    .bind(&cache_key)
    .bind(&response_json)
    .execute(&state.db_pool)
    .await;

    Ok(Json(response))
}

// ═══════════════════════════════════════════════════════════════════════════
// P4: Parallel search — toutes les queries en parallèle
// ═══════════════════════════════════════════════════════════════════════════

/// Lance toutes les queries en parallèle via le search_client multi-engine.
async fn parallel_search(
    state: &Arc<AppState>,
    queries: &[String],
    location_name: &str,
    search_type: &str,
    fetch_count: u8,
    freshness: &Option<String>,
    lang: &Option<String>,
) -> Vec<neuro_lib::web_search::SearchResult> {
    let futures: Vec<_> = queries
        .iter()
        .map(|q| {
            let effective_query = build_typed_query(q, search_type);
            let mut query_builder = SearchQuery::new(&effective_query)
                .location(location_name)
                .count(fetch_count);
            if let Some(fresh) = freshness {
                if fresh != "any" {
                    query_builder = query_builder.time_range(fresh);
                }
            }
            if let Some(l) = lang {
                if !l.is_empty() && l != "auto" {
                    query_builder = query_builder.language(l);
                }
            }

            let client = state.search_client.clone();
            let route_mem = state.search_route_memory.clone();
            async move {
                let rm = Some(route_mem.as_ref() as &dyn crate::search_engines::SearchRouteMemory);
                match tokio::time::timeout(
                    Duration::from_secs(8),
                    client.search(&query_builder, rm),
                )
                .await
                {
                    Ok(Ok(results)) => results,
                    Ok(Err(e)) => {
                        tracing::warn!("search KO '{}': {:?}", effective_query, e);
                        Vec::new()
                    }
                    Err(_) => {
                        tracing::warn!("search TIMEOUT '{}'", effective_query);
                        Vec::new()
                    }
                }
            }
        })
        .collect();

    let all_results = join_all(futures).await;
    let mut merged = Vec::new();
    for results in all_results {
        merged.extend(results);
    }
    merged
}

// ═══════════════════════════════════════════════════════════════════════════
// P6: Content verifier — détection de soft-blocks dans les snippets
// ═══════════════════════════════════════════════════════════════════════════

/// Filtre les résultats dont le snippet indique une page de blocage.
fn content_verify(items: Vec<SearchResultItem>) -> Vec<SearchResultItem> {
    items
        .into_iter()
        .filter(|item| !is_soft_blocked_result(item))
        .collect()
}

/// Détecte les snippets qui ressemblent à des pages de blocage.
fn is_soft_blocked_result(item: &SearchResultItem) -> bool {
    let snippet = item.snippet.to_lowercase();
    let title = item.title.to_lowercase();
    let _link = item.link.to_lowercase();

    // Cloudflare challenge pages
    if snippet.contains("checking your browser")
        || snippet.contains("just a moment")
        || snippet.contains("please wait while we verify")
        || snippet.contains("attention required")
        || snippet.contains("access denied")
    {
        return true;
    }

    // CAPTCHA pages
    if snippet.contains("verify you are human")
        || snippet.contains("captcha")
        || snippet.contains("robot")
    {
        return true;
    }

    // Login walls
    if snippet.contains("sign in to view")
        || snippet.contains("please log in")
        || snippet.contains("subscribe to read")
        || snippet.contains("cet article est réservé aux abonnés")
    {
        return true;
    }

    // Suspicious titles
    if title.contains("just a moment")
        || title.contains("checking your browser")
        || title.contains("security check")
        || title.contains("attention required")
    {
        return true;
    }

    // Too short = likely blocked
    if !item.snippet.is_empty() && item.snippet.trim().len() < 20 {
        return true;
    }

    false
}

// ═══════════════════════════════════════════════════════════════════════════
// P7: Cache TTL adaptatif
// ═══════════════════════════════════════════════════════════════════════════

/// Calcule le TTL de cache en secondes selon freshness et type.
fn compute_cache_ttl(freshness: &Option<String>, search_type: &str) -> u64 {
    match search_type {
        "news" => 600,               // 10 min — actualités changent vite
        _ => match freshness.as_deref() {
            Some("hour") => 300,     // 5 min
            Some("day") => 1800,     // 30 min
            Some("week") => 7200,    // 2h
            Some("month") => 14400,  // 4h
            _ => 3600,               // 1h défaut
        },
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Query building & helpers
// ═══════════════════════════════════════════════════════════════════════════

async fn build_queries(state: &Arc<AppState>, query: &str, enable_expand: bool) -> Vec<String> {
    let expanded = if enable_expand {
        expand_queries_llm(state.clone(), query).await
    } else {
        Vec::new()
    };

    let mut queries: Vec<String> = Vec::with_capacity(1 + expanded.len());
    queries.push(query.to_string());

    for q in expanded {
        if q.trim().is_empty() || q.len() > 200 {
            continue;
        }
        if !queries.iter().any(|x| x.eq_ignore_ascii_case(&q)) {
            queries.push(q);
        }
    }

    queries.truncate(4);
    queries
}

async fn expand_queries_llm(state: Arc<AppState>, query: &str) -> Vec<String> {
    let query = query.trim();
    if query.is_empty() {
        return Vec::new();
    }
    let Some(engine_arc) = state.acquire_engine() else { return Vec::new(); };

    let messages = vec![
        (
            "system".to_string(),
            "You generate 3 alternative web search queries. Return ONLY a JSON array of strings. No prose.".to_string(),
        ),
        (
            "user".to_string(),
            format!("Original query: {query}\nProduce 3 variants (more specific, add key entities)."),
        ),
    ];

    let model_name = state.default_model_name_snapshot().unwrap_or_default();
    let prompt = crate::engine::apply_chat_template_for(&messages, true, &model_name);
    let params = crate::engine::SamplingParams::default();
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let gen_start = std::time::Instant::now();
    let raw = match crate::engine::generate_text_blocking_auto(
        &engine_arc,
        &prompt,
        256,
        params,
        cancel,
    )
    .await
    {
        Ok(out) => out.text,
        Err(_) => return Vec::new(),
    };
    crate::middleware::inference_metrics::ENGINE_GENERATE_MS
        .observe(gen_start.elapsed().as_millis() as f64);

    let trimmed = raw.trim();
    let candidate = match (trimmed.find('['), trimmed.rfind(']')) {
        (Some(a), Some(b)) if b > a => &trimmed[a..=b],
        _ => trimmed,
    };
    serde_json::from_str::<Vec<String>>(candidate).unwrap_or_default()
}

// ═══════════════════════════════════════════════════════════════════════════
// Scoring, denoise, cluster, filter, sort — (identique avant, optimisé)
// ═══════════════════════════════════════════════════════════════════════════

fn score_results(query: &str, mut items: Vec<SearchResultItem>) -> Vec<SearchResultItem> {
    let q = query.to_lowercase();
    let q_terms: Vec<&str> = q.split_whitespace().filter(|t| t.len() > 2).collect();

    items.sort_by(|a, b| {
        let sa = lexical_score(&q_terms, a);
        let sb = lexical_score(&q_terms, b);
        sb.cmp(&sa)
    });
    items
}

fn lexical_score(q_terms: &[&str], item: &SearchResultItem) -> i32 {
    let title = item.title.to_lowercase();
    let snippet = item.snippet.to_lowercase();
    let url = item.link.to_lowercase();

    let mut score: i32 = 0;
    for t in q_terms {
        if title.contains(t) { score += 5; }
        if snippet.contains(t) { score += 2; }
        if url.contains(t) { score += 1; }
    }
    score += (item.snippet.len().min(600) as i32) / 120;
    score
}

fn denoise_results(items: Vec<SearchResultItem>) -> Vec<SearchResultItem> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Vec<SearchResultItem> = Vec::with_capacity(items.len());

    for item in items.into_iter() {
        if is_probably_spam(&item) { continue; }
        let key = canonical_url_key(&item.link);
        if !seen.insert(key) { continue; }
        out.push(item);
    }
    out
}

fn canonical_url_key(url: &str) -> String {
    let mut s = url.trim().to_lowercase();
    if let Some(rest) = s.strip_prefix("http://") { s = rest.to_string(); }
    if let Some(rest) = s.strip_prefix("https://") { s = rest.to_string(); }
    if let Some(rest) = s.strip_prefix("www.") { s = rest.to_string(); }
    if let Some((before_hash, _)) = s.split_once('#') { s = before_hash.to_string(); }

    if let Some((path, query)) = s.split_once('?') {
        let filtered_q = query
            .split('&')
            .filter(|kv| {
                let k = kv.split('=').next().unwrap_or("");
                !k.starts_with("utm_") && k != "gclid" && k != "fbclid"
                    && k != "igshid" && k != "mc_cid" && k != "mc_eid" && k != "ref"
            })
            .collect::<Vec<_>>()
            .join("&");
        if filtered_q.is_empty() {
            return path.trim_end_matches('/').to_string();
        }
        return format!("{}?{}", path.trim_end_matches('/'), filtered_q);
    }
    s.trim_end_matches('/').to_string()
}

fn is_probably_spam(item: &SearchResultItem) -> bool {
    let url = item.link.to_lowercase();
    let title = item.title.to_lowercase();
    let snippet = item.snippet.to_lowercase();

    if url.contains("/tag/") || url.contains("/tags/") { return true; }
    if url.contains("/amp") || url.ends_with("/amp/") { return true; }
    if url.contains("pinterest.") || url.contains("/pin/") { return true; }
    if title.contains("login") || title.contains("sign in") || title.contains("subscribe") { return true; }
    if snippet.contains("enable javascript") || snippet.contains("please enable cookies") { return true; }
    if item.snippet.trim().len() < 40 { return true; }
    false
}

fn build_typed_query(query: &str, search_type: &str) -> String {
    match search_type {
        "news"     => format!("{} site:news OR inurl:article OR inurl:actualite", query),
        "images"   => format!("{} filetype:jpg OR filetype:png OR filetype:webp", query),
        "videos"   => format!("{} site:youtube.com OR site:vimeo.com OR site:dailymotion.com", query),
        "shopping" => format!("{} acheter OR buy OR prix OR price OR shop", query),
        "academic" => format!("{} site:arxiv.org OR site:pubmed.ncbi.nlm.nih.gov OR site:researchgate.net OR site:scholar.google.com OR filetype:pdf", query),
        _          => query.to_string(),
    }
}

fn filter_by_type(url: &str, search_type: &str) -> bool {
    match search_type {
        "images" => {
            let lower = url.to_lowercase();
            lower.ends_with(".jpg") || lower.ends_with(".jpeg") || lower.ends_with(".png")
                || lower.ends_with(".webp") || lower.ends_with(".gif") || lower.ends_with(".svg")
                || lower.contains("/images/") || lower.contains("/img/") || lower.contains("cdn.")
                || lower.contains("imgur.") || lower.contains("i.redd.it")
        }
        "videos" => {
            let lower = url.to_lowercase();
            lower.contains("youtube.com") || lower.contains("youtu.be") || lower.contains("vimeo.com")
                || lower.contains("dailymotion.com") || lower.contains("twitch.tv")
                || lower.contains("bilibili.com") || lower.contains("/watch") || lower.contains("/video")
        }
        "shopping" => {
            let lower = url.to_lowercase();
            lower.contains("amazon.") || lower.contains("ebay.") || lower.contains("aliexpress.")
                || lower.contains("cdiscount.") || lower.contains("fnac.") || lower.contains("ldlc.")
                || lower.contains("shopify.") || lower.contains("boutique") || lower.contains("/product")
                || lower.contains("/shop") || lower.contains("/catalog")
        }
        "academic" => {
            let lower = url.to_lowercase();
            lower.contains("arxiv.org") || lower.contains("pubmed.") || lower.contains("researchgate.net")
                || lower.contains("scholar.google.") || lower.contains("semanticscholar.org")
                || lower.contains("nature.com") || lower.contains("sciencedirect.") || lower.contains("springer.")
                || lower.contains("hal.science") || lower.ends_with(".pdf")
        }
        "news" => !url.ends_with(".pdf"),
        _ => true,
    }
}

fn filter_by_domains(url: &str, domains_str: Option<&str>) -> bool {
    let Some(raw) = domains_str else { return true; };
    if raw.is_empty() { return true; }

    let mut includes: Vec<&str> = Vec::new();
    let mut excludes: Vec<&str> = Vec::new();

    for part in raw.split(',') {
        let t = part.trim();
        if let Some(stripped) = t.strip_prefix('-') { excludes.push(stripped.trim()); }
        else if let Some(stripped) = t.strip_prefix('+') { includes.push(stripped.trim()); }
        else if !t.is_empty() { includes.push(t); }
    }

    if excludes.iter().any(|d| url.contains(d)) { return false; }
    if !includes.is_empty() { return includes.iter().any(|d| url.contains(d)); }
    true
}

fn cluster_results(query: &str, items: &[SearchResultItem]) -> Vec<SearchCluster> {
    let mut by_host: std::collections::BTreeMap<String, Vec<SearchResultItem>> = std::collections::BTreeMap::new();
    for it in items.iter().cloned() {
        let host = extract_host(&it.link).unwrap_or_else(|| "unknown".to_string());
        by_host.entry(host).or_default().push(it);
    }

    let mut clusters: Vec<SearchCluster> = by_host
        .into_iter()
        .map(|(host, mut results)| {
            results.truncate(6);
            SearchCluster { label: host, results }
        })
        .collect();

    let q = query.to_lowercase();
    let q_terms: Vec<&str> = q.split_whitespace().filter(|t| t.len() > 2).collect();
    clusters.sort_by(|a, b| {
        let sa = a.results.first().map(|r| lexical_score(&q_terms, r)).unwrap_or(0);
        let sb = b.results.first().map(|r| lexical_score(&q_terms, r)).unwrap_or(0);
        sb.cmp(&sa)
    });
    clusters.truncate(8);
    clusters
}

fn extract_host(url: &str) -> Option<String> {
    let mut s = url.trim().to_lowercase();
    if let Some(rest) = s.strip_prefix("http://") { s = rest.to_string(); }
    if let Some(rest) = s.strip_prefix("https://") { s = rest.to_string(); }
    if let Some(rest) = s.strip_prefix("www.") { s = rest.to_string(); }
    let host = s.split('/').next()?.to_string();
    if host.is_empty() { None } else { Some(host) }
}

/// Cross-encoder reranking via fastembed (BGE-reranker-v2-m3).
///
/// Remplace l'ancien rerank_bge_m3 (bi-encoder cosine) par un vrai
/// cross-encoder qui encode jointement (query, document) pour un score
/// de pertinence beaucoup plus précis.
async fn rerank_cross_encoder(query: &str, items: Vec<SearchResultItem>) -> Vec<SearchResultItem> {
    let start = std::time::Instant::now();
    let n_candidates = items.len();

    // Construire les candidats (title + snippet)
    let candidates: Vec<String> = items
        .iter()
        .map(|item| format!("{} {}", item.title, item.snippet))
        .collect();

    match crate::reranker::rerank(query, candidates, 0).await {
        Ok(ranked) => {
            // Reconstruire la liste dans l'ordre reranké
            let reranked: Vec<SearchResultItem> = ranked
                .into_iter()
                .map(|(_, idx)| items[idx].clone())
                .collect();
            debug!(
                "🧬 cross-encoder rerank: {} items → {} en {}ms",
                n_candidates,
                reranked.len(),
                start.elapsed().as_millis()
            );
            reranked
        }
        Err(e) => {
            tracing::warn!("cross-encoder rerank KO ({e}), fallback ordre original");
            items
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

fn map_country_code_to_name(code: &str) -> String {
    match code.to_lowercase().as_str() {
        "fr" => "France",
        "us" | "usa" => "United States",
        "gb" | "uk" => "United Kingdom",
        "de" => "Germany",
        "es" => "Spain",
        "it" => "Italy",
        "ca" => "Canada",
        "jp" => "Japan",
        "br" => "Brazil",
        "au" => "Australia",
        other => return other.to_string(),
    }
    .to_string()
}

fn extract_date_from_text(text: &str) -> Option<NaiveDate> {
    static RE_ISO: Lazy<Regex> = Lazy::new(|| Regex::new(r"(\d{4})-(\d{2})-(\d{2})").unwrap());
    static RE_FR: Lazy<Regex> = Lazy::new(|| Regex::new(r"(\d{2})/(\d{2})/(\d{4})").unwrap());
    static RE_YEAR: Lazy<Regex> = Lazy::new(|| Regex::new(r"(19|20)\d{2}").unwrap());

    if let Some(c) = RE_ISO.captures(text) {
        return NaiveDate::from_ymd_opt(c[1].parse().unwrap_or(0), c[2].parse().unwrap_or(1), c[3].parse().unwrap_or(1));
    }
    if let Some(c) = RE_FR.captures(text) {
        return NaiveDate::from_ymd_opt(c[3].parse().unwrap_or(0), c[2].parse().unwrap_or(1), c[1].parse().unwrap_or(1));
    }
    if let Some(c) = RE_YEAR.captures(text) {
        return NaiveDate::from_ymd_opt(c[0].parse().unwrap_or(0), 1, 1);
    }
    None
}

fn extract_date_from_url(url: &str) -> Option<NaiveDate> {
    static RE_URL: Lazy<Regex> = Lazy::new(|| Regex::new(r"/(20\d{2})[/-](\d{2})[/-](\d{2})/").unwrap());
    RE_URL.captures(url).and_then(|c| {
        NaiveDate::from_ymd_opt(c[1].parse().unwrap_or(0), c[2].parse().unwrap_or(1), c[3].parse().unwrap_or(1))
    })
}

fn log_cache_hit(
    state: Arc<AppState>,
    claims: Claims,
    query: &str,
    response: &SearchResponse,
    start: std::time::Instant,
) {
    let output_text = response.results.iter().map(|r| r.snippet.as_str()).collect::<Vec<_>>().join(" ");
    let input_tokens = count_input_tokens(query);
    let output_tokens = count_output_tokens(&output_text);
    let latency = start.elapsed().as_millis() as i32;
    ApiLogger::log_usage(state, claims, "/v1/search".to_string(), input_tokens, output_tokens, latency, 0.0, 200);
}
