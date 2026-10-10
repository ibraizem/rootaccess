//! RAG corpus privé : ingestion, embedding, search hybride.
//!
//! Architecture :
//!   - `corpora` : 1 row par corpus (owner + nom unique).
//!   - `corpus_documents` : 1 row par document uploadé (texte extrait stocké).
//!   - `corpus_chunks` : 1 row par chunk (~512 tokens, embedding vector(384)).
//!
//! Pipeline upload :
//!   1. `POST /v1/corpus/:id/documents` (multipart).
//!   2. Extraction texte selon mime (PDF via lopdf, MD/text raw).
//!   3. Chunking par paragraphes (~512 tokens, overlap 64).
//!   4. Embedding via `Engine::embed` (synchrone, séquentiel via Mutex).
//!   5. INSERT chunks avec vecteur pgvector.
//!
//! Search hybride :
//!   1. Embed query (1 LLM embed call).
//!   2. pgvector cosine top-K (HNSW index).
//!   3. Postgres tsvector BM25 top-K.
//!   4. Fusion RRF (Reciprocal Rank Fusion) côté Rust → top-N final.

use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AppState, SearchResultItem};
use axum::{
    extract::{Multipart, Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::Row;
use std::sync::Arc;
use uuid::Uuid;

// ── DTOs API ────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct CorpusDTO {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub embedding_model: String,
    pub embedding_dim: i32,
    pub document_count: i32,
    pub chunk_count: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
    /// `true` si le corpus appartient à l'utilisateur connecté.
    /// `false` s'il est juste accessible via `organization` ou `public`.
    pub owned: bool,
    pub visibility: String,
    pub organization_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateCorpusReq {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    /// `private` (défaut), `organization`, ou `public`.
    #[serde(default = "default_visibility")]
    pub visibility: String,
}

fn default_visibility() -> String { "private".to_string() }
const VISIBILITIES: &[&str] = &["private", "organization", "public"];

#[derive(Debug, Serialize)]
pub struct DocumentDTO {
    pub id: String,
    pub filename: String,
    pub mime_type: String,
    pub token_count: Option<i32>,
    pub status: String,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

// ── Constantes ──────────────────────────────────────────────────────

pub const EMBEDDING_DIM: usize = 384;
const CHUNK_MAX_CHARS: usize = 2400; // ≈ 600 tokens (1 tok ≈ 4 chars)
const CHUNK_OVERLAP_CHARS: usize = 300;
const MAX_DOCUMENT_BYTES: usize = 20 * 1024 * 1024; // 20 MB par doc

// ── Handlers ────────────────────────────────────────────────────────

/// `POST /v1/corpus` — crée un corpus pour l'utilisateur connecté.
pub async fn create_corpus_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<CreateCorpusReq>,
) -> Result<Response, ApiError> {
    let name = req.name.trim();
    if name.is_empty() || name.len() > 80 {
        return Ok((StatusCode::BAD_REQUEST, "name 1-80 chars").into_response());
    }
    let visibility = if VISIBILITIES.contains(&req.visibility.as_str()) {
        req.visibility.as_str()
    } else {
        "private"
    };
    let id = sqlx::query_scalar::<_, Uuid>(
        r#"INSERT INTO corpora
           (owner_user_id, organization_id, name, description, embedding_dim, visibility)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id"#,
    )
    .bind(claims.user_id.clone())
    .bind(claims.organization_id.clone())
    .bind(name)
    .bind(req.description.as_deref())
    .bind(EMBEDDING_DIM as i32)
    .bind(visibility)
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    Ok(Json(serde_json::json!({
        "id": id.to_string(),
        "name": name,
        "visibility": visibility,
    }))
    .into_response())
}

/// `GET /v1/corpus` — liste les corpus accessibles :
///   - corpus dont l'utilisateur est owner (toutes visibilités)
///   - corpus de son org avec visibility ∈ {organization, public}
///   - corpus publics (visibility = public) d'autres orgs
pub async fn list_corpora_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> Result<Json<Vec<CorpusDTO>>, ApiError> {
    let rows = sqlx::query(
        r#"SELECT id, name, description, embedding_model, embedding_dim,
                  document_count, chunk_count, created_at,
                  owner_user_id, organization_id, visibility
           FROM corpora
           WHERE owner_user_id = $1
              OR (organization_id = $2 AND visibility IN ('organization', 'public'))
              OR visibility = 'public'
           ORDER BY (owner_user_id = $1) DESC, created_at DESC"#,
    )
    .bind(claims.user_id.clone())
    .bind(claims.organization_id.clone())
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    Ok(Json(
        rows.into_iter()
            .map(|r| row_to_corpus_dto(r, claims.user_id.clone()))
            .collect(),
    ))
}

/// `DELETE /v1/corpus/:id` — drop corpus + cascade documents + chunks.
pub async fn delete_corpus_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };
    let res = sqlx::query("DELETE FROM corpora WHERE id = $1 AND owner_user_id = $2")
        .bind(id)
        .bind(claims.user_id.clone())
        .execute(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;
    if res.rows_affected() == 0 {
        return Ok((StatusCode::NOT_FOUND, "not found").into_response());
    }
    Ok((StatusCode::NO_CONTENT, "").into_response())
}

/// `POST /v1/corpus/:id/documents` — upload multipart (champ `file`).
pub async fn upload_document_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(corpus_id_str): Path<String>,
    mut multipart: Multipart,
) -> Result<Response, ApiError> {
    let corpus_id = match Uuid::parse_str(&corpus_id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid corpus id").into_response()),
    };
    // Vérifie ownership.
    let owns: Option<i64> = sqlx::query_scalar(
        "SELECT 1::bigint FROM corpora WHERE id = $1 AND owner_user_id = $2",
    )
    .bind(corpus_id)
    .bind(claims.user_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;
    if owns.is_none() {
        return Ok((StatusCode::FORBIDDEN, "not your corpus").into_response());
    }

    // Parse le multipart pour récupérer le fichier.
    let mut file_bytes: Vec<u8> = Vec::new();
    let mut filename = String::from("untitled");
    let mut mime_type = String::from("application/octet-stream");
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::Validation(format!("multipart: {}", e)))?
    {
        if field.name().unwrap_or("") == "file" {
            if let Some(fname) = field.file_name() {
                filename = fname.to_string();
            }
            if let Some(ct) = field.content_type() {
                mime_type = ct.to_string();
            }
            let bytes = field
                .bytes()
                .await
                .map_err(|e| ApiError::Validation(format!("read file: {}", e)))?;
            if bytes.len() > MAX_DOCUMENT_BYTES {
                return Ok((StatusCode::PAYLOAD_TOO_LARGE, "file too large (>20MB)").into_response());
            }
            file_bytes.extend_from_slice(&bytes);
            break;
        }
    }
    if file_bytes.is_empty() {
        return Ok((StatusCode::BAD_REQUEST, "no `file` field in multipart").into_response());
    }

    // Extraction texte.
    let text = extract_text(&file_bytes, &mime_type, &filename)?;
    if text.trim().is_empty() {
        return Ok((StatusCode::BAD_REQUEST, "extraction texte vide").into_response());
    }

    // Hash du contenu pour dédup.
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    let hash = format!("{:x}", hasher.finalize());

    // Chunking.
    let chunks = chunk_text(&text);
    if chunks.is_empty() {
        return Ok((StatusCode::BAD_REQUEST, "aucun chunk produit").into_response());
    }

    // Embedding via candle BGE-m3 (engine partagé, dimension EMBEDDING_DIM).
    let embeddings = embed_chunks(&state, &chunks).await.map_err(|e| {
        ApiError::Inference(format!("embedding KO: {}", e))
    })?;

    // INSERT en transaction.
    let token_count: i32 = (text.len() / 4) as i32; // estimation
    let mut tx = state.db_pool.begin().await.map_err(ApiError::Database)?;
    let doc_id = sqlx::query_scalar::<_, Uuid>(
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

    // Delete existing chunks for this doc (re-ingest case).
    sqlx::query("DELETE FROM corpus_chunks WHERE document_id = $1")
        .bind(doc_id)
        .execute(&mut *tx)
        .await
        .map_err(ApiError::Database)?;

    // Insert all chunks. Format vector pgvector : "[v1,v2,...]" (string-coerced).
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

    // Update counters.
    sqlx::query(
        r#"UPDATE corpora SET
           document_count = (SELECT COUNT(*) FROM corpus_documents WHERE corpus_id = $1),
           chunk_count    = (SELECT COUNT(*) FROM corpus_chunks WHERE corpus_id = $1),
           updated_at = now()
           WHERE id = $1"#,
    )
    .bind(corpus_id)
    .execute(&mut *tx)
    .await
    .map_err(ApiError::Database)?;

    tx.commit().await.map_err(ApiError::Database)?;

    Ok(Json(DocumentDTO {
        id: doc_id.to_string(),
        filename,
        mime_type,
        token_count: Some(token_count),
        status: "ready".to_string(),
        created_at: chrono::Utc::now(),
    })
    .into_response())
}

// ── Extraction texte ────────────────────────────────────────────────

pub fn extract_text(bytes: &[u8], mime: &str, filename: &str) -> Result<String, ApiError> {
    let lower = mime.to_lowercase();
    let fname_lower = filename.to_lowercase();
    if lower.contains("pdf") || fname_lower.ends_with(".pdf") {
        // lopdf : load + iterate pages.
        match lopdf::Document::load_mem(bytes) {
            Ok(doc) => {
                let mut out = String::new();
                let pages = doc.get_pages();
                for &page_num in pages.keys() {
                    if let Ok(text) = doc.extract_text(&[page_num]) {
                        out.push_str(&text);
                        out.push('\n');
                    }
                }
                Ok(out)
            }
            Err(e) => Err(ApiError::Validation(format!("PDF parse: {}", e))),
        }
    } else if lower.starts_with("text/")
        || lower == "application/json"
        || fname_lower.ends_with(".md")
        || fname_lower.ends_with(".txt")
        || fname_lower.ends_with(".markdown")
    {
        std::str::from_utf8(bytes)
            .map(|s| s.to_string())
            .map_err(|_| ApiError::Validation("encodage non-UTF8".to_string()))
    } else {
        Err(ApiError::Validation(format!(
            "MIME non supporté : {} (utilise pdf, md, txt, json)",
            mime
        )))
    }
}

// ── Chunking ────────────────────────────────────────────────────────

pub struct ChunkData {
    pub content: String,
    pub char_start: usize,
    pub char_end: usize,
}

/// Découpe en chunks de ~512 tokens avec overlap ~64.
/// Stratégie : split par paragraphes (\\n\\n) puis pack jusqu'à CHUNK_MAX_CHARS.
///
/// Exposé `pub` pour réutilisation par `handlers::workspaces` (ingest URL/YouTube/file).
pub fn chunk_text(text: &str) -> Vec<ChunkData> {
    let text = text.trim();
    if text.is_empty() {
        return Vec::new();
    }
    let mut chunks = Vec::new();
    let bytes = text.as_bytes();
    let total = text.len();
    let mut start = 0;
    while start < total {
        let mut end = (start + CHUNK_MAX_CHARS).min(total);
        // Cherche un boundary propre (\n\n ou \n ou espace) en remontant.
        if end < total {
            let look_back = end.saturating_sub(200);
            if let Some(rel) = text[look_back..end].rfind("\n\n") {
                end = look_back + rel;
            } else if let Some(rel) = text[look_back..end].rfind('\n') {
                end = look_back + rel;
            } else if let Some(rel) = text[look_back..end].rfind(' ') {
                end = look_back + rel;
            }
        }
        // Garde-fou : si on n'a pas avancé, force avancée brutale.
        if end <= start {
            end = (start + CHUNK_MAX_CHARS).min(total);
        }
        // Assure une frontière UTF-8 valide.
        while end < total && (bytes[end] & 0xC0) == 0x80 {
            end += 1;
        }
        let content = text[start..end].trim().to_string();
        if !content.is_empty() {
            chunks.push(ChunkData {
                content,
                char_start: start,
                char_end: end,
            });
        }
        if end >= total {
            break;
        }
        // Overlap : on recule de CHUNK_OVERLAP_CHARS (UTF-8 safe).
        let mut next_start = end.saturating_sub(CHUNK_OVERLAP_CHARS);
        while next_start > 0 && (bytes[next_start] & 0xC0) == 0x80 {
            next_start -= 1;
        }
        start = next_start.max(end.saturating_sub(CHUNK_OVERLAP_CHARS));
        if start <= chunks.last().map(|c| c.char_start).unwrap_or(0) {
            // Évite la boucle infinie si overlap > chunk size effectif.
            start = end;
        }
    }
    chunks
}

// ── Embedding ───────────────────────────────────────────────────────

/// Embed une liste de chunks via le moteur d'embeddings partagé (candle BGE-m3
/// par défaut). Tronque/pad chaque vecteur à EMBEDDING_DIM pour cohérence avec
/// le schéma pgvector.
pub async fn embed_chunks(state: &Arc<AppState>, chunks: &[ChunkData]) -> Result<Vec<Vec<f32>>, String> {
    let refs: Vec<&str> = chunks.iter().map(|c| c.content.as_str()).collect();
    let raw = crate::embeddings::embed_texts(state, &refs)
        .await
        .map_err(|e| e.to_string())?;
    Ok(raw.into_iter().map(|v| normalize_dim(v, EMBEDDING_DIM)).collect())
}

/// Truncate ou pad le vecteur à `target_dim`. Préserve la magnitude relative
/// en re-normalisant L2 après truncation.
pub fn normalize_dim(v: Vec<f32>, target_dim: usize) -> Vec<f32> {
    let mut out = if v.len() >= target_dim {
        v[..target_dim].to_vec()
    } else {
        let mut padded = v.clone();
        padded.resize(target_dim, 0.0);
        padded
    };
    // L2 normalize (utile pour cosine similarity).
    let norm: f32 = out.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm > 1e-6 {
        for x in &mut out {
            *x /= norm;
        }
    }
    out
}

pub fn format_pgvector(v: &[f32]) -> String {
    let parts: Vec<String> = v.iter().map(|x| format!("{:.6}", x)).collect();
    format!("[{}]", parts.join(","))
}

// ── Search hybride ──────────────────────────────────────────────────

/// Hit retourné par le search corpus : compatible avec `SearchResultItem`
/// pour s'intégrer aux sources du pipeline `/v1/answer`.
#[derive(Debug, Clone)]
pub struct CorpusHit {
    pub chunk_id: Uuid,
    pub content: String,
    pub document_filename: String,
    pub score: f32,
}

impl From<CorpusHit> for SearchResultItem {
    fn from(h: CorpusHit) -> Self {
        // Limite le snippet à ~280 chars pour l'affichage UI.
        let snippet: String = h.content.chars().take(280).collect();
        // `link` encode l'id du chunk pour que le frontend puisse fetch le
        // contenu complet via `GET /v1/corpus/chunks/:id`. Format custom :
        //   `corpus:chunk:<uuid>?score=0.873`
        SearchResultItem {
            title: h.document_filename,
            link: format!("corpus:chunk:{}?score={:.3}", h.chunk_id, h.score),
            snippet,
            source: "private".to_string(),
            published_date: None,
        }
    }
}

/// Search hybride dans un corpus :
///   1. Embed la query.
///   2. pgvector cosine top-K (HNSW).
///   3. Postgres tsvector BM25 top-K.
///   4. RRF fusion → top-N final.
pub async fn search_corpus(
    state: &Arc<AppState>,
    corpus_id: Uuid,
    query: &str,
    top_k: usize,
) -> Result<Vec<CorpusHit>, String> {
    let q_emb = {
        let raw = crate::embeddings::embed_texts(state, &[query])
            .await
            .map_err(|e| e.to_string())?;
        raw.into_iter()
            .next()
            .map(|v| normalize_dim(v, EMBEDDING_DIM))
            .ok_or_else(|| "embed_texts returned empty".to_string())?
    };
    let q_vec_str = format_pgvector(&q_emb);
    let k = top_k.max(1) as i64;
    let candidate_k = (k * 3).max(20); // sur-recall avant fusion

    // 1. pgvector cosine top-K.
    let vec_rows = sqlx::query(
        r#"SELECT c.content, c.id, d.filename,
                  1 - (c.embedding <=> $1::vector) AS sim
           FROM corpus_chunks c
           JOIN corpus_documents d ON d.id = c.document_id
           WHERE c.corpus_id = $2
           ORDER BY c.embedding <=> $1::vector
           LIMIT $3"#,
    )
    .bind(&q_vec_str)
    .bind(corpus_id)
    .bind(candidate_k)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("pgvector search: {}", e))?;

    // 2. BM25 via tsvector (fallback no-Meili).
    let bm25_rows = sqlx::query(
        r#"SELECT c.content, c.id, d.filename,
                  ts_rank(to_tsvector('simple', c.content), plainto_tsquery('simple', $1)) AS bm25
           FROM corpus_chunks c
           JOIN corpus_documents d ON d.id = c.document_id
           WHERE c.corpus_id = $2
             AND to_tsvector('simple', c.content) @@ plainto_tsquery('simple', $1)
           ORDER BY bm25 DESC
           LIMIT $3"#,
    )
    .bind(query)
    .bind(corpus_id)
    .bind(candidate_k)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("bm25 search: {}", e))?;

    // 3. RRF fusion : score(d) = Σ 1 / (k + rank_i(d)) où k=60.
    let rrf_k = 60.0f32;
    let mut scores: std::collections::HashMap<Uuid, f32> = std::collections::HashMap::new();
    let mut content_map: std::collections::HashMap<Uuid, (String, String)> =
        std::collections::HashMap::new();

    for (rank, r) in vec_rows.iter().enumerate() {
        let id: Uuid = r.try_get("id").map_err(|e| e.to_string())?;
        *scores.entry(id).or_insert(0.0) += 1.0 / (rrf_k + rank as f32 + 1.0);
        if !content_map.contains_key(&id) {
            let content: String = r.try_get("content").unwrap_or_default();
            let filename: String = r.try_get("filename").unwrap_or_default();
            content_map.insert(id, (content, filename));
        }
    }
    for (rank, r) in bm25_rows.iter().enumerate() {
        let id: Uuid = r.try_get("id").map_err(|e| e.to_string())?;
        *scores.entry(id).or_insert(0.0) += 1.0 / (rrf_k + rank as f32 + 1.0);
        if !content_map.contains_key(&id) {
            let content: String = r.try_get("content").unwrap_or_default();
            let filename: String = r.try_get("filename").unwrap_or_default();
            content_map.insert(id, (content, filename));
        }
    }

    let mut sorted: Vec<(Uuid, f32)> = scores.into_iter().collect();
    sorted.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let hits: Vec<CorpusHit> = sorted
        .into_iter()
        .take(k as usize)
        .filter_map(|(id, score)| {
            content_map.remove(&id).map(|(content, filename)| CorpusHit {
                chunk_id: id,
                content,
                document_filename: filename,
                score,
            })
        })
        .collect();
    Ok(hits)
}

// ── Chunk viewer ────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct ChunkViewDTO {
    pub chunk_id: String,
    pub corpus_id: String,
    pub document_id: String,
    pub document_filename: String,
    pub chunk_index: i32,
    pub content: String,
    pub char_start: i32,
    pub char_end: i32,
    /// IDs des chunks voisins (même document) pour navigation. `None` si bord.
    pub prev_chunk_id: Option<String>,
    pub next_chunk_id: Option<String>,
    /// Nombre total de chunks dans le document parent (pour pagination UI).
    pub document_chunk_count: i32,
}

/// `GET /v1/corpus/chunks/:id` — retourne le chunk complet + neighbors.
///
/// Auth check : owner OU même org + visibility ∈ {organization, public} OU public.
pub async fn get_chunk_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(id_str): Path<String>,
) -> Result<Response, ApiError> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(u) => u,
        Err(_) => return Ok((StatusCode::BAD_REQUEST, "invalid id").into_response()),
    };

    // Resolve chunk + corpus + document en 1 query.
    let row = sqlx::query(
        r#"SELECT c.id, c.corpus_id, c.document_id, c.chunk_index, c.content,
                  c.char_start, c.char_end,
                  d.filename AS document_filename,
                  co.owner_user_id, co.organization_id, co.visibility,
                  (SELECT COUNT(*) FROM corpus_chunks WHERE document_id = c.document_id) AS doc_count
           FROM corpus_chunks c
           JOIN corpus_documents d ON d.id = c.document_id
           JOIN corpora co ON co.id = c.corpus_id
           WHERE c.id = $1"#,
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let Some(row) = row else {
        return Ok((StatusCode::NOT_FOUND, "chunk not found").into_response());
    };

    // Auth check.
    let owner_user_id: String = row.try_get("owner_user_id").map_err(ApiError::Database)?;
    let org_id: Option<String> = row.try_get("organization_id").ok();
    let visibility: String = row.try_get("visibility").unwrap_or_else(|_| "private".to_string());
    let is_owner = owner_user_id == claims.user_id;
    let same_org = org_id.is_some() && org_id == Some(claims.organization_id.clone());
    let is_visible = visibility == "public"
        || (visibility == "organization" && same_org)
        || is_owner;
    if !is_visible {
        return Ok((StatusCode::FORBIDDEN, "forbidden").into_response());
    }

    let document_id: Uuid = row.try_get("document_id").map_err(ApiError::Database)?;
    let chunk_index: i32 = row.try_get("chunk_index").unwrap_or(0);

    // Resolve prev/next chunk_ids dans le même document.
    let neighbor_rows = sqlx::query(
        r#"SELECT id, chunk_index FROM corpus_chunks
           WHERE document_id = $1
             AND chunk_index IN ($2, $3)
           ORDER BY chunk_index ASC"#,
    )
    .bind(document_id)
    .bind(chunk_index - 1)
    .bind(chunk_index + 1)
    .fetch_all(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let mut prev_id: Option<String> = None;
    let mut next_id: Option<String> = None;
    for nr in neighbor_rows {
        let nid: Uuid = nr.try_get("id").unwrap_or_else(|_| Uuid::nil());
        let nidx: i32 = nr.try_get("chunk_index").unwrap_or(0);
        if nidx == chunk_index - 1 {
            prev_id = Some(nid.to_string());
        } else if nidx == chunk_index + 1 {
            next_id = Some(nid.to_string());
        }
    }

    let corpus_id: Uuid = row.try_get("corpus_id").map_err(ApiError::Database)?;
    let dto = ChunkViewDTO {
        chunk_id: id.to_string(),
        corpus_id: corpus_id.to_string(),
        document_id: document_id.to_string(),
        document_filename: row.try_get("document_filename").unwrap_or_default(),
        chunk_index,
        content: row.try_get("content").unwrap_or_default(),
        char_start: row.try_get("char_start").unwrap_or(0),
        char_end: row.try_get("char_end").unwrap_or(0),
        prev_chunk_id: prev_id,
        next_chunk_id: next_id,
        document_chunk_count: row.try_get::<i64, _>("doc_count").unwrap_or(0) as i32,
    };
    Ok(Json(dto).into_response())
}

// ── Helpers ─────────────────────────────────────────────────────────

fn row_to_corpus_dto(r: sqlx::postgres::PgRow, viewer_user_id: String) -> CorpusDTO {
    let id: Uuid = r.try_get("id").unwrap_or_else(|_| Uuid::nil());
    let owner_user_id: String = r.try_get("owner_user_id").unwrap_or_default();
    let organization_id: Option<String> = r.try_get("organization_id").ok();
    CorpusDTO {
        id: id.to_string(),
        name: r.try_get("name").unwrap_or_default(),
        description: r.try_get("description").ok(),
        embedding_model: r
            .try_get("embedding_model")
            .unwrap_or_else(|_| "local-engine-384".to_string()),
        embedding_dim: r.try_get("embedding_dim").unwrap_or(EMBEDDING_DIM as i32),
        document_count: r.try_get("document_count").unwrap_or(0),
        chunk_count: r.try_get("chunk_count").unwrap_or(0),
        created_at: r.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now()),
        owned: owner_user_id == viewer_user_id,
        visibility: r
            .try_get("visibility")
            .unwrap_or_else(|_| "private".to_string()),
        organization_id: organization_id.map(|u| u.to_string()),
    }
}

/// Vérifie qu'un user a un accès LECTURE à un corpus :
///   - owner, OU
///   - même org + visibility ∈ {organization, public}, OU
///   - visibility = public
pub async fn check_read_access(
    state: &Arc<AppState>,
    corpus_id: Uuid,
    user_id: String,
    org_id: Uuid,
) -> Result<bool, sqlx::Error> {
    let opt: Option<i64> = sqlx::query_scalar(
        r#"SELECT 1::bigint FROM corpora
           WHERE id = $1
             AND (owner_user_id = $2
                  OR (organization_id = $3 AND visibility IN ('organization', 'public'))
                  OR visibility = 'public')"#,
    )
    .bind(corpus_id)
    .bind(user_id)
    .bind(org_id.clone())
    .fetch_optional(&state.db_pool)
    .await?;
    Ok(opt.is_some())
}
