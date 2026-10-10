//! `POST /v1/embed` — Embeddings API publique.
//!
//! Compatible avec le format OpenAI `/v1/embeddings` (input: string ou array,
//! retourne `data: [{embedding, index, object: "embedding"}]`).
//!
//! **L'utilisateur ne choisit pas le modèle.** L'admin configure le slot
//! embedding par défaut via la superadmin console (tab Embeddings). Le DTO
//! n'expose pas de champ `model` — toute valeur fournie est ignorée (compat
//! OpenAI : on accepte le champ mais on ne l'honore pas).
//!
//! Le slot effectivement utilisé est retourné dans la réponse via `model`
//! et `embedding_dim` (le caller peut vérifier).

use axum::{extract::State, Json};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, instrument};
use utoipa::ToSchema;
use validator::Validate;

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct EmbedRequest {
    /// Texte ou liste de textes à embed (max 100 inputs par requête).
    pub input: EmbedInput,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum EmbedInput {
    Single(String),
    Batch(Vec<String>),
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EmbedResponse {
    pub object: &'static str,
    pub data: Vec<EmbedDatum>,
    /// Nom du slot embedding utilisé (`allax_embed_multi` ou `ra_embed` par défaut).
    pub model: String,
    /// Dimension du vecteur embedding (1024 pour BGE-m3, 384 pour BGE-small).
    pub embedding_dim: usize,
    pub usage: EmbedUsage,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EmbedDatum {
    pub object: &'static str,
    pub index: usize,
    pub embedding: Vec<f32>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EmbedUsage {
    pub prompt_tokens: usize,
    pub total_tokens: usize,
}

#[utoipa::path(
    post,
    path = "/v1/embed",
    tag = "embed",
    request_body = EmbedRequest,
    responses(
        (status = 200, description = "Embeddings multilingues", body = EmbedResponse),
        (status = 400, description = "Input invalide"),
        (status = 503, description = "Aucun slot embedding configuré"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn embed_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<EmbedRequest>,
) -> Result<Json<EmbedResponse>, ApiError> {
    let texts: Vec<String> = match req.input {
        EmbedInput::Single(s) => vec![s],
        EmbedInput::Batch(v) => v,
    };

    if texts.is_empty() {
        return Err(ApiError::Validation("input vide".into()));
    }
    if texts.len() > 100 {
        return Err(ApiError::Validation("max 100 inputs par requête".into()));
    }

    let start = std::time::Instant::now();
    let refs: Vec<&str> = texts.iter().map(|s| s.as_str()).collect();

    // Récupère le slot default pour exposer le nom + la dim côté response.
    let slot_name = state.default_embedding_slot_snapshot().ok_or_else(|| {
        ApiError::Inference(format!(
            "Aucun slot embedding configuré. {}",
            crate::embedding_slots::public_models_help()
        ))
    })?;
    let embedding_dim = state
        .acquire_embedding_slot(&slot_name)
        .map(|s| s.embedding_dim())
        .ok_or_else(|| {
            ApiError::Inference(format!(
                "Slot '{}' indisponible. {}",
                slot_name,
                crate::embedding_slots::public_models_help()
            ))
        })?;

    let embeddings = crate::embeddings::embed_texts(&state, &refs)
        .await
        .map_err(|e| ApiError::Inference(format!("embed: {e}")))?;

    let data: Vec<EmbedDatum> = embeddings
        .into_iter()
        .enumerate()
        .map(|(index, embedding)| EmbedDatum {
            object: "embedding",
            index,
            embedding,
        })
        .collect();

    let total_chars: usize = texts.iter().map(|s| s.chars().count()).sum();
    let prompt_tokens = total_chars / 4; // estimation grossière
    let latency = start.elapsed().as_millis() as u64;

    info!(
        "🧬 embed: {} inputs, {} chars, {}ms (slot={}, dim={})",
        texts.len(),
        total_chars,
        latency,
        slot_name,
        embedding_dim
    );

    let joined = texts.join(" ");
    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/embed".to_string(),
        count_input_tokens(&joined),
        count_output_tokens(&format!("{} embeddings", data.len())),
        latency as i32,
        (prompt_tokens as f64 / 1000.0) * crate::pricing::EMBED_PER_1K_TOKENS_EUR,
        200,
    );

    Ok(Json(EmbedResponse {
        object: "list",
        data,
        model: slot_name,
        embedding_dim,
        usage: EmbedUsage {
            prompt_tokens,
            total_tokens: prompt_tokens,
        },
    }))
}
