//! Conversations multi-tours persistées.
//!
//! Architecture :
//!   - `conversations` : 1 row = 1 thread (slug, titre, owner, turn_count).
//!   - `conversation_turns` : N rows par conversation, ordonnés par `turn_index`.
//!
//! Pipeline d'écriture (depuis `answer_ws.rs`) :
//!   1. Premier `start` → `start_conversation(...)` crée la row + retourne `id, slug`.
//!   2. Chaque `done` → `append_turn(...)` insère un turn ET met à jour
//!      `updated_at` + `turn_count` sur la conversation parent.
//!   3. Un follow_up sans conversation active = nouvelle conversation.
//!
//! Lecture :
//!   - `GET /v1/conversations/recent` (auth) → liste paginée du user.
//!   - `GET /v1/conversations/:slug` (auth, ou public selon `privacy`) → JSON
//!     avec tous les turns dans l'ordre.
//!   - `GET /c/:slug` (public) → page HTML server-rendered.

use crate::error::ApiError;
use crate::models::{AppState, SearchResultItem};
use axum::{
    extract::{Path, State},
    http::{header, StatusCode},
    response::{Html, IntoResponse, Response},
    Json,
};
use serde::Serialize;
use serde_json::Value as JsonValue;
use sqlx::Row;
use std::sync::Arc;
use uuid::Uuid;

/// Résout `slug → conversation_id` en vérifiant l'ownership. Retourne `None`
/// si le slug n'existe pas, n'appartient pas au user, ou est privée pour
/// un autre owner.
pub async fn resolve_owned_conversation(
    state: &Arc<AppState>,
    slug: &str,
    user_id: String,
) -> Result<Option<Uuid>, sqlx::Error> {
    let row = sqlx::query(
        "SELECT id, owner_user_id FROM conversations WHERE slug = $1",
    )
    .bind(slug)
    .fetch_optional(&state.db_pool)
    .await?;
    let Some(row) = row else { return Ok(None) };
    let id: Uuid = row.try_get("id")?;
    let owner: Option<String> = row.try_get("owner_user_id").ok();
    // Owner check : on autorise l'attach uniquement si la conv est anonyme
    // OU appartient à l'utilisateur authentifié.
    if owner.is_none() || owner.as_ref() == Some(&user_id) {
        Ok(Some(id))
    } else {
        Ok(None)
    }
}

/// Crée une nouvelle conversation. Retourne `(id, slug)`. Le titre est dérivé
/// de la première query (tronquée à 120 chars).
pub async fn start_conversation(
    state: &Arc<AppState>,
    owner: Option<String>,
    first_query: &str,
    initial_model: &str,
) -> Result<(Uuid, String), sqlx::Error> {
    let slug = generate_conversation_slug();
    let title = derive_title(first_query);
    let row = sqlx::query(
        r#"
        INSERT INTO conversations (slug, owner_user_id, title, initial_model)
        VALUES ($1, $2, $3, $4)
        RETURNING id
        "#,
    )
    .bind(&slug)
    .bind(owner)
    .bind(&title)
    .bind(initial_model)
    .fetch_one(&state.db_pool)
    .await?;
    let id: Uuid = row.try_get("id")?;
    Ok((id, slug))
}

/// Ajoute un turn à une conversation existante. Incrémente `turn_count` et
/// touche `updated_at` atomiquement.
#[allow(clippy::too_many_arguments)]
pub async fn append_turn(
    state: &Arc<AppState>,
    conversation_id: Uuid,
    query: &str,
    answer_md: &str,
    sources: &[SearchResultItem],
    model: &str,
    provider: &str,
    latency_ms: u64,
    is_follow_up: bool,
    reused_sources: bool,
    answer_slug: Option<&str>,
) -> Result<i32, sqlx::Error> {
    let sources_json: JsonValue =
        serde_json::to_value(sources).unwrap_or(JsonValue::Array(vec![]));
    // Compute next turn_index atomiquement.
    let mut tx = state.db_pool.begin().await?;
    let row = sqlx::query("SELECT turn_count FROM conversations WHERE id = $1 FOR UPDATE")
        .bind(conversation_id)
        .fetch_one(&mut *tx)
        .await?;
    let next_index: i32 = row.try_get::<i32, _>("turn_count")?;

    sqlx::query(
        r#"
        INSERT INTO conversation_turns (
            conversation_id, turn_index, query, answer_md, sources,
            model, provider, latency_ms, is_follow_up, reused_sources, answer_slug
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        "#,
    )
    .bind(conversation_id)
    .bind(next_index)
    .bind(query)
    .bind(answer_md)
    .bind(sources_json)
    .bind(model)
    .bind(provider)
    .bind(latency_ms as i32)
    .bind(is_follow_up)
    .bind(reused_sources)
    .bind(answer_slug)
    .execute(&mut *tx)
    .await?;

    sqlx::query("UPDATE conversations SET turn_count = turn_count + 1, updated_at = now() WHERE id = $1")
        .bind(conversation_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(next_index)
}

// ── DTOs API ────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct ConversationSummary {
    pub slug: String,
    pub title: String,
    pub initial_model: Option<String>,
    pub turn_count: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Serialize)]
pub struct TurnDTO {
    pub turn_index: i32,
    pub query: String,
    pub answer_md: String,
    pub sources: Vec<SearchResultItem>,
    pub model: Option<String>,
    pub provider: Option<String>,
    pub latency_ms: Option<i32>,
    pub is_follow_up: bool,
    pub reused_sources: bool,
    pub answer_slug: Option<String>,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Serialize)]
pub struct ConversationFull {
    pub slug: String,
    pub title: String,
    pub initial_model: Option<String>,
    pub turn_count: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
    pub turns: Vec<TurnDTO>,
}

#[derive(Debug, serde::Deserialize)]
pub struct RecentConvParams {
    #[serde(default = "default_recent_limit")]
    pub limit: i64,
}

fn default_recent_limit() -> i64 {
    10
}

// ── Handlers HTTP ───────────────────────────────────────────────────

/// `GET /v1/conversations/recent?limit=10` — liste pour l'utilisateur connecté.
pub async fn recent_conversations_handler(
    State(state): State<Arc<AppState>>,
    claims: crate::middleware::auth::Claims,
    axum::extract::Query(p): axum::extract::Query<RecentConvParams>,
) -> Result<Json<Vec<ConversationSummary>>, ApiError> {
    let limit = p.limit.clamp(1, 50);
    let rows = sqlx::query(
        "SELECT slug, title, initial_model, turn_count, created_at, updated_at
         FROM conversations
         WHERE owner_user_id = $1
         ORDER BY updated_at DESC
         LIMIT $2",
    )
    .bind(claims.user_id.clone())
    .bind(limit)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let items: Vec<ConversationSummary> = rows
        .into_iter()
        .map(|r| ConversationSummary {
            slug: r.try_get("slug").unwrap_or_default(),
            title: r.try_get("title").unwrap_or_default(),
            initial_model: r.try_get("initial_model").ok(),
            turn_count: r.try_get("turn_count").unwrap_or(0),
            created_at: r.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
            updated_at: r.try_get("updated_at").unwrap_or_else(|_| chrono::Utc::now()),
        })
        .collect();
    Ok(Json(items))
}

/// `GET /v1/conversations/:slug` — JSON complet d'une conversation (auth).
/// Vérifie le scope owner — un user ne peut lire que ses propres conversations
/// (ou les publiques).
pub async fn get_conversation_json_handler(
    State(state): State<Arc<AppState>>,
    claims: crate::middleware::auth::Claims,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    if !valid_slug(&slug) {
        return Ok((StatusCode::BAD_REQUEST, "slug invalide").into_response());
    }
    let conv = sqlx::query(
        "SELECT id, slug, title, initial_model, turn_count, created_at, updated_at,
                owner_user_id, privacy
         FROM conversations WHERE slug = $1",
    )
    .bind(&slug)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(conv) = conv else {
        return Ok((StatusCode::NOT_FOUND, "not found").into_response());
    };
    let privacy: String = conv.try_get("privacy").unwrap_or_else(|_| "public".to_string());
    let owner: Option<String> = conv.try_get("owner_user_id").ok();
    if privacy == "private" && owner.as_ref() != Some(&claims.user_id) {
        return Ok((StatusCode::FORBIDDEN, "forbidden").into_response());
    }

    let conv_id: Uuid = conv.try_get("id").map_err(ApiError::Database)?;
    let turns = load_turns(&state, conv_id).await?;
    let full = ConversationFull {
        slug,
        title: conv.try_get("title").unwrap_or_default(),
        initial_model: conv.try_get("initial_model").ok(),
        turn_count: conv.try_get("turn_count").unwrap_or(0),
        created_at: conv.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
        updated_at: conv.try_get("updated_at").unwrap_or_else(|_| chrono::Utc::now()),
        turns,
    };
    Ok(Json(full).into_response())
}

async fn load_turns(
    state: &Arc<AppState>,
    conv_id: Uuid,
) -> Result<Vec<TurnDTO>, ApiError> {
    let rows = sqlx::query(
        "SELECT turn_index, query, answer_md, sources, model, provider,
                latency_ms, is_follow_up, reused_sources, answer_slug, created_at
         FROM conversation_turns
         WHERE conversation_id = $1
         ORDER BY turn_index ASC",
    )
    .bind(conv_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let sources_json: JsonValue = r.try_get("sources").unwrap_or(JsonValue::Array(vec![]));
            let sources: Vec<SearchResultItem> =
                serde_json::from_value(sources_json).unwrap_or_default();
            TurnDTO {
                turn_index: r.try_get("turn_index").unwrap_or(0),
                query: r.try_get("query").unwrap_or_default(),
                answer_md: r.try_get("answer_md").unwrap_or_default(),
                sources,
                model: r.try_get("model").ok(),
                provider: r.try_get("provider").ok(),
                latency_ms: r.try_get("latency_ms").ok(),
                is_follow_up: r.try_get("is_follow_up").unwrap_or(false),
                reused_sources: r.try_get("reused_sources").unwrap_or(false),
                answer_slug: r.try_get("answer_slug").ok(),
                created_at: r.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
            }
        })
        .collect())
}

// ── Fork / Edit-as-fork ─────────────────────────────────────────────

#[derive(Debug, serde::Deserialize)]
pub struct ForkRequest {
    /// Index inclusif du dernier turn à recopier dans la nouvelle conv.
    /// Tous les turns `0..=from_turn_index` du source sont clonés.
    pub from_turn_index: i32,
    /// Si fourni, la query du DERNIER turn cloné est remplacée par cette
    /// valeur ET ses champs answer/sources sont vidés (à régénérer côté
    /// client via WS follow_up). Si absent : fork pur (clone exact).
    #[serde(default)]
    pub replace_query: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ForkResponse {
    pub slug: String,
    pub turn_count: i32,
}

/// `POST /v1/conversations/:slug/fork` — clone une conv jusqu'au turn N.
///
/// 2 cas d'usage :
///   1. **Fork** (replace_query = None) : duplique fidèlement les N+1 turns
///      dans une nouvelle conv. Permet d'explorer une branche alternative
///      sans toucher l'original.
///   2. **Edit-as-fork** (replace_query = Some) : clone les turns 0..N (le
///      dernier exclu), puis ajoute un nouveau turn avec `query = replace_query`
///      et answer/sources vides — sera complété par un WS start sur le slug
///      returné. Sémantique "j'ai corrigé ma question N et je relance".
///
/// Le user doit être owner du slug source (sécurité).
pub async fn fork_conversation_handler(
    State(state): State<Arc<AppState>>,
    claims: crate::middleware::auth::Claims,
    Path(slug): Path<String>,
    Json(req): Json<ForkRequest>,
) -> Result<Response, ApiError> {
    if !valid_slug(&slug) {
        return Ok((StatusCode::BAD_REQUEST, "slug invalide").into_response());
    }

    // 1. Resolve source + check ownership.
    let src_id = match resolve_owned_conversation(&state, &slug, claims.user_id.clone())
        .await
        .map_err(ApiError::Database)?
    {
        Some(id) => id,
        None => return Ok((StatusCode::FORBIDDEN, "not your conversation").into_response()),
    };

    // 2. Load source turns.
    let src_turns = load_turns(&state, src_id).await?;
    if src_turns.is_empty() {
        return Ok((StatusCode::BAD_REQUEST, "conv vide").into_response());
    }
    if req.from_turn_index < 0 || (req.from_turn_index as usize) >= src_turns.len() {
        return Ok((StatusCode::BAD_REQUEST, "from_turn_index hors bornes").into_response());
    }

    let keep_until = req.from_turn_index as usize;
    let is_edit = req.replace_query.is_some();

    // 3. Create new conversation. Title basé sur la 1ère query.
    let first_query = src_turns[0].query.clone();
    let initial_model = src_turns[0].model.clone().unwrap_or_else(|| "ra_rapide".to_string());
    let (new_id, new_slug) = start_conversation(
        &state,
        Some(claims.user_id.clone()),
        &format!("(fork) {}", first_query),
        &initial_model,
    )
    .await
    .map_err(ApiError::Database)?;

    // 4. Clone des turns.
    //    - Mode fork pur : copie 0..=keep_until.
    //    - Mode edit : copie 0..keep_until (exclu), puis ajoute le turn éditifié
    //      avec answer/sources vides à régénérer.
    let copy_end = if is_edit { keep_until } else { keep_until + 1 };
    for t in &src_turns[..copy_end] {
        append_turn(
            &state,
            new_id,
            &t.query,
            &t.answer_md,
            &t.sources,
            t.model.as_deref().unwrap_or("ra_rapide"),
            t.provider.as_deref().unwrap_or("local"),
            t.latency_ms.unwrap_or(0) as u64,
            t.is_follow_up,
            t.reused_sources,
            t.answer_slug.as_deref(),
        )
        .await
        .map_err(ApiError::Database)?;
    }

    // 5. Mode edit : injecte un turn placeholder à régénérer.
    let mut final_count = copy_end as i32;
    if let Some(new_query) = req.replace_query {
        let stub_answer = "(à régénérer)";
        append_turn(
            &state,
            new_id,
            &new_query,
            stub_answer,
            &[],
            src_turns[keep_until].model.as_deref().unwrap_or("ra_rapide"),
            src_turns[keep_until].provider.as_deref().unwrap_or("local"),
            0,
            keep_until > 0,
            false,
            None,
        )
        .await
        .map_err(ApiError::Database)?;
        final_count += 1;
    }

    Ok(Json(ForkResponse {
        slug: new_slug,
        turn_count: final_count,
    })
    .into_response())
}

/// `GET /c/:slug` — page HTML publique multi-tours.
pub async fn public_conversation_html_handler(
    State(state): State<Arc<AppState>>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    if !valid_slug(&slug) {
        return Ok((StatusCode::BAD_REQUEST, "slug invalide").into_response());
    }
    let conv = sqlx::query(
        "SELECT id, slug, title, initial_model, turn_count, created_at, updated_at, privacy
         FROM conversations WHERE slug = $1 AND privacy IN ('public', 'unlisted')",
    )
    .bind(&slug)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(conv) = conv else {
        return Ok((StatusCode::NOT_FOUND, render_not_found(&slug)).into_response());
    };
    let conv_id: Uuid = conv.try_get("id").map_err(ApiError::Database)?;
    let title: String = conv.try_get("title").unwrap_or_default();
    let model: Option<String> = conv.try_get("initial_model").ok();
    let turns = load_turns(&state, conv_id).await?;
    let html = render_conversation_html(&slug, &title, model.as_deref(), &turns);
    Ok((
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        Html(html),
    )
        .into_response())
}

// ── Rendu HTML server-side ─────────────────────────────────────────

fn render_conversation_html(
    slug: &str,
    title: &str,
    initial_model: Option<&str>,
    turns: &[TurnDTO],
) -> String {
    let title_esc = html_escape(title);
    let model_str = initial_model.unwrap_or("—");

    let mut turns_html = String::with_capacity(turns.len() * 2048);
    for t in turns {
        let answer_html = crate::handlers::permalink::markdown_to_html_public(&t.answer_md);
        let query_esc = html_escape(&t.query);
        let tag = if t.is_follow_up {
            if t.reused_sources {
                r#"<span class="t-tag t-tag-fast">⚡ FOLLOW-UP · fast</span>"#
            } else {
                r#"<span class="t-tag t-tag-full">↻ FOLLOW-UP · full</span>"#
            }
        } else {
            r#"<span class="t-tag t-tag-init">INITIAL</span>"#
        };
        let model_t = t.model.as_deref().unwrap_or("—");
        let latency_t = t
            .latency_ms
            .map(|m| format!("{} ms", m))
            .unwrap_or_else(|| "—".to_string());

        let mut sources_html = String::new();
        if !t.sources.is_empty() {
            sources_html.push_str(r#"<details class="t-sources"><summary>Sources</summary><ol>"#);
            for (i, s) in t.sources.iter().enumerate() {
                sources_html.push_str(&format!(
                    r#"<li><a href="{}" target="_blank" rel="noopener noreferrer"><strong>[{}]</strong> {}</a></li>"#,
                    html_escape(&s.link),
                    i + 1,
                    html_escape(&s.title),
                ));
            }
            sources_html.push_str("</ol></details>");
        }

        let permalink_link = match &t.answer_slug {
            Some(s) => format!(
                r#"<a class="t-permalink" href="/r/{}">/r/{}</a>"#,
                html_escape(s),
                html_escape(s)
            ),
            None => String::new(),
        };

        turns_html.push_str(&format!(
            r##"<section class="turn">
  <header class="t-head">
    {tag}
    <span class="t-meta">turn #{idx} · {model} · {latency}</span>
    {permalink}
  </header>
  <h2 class="t-q">{query}</h2>
  <article class="t-ans">{answer}</article>
  {sources}
</section>"##,
            tag = tag,
            idx = t.turn_index + 1,
            model = html_escape(model_t),
            latency = html_escape(&latency_t),
            permalink = permalink_link,
            query = query_esc,
            answer = answer_html,
            sources = sources_html,
        ));
    }

    format!(
        r##"<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · RootAccess</title>
<meta property="og:type" content="article">
<meta property="og:title" content="{title}">
<meta property="og:site_name" content="RootAccess">
<link rel="canonical" href="/c/{slug}">
<style>
  :root {{ color-scheme: light dark; --fg: #0f172a; --muted: #64748b; --bg: #ffffff; --card: #f8fafc; --accent: #2563eb; --border: #e2e8f0; --saffron: #c2410c; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ --fg: #e2e8f0; --muted: #94a3b8; --bg: #0b1220; --card: #131c2e; --accent: #60a5fa; --border: #1e293b; --saffron: #ff9d00; }}
  }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: var(--bg); color: var(--fg); font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; }}
  main {{ max-width: 760px; margin: 0 auto; padding: 48px 24px 96px; }}
  .conv-head {{ display: flex; gap: 16px; align-items: baseline; color: var(--muted); font-size: 13px; margin-bottom: 12px; }}
  .conv-head .pill {{ background: var(--card); border: 1px solid var(--border); border-radius: 999px; padding: 3px 10px; font-size: 11px; letter-spacing: 0.05em; }}
  h1.conv-title {{ font-size: 26px; line-height: 1.25; margin: 0 0 40px; font-weight: 600; letter-spacing: -0.01em; }}
  .turn {{ margin-bottom: 56px; padding-bottom: 32px; border-bottom: 1px dashed var(--border); }}
  .turn:last-of-type {{ border-bottom: none; }}
  .t-head {{ display: flex; gap: 10px; align-items: center; flex-wrap: wrap; color: var(--muted); font-size: 12px; margin-bottom: 12px; }}
  .t-tag {{ font-size: 10px; letter-spacing: 0.1em; padding: 2px 7px; border-radius: 4px; font-weight: 500; }}
  .t-tag-init {{ background: var(--card); color: var(--fg); border: 1px solid var(--border); }}
  .t-tag-fast {{ background: rgba(255, 157, 0, 0.12); color: var(--saffron); border: 1px solid rgba(255, 157, 0, 0.4); }}
  .t-tag-full {{ background: rgba(96, 165, 250, 0.12); color: var(--accent); border: 1px solid rgba(96, 165, 250, 0.4); }}
  .t-meta {{ font-family: ui-monospace, monospace; font-size: 11px; }}
  .t-permalink {{ margin-left: auto; font-family: ui-monospace, monospace; font-size: 11px; color: var(--muted); text-decoration: none; }}
  .t-permalink:hover {{ color: var(--accent); }}
  h2.t-q {{ font-size: 20px; line-height: 1.35; margin: 0 0 18px; font-weight: 500; letter-spacing: -0.005em; }}
  .t-ans {{ font-size: 15.5px; }}
  .t-ans h2 {{ font-size: 18px; margin: 1.5em 0 0.5em; font-weight: 500; }}
  .t-ans h3 {{ font-size: 16px; margin: 1.2em 0 0.4em; font-weight: 500; }}
  .t-ans a {{ color: var(--accent); }}
  .t-ans table {{ width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 13px; }}
  .t-ans th, .t-ans td {{ border: 1px solid var(--border); padding: 6px 10px; text-align: left; }}
  .t-ans th {{ background: var(--card); font-weight: 500; }}
  .t-ans code {{ background: var(--card); padding: 1px 5px; border-radius: 3px; font-size: 13px; }}
  .t-ans pre {{ background: var(--card); padding: 14px; border-radius: 8px; overflow-x: auto; }}
  .t-ans blockquote {{ border-left: 3px solid var(--accent); margin: 1em 0; padding: 2px 0 2px 14px; color: var(--muted); }}
  .t-sources {{ margin-top: 18px; }}
  .t-sources summary {{ font-size: 11px; letter-spacing: 0.1em; color: var(--muted); cursor: pointer; text-transform: uppercase; }}
  .t-sources ol {{ margin: 10px 0 0; padding-left: 0; list-style: none; }}
  .t-sources li {{ margin: 6px 0; font-size: 13px; }}
  .t-sources a {{ color: var(--fg); text-decoration: none; }}
  .t-sources a:hover {{ color: var(--accent); }}
  footer.conv-foot {{ margin-top: 56px; padding-top: 16px; border-top: 1px solid var(--border); display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }}
  footer.conv-foot a {{ color: var(--muted); }}

  /* ── Export menu ─────────────────────────────────────────────── */
  .export-bar {{ position: relative; margin-left: auto; }}
  .export-btn {{
    display: inline-flex; align-items: center; gap: 6px;
    padding: 5px 11px; border-radius: 5px;
    background: var(--card); border: 1px solid var(--border);
    color: var(--fg); cursor: pointer;
    font: 500 12px ui-monospace, monospace; letter-spacing: 0.04em;
    transition: border-color .12s;
  }}
  .export-btn:hover {{ border-color: var(--accent); color: var(--accent); }}
  .export-menu {{
    position: absolute; right: 0; top: calc(100% + 4px);
    min-width: 220px;
    background: var(--bg); border: 1px solid var(--border);
    border-radius: 6px; box-shadow: 0 10px 30px -10px rgba(0,0,0,0.3);
    display: none; flex-direction: column;
    overflow: hidden; z-index: 10;
  }}
  .export-menu.open {{ display: flex; }}
  .export-menu > button, .export-menu > a {{
    background: transparent; border: none; cursor: pointer;
    color: var(--fg); text-align: left;
    padding: 8px 12px; font: 12px ui-monospace, monospace;
    text-decoration: none; transition: background .1s;
    border-bottom: 1px solid var(--border);
  }}
  .export-menu > *:last-child {{ border-bottom: none; }}
  .export-menu > button:hover, .export-menu > a:hover {{
    background: var(--card); color: var(--accent);
  }}
  .export-menu kbd {{
    background: var(--card); border: 1px solid var(--border);
    border-radius: 3px; padding: 0 4px;
    font-size: 10px;
  }}

  /* ── @media print : page propre pour PDF ─────────────────────── */
  @media print {{
    :root {{ --bg: #ffffff !important; --fg: #0f172a !important; --muted: #475569 !important; --card: #f8fafc !important; --border: #cbd5e1 !important; --accent: #1d4ed8 !important; }}
    html, body {{ background: #fff !important; color: #0f172a !important; }}
    [data-no-print] {{ display: none !important; }}
    main {{ max-width: none !important; padding: 0 !important; }}
    .turn {{ break-inside: avoid; page-break-inside: avoid; }}
    .t-permalink {{ display: none; }}
    .t-sources[open] {{ display: block; }}
    .t-sources summary {{ display: none; }}
    a {{ color: #1d4ed8 !important; }}
    @page {{ size: A4; margin: 18mm; }}
  }}
</style>
</head>
<body>
<main>
  <div class="conv-head">
    <span class="pill">CONVERSATION</span>
    <span>{count} turn{plural}</span>
    <span>·</span>
    <span>{model}</span>
    <div class="export-bar" data-no-print>
      <button class="export-btn" id="exp-toggle" aria-haspopup="true" aria-expanded="false">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        Export
      </button>
      <div class="export-menu" id="exp-menu" role="menu">
        <button role="menuitem" data-act="md">Markdown · <kbd>.md</kbd></button>
        <button role="menuitem" data-act="pdf">PDF · print dialog</button>
        <button role="menuitem" data-act="notion">Copy for Notion</button>
        <a role="menuitem" href="/v1/conversations/{slug}" target="_blank">JSON · raw API</a>
      </div>
    </div>
  </div>
  <h1 class="conv-title">{title}</h1>
  {turns}
  <footer class="conv-foot" data-no-print>
    <span>/c/{slug}</span>
    <a href="/playground/stream?conv={slug}">Open in playground →</a>
  </footer>
</main>
<script>{export_js}</script>
</body>
</html>"##,
        title = title_esc,
        slug = slug,
        count = turns.len(),
        plural = if turns.len() > 1 { "s" } else { "" },
        model = html_escape(model_str),
        turns = turns_html,
        export_js = export_inline_js(slug, title, turns),
    )
}

/// Génère le JavaScript inline (ESM-less, vanilla) qui anime le menu Export :
///   - Markdown : reconstruit le .md depuis les data attributes des turns + download.
///   - PDF : appelle `window.print()` (CSS @media print déjà optimisé).
///   - Notion : copy markdown formaté dans le clipboard (Notion paste auto-detect).
///
/// Le JS embarque les données markdown brutes en JSON via un script tag — pas
/// besoin de re-fetch côté client.
fn export_inline_js(slug: &str, title: &str, turns: &[TurnDTO]) -> String {
    // Embedded data : titre + chaque turn (query, answer_md, model, sources URLs).
    let payload = serde_json::json!({
        "slug": slug,
        "title": title,
        "turns": turns.iter().map(|t| serde_json::json!({
            "i": t.turn_index + 1,
            "q": t.query,
            "a": t.answer_md,
            "m": t.model.as_deref().unwrap_or(""),
            "f": t.is_follow_up,
            "r": t.reused_sources,
            "srcs": t.sources.iter().map(|s| serde_json::json!({
                "t": s.title,
                "u": s.link,
            })).collect::<Vec<_>>(),
        })).collect::<Vec<_>>(),
    });
    let payload_str = payload.to_string();
    // Le JS lit window.__RA_CONV__ injecté juste avant la définition.
    format!(
        r#"(function() {{
  const data = {payload};
  const $ = (id) => document.getElementById(id);
  const toggle = $('exp-toggle');
  const menu = $('exp-menu');
  if (!toggle || !menu) return;
  const open = () => {{ menu.classList.add('open'); toggle.setAttribute('aria-expanded', 'true'); }};
  const close = () => {{ menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }};
  toggle.addEventListener('click', (e) => {{ e.stopPropagation(); menu.classList.contains('open') ? close() : open(); }});
  document.addEventListener('click', close);
  menu.addEventListener('click', (e) => e.stopPropagation());

  const toMarkdown = () => {{
    let md = '# ' + data.title + '\n\n';
    md += '_Permalink_ : `/c/' + data.slug + '`\n\n---\n\n';
    for (const t of data.turns) {{
      const tag = !t.f ? 'INITIAL' : (t.r ? 'FOLLOW-UP · fast (reused sources)' : 'FOLLOW-UP · full');
      md += '## Turn #' + t.i + ' — ' + tag + '\n\n';
      md += '**Q.** ' + t.q + '\n\n';
      md += t.a + '\n\n';
      if (t.srcs && t.srcs.length) {{
        md += '**Sources**\n\n';
        for (let i = 0; i < t.srcs.length; i++) {{
          const s = t.srcs[i];
          md += (i + 1) + '. [' + (s.t || s.u) + '](' + s.u + ')\n';
        }}
        md += '\n';
      }}
      md += '---\n\n';
    }}
    return md;
  }};

  const download = (filename, content, mime) => {{
    const blob = new Blob([content], {{ type: mime }});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }};

  menu.querySelectorAll('button[data-act]').forEach((btn) => {{
    btn.addEventListener('click', async () => {{
      const act = btn.getAttribute('data-act');
      if (act === 'md') {{
        download(data.slug + '.md', toMarkdown(), 'text/markdown;charset=utf-8');
      }} else if (act === 'pdf') {{
        close();
        window.print();
      }} else if (act === 'notion') {{
        // Notion accepte le markdown au paste (smart-detect). On copie tel quel.
        try {{
          await navigator.clipboard.writeText(toMarkdown());
          btn.textContent = 'Copied for Notion ✓';
          setTimeout(() => {{ btn.textContent = 'Copy for Notion'; }}, 1800);
        }} catch (e) {{
          alert('Clipboard refusé. Utilisez l\'option Markdown.');
        }}
      }}
      if (act !== 'notion') close();
    }});
  }});
}})();"#,
        payload = payload_str,
    )
}

fn render_not_found(slug: &str) -> Html<String> {
    Html(format!(
        r##"<!doctype html><html><head><meta charset="utf-8"><title>Conversation introuvable</title>
<style>body{{font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:80px auto;padding:0 24px}}</style></head>
<body><h1>Conversation introuvable</h1><p><code>/c/{}</code> n'existe pas ou est privée.</p>
<p><a href="/">Retour à l'accueil</a></p></body></html>"##,
        html_escape(slug)
    ))
}

// ── Helpers ─────────────────────────────────────────────────────────

fn generate_conversation_slug() -> String {
    Uuid::new_v4().simple().to_string()[..12].to_string()
}

fn derive_title(query: &str) -> String {
    let mut t: String = query
        .chars()
        .filter(|c| !c.is_control())
        .take(120)
        .collect();
    if query.chars().count() > 120 {
        t.push('…');
    }
    if t.trim().is_empty() {
        t = "Untitled conversation".to_string();
    }
    t
}

fn valid_slug(s: &str) -> bool {
    s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        && (6..=32).contains(&s.len())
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
