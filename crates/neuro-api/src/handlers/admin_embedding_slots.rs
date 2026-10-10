//! Endpoints admin pour la gestion des **slots embedding publics**.
//!
//! Vue admin : 3 slots (`allax_embed_fast`, `allax_embed_multi`, `ra_embed`)
//! qu'on configure soit avec un repo HuggingFace (mode candle), soit avec
//! un fichier GGUF local (mode gguf pour `ra_embed`). Symétrique des slots LLM.
//!
//! Vue user : `/v1/embed` n'expose pas de champ `model` — l'admin choisit le
//! default via la console. Les callers internes (search rerank, leads rank,
//! route classify, RAG sources) utilisent transparentement le default.
//!
//! Routes (super-admin only) :
//!   - `GET    /admin/embedding/slots`             → liste état des slots
//!   - `POST   /admin/embedding/slots/:slot_name`  → configure (ou reconfigure)
//!   - `DELETE /admin/embedding/slots/:slot_name`  → vide un slot
//!   - `POST   /admin/embedding/default`           → set default

use axum::{
    extract::{Path, State},
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, instrument};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::Claims;
use crate::models::AppState;

/// Helper d'autorisation : seuls les super-admins peuvent toucher aux slots.
fn require_super_admin(claims: &Claims) -> ApiResult<()> {
    if claims.role == "super_admin" {
        Ok(())
    } else {
        Err(ApiError::Forbidden)
    }
}

/// Body de `POST /admin/embedding/slots/:name` — décrit ce qu'on charge.
#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ConfigureEmbeddingSlotRequest {
    /// "candle" (défaut) pour un repo HF, "gguf" pour un fichier GGUF local.
    #[serde(default)]
    pub mode: String,
    /// Identifiant HuggingFace du modèle (ex `BAAI/bge-m3`). Requis en mode candle.
    #[serde(default)]
    pub hf_repo: Option<String>,
    /// Révision/commit HF pinning (recommandé en prod). `None` = main branch.
    #[serde(default)]
    pub hf_revision: Option<String>,
    /// Longueur max séquence (tokens). Borné 64..=8192. `None` = default.
    #[serde(default)]
    pub max_seq_len: Option<u32>,
    /// Chemin vers le fichier GGUF. Requis en mode gguf.
    #[serde(default)]
    pub main_gguf_path: Option<String>,
    /// Taille du contexte en tokens (mode gguf). Default 4096.
    #[serde(default)]
    pub n_ctx: Option<u32>,
    /// Quantisation KV cache (mode gguf). Default f16.
    #[serde(default)]
    pub kv_mode: Option<String>,
    /// Nombre max de séquences concurrentes (mode gguf). Default 4.
    #[serde(default)]
    pub n_seq_max: Option<u32>,
    /// Si `true`, promote ce slot comme default global.
    #[serde(default)]
    pub set_as_default: bool,
}

/// Body de `POST /admin/embedding/default` — promote un slot comme default.
#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct SetDefaultEmbeddingRequest {
    pub slot_name: String,
}

/// Status d'un slot embedding retourné par `GET /admin/embedding/slots`.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct EmbeddingSlotStatus {
    pub name: String,
    /// `true` si le slot est configuré et chargé.
    pub configured: bool,
    /// Config courante — visible **uniquement par les admins** (cf. `require_super_admin`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<crate::embedding_slots::EmbeddingSlotConfig>,
    /// Dimension des vecteurs produits (1024 pour BGE-m3, 384 pour BGE-small).
    /// `None` si non configuré.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub embedding_dim: Option<usize>,
    /// `true` si ce slot est le default global utilisé par les callers internes.
    pub is_default: bool,
}

/// Réponse de `GET /admin/embedding/slots`.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct EmbeddingSlotsListResponse {
    pub slots: Vec<EmbeddingSlotStatus>,
    /// Nom du slot default actuel. `None` si aucun slot n'est configuré.
    pub default_slot: Option<String>,
}

/// `GET /admin/embedding/slots` — état de tous les slots définis dans
/// `embedding_slots::SLOT_NAMES`.
#[utoipa::path(
    get,
    path = "/admin/embedding/slots",
    responses(
        (status = 200, description = "Liste des slots embedding", body = EmbeddingSlotsListResponse),
        (status = 403, description = "Forbidden — super-admin requis"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state))]
pub async fn list_embedding_slots(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<EmbeddingSlotsListResponse>> {
    require_super_admin(&claims)?;

    let default_slot = state.default_embedding_slot_snapshot();
    let snap = state.embedding_slots_snapshot();
    let slots: Vec<EmbeddingSlotStatus> = snap
        .into_iter()
        .map(|(name, config, dim)| {
            let is_default = default_slot.as_deref() == Some(name.as_str());
            EmbeddingSlotStatus {
                is_default,
                configured: config.is_some(),
                config,
                embedding_dim: dim,
                name,
            }
        })
        .collect();

    Ok(Json(EmbeddingSlotsListResponse {
        slots,
        default_slot,
    }))
}

/// `POST /admin/embedding/slots/:slot_name` — configure ou reconfigure un slot.
///
/// Bloquant : le download HF + chargement candle peut prendre plusieurs
/// secondes au premier appel pour un repo non-mis en cache. Les requêtes en
/// cours sur l'ancien Arc continuent jusqu'à completion (drop différé).
#[utoipa::path(
    post,
    path = "/admin/embedding/slots/{slot_name}",
    params(
        ("slot_name" = String, Path, description = "Nom du slot (`allax_embed_fast`, `allax_embed_multi` ou `ra_embed`)"),
    ),
    request_body = ConfigureEmbeddingSlotRequest,
    responses(
        (status = 200, description = "Slot configuré", body = EmbeddingSlotStatus),
        (status = 400, description = "Validation KO (slot inconnu, params invalides)"),
        (status = 403, description = "Forbidden — super-admin requis"),
        (status = 500, description = "Erreur de chargement (download HF KO, format invalide, OOM)"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state, body))]
pub async fn configure_embedding_slot(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(slot_name): Path<String>,
    Json(body): Json<ConfigureEmbeddingSlotRequest>,
) -> ApiResult<Json<EmbeddingSlotStatus>> {
    require_super_admin(&claims)?;

    if !crate::embedding_slots::is_valid_slot_name(&slot_name) {
        return Err(ApiError::Validation(format!(
            "Slot inconnu '{}'. Valides : {}",
            slot_name,
            crate::embedding_slots::SLOT_NAMES.join(", ")
        )));
    }

    if body.mode == "gguf" {
        if body.main_gguf_path.as_deref().map_or(true, |s| s.trim().is_empty()) {
            return Err(ApiError::Validation("main_gguf_path requis en mode gguf".into()));
        }
    } else {
        if body.hf_repo.as_deref().map_or(true, |s| s.trim().is_empty()) {
            return Err(ApiError::Validation("hf_repo requis en mode candle".into()));
        }
        if let Some(seq) = body.max_seq_len {
            if !(64..=8192).contains(&seq) {
                return Err(ApiError::Validation(
                    "max_seq_len doit être dans [64, 8192]".into(),
                ));
            }
        }
    }

    let config = crate::embedding_slots::EmbeddingSlotConfig {
        mode: body.mode.clone(),
        hf_repo: body.hf_repo.clone().filter(|s| !s.trim().is_empty()),
        hf_revision: body.hf_revision.clone().filter(|s| !s.trim().is_empty()),
        max_seq_len: body.max_seq_len,
        main_gguf_path: body.main_gguf_path.clone().filter(|s| !s.trim().is_empty()),
        n_ctx: body.n_ctx,
        kv_mode: body.kv_mode.clone().filter(|s| !s.trim().is_empty()),
        n_seq_max: body.n_seq_max,
    };

    let mode_label = if body.mode == "gguf" { "gguf" } else { "candle" };
    info!(
        "🔧 configure embedding slot '{}' : mode={} set_default={}",
        slot_name,
        mode_label,
        body.set_as_default,
    );

    state
        .configure_embedding_slot(&slot_name, config, body.set_as_default)
        .await
        .map_err(ApiError::Inference)?;

    // Snapshot final pour la réponse.
    let default_slot = state.default_embedding_slot_snapshot();
    let snap = state.embedding_slots_snapshot();
    let (_, config_out, dim) = snap
        .into_iter()
        .find(|(n, _, _)| n == &slot_name)
        .ok_or_else(|| ApiError::Inference("slot configuré puis disparu — race condition".into()))?;

    Ok(Json(EmbeddingSlotStatus {
        is_default: default_slot.as_deref() == Some(slot_name.as_str()),
        configured: config_out.is_some(),
        config: config_out,
        embedding_dim: dim,
        name: slot_name,
    }))
}

/// `DELETE /admin/embedding/slots/:slot_name` — vide un slot.
#[utoipa::path(
    delete,
    path = "/admin/embedding/slots/{slot_name}",
    params(
        ("slot_name" = String, Path, description = "Nom du slot à vider"),
    ),
    responses(
        (status = 204, description = "Slot vidé"),
        (status = 400, description = "Slot inconnu ou pas chargé"),
        (status = 403, description = "Forbidden — super-admin requis"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state))]
pub async fn clear_embedding_slot(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(slot_name): Path<String>,
) -> ApiResult<axum::http::StatusCode> {
    require_super_admin(&claims)?;
    state
        .unload_embedding_slot(&slot_name)
        .map_err(ApiError::Validation)?;
    info!("🗑️  embedding slot '{}' vidé", slot_name);
    Ok(axum::http::StatusCode::NO_CONTENT)
}

/// `POST /admin/embedding/default` — promote un slot existant comme default.
#[utoipa::path(
    post,
    path = "/admin/embedding/default",
    request_body = SetDefaultEmbeddingRequest,
    responses(
        (status = 204, description = "Default mis à jour"),
        (status = 400, description = "Slot inconnu ou pas chargé"),
        (status = 403, description = "Forbidden — super-admin requis"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state, body))]
pub async fn set_default_embedding_slot(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(body): Json<SetDefaultEmbeddingRequest>,
) -> ApiResult<axum::http::StatusCode> {
    require_super_admin(&claims)?;
    state
        .set_default_embedding_slot(&body.slot_name)
        .map_err(ApiError::Validation)?;
    info!("⭐ default embedding slot → '{}'", body.slot_name);
    Ok(axum::http::StatusCode::NO_CONTENT)
}
