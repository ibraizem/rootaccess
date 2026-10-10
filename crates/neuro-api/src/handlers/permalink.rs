//! Permalinks publics pour les réponses /v1/answer.
//!
//! Endpoint : `GET /r/:slug` — rend la réponse en HTML server-side (markdown
//! converti via `pulldown-cmark`, sources affichées en cards, métadonnées
//! OpenGraph pour partage social).
//!
//! Les réponses sont insérées en base via [`store_answer`] depuis
//! `answer_handler` (mode JSON synchrone). Le slug est un uuid-v4 raccourci
//! aux 10 premiers caractères hex (~40 bits — suffisant pour des centaines
//! de millions d'entrées sans collision en pratique).

use crate::error::ApiError;
use crate::models::{AppState, SearchResultItem};
use axum::{
    extract::{Path, State},
    http::{header, StatusCode},
    response::{Html, IntoResponse, Response},
};
use serde_json::Value as JsonValue;
use sqlx::Row;
use std::sync::Arc;
use uuid::Uuid;

/// Génère un slug court à partir d'un UUID v4 — 10 caractères hex.
pub fn generate_slug() -> String {
    let id = Uuid::new_v4();
    id.simple().to_string()[..10].to_string()
}

/// Insère une réponse en base. Retourne le slug généré.
///
/// Fail-soft : si l'INSERT échoue (DB down, table absente avant migration,
/// etc.), retourne une erreur — le handler appelant peut choisir d'ignorer
/// pour ne pas casser la réponse principale.
///
/// `owner_user_id` est utilisé par `GET /v1/answers/recent` pour filtrer
/// l'historique par utilisateur. `None` = anonyme/legacy (accessible
/// uniquement via le slug direct, n'apparaît dans la history de personne).
pub async fn store_answer(
    state: &Arc<AppState>,
    query: &str,
    answer_md: &str,
    sources: &[SearchResultItem],
    model: &str,
    provider: &str,
    latency_ms: u64,
    owner_user_id: Option<String>,
) -> Result<String, sqlx::Error> {
    let slug = generate_slug();
    let sources_json: JsonValue = serde_json::to_value(sources).unwrap_or(JsonValue::Array(vec![]));

    sqlx::query(
        r#"
        INSERT INTO answers (slug, query, answer_md, sources, model, provider, latency_ms, owner_user_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        "#,
    )
    .bind(&slug)
    .bind(query)
    .bind(answer_md)
    .bind(sources_json)
    .bind(model)
    .bind(provider)
    .bind(latency_ms as i32)
    .bind(owner_user_id.and_then(|id| Uuid::parse_str(&id).ok()))
    .execute(&state.db_pool)
    .await?;

    Ok(slug)
}

/// Entrée renvoyée par `GET /v1/answers/recent`.
#[derive(Debug, serde::Serialize)]
pub struct RecentAnswer {
    pub slug: String,
    pub query: String,
    pub model: Option<String>,
    pub provider: Option<String>,
    pub latency_ms: Option<i32>,
    pub sources_count: i64,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, serde::Deserialize)]
pub struct RecentParams {
    #[serde(default = "default_recent_limit")]
    pub limit: i64,
}

fn default_recent_limit() -> i64 { 10 }

/// Handler `GET /v1/answers/recent?limit=10` — liste les réponses récentes
/// de l'utilisateur authentifié (ordre antéchronologique).
pub async fn recent_answers_handler(
    axum::extract::State(state): axum::extract::State<Arc<AppState>>,
    claims: crate::middleware::auth::Claims,
    axum::extract::Query(p): axum::extract::Query<RecentParams>,
) -> Result<axum::Json<Vec<RecentAnswer>>, ApiError> {
    let limit = p.limit.clamp(1, 50);

    let rows = sqlx::query(
        "SELECT slug, query, model, provider, latency_ms,
                jsonb_array_length(sources) AS sources_count,
                created_at
         FROM answers
         WHERE owner_user_id = $1
         ORDER BY created_at DESC
         LIMIT $2",
    )
    .bind(claims.user_id.clone())
    .bind(limit)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let items: Vec<RecentAnswer> = rows
        .into_iter()
        .map(|row| RecentAnswer {
            slug: row.try_get("slug").unwrap_or_default(),
            query: row.try_get("query").unwrap_or_default(),
            model: row.try_get("model").ok(),
            provider: row.try_get("provider").ok(),
            latency_ms: row.try_get("latency_ms").ok(),
            sources_count: row.try_get("sources_count").unwrap_or(0),
            created_at: row.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
        })
        .collect();

    Ok(axum::Json(items))
}

/// Handler GET /r/:slug — rend une page HTML publique.
pub async fn permalink_handler(
    State(state): State<Arc<AppState>>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    // Validation basique du slug : alphanumérique, 6-32 chars (protection
    // contre injection SQL implicite via param + slugs malformés).
    if !slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        || !(6..=32).contains(&slug.len())
    {
        return Ok((StatusCode::BAD_REQUEST, "slug invalide").into_response());
    }

    let row = sqlx::query(
        "SELECT query, answer_md, sources, model, provider, latency_ms, created_at
         FROM answers WHERE slug = $1 AND privacy IN ('public', 'unlisted')",
    )
    .bind(&slug)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, render_not_found(&slug)).into_response());
    };

    let query: String = row.try_get("query").unwrap_or_default();
    let answer_md: String = row.try_get("answer_md").unwrap_or_default();
    let sources_json: JsonValue =
        row.try_get("sources").unwrap_or(JsonValue::Array(vec![]));
    let model: Option<String> = row.try_get("model").ok();
    let _provider: Option<String> = row.try_get("provider").ok();
    let latency_ms: Option<i32> = row.try_get("latency_ms").ok();

    let sources: Vec<SearchResultItem> =
        serde_json::from_value(sources_json).unwrap_or_default();

    let html = render_permalink_html(&slug, &query, &answer_md, &sources, model.as_deref(), latency_ms);
    Ok((
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        Html(html),
    )
        .into_response())
}

/// Convertit le markdown en HTML sanitisé (re-exporté pour conversations.rs).
pub fn markdown_to_html_public(md: &str) -> String {
    markdown_to_html(md)
}

/// Convertit le markdown de la réponse en HTML safe (ammonia post-sanitize).
fn markdown_to_html(md: &str) -> String {
    use pulldown_cmark::{Options, Parser};

    let mut opts = Options::empty();
    opts.insert(Options::ENABLE_TABLES);
    opts.insert(Options::ENABLE_FOOTNOTES);
    opts.insert(Options::ENABLE_STRIKETHROUGH);
    opts.insert(Options::ENABLE_TASKLISTS);
    opts.insert(Options::ENABLE_HEADING_ATTRIBUTES);

    let parser = Parser::new_ext(md, opts);
    let mut html = String::with_capacity(md.len() + md.len() / 4);
    pulldown_cmark::html::push_html(&mut html, parser);

    // Sanitize : strip <script>, on<event> handlers, etc. ammonia est conservatif.
    ammonia::clean(&html)
}

/// Encode un paramètre pour URL — minimal mais correct (RFC 3986 unreserved).
fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 2);
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn render_permalink_html(
    slug: &str,
    query: &str,
    answer_md: &str,
    sources: &[SearchResultItem],
    model: Option<&str>,
    latency_ms: Option<i32>,
) -> String {
    let answer_html = markdown_to_html(answer_md);
    let query_escaped = html_escape(query);
    let model_str = model.unwrap_or("—");
    let latency_str = latency_ms.map(|m| format!("{} ms", m)).unwrap_or_else(|| "—".to_string());

    // URL de continuation : `/playground/stream?q=<encoded>&model=<encoded>`.
    // L'AnswerPlayground lit ces query params au mount pour pré-remplir les
    // champs ; l'utilisateur peut alors ajuster temperature/sources/etc.
    // avant de relancer la génération.
    let continue_query = url_encode(query);
    let continue_model = model.map(url_encode).unwrap_or_default();
    let continue_url = if continue_model.is_empty() {
        format!("/playground/stream?q={}", continue_query)
    } else {
        format!("/playground/stream?q={}&model={}", continue_query, continue_model)
    };

    let mut sources_html = String::new();
    if !sources.is_empty() {
        sources_html.push_str(r#"<section class="sources"><h2>Sources</h2><ol>"#);
        for (i, s) in sources.iter().enumerate() {
            let title = html_escape(&s.title);
            let link = html_escape(&s.link);
            let snippet = html_escape(&s.snippet);
            sources_html.push_str(&format!(
                r#"<li><a href="{link}" target="_blank" rel="noopener noreferrer"><strong>[{n}]</strong> {title}</a><p class="snippet">{snippet}</p></li>"#,
                link = link,
                n = i + 1,
                title = title,
                snippet = snippet,
            ));
        }
        sources_html.push_str("</ol></section>");
    }

    // OpenGraph + Twitter cards : essentiel pour la viralité (partage Slack/X/LinkedIn).
    // On utilise le query comme title et le début de l'answer comme description.
    let og_desc = answer_md
        .chars()
        .filter(|c| !c.is_control())
        .take(200)
        .collect::<String>();
    let og_desc_escaped = html_escape(&og_desc);

    format!(
        r##"<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{query_escaped} · RootAccess</title>
<meta name="description" content="{og_desc_escaped}">
<meta property="og:type" content="article">
<meta property="og:title" content="{query_escaped}">
<meta property="og:description" content="{og_desc_escaped}">
<meta property="og:site_name" content="RootAccess">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{query_escaped}">
<meta name="twitter:description" content="{og_desc_escaped}">
<link rel="canonical" href="/r/{slug}">
<style>
  :root {{ color-scheme: light dark; --fg: #0f172a; --muted: #64748b; --bg: #ffffff; --card: #f8fafc; --accent: #2563eb; --border: #e2e8f0; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ --fg: #e2e8f0; --muted: #94a3b8; --bg: #0b1220; --card: #131c2e; --accent: #60a5fa; --border: #1e293b; }}
  }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: var(--bg); color: var(--fg); font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; }}
  main {{ max-width: 760px; margin: 0 auto; padding: 48px 24px 96px; }}
  header.meta {{ display: flex; justify-content: space-between; gap: 16px; color: var(--muted); font-size: 13px; margin-bottom: 8px; }}
  header.meta strong {{ color: var(--fg); font-weight: 500; }}
  h1.query {{ font-size: 28px; line-height: 1.25; margin: 0 0 32px; font-weight: 600; letter-spacing: -0.01em; }}
  article {{ margin-bottom: 48px; }}
  article h2 {{ font-size: 20px; margin-top: 32px; }}
  article h3 {{ font-size: 17px; margin-top: 24px; }}
  article a {{ color: var(--accent); }}
  article table {{ width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; }}
  article th, article td {{ border: 1px solid var(--border); padding: 8px 12px; text-align: left; }}
  article th {{ background: var(--card); font-weight: 600; }}
  article code {{ background: var(--card); padding: 1px 6px; border-radius: 4px; font-size: 14px; }}
  article pre {{ background: var(--card); padding: 16px; border-radius: 8px; overflow-x: auto; }}
  article pre code {{ background: transparent; padding: 0; }}
  article blockquote {{ border-left: 3px solid var(--accent); margin: 16px 0; padding: 4px 0 4px 16px; color: var(--muted); }}
  section.sources {{ border-top: 1px solid var(--border); padding-top: 24px; }}
  section.sources h2 {{ font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin-bottom: 16px; }}
  section.sources ol {{ list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }}
  section.sources li {{ background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }}
  section.sources a {{ color: var(--fg); text-decoration: none; font-size: 15px; }}
  section.sources a:hover {{ color: var(--accent); }}
  section.sources .snippet {{ color: var(--muted); font-size: 13px; line-height: 1.55; margin: 6px 0 0; }}
  aside.continue {{ margin: 48px 0; padding: 0; }}
  aside.continue .continue-label {{ font-size: 11px; letter-spacing: 0.12em; color: var(--muted); margin: 0 0 10px; font-weight: 500; }}
  aside.continue .continue-cta {{
    display: flex; justify-content: space-between; align-items: center; gap: 16px;
    padding: 16px 20px; border-radius: 10px;
    background: linear-gradient(135deg, var(--accent) 0%, color-mix(in oklab, var(--accent) 80%, white) 100%);
    color: #fff; text-decoration: none; font-size: 15px; font-weight: 500;
    box-shadow: 0 1px 0 rgba(255,255,255,0.05) inset, 0 12px 24px -12px color-mix(in oklab, var(--accent) 70%, transparent);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
  }}
  aside.continue .continue-cta:hover {{
    transform: translateY(-1px);
    box-shadow: 0 1px 0 rgba(255,255,255,0.08) inset, 0 16px 32px -10px color-mix(in oklab, var(--accent) 80%, transparent);
  }}
  aside.continue .continue-arrow {{ font-size: 20px; line-height: 1; transition: transform 0.18s ease; }}
  aside.continue .continue-cta:hover .continue-arrow {{ transform: translateX(3px); }}
  footer {{ margin-top: 64px; padding-top: 16px; border-top: 1px solid var(--border); color: var(--muted); font-size: 12px; display: flex; justify-content: space-between; }}
  footer a {{ color: var(--muted); }}
</style>
</head>
<body>
<main>
  <header class="meta">
    <span>Model · <strong>{model_str}</strong></span>
    <span>Latence · <strong>{latency_str}</strong></span>
  </header>
  <h1 class="query">{query_escaped}</h1>
  <article>{answer_html}</article>
  <aside class="continue">
    <p class="continue-label">CONTINUE THIS CONVERSATION</p>
    <a class="continue-cta" href="{continue_url}">
      <span>Ask a follow-up · refine the query · swap the model</span>
      <span class="continue-arrow">→</span>
    </a>
  </aside>
  {sources_html}
  <footer>
    <span>Permalink <code>/r/{slug}</code></span>
    <a href="/">rootaccess.io</a>
  </footer>
</main>
</body>
</html>"##,
        query_escaped = query_escaped,
        og_desc_escaped = og_desc_escaped,
        slug = slug,
        model_str = html_escape(model_str),
        latency_str = html_escape(&latency_str),
        answer_html = answer_html,
        sources_html = sources_html,
        continue_url = continue_url,
    )
}

fn render_not_found(slug: &str) -> Html<String> {
    let slug_esc = html_escape(slug);
    Html(format!(
        r##"<!doctype html><html><head><meta charset="utf-8"><title>Permalink introuvable · RootAccess</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 24px;color:#0f172a}}</style></head>
<body><h1>Permalink introuvable</h1><p>Aucune réponse n'est associée à <code>/r/{slug_esc}</code>. Le lien a peut-être expiré ou est privé.</p>
<p><a href="/">Retour à l'accueil</a></p></body></html>"##,
        slug_esc = slug_esc
    ))
}

fn html_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '&' => out.push_str("&amp;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}
