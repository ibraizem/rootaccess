//! `/v1/workspaces/*` — Allax Research "Brain" workspaces.
//!
//! Un workspace persiste :
//!   - 0..N documents/URL/transcript ingérés (chunkés + embeddés dans `corpus_chunks`).
//!   - 0..N research_sessions (deep search queries fusionnant web + corpus).
//!
//! Le `corpus_id` du workspace est créé lazy à la 1re ingestion. Le pipeline
//! d'ingestion réutilise les helpers de `crate::handlers::corpus` (chunk_text +
//! embed_chunks + format_pgvector). Le search compose `search_corpus`
//! (hybrid pgvector + BM25 + RRF) avec `WebSearchClient::search` (optionnel)
//! pour produire un rapport structuré.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use neuro_lib::web_search::SearchQuery;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::Row;
use std::sync::Arc;
use tracing::warn;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::handlers::corpus::{
    chunk_text, embed_chunks, format_pgvector, search_corpus, ChunkData, CorpusHit, EMBEDDING_DIM,
};
use crate::handlers::fetch_strategy::{fetch_with_fallback, FetchStrategy};
use crate::middleware::auth::Claims;
use crate::models::AppState;

// ── DTOs ────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, ToSchema)]
pub struct WorkspaceDTO {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub document_count: i32,
    pub search_count: i32,
    pub last_used_at: Option<chrono::DateTime<chrono::Utc>>,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
    pub settings: serde_json::Value,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateWorkspaceRequest {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub settings: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateWorkspaceRequest {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub settings: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(tag = "source", rename_all = "lowercase")]
pub enum IngestRequest {
    /// Fetch URL via cascade tier 1 (HTTP) → tier 2 (V8 stealth), extract
    /// markdown propre via Readability scoring + JSON-LD + Open Graph.
    Url {
        url: String,
        #[serde(default)]
        title: Option<String>,
    },
    /// Texte brut déjà extrait (par exemple transcript YouTube ou doc PDF
    /// déjà parsé via `/v1/transcript` / `/v1/documents/parse` côté frontend).
    Text {
        text: String,
        #[serde(default)]
        title: Option<String>,
        #[serde(default = "default_mime_text")]
        mime_type: String,
    },
}

fn default_mime_text() -> String {
    "text/plain".to_string()
}

#[derive(Debug, Serialize, ToSchema)]
pub struct IngestResponse {
    pub document_id: String,
    pub filename: String,
    pub chunks_inserted: i32,
    pub token_count: i32,
    pub cost: f64,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct WorkspaceSearchRequest {
    pub query: String,
    #[serde(default = "default_depth")]
    pub depth: String, // "fast" | "balanced" | "deep"
    #[serde(default = "default_include_web")]
    pub include_web: bool,
}

fn default_depth() -> String {
    "balanced".to_string()
}
fn default_include_web() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct SearchSource {
    pub kind: String, // "web" | "corpus"
    pub title: String,
    pub url: Option<String>,
    pub chunk_id: Option<String>,
    pub snippet: String,
    pub score: f32,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ResearchSessionDTO {
    pub id: String,
    pub workspace_id: String,
    pub query: String,
    pub depth: String,
    pub include_web: bool,
    pub answer: Option<String>,
    /// HTML inline pré-rendu depuis `answer` (markdown) via pulldown-cmark.
    /// Permet au dashboard d'afficher la synthèse 1:1 avec l'export, sans
    /// dupliquer un parser markdown côté front.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub answer_html: Option<String>,
    /// Nom du backend qui a produit la synthèse (`ra_rapide`, `ra_equilibre`,
    /// `rootaccess-fast`) ou `None` si fallback concat (aucun LLM dispo).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub synthesis_model: Option<String>,
    pub sources: Vec<SearchSource>,
    pub cost: f64,
    pub duration_ms: Option<i32>,
    pub status: String,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct WorkspaceLibrary {
    pub documents: Vec<LibraryDocument>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct LibraryDocument {
    pub id: String,
    pub filename: String,
    pub mime_type: String,
    pub token_count: Option<i32>,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

// ── Helpers ─────────────────────────────────────────────────────────

fn pricing_for_depth(_depth: &str) -> f64 {
    // Tarif uniforme par session, peu importe la depth (Fast/Balanced/Deep).
    // La depth change la latence et le fan-out, pas la facturation.
    neuro_lib::pricing::RESEARCH_SESSION_EUR
}

fn corpus_top_k_for_depth(depth: &str) -> usize {
    match depth {
        "fast" => 4,
        "deep" => 16,
        _ => 8,
    }
}

fn web_top_k_for_depth(depth: &str) -> u8 {
    match depth {
        "fast" => 3,
        "deep" => 12,
        _ => 6,
    }
}

fn parse_uuid(s: &str) -> Result<Uuid, ApiError> {
    Uuid::parse_str(s).map_err(|_| ApiError::BadRequest("invalid uuid".into()))
}

/// Vérifie ownership ou accès org au workspace + retourne `corpus_id` actuel.
async fn fetch_workspace_owned(
    state: &Arc<AppState>,
    workspace_id: Uuid,
    claims: &Claims,
) -> Result<(Uuid, Option<Uuid>), ApiError> {
    let row = sqlx::query(
        r#"SELECT id, corpus_id
             FROM workspaces
            WHERE id = $1
              AND organization_id = $2
              AND (owner_user_id = $3 OR organization_id = $2)"#,
    )
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let row = row.ok_or_else(|| ApiError::NotFound("workspace".into()))?;
    let id: Uuid = row.try_get("id").map_err(ApiError::Database)?;
    let corpus_id: Option<Uuid> = row
        .try_get::<Option<Uuid>, _>("corpus_id")
        .ok()
        .flatten();
    Ok((id, corpus_id))
}

/// Garantit qu'un `corpus_id` existe pour ce workspace : crée si absent, attache,
/// renvoie l'UUID.
async fn ensure_corpus(
    state: &Arc<AppState>,
    workspace_id: Uuid,
    claims: &Claims,
    workspace_name: &str,
) -> Result<Uuid, ApiError> {
    // 1. Lookup corpus actuel.
    let opt: Option<Option<Uuid>> = sqlx::query_scalar(
        "SELECT corpus_id FROM workspaces WHERE id = $1 AND organization_id = $2",
    )
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    if let Some(Some(id)) = opt {
        return Ok(id);
    }

    // 2. Crée le corpus (visibility = organization pour que tous les members
    // du workspace puissent search dedans).
    let corpus_id = sqlx::query_scalar::<_, Uuid>(
        r#"INSERT INTO corpora
             (owner_user_id, organization_id, name, description, embedding_dim, visibility)
           VALUES ($1, $2, $3, $4, $5, 'organization')
           RETURNING id"#,
    )
    .bind(claims.user_id.clone())
    .bind(claims.organization_id.clone())
    .bind(format!("workspace_{}", workspace_name))
    .bind(Some(format!("Allax Research workspace: {}", workspace_name)))
    .bind(EMBEDDING_DIM as i32)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    // 3. Attache au workspace.
    sqlx::query("UPDATE workspaces SET corpus_id = $1, updated_at = NOW() WHERE id = $2")
        .bind(corpus_id)
        .bind(workspace_id)
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;
    Ok(corpus_id)
}

// ── CRUD ────────────────────────────────────────────────────────────

/// `POST /v1/workspaces` — crée un workspace pour l'org.
#[utoipa::path(
    post,
    path = "/v1/workspaces",
    request_body = CreateWorkspaceRequest,
    responses(
        (status = 200, description = "Workspace created", body = WorkspaceDTO),
        (status = 400, description = "Invalid body"),
        (status = 409, description = "Name already used in this organization"),
    ),
    tag = "workspaces"
)]
pub async fn create_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CreateWorkspaceRequest>,
) -> Result<Response, ApiError> {
    let name = req.name.trim();
    if name.is_empty() || name.len() > 80 {
        return Err(ApiError::BadRequest("name 1-80 chars".into()));
    }
    let settings = req.settings.unwrap_or_else(|| serde_json::json!({}));
    let id: Uuid = sqlx::query_scalar(
        r#"INSERT INTO workspaces
             (organization_id, owner_user_id, name, description, settings)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (organization_id, name)
             DO NOTHING
           RETURNING id"#,
    )
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(name)
    .bind(req.description.as_deref())
    .bind(&settings)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::BadRequest("workspace name already used in this organization".into()))?;

    let dto = WorkspaceDTO {
        id: id.to_string(),
        name: name.to_string(),
        description: req.description,
        document_count: 0,
        search_count: 0,
        last_used_at: None,
        created_at: chrono::Utc::now(),
        updated_at: chrono::Utc::now(),
        settings,
    };
    Ok(Json(dto).into_response())
}

/// `GET /v1/workspaces` — liste tous les workspaces de l'org du user.
#[utoipa::path(
    get,
    path = "/v1/workspaces",
    responses(
        (status = 200, description = "Workspaces in your organization", body = [WorkspaceDTO])
    ),
    tag = "workspaces"
)]
pub async fn list_workspaces_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> Result<Json<Vec<WorkspaceDTO>>, ApiError> {
    let rows = sqlx::query(
        r#"SELECT id, name, description, document_count, search_count,
                  last_used_at, created_at, updated_at, settings
             FROM workspaces
            WHERE organization_id = $1
            ORDER BY last_used_at DESC NULLS LAST, created_at DESC"#,
    )
    .bind(claims.organization_id.clone())
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let dtos = rows
        .into_iter()
        .map(|r| WorkspaceDTO {
            id: r
                .try_get::<Uuid, _>("id")
                .map(|u| u.to_string())
                .unwrap_or_default(),
            name: r.try_get("name").unwrap_or_default(),
            description: r.try_get("description").ok(),
            document_count: r.try_get("document_count").unwrap_or(0),
            search_count: r.try_get("search_count").unwrap_or(0),
            last_used_at: r.try_get("last_used_at").ok(),
            created_at: r
                .try_get("created_at")
                .unwrap_or_else(|_| chrono::Utc::now()),
            updated_at: r
                .try_get("updated_at")
                .unwrap_or_else(|_| chrono::Utc::now()),
            settings: r
                .try_get("settings")
                .unwrap_or_else(|_| serde_json::json!({})),
        })
        .collect();
    Ok(Json(dtos))
}

/// `GET /v1/workspaces/:id` — détails d'un workspace.
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}",
    params(("id" = String, Path, description = "Workspace UUID")),
    responses(
        (status = 200, description = "Workspace", body = WorkspaceDTO),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn get_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = parse_uuid(&id_str)?;
    let row = sqlx::query(
        r#"SELECT id, name, description, document_count, search_count,
                  last_used_at, created_at, updated_at, settings
             FROM workspaces
            WHERE id = $1 AND organization_id = $2"#,
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let Some(r) = row else {
        return Err(ApiError::NotFound("workspace".into()));
    };
    let dto = WorkspaceDTO {
        id: id.to_string(),
        name: r.try_get("name").unwrap_or_default(),
        description: r.try_get("description").ok(),
        document_count: r.try_get("document_count").unwrap_or(0),
        search_count: r.try_get("search_count").unwrap_or(0),
        last_used_at: r.try_get("last_used_at").ok(),
        created_at: r
            .try_get("created_at")
            .unwrap_or_else(|_| chrono::Utc::now()),
        updated_at: r
            .try_get("updated_at")
            .unwrap_or_else(|_| chrono::Utc::now()),
        settings: r
            .try_get("settings")
            .unwrap_or_else(|_| serde_json::json!({})),
    };
    Ok(Json(dto).into_response())
}

/// `PATCH /v1/workspaces/:id` — rename / update settings.
#[utoipa::path(
    patch,
    path = "/v1/workspaces/{id}",
    params(("id" = String, Path, description = "Workspace UUID")),
    request_body = UpdateWorkspaceRequest,
    responses(
        (status = 200, description = "Updated workspace", body = WorkspaceDTO),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn update_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Json(req): Json<UpdateWorkspaceRequest>,
) -> Result<Response, ApiError> {
    let id = parse_uuid(&id_str)?;
    let _existing = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM workspaces WHERE id = $1 AND organization_id = $2",
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound("workspace".into()))?;

    if let Some(name) = req.name.as_deref() {
        let trimmed = name.trim();
        if trimmed.is_empty() || trimmed.len() > 80 {
            return Err(ApiError::BadRequest("name 1-80 chars".into()));
        }
        sqlx::query("UPDATE workspaces SET name = $1, updated_at = NOW() WHERE id = $2")
            .bind(trimmed)
            .bind(id)
            .execute(&state.db_pool)
            .await
            .map_err(ApiError::Database)?;
    }
    if let Some(desc) = req.description.as_deref() {
        sqlx::query("UPDATE workspaces SET description = $1, updated_at = NOW() WHERE id = $2")
            .bind(desc)
            .bind(id)
            .execute(&state.db_pool)
            .await
            .map_err(ApiError::Database)?;
    }
    if let Some(settings) = req.settings.as_ref() {
        sqlx::query("UPDATE workspaces SET settings = $1, updated_at = NOW() WHERE id = $2")
            .bind(settings)
            .bind(id)
            .execute(&state.db_pool)
            .await
            .map_err(ApiError::Database)?;
    }

    // Re-fetch et return.
    let row = sqlx::query(
        r#"SELECT name, description, document_count, search_count,
                  last_used_at, created_at, updated_at, settings
             FROM workspaces
            WHERE id = $1 AND organization_id = $2"#,
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let dto = WorkspaceDTO {
        id: id.to_string(),
        name: row.try_get("name").unwrap_or_default(),
        description: row.try_get("description").ok(),
        document_count: row.try_get("document_count").unwrap_or(0),
        search_count: row.try_get("search_count").unwrap_or(0),
        last_used_at: row.try_get("last_used_at").ok(),
        created_at: row
            .try_get("created_at")
            .unwrap_or_else(|_| chrono::Utc::now()),
        updated_at: row
            .try_get("updated_at")
            .unwrap_or_else(|_| chrono::Utc::now()),
        settings: row
            .try_get("settings")
            .unwrap_or_else(|_| serde_json::json!({})),
    };
    Ok(Json(dto).into_response())
}

/// `DELETE /v1/workspaces/:id` — drop workspace (cascade : research_sessions
/// + le corpus dédié s'il existe).
#[utoipa::path(
    delete,
    path = "/v1/workspaces/{id}",
    params(("id" = String, Path, description = "Workspace UUID")),
    responses(
        (status = 204, description = "Deleted"),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn delete_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = parse_uuid(&id_str)?;
    let corpus_id_opt: Option<Option<Uuid>> = sqlx::query_scalar(
        "SELECT corpus_id FROM workspaces WHERE id = $1 AND organization_id = $2",
    )
    .bind(id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let corpus_id: Option<Uuid> = corpus_id_opt.flatten();

    let res = sqlx::query("DELETE FROM workspaces WHERE id = $1 AND organization_id = $2")
        .bind(id)
        .bind(claims.organization_id.clone())
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;
    if res.rows_affected() == 0 {
        return Err(ApiError::NotFound("workspace".into()));
    }

    // Cleanup corpus dédié (ne pas dropper si partagé, mais notre corpus est
    // toujours créé en `workspace_<name>` donc local au workspace).
    if let Some(cid) = corpus_id {
        let _ = sqlx::query("DELETE FROM corpora WHERE id = $1 AND owner_user_id = $2")
            .bind(cid)
            .bind(claims.user_id.clone())
            .execute(&state.db_pool)
            .await;
    }
    Ok((StatusCode::NO_CONTENT, "").into_response())
}

// ── Ingest ──────────────────────────────────────────────────────────

/// `POST /v1/workspaces/:id/ingest` — ajoute un document (URL fetché OU texte
/// brut) dans le corpus du workspace. Chunk + embed + INSERT pgvector.
#[utoipa::path(
    post,
    path = "/v1/workspaces/{id}/ingest",
    params(("id" = String, Path, description = "Workspace UUID")),
    request_body = IngestRequest,
    responses(
        (status = 200, description = "Document ingested into the workspace corpus", body = IngestResponse),
        (status = 400, description = "Invalid body"),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn ingest_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Json(req): Json<IngestRequest>,
) -> Result<Response, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;

    // Fetch nom du workspace pour pouvoir créer le corpus lazy.
    let workspace_name: String = sqlx::query_scalar(
        "SELECT name FROM workspaces WHERE id = $1 AND organization_id = $2",
    )
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound("workspace".into()))?;

    // ── Extraction texte selon source ──────────────────────────────
    let (text, filename, mime_type, source_url) = match req {
        IngestRequest::Url { url, title } => {
            // Validation URL non-internal (invariant 3 prod-ready).
            crate::security::validate_url_not_internal(&url)
                .await
                .map_err(|e| ApiError::BadRequest(format!("invalid url: {}", e)))?;
            let fetched = fetch_with_fallback(&url, FetchStrategy::aggressive())
                .await
                .map_err(|e| ApiError::Scraping(format!("fetch KO: {:?}", e)))?;
            let fname = title
                .unwrap_or_else(|| {
                    if fetched.title.is_empty() {
                        url.clone()
                    } else {
                        fetched.title.clone()
                    }
                });
            (
                fetched.content,
                fname,
                "text/markdown".to_string(),
                Some(fetched.url),
            )
        }
        IngestRequest::Text {
            text,
            title,
            mime_type,
        } => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                return Err(ApiError::BadRequest("empty text".into()));
            }
            let fname = title.unwrap_or_else(|| {
                let preview: String = trimmed.chars().take(64).collect();
                preview
            });
            (text, fname, mime_type, None)
        }
    };

    if text.trim().is_empty() {
        return Err(ApiError::BadRequest("extracted text is empty".into()));
    }

    // ── Ensure corpus + chunk + embed + INSERT ─────────────────────
    let corpus_id = ensure_corpus(&state, workspace_id, &claims, &workspace_name).await?;

    let chunks: Vec<ChunkData> = chunk_text(&text);
    if chunks.is_empty() {
        return Err(ApiError::BadRequest("no chunks produced".into()));
    }
    let embeddings = embed_chunks(&state, &chunks)
        .await
        .map_err(|e| ApiError::Inference(format!("embedding KO: {}", e)))?;

    let mut h = Sha256::new();
    h.update(text.as_bytes());
    let hash = format!("{:x}", h.finalize());
    let token_count: i32 = (text.len() / 4) as i32;

    let mut tx = state.db_pool.begin().await.map_err(ApiError::Database)?;
    let doc_id: Uuid = sqlx::query_scalar(
        r#"INSERT INTO corpus_documents
             (corpus_id, filename, mime_type, content_hash, content_text, token_count, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'ready')
           ON CONFLICT (corpus_id, content_hash) DO UPDATE SET filename = EXCLUDED.filename
           RETURNING id"#,
    )
    .bind(corpus_id)
    .bind(&filename)
    .bind(&mime_type)
    .bind(&hash)
    .bind(&text)
    .bind(token_count)
    .fetch_one(&mut *tx)
    .await
    .map_err(ApiError::Database)?;

    sqlx::query("DELETE FROM corpus_chunks WHERE document_id = $1")
        .bind(doc_id)
        .execute(&mut *tx)
        .await
        .map_err(ApiError::Database)?;

    for (i, (chunk, emb)) in chunks.iter().zip(embeddings.iter()).enumerate() {
        let vec_str = format_pgvector(emb);
        sqlx::query(
            r#"INSERT INTO corpus_chunks
                 (document_id, corpus_id, chunk_index, content, embedding, char_start, char_end)
               VALUES ($1, $2, $3, $4, $5::vector, $6, $7)"#,
        )
        .bind(doc_id)
        .bind(corpus_id)
        .bind(i as i32)
        .bind(&chunk.content)
        .bind(&vec_str)
        .bind(chunk.char_start as i32)
        .bind(chunk.char_end as i32)
        .execute(&mut *tx)
        .await
        .map_err(ApiError::Database)?;
    }

    // Update counters corpus + workspace.
    sqlx::query(
        r#"UPDATE corpora SET
             document_count = (SELECT COUNT(*) FROM corpus_documents WHERE corpus_id = $1),
             chunk_count    = (SELECT COUNT(*) FROM corpus_chunks    WHERE corpus_id = $1),
             updated_at = NOW()
           WHERE id = $1"#,
    )
    .bind(corpus_id)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::Database)?;
    sqlx::query(
        r#"UPDATE workspaces SET
             document_count = (SELECT COUNT(*) FROM corpus_documents WHERE corpus_id = $1),
             updated_at = NOW(),
             last_used_at = NOW()
           WHERE id = $2"#,
    )
    .bind(corpus_id)
    .bind(workspace_id)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::Database)?;

    tx.commit().await.map_err(ApiError::Database)?;

    // Ingest gratuit : inclus dans le plan Research. Si on décide un jour de
    // facturer, mettre `WORKSPACE_INGEST_EUR > 0.0` dans `pricing.rs`.
    // Le débit se fera via ApiLogger::log_usage() comme tous les autres endpoints.

    let _ = source_url; // (réservé pour traçabilité future).

    Ok(Json(IngestResponse {
        document_id: doc_id.to_string(),
        filename,
        chunks_inserted: chunks.len() as i32,
        token_count,
        cost: neuro_lib::pricing::WORKSPACE_INGEST_EUR,
    })
    .into_response())
}

/// `GET /v1/workspaces/:id/library` — liste documents ingérés (filename, token_count).
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}/library",
    params(("id" = String, Path, description = "Workspace UUID")),
    responses(
        (status = 200, description = "Documents in the workspace", body = WorkspaceLibrary),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn library_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Json<WorkspaceLibrary>, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;
    let (_wid, corpus_id) = fetch_workspace_owned(&state, workspace_id, &claims).await?;
    let Some(cid) = corpus_id else {
        return Ok(Json(WorkspaceLibrary { documents: vec![] }));
    };
    let rows = sqlx::query(
        r#"SELECT id, filename, mime_type, token_count, created_at
             FROM corpus_documents
            WHERE corpus_id = $1
            ORDER BY created_at DESC"#,
    )
    .bind(cid)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let documents = rows
        .into_iter()
        .map(|r| LibraryDocument {
            id: r
                .try_get::<Uuid, _>("id")
                .map(|u| u.to_string())
                .unwrap_or_default(),
            filename: r.try_get("filename").unwrap_or_default(),
            mime_type: r.try_get("mime_type").unwrap_or_default(),
            token_count: r.try_get("token_count").ok(),
            created_at: r
                .try_get("created_at")
                .unwrap_or_else(|_| chrono::Utc::now()),
        })
        .collect();
    Ok(Json(WorkspaceLibrary { documents }))
}

/// `DELETE /v1/workspaces/:id/documents/:doc_id` — supprime un document du workspace.
#[utoipa::path(
    delete,
    path = "/v1/workspaces/{id}/documents/{doc_id}",
    params(
        ("id" = String, Path, description = "Workspace UUID"),
        ("doc_id" = String, Path, description = "Document UUID")
    ),
    responses(
        (status = 204, description = "Deleted"),
        (status = 404, description = "Document not found")
    ),
    tag = "workspaces"
)]
pub async fn delete_document_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path((id_str, doc_id_str)): Path<(String, String)>,
) -> Result<Response, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;
    let doc_id = parse_uuid(&doc_id_str)?;
    let (_wid, corpus_id) = fetch_workspace_owned(&state, workspace_id, &claims).await?;
    let Some(cid) = corpus_id else {
        return Err(ApiError::NotFound("document".into()));
    };
    let res = sqlx::query("DELETE FROM corpus_documents WHERE id = $1 AND corpus_id = $2")
        .bind(doc_id)
        .bind(cid)
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;
    if res.rows_affected() == 0 {
        return Err(ApiError::NotFound("document".into()));
    }
    // Re-count
    let _ = sqlx::query(
        r#"UPDATE workspaces SET
             document_count = (SELECT COUNT(*) FROM corpus_documents WHERE corpus_id = $1),
             updated_at = NOW()
           WHERE id = $2"#,
    )
    .bind(cid)
    .bind(workspace_id)
    .execute(&state.db_pool)
    .await;
    Ok((StatusCode::NO_CONTENT, "").into_response())
}

// ── Search & sessions ──────────────────────────────────────────────

/// `POST /v1/workspaces/:id/search` — deep search workspace.
///
/// Compose : (corpus hybrid search via search_corpus) ∪ (websurfx web si
/// include_web=true) → rapport markdown structuré + sources citées.
/// Persiste dans `research_sessions`.
#[utoipa::path(
    post,
    path = "/v1/workspaces/{id}/search",
    params(("id" = String, Path, description = "Workspace UUID")),
    request_body = WorkspaceSearchRequest,
    responses(
        (status = 200, description = "Research session", body = ResearchSessionDTO),
        (status = 402, description = "Insufficient credits"),
        (status = 404, description = "Workspace not found")
    ),
    tag = "workspaces"
)]
pub async fn search_workspace_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
    Json(req): Json<WorkspaceSearchRequest>,
) -> Result<Response, ApiError> {
    let start = std::time::Instant::now();
    let workspace_id = parse_uuid(&id_str)?;
    let query = req.query.trim();
    if query.is_empty() || query.len() > 1024 {
        return Err(ApiError::BadRequest("query 1-1024 chars".into()));
    }
    let depth = match req.depth.as_str() {
        "fast" | "balanced" | "deep" => req.depth.clone(),
        _ => "balanced".to_string(),
    };

    let (_wid, corpus_id) = fetch_workspace_owned(&state, workspace_id, &claims).await?;

    let cost = pricing_for_depth(&depth);

    // Pre-check solde (SELECT simple — le débit atomique réel est fait dans
    // ApiLogger::log_usage ci-dessous, pattern commun à tous les handlers).
    let balance: Option<f64> = sqlx::query_scalar(
        "SELECT credits_remaining FROM organizations WHERE id = $1",
    )
    .bind(&claims.organization_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    if balance.unwrap_or(0.0) < cost {
        return Ok((
            StatusCode::PAYMENT_REQUIRED,
            Json(serde_json::json!({
                "error": "insufficient_credits",
                "needed": cost,
            })),
        )
            .into_response());
    }

    // ── Corpus hybrid search (si corpus_id présent) ─────────────────
    let corpus_top_k = corpus_top_k_for_depth(&depth);
    let corpus_hits: Vec<CorpusHit> = if let Some(cid) = corpus_id {
        search_corpus(&state, cid, query, corpus_top_k)
            .await
            .unwrap_or_else(|e| {
                warn!("search_corpus failed: {}", e);
                vec![]
            })
    } else {
        vec![]
    };

    // ── Web search (si include_web) ────────────────────────────────
    let web_results: Vec<neuro_lib::web_search::WebsurfxResult> = if req.include_web {
        let sq = SearchQuery {
            query: query.to_string(),
            location: None,
            count: web_top_k_for_depth(&depth),
            time_range: None,
            language: None,
        };
        state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await.unwrap_or_else(|e| {
            warn!("websurfx search failed: {}", e);
            vec![]
        })
    } else {
        vec![]
    };

    // ── Construction sources unifiées ──────────────────────────────
    let mut sources: Vec<SearchSource> = Vec::new();
    for h in &corpus_hits {
        sources.push(SearchSource {
            kind: "corpus".to_string(),
            title: h.document_filename.clone(),
            url: None,
            chunk_id: Some(h.chunk_id.to_string()),
            snippet: h.content.chars().take(400).collect(),
            score: h.score,
        });
    }
    for (i, r) in web_results.iter().enumerate() {
        sources.push(SearchSource {
            kind: "web".to_string(),
            title: r.title.clone(),
            url: Some(r.url.clone()),
            chunk_id: None,
            snippet: r.description.chars().take(400).collect(),
            score: 1.0 / (1.0 + i as f32),
        });
    }

    // ── Synthèse LLM (fallback chain ra_rapide → ra_equilibre → Cerebras) ─
    let (synthesis_text, synthesis_model) = match synthesize_with_llm(&state, query, &sources, &depth).await {
        Some((text, model)) => (Some(text), Some(model)),
        None => (None, None),
    };
    let answer_md = assemble_report_markdown(query, synthesis_text.as_deref(), &sources);
    let answer_html = markdown_to_html(&answer_md);

    let duration_ms = start.elapsed().as_millis() as i32;

    // ── INSERT research_session ────────────────────────────────────
    let sources_json = serde_json::to_value(&sources).unwrap_or(serde_json::json!([]));
    let session_id: Uuid = sqlx::query_scalar(
        r#"INSERT INTO research_sessions
             (workspace_id, organization_id, user_id, query, depth, answer,
              answer_html, sources, include_web, cost, duration_ms, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'completed')
           RETURNING id"#,
    )
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .bind(claims.user_id.clone())
    .bind(query)
    .bind(&depth)
    .bind(&answer_md)
    .bind(&answer_html)
    .bind(&sources_json)
    .bind(req.include_web)
    .bind(cost)
    .bind(duration_ms)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    // Bump workspace counters.
    let _ = sqlx::query(
        r#"UPDATE workspaces
              SET search_count = search_count + 1,
                  last_used_at = NOW(),
                  updated_at = NOW()
            WHERE id = $1"#,
    )
    .bind(workspace_id)
    .execute(&state.db_pool)
    .await;

    // Webhook RA → CRM : track la session pour quota AllaxUsageRecord.researchSessions
    // (Stripe V2 — Phase 2 polish). Fire-and-forget. No-op si CRM webhook non configuré.
    neuro_lib::crm_webhook::spawn_push_research_session(
        workspace_id.to_string(),
        session_id.to_string(),
        depth.clone(),
        cost,
    );

    // Deduct + log via ApiLogger (pattern commun à tous les handlers).
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/workspaces/:id/search".to_string(),
        0,
        0,
        duration_ms,
        cost,
        200,
    );

    let dto = ResearchSessionDTO {
        id: session_id.to_string(),
        workspace_id: workspace_id.to_string(),
        query: query.to_string(),
        depth,
        include_web: req.include_web,
        answer: Some(answer_md),
        answer_html: Some(answer_html),
        synthesis_model,
        sources,
        cost,
        duration_ms: Some(duration_ms),
        status: "completed".to_string(),
        created_at: chrono::Utc::now(),
    };
    Ok(Json(dto).into_response())
}

/// Construit la section "Sources" du rapport (citations brutes formatées),
/// utilisée par `assemble_report_markdown` après la synthèse LLM.
fn build_sources_section(sources: &[SearchSource]) -> (String, Vec<(String, String, Option<String>)>) {
    let mut out = String::new();
    let mut labels: Vec<(String, String, Option<String>)> = Vec::with_capacity(sources.len());

    if sources.is_empty() {
        return (out, labels);
    }

    out.push_str("## Sources\n\n");
    let mut corpus_idx = 0usize;
    let mut web_idx = 0usize;
    for s in sources.iter() {
        let badge = match s.kind.as_str() {
            "corpus" => {
                corpus_idx += 1;
                format!("C{}", corpus_idx)
            }
            _ => {
                web_idx += 1;
                format!("W{}", web_idx)
            }
        };
        labels.push((badge.clone(), s.title.clone(), s.url.clone()));
        out.push_str(&format!(
            "### [{badge}] {title}\n\n> {snippet}\n\n",
            badge = badge,
            title = s.title,
            snippet = s.snippet.replace('\n', " ")
        ));
        if let Some(url) = &s.url {
            out.push_str(&format!("Source: <{}>\n\n", url));
        }
    }
    (out, labels)
}

/// Construit le contexte source numéroté qui sera injecté dans le prompt LLM.
/// Chaque source est préfixée par son badge `[C1]` / `[W1]` pour que le modèle
/// puisse citer proprement. `max_chars_per_source` plafonne chaque snippet
/// pour éviter de dépasser le budget de contexte.
fn build_llm_context(sources: &[SearchSource], max_chars_per_source: usize) -> String {
    let mut out = String::with_capacity(sources.len() * 600);
    let mut corpus_idx = 0usize;
    let mut web_idx = 0usize;
    for s in sources.iter() {
        let badge = match s.kind.as_str() {
            "corpus" => {
                corpus_idx += 1;
                format!("C{}", corpus_idx)
            }
            _ => {
                web_idx += 1;
                format!("W{}", web_idx)
            }
        };
        out.push_str(&format!("[{}] {}", badge, s.title));
        if let Some(url) = &s.url {
            out.push_str(&format!(" — {}", url));
        }
        out.push('\n');
        let snippet: String = s.snippet.chars().take(max_chars_per_source).collect();
        out.push_str(snippet.trim());
        out.push_str("\n\n");
    }
    out
}

/// Cap markdown→prompt selon la depth. Plus on monte en depth, plus on autorise
/// de matière source dans le prompt LLM.
fn ctx_budget_for_depth(depth: &str) -> usize {
    match depth {
        "fast" => 600,
        "deep" => 2400,
        _ => 1200,
    }
}

fn max_synthesis_tokens(depth: &str) -> usize {
    match depth {
        "fast" => 600,
        "deep" => 2000,
        _ => 1100,
    }
}

/// Construit le system prompt RAG pour la synthèse workspace.
fn build_synthesis_system_prompt() -> String {
    "Tu es un analyste research senior. Rédige une synthèse markdown structurée \
     répondant à la question de l'utilisateur en t'appuyant UNIQUEMENT sur les \
     sources fournies. Cite chaque affirmation par son badge entre crochets (ex : \
     [C1], [W2]). Organise la réponse en sections claires avec sous-titres `##` \
     et `###`, utilise des listes à puces et des tableaux markdown quand c'est \
     pertinent. Termine par une courte section `## Conclusion` qui résume les \
     points clés. Si les sources sont contradictoires ou insuffisantes, dis-le \
     explicitement plutôt que d'inventer. N'ajoute jamais de section `## Sources` \
     — elle sera concaténée automatiquement par le pipeline."
        .to_string()
}

/// Synthèse LLM avec fallback chain :
///   1. `ra_rapide` / `ra_equilibre` / `ra_profonde` / `ra_max` (local) si dispo
///   3. `rootaccess-fast` via Cerebras si clé admin disponible
///   4. None → caller fait un fallback concat (ancien comportement)
///
/// Retourne `(markdown_text, model_used)` ou `None` si la chaîne entière a
/// échoué. Le markdown est la sortie brute du LLM (jamais préfixé/suffixé).
async fn synthesize_with_llm(
    state: &Arc<AppState>,
    query: &str,
    sources: &[SearchSource],
    depth: &str,
) -> Option<(String, String)> {
    use crate::engine::SamplingParams;
    use crate::providers::{stream_chat_completion, Provider, ProviderConfig};

    if sources.is_empty() {
        return None;
    }

    let ctx_budget = ctx_budget_for_depth(depth);
    let max_new = max_synthesis_tokens(depth);
    let context = build_llm_context(sources, ctx_budget);
    let system_prompt = build_synthesis_system_prompt();
    let user_prompt = format!(
        "Question : {}\n\nSources disponibles :\n\n{}",
        query.trim(),
        context
    );

    // ── Tier 1 + 2 : LOCAL ra_rapide → ra_equilibre ──────────────────────
    for slot in &["ra_rapide", "ra_equilibre", "ra_profonde", "ra_max"] {
        match state.acquire_engine_for(Some(slot)) {
            Ok(Some((picked_name, engine))) => {
                let messages: Vec<(String, String)> = vec![
                    ("system".to_string(), system_prompt.clone()),
                    ("user".to_string(), user_prompt.clone()),
                ];
                let prompt_text =
                    crate::engine::apply_chat_template_for(&messages, true, &picked_name);
                let params = SamplingParams {
                    temperature: 0.2,
                    top_p: 0.95,
                    top_k: 40,
                    ..SamplingParams::default()
                };
                let cancel =
                    std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
                match crate::engine::generate_text_blocking_auto(
                    &engine,
                    &prompt_text,
                    max_new,
                    params,
                    cancel,
                )
                .await
                {
                    Ok(out) => {
                        let cleaned = crate::utils::strip_think_tags(&out.text);
                        if !cleaned.trim().is_empty() {
                            return Some((cleaned, picked_name));
                        }
                        warn!(
                            "synthesize_with_llm: slot {} a renvoyé du texte vide après strip",
                            picked_name
                        );
                    }
                    Err(e) => warn!(
                        "synthesize_with_llm: slot {} generate KO ({}), fallback suivant",
                        picked_name, e
                    ),
                }
            }
            Ok(None) => continue,
            Err(_) => continue,
        }
    }

    // ── Tier 3 : Cerebras rootaccess-fast (si clé admin dispo) ─────────
    if crate::llm_slots::cerebras_admin_key_available() {
        let messages: Vec<(String, String)> = vec![
            ("system".to_string(), system_prompt),
            ("user".to_string(), user_prompt),
        ];
        let buf = Arc::new(std::sync::Mutex::new(String::with_capacity(4096)));
        let buf_clone = buf.clone();
        let config = ProviderConfig::from_env();
        match stream_chat_completion(
            Provider::Cerebras,
            &config,
            "gpt-oss-120b",
            &messages,
            max_new,
            0.2,
            move |chunk| {
                if let Ok(mut g) = buf_clone.lock() {
                    g.push_str(chunk);
                }
                true
            },
        )
        .await
        {
            Ok(_) => {
                let text = buf
                    .lock()
                    .ok()
                    .map(|g| g.clone())
                    .unwrap_or_default();
                let cleaned = crate::utils::strip_think_tags(&text);
                if !cleaned.trim().is_empty() {
                    return Some((cleaned, "rootaccess-fast".to_string()));
                }
                warn!("synthesize_with_llm: Cerebras a renvoyé du texte vide");
            }
            Err(e) => warn!("synthesize_with_llm: Cerebras KO ({}), fallback concat", e),
        }
    }

    None
}

/// Assemble le rapport markdown final : entête + synthèse LLM (ou fallback
/// concat si LLM indisponible) + section sources brutes.
fn assemble_report_markdown(
    query: &str,
    synthesis: Option<&str>,
    sources: &[SearchSource],
) -> String {
    let mut out = String::with_capacity(4096);
    out.push_str(&format!("# {}\n\n", query));

    match synthesis {
        Some(text) if !text.trim().is_empty() => {
            out.push_str(text.trim());
            out.push_str("\n\n");
        }
        _ => {
            // Fallback : pas de LLM dispo → on ne ment pas. Mention explicite
            // et on enchaîne sur les snippets bruts pour que le user ait
            // quand même quelque chose d'exploitable.
            out.push_str("## Synthesis\n\n");
            if sources.is_empty() {
                out.push_str("_Aucun matériau pertinent trouvé dans ce workspace. Ajoute des sources ou active la recherche web._\n\n");
            } else {
                out.push_str(
                    "_Synthèse LLM indisponible — extraits bruts ci-dessous._\n\n",
                );
            }
        }
    }

    let (sources_section, _labels) = build_sources_section(sources);
    out.push_str(&sources_section);
    out
}

/// Convertit du markdown en HTML inline via pulldown-cmark. Active tables,
/// strikethrough, footnotes, task lists — utile pour les sorties LLM.
fn markdown_to_html(md: &str) -> String {
    use pulldown_cmark::{html, Options, Parser};

    let mut opts = Options::empty();
    opts.insert(Options::ENABLE_TABLES);
    opts.insert(Options::ENABLE_STRIKETHROUGH);
    opts.insert(Options::ENABLE_TASKLISTS);
    opts.insert(Options::ENABLE_FOOTNOTES);
    opts.insert(Options::ENABLE_SMART_PUNCTUATION);

    let parser = Parser::new_ext(md, opts);
    let mut buf = String::with_capacity(md.len() * 2);
    html::push_html(&mut buf, parser);
    buf
}

/// `GET /v1/workspaces/:id/sessions` — historique des sessions.
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}/sessions",
    params(("id" = String, Path, description = "Workspace UUID")),
    responses(
        (status = 200, description = "Research sessions list", body = [ResearchSessionDTO]),
    ),
    tag = "workspaces"
)]
pub async fn list_sessions_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Json<Vec<ResearchSessionDTO>>, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;
    let _ = fetch_workspace_owned(&state, workspace_id, &claims).await?;
    let rows = sqlx::query(
        r#"SELECT id, workspace_id, query, depth, answer, answer_html, sources,
                  include_web, cost, duration_ms, status, created_at
             FROM research_sessions
            WHERE workspace_id = $1 AND organization_id = $2
            ORDER BY created_at DESC
            LIMIT 100"#,
    )
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    let dtos = rows
        .into_iter()
        .map(|r| ResearchSessionDTO {
            id: r
                .try_get::<Uuid, _>("id")
                .map(|u| u.to_string())
                .unwrap_or_default(),
            workspace_id: workspace_id.to_string(),
            query: r.try_get("query").unwrap_or_default(),
            depth: r.try_get("depth").unwrap_or_else(|_| "balanced".to_string()),
            include_web: r.try_get("include_web").unwrap_or(true),
            answer: r.try_get("answer").ok(),
            answer_html: r.try_get("answer_html").ok(),
            synthesis_model: None,
            sources: r
                .try_get::<serde_json::Value, _>("sources")
                .ok()
                .and_then(|v| serde_json::from_value::<Vec<SearchSource>>(v).ok())
                .unwrap_or_default(),
            cost: r.try_get("cost").unwrap_or(0.0),
            duration_ms: r.try_get("duration_ms").ok(),
            status: r
                .try_get("status")
                .unwrap_or_else(|_| "completed".to_string()),
            created_at: r
                .try_get("created_at")
                .unwrap_or_else(|_| chrono::Utc::now()),
        })
        .collect();
    Ok(Json(dtos))
}

/// `GET /v1/workspaces/:id/sessions/:session_id` — détail d'une session.
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}/sessions/{session_id}",
    params(
        ("id" = String, Path, description = "Workspace UUID"),
        ("session_id" = String, Path, description = "Session UUID")
    ),
    responses(
        (status = 200, description = "Session detail", body = ResearchSessionDTO),
        (status = 404, description = "Session not found")
    ),
    tag = "workspaces"
)]
pub async fn get_session_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path((id_str, session_id_str)): Path<(String, String)>,
) -> Result<Response, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;
    let session_id = parse_uuid(&session_id_str)?;
    let _ = fetch_workspace_owned(&state, workspace_id, &claims).await?;

    let row = sqlx::query(
        r#"SELECT id, query, depth, answer, answer_html, sources, include_web, cost,
                  duration_ms, status, created_at
             FROM research_sessions
            WHERE id = $1 AND workspace_id = $2 AND organization_id = $3"#,
    )
    .bind(session_id)
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound("session".into()))?;

    let dto = ResearchSessionDTO {
        id: session_id.to_string(),
        workspace_id: workspace_id.to_string(),
        query: row.try_get("query").unwrap_or_default(),
        depth: row
            .try_get("depth")
            .unwrap_or_else(|_| "balanced".to_string()),
        include_web: row.try_get("include_web").unwrap_or(true),
        answer: row.try_get("answer").ok(),
        answer_html: row.try_get("answer_html").ok(),
        synthesis_model: None,
        sources: row
            .try_get::<serde_json::Value, _>("sources")
            .ok()
            .and_then(|v| serde_json::from_value::<Vec<SearchSource>>(v).ok())
            .unwrap_or_default(),
        cost: row.try_get("cost").unwrap_or(0.0),
        duration_ms: row.try_get("duration_ms").ok(),
        status: row
            .try_get("status")
            .unwrap_or_else(|_| "completed".to_string()),
        created_at: row
            .try_get("created_at")
            .unwrap_or_else(|_| chrono::Utc::now()),
    };
    Ok(Json(dto).into_response())
}

/// `GET /v1/workspaces/:id/sessions/:session_id/export?format=md|html|pdf|pptx`
///
/// - `format=md` (défaut) → markdown brut avec frontmatter YAML.
/// - `format=html` → document HTML standalone stylé (`@page A4`), exploitable
///   par un client qui veut faire son propre rendu PDF (fallback).
/// - `format=pdf` → PDF rendu côté serveur (qualité éditeur). Retourne
///   `503 Service externe indisponible` si le moteur n'est pas accessible.
/// - `format=pptx` → PowerPoint avec shapes natives éditables (pas du
///   raster). Une slide finale "Sources" liste les URLs citées.
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}/sessions/{session_id}/export",
    params(
        ("id" = String, Path, description = "Workspace UUID"),
        ("session_id" = String, Path, description = "Session UUID"),
        ("format" = Option<String>, Query, description = "md (default) | html | pdf | pptx")
    ),
    responses(
        (status = 200, description = "Export dans le format demandé"),
        (status = 404, description = "Session not found"),
        (status = 503, description = "Moteur PDF temporairement indisponible (format=pdf only)")
    ),
    tag = "workspaces"
)]
pub async fn export_session_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path((id_str, session_id_str)): Path<(String, String)>,
    axum::extract::Query(params): axum::extract::Query<std::collections::HashMap<String, String>>,
) -> Result<Response, ApiError> {
    let workspace_id = parse_uuid(&id_str)?;
    let session_id = parse_uuid(&session_id_str)?;
    let _ = fetch_workspace_owned(&state, workspace_id, &claims).await?;

    let format = params
        .get("format")
        .map(|s| s.to_lowercase())
        .unwrap_or_else(|| "md".to_string());

    let row = sqlx::query(
        r#"SELECT query, answer, answer_html, sources, created_at, depth
             FROM research_sessions
            WHERE id = $1 AND workspace_id = $2 AND organization_id = $3"#,
    )
    .bind(session_id)
    .bind(workspace_id)
    .bind(claims.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or_else(|| ApiError::NotFound("session".into()))?;

    let query: String = row.try_get("query").unwrap_or_default();
    let answer: String = row.try_get("answer").ok().unwrap_or_default();
    let answer_html: Option<String> = row.try_get("answer_html").ok();
    let depth: String = row
        .try_get("depth")
        .unwrap_or_else(|_| "balanced".to_string());
    let created_at: chrono::DateTime<chrono::Utc> = row
        .try_get("created_at")
        .unwrap_or_else(|_| chrono::Utc::now());

    match format.as_str() {
        "html" => {
            let body_html = answer_html.unwrap_or_else(|| markdown_to_html(&answer));
            let doc = render_standalone_html(&query, &depth, created_at, &body_html);
            Ok((
                [(
                    axum::http::header::CONTENT_TYPE,
                    "text/html; charset=utf-8",
                )],
                doc,
            )
                .into_response())
        }
        "pdf" => {
            // Pipeline : on réutilise `render_standalone_html` (déjà stylé A4
            // avec @page + typographies print) puis on passe ce document au
            // pilot Chromium. Évite de dupliquer un wrapper print-ready côté
            // crate `allax-research`.
            let body_html = answer_html
                .clone()
                .unwrap_or_else(|| markdown_to_html(&answer));
            let doc = render_standalone_html(&query, &depth, created_at, &body_html);

            let pilot = neuro_lib::chromium_pilot::ChromiumPilot::shared()
                .await
                .ok_or_else(|| {
                    ApiError::ExternalService(
                        "moteur d'export PDF indisponible".to_string(),
                    )
                })?;

            let bytes = pilot.html_to_pdf(doc).await.map_err(|e| {
                tracing::error!("export PDF: html_to_pdf failed: {e}");
                ApiError::Internal
            })?;

            let filename = sanitize_export_filename(&query, "pdf");
            Ok((
                [
                    (axum::http::header::CONTENT_TYPE, "application/pdf".to_string()),
                    (
                        axum::http::header::CONTENT_DISPOSITION,
                        format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                bytes,
            )
                .into_response())
        }
        "pptx" => {
            use allax_research::{render_pptx, SessionForExport};

            let html_for_pptx = answer_html
                .clone()
                .unwrap_or_else(|| markdown_to_html(&answer));

            // Extrait (url, title) depuis le JSONB `sources`. On filtre les
            // sources `corpus` (qui n'ont pas d'`url` exposable).
            let sources_pairs: Vec<(String, String)> = row
                .try_get::<serde_json::Value, _>("sources")
                .ok()
                .and_then(|v| serde_json::from_value::<Vec<SearchSource>>(v).ok())
                .unwrap_or_default()
                .into_iter()
                .filter_map(|s| s.url.map(|u| (u, s.title)))
                .collect();

            let session_for_export =
                SessionForExport::new(query.clone(), html_for_pptx, sources_pairs);

            let bytes = render_pptx(&session_for_export).map_err(|e| {
                tracing::error!("export PPTX: render_pptx failed: {e}");
                ApiError::Internal
            })?;

            let filename = sanitize_export_filename(&query, "pptx");
            Ok((
                [
                    (
                        axum::http::header::CONTENT_TYPE,
                        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
                            .to_string(),
                    ),
                    (
                        axum::http::header::CONTENT_DISPOSITION,
                        format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                bytes,
            )
                .into_response())
        }
        _ => {
            let md = format!(
                "---\nworkspace: {}\nsession: {}\nquery: {}\ndepth: {}\ngenerated: {}\n---\n\n{}",
                workspace_id,
                session_id,
                query.replace(':', " "),
                depth,
                created_at.to_rfc3339(),
                answer
            );
            Ok((
                [(
                    axum::http::header::CONTENT_TYPE,
                    "text/markdown; charset=utf-8",
                )],
                md,
            )
                .into_response())
        }
    }
}

/// Wrappe le body HTML dans un document standalone stylé (typographie + print
/// CSS @page A4). Pas de dépendance externe : tout est inline.
fn render_standalone_html(
    query: &str,
    depth: &str,
    created_at: chrono::DateTime<chrono::Utc>,
    body_html: &str,
) -> String {
    let title = html_escape(query);
    let depth_label = html_escape(depth);
    let generated = created_at.format("%Y-%m-%d %H:%M UTC").to_string();
    format!(
        r#"<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{title} — Allax Research</title>
<style>
  @page {{ size: A4; margin: 22mm 18mm; }}
  :root {{
    --ink:#16181d; --muted:#5a5f6c; --rule:#e6e7eb; --accent:#3a6bff;
    --bg:#ffffff; --code-bg:#f6f7f9;
  }}
  * {{ box-sizing:border-box; }}
  html,body {{ background:var(--bg); color:var(--ink); }}
  body {{
    font-family: ui-serif, Georgia, 'Times New Roman', serif;
    font-size: 11.5pt; line-height: 1.55; max-width: 760px;
    margin: 0 auto; padding: 24px 28px 48px;
  }}
  header.report-meta {{
    border-bottom: 1px solid var(--rule); padding-bottom: 14px; margin-bottom: 24px;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    color: var(--muted); font-size: 9.5pt;
    display:flex; flex-direction:column; gap:2px;
  }}
  header.report-meta .brand {{ color: var(--accent); font-weight:600; letter-spacing:.04em; text-transform:uppercase; font-size:9pt; }}
  h1, h2, h3, h4 {{ font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color:var(--ink); }}
  h1 {{ font-size: 22pt; margin: 0 0 12px; line-height:1.2; }}
  h2 {{ font-size: 14pt; margin: 26px 0 10px; border-bottom: 1px solid var(--rule); padding-bottom: 4px; }}
  h3 {{ font-size: 12pt; margin: 18px 0 6px; color:#2c303a; }}
  p  {{ margin: 0 0 10px; }}
  ul, ol {{ margin: 0 0 12px; padding-left: 22px; }}
  li {{ margin-bottom: 4px; }}
  blockquote {{
    border-left: 3px solid var(--accent); margin: 10px 0; padding: 4px 12px;
    color: var(--muted); background: #fbfcff;
  }}
  code {{ font-family: ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace; font-size: 0.92em; background: var(--code-bg); padding: 0 4px; border-radius: 3px; }}
  pre {{ background: var(--code-bg); padding: 10px 12px; border-radius: 4px; overflow-x:auto; }}
  pre code {{ background: transparent; padding: 0; }}
  table {{ width:100%; border-collapse: collapse; margin: 12px 0; font-size: 10.5pt; }}
  th, td {{ border: 1px solid var(--rule); padding: 6px 8px; text-align: left; vertical-align: top; }}
  th {{ background: #f1f3f6; }}
  a {{ color: var(--accent); text-decoration: none; }}
  a:hover {{ text-decoration: underline; }}
  hr {{ border: none; border-top: 1px solid var(--rule); margin: 24px 0; }}
  @media print {{
    body {{ max-width: none; padding: 0; }}
    a {{ color: var(--ink); }}
    header.report-meta {{ margin-bottom: 18px; }}
  }}
</style>
</head>
<body>
<header class="report-meta">
  <span class="brand">Allax Research</span>
  <span>Depth · {depth_label} · généré {generated}</span>
</header>
<article>
{body_html}
</article>
</body>
</html>"#,
        title = title,
        depth_label = depth_label,
        generated = generated,
        body_html = body_html
    )
}

/// Slugifie une query utilisateur en nom de fichier safe (ASCII alphanum + `-_`).
/// Tronque à 80 chars, retombe sur `research` si vide.
fn sanitize_export_filename(title: &str, ext: &str) -> String {
    let slug: String = title
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let trimmed: String = slug.trim_matches('_').chars().take(80).collect();
    let safe = if trimmed.is_empty() { "research".to_string() } else { trimmed };
    format!("{safe}.{ext}")
}

/// HTML-escape minimal pour les attributs et titres injectés dans le template.
/// Le corps `body_html` est déjà produit par pulldown-cmark (donc sûr).
fn html_escape(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '&' => "&amp;".to_string(),
            '<' => "&lt;".to_string(),
            '>' => "&gt;".to_string(),
            '"' => "&quot;".to_string(),
            '\'' => "&#39;".to_string(),
            other => other.to_string(),
        })
        .collect()
}
