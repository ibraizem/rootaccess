//! Endpoints admin pour la gestion des **slots LLM publics**.
//!
//! Vue admin : 2 slots (`ra_rapide`, `ra_equilibre`) qu'on configure avec un
//! main GGUF + draft GGUF optionnel + mmproj optionnel + params engine.
//!
//! Vue user : `ra_rapide` / `ra_equilibre` sont 2 noms publics stables. Quand
//! on change le GGUF derrière, les intégrations utilisateurs ne cassent pas.
//!
//! Routes (super-admin only) :
//!   - `GET    /admin/llm/slots`              → liste état des 2 slots
//!   - `POST   /admin/llm/slots/:slot_name`   → configure (ou reconfigure) un slot
//!   - `DELETE /admin/llm/slots/:slot_name`   → vide un slot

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

fn default_n_ctx() -> u32 { 8192 }
fn default_n_seq_max() -> u32 { 8 }

/// Body de `POST /admin/llm/slots/:name` — décrit ce qu'on charge dans un slot.
#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ConfigureSlotRequest {
    /// Chemin du GGUF principal (sur le filesystem du serveur).
    pub main_gguf_path: String,
    /// Chemin du GGUF draft pour speculative decoding. Optionnel — un MoE
    /// déjà rapide n'en a pas besoin.
    #[serde(default)]
    pub draft_gguf_path: Option<String>,
    /// Chemin du mmproj pour la vision. Optionnel — slot text-only sinon.
    #[serde(default)]
    pub mmproj_path: Option<String>,
    /// Taille du contexte (tokens). Borné 256..=1_048_576.
    #[serde(default = "default_n_ctx")]
    pub n_ctx: u32,
    /// Quantization KV cache. `None` = défaut (f16). Valeurs courantes :
    /// `"q8_0"`, `"q5_0"`, `"q4_0"`, `"iq4_nl"`, `"f16"`.
    #[serde(default)]
    pub kv_mode: Option<String>,
    /// Séqs concurrentes max servies par continuous batching. Borné 1..=256.
    #[serde(default = "default_n_seq_max")]
    pub n_seq_max: u32,
    /// Threads CPU. `None` = `available_parallelism()`.
    #[serde(default)]
    pub threads: Option<i32>,
}

/// Status d'un slot retourné par `GET /admin/llm/slots`.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct SlotStatus {
    pub name: String,
    /// `true` si le slot est configuré et chargé.
    pub configured: bool,
    /// Config courante du slot (chemins de fichiers, params) — uniquement
    /// présente si `configured = true`. Visible **uniquement par les admins**
    /// (cf. `require_super_admin`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<crate::llm_slots::SlotConfig>,
    /// Stats live du scheduler (active_seqs, pending_*, drain_barrier_ticks…).
    /// `None` si non configuré.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stats: Option<serde_json::Value>,
    /// `true` si un draft model est attaché (speculative decoding actif).
    pub has_draft: bool,
    /// `true` si un mmproj est attaché (vision active).
    pub has_vision: bool,
}

/// Réponse de `GET /admin/llm/slots`.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct SlotsListResponse {
    pub slots: Vec<SlotStatus>,
}

/// `GET /admin/llm/slots` — état de tous les slots définis dans `SLOT_NAMES`.
#[utoipa::path(
    get,
    path = "/admin/llm/slots",
    responses(
        (status = 200, description = "Liste des slots LLM avec leur état", body = SlotsListResponse),
        (status = 403, description = "Forbidden — super-admin requis"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state))]
pub async fn list_slots(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<SlotsListResponse>> {
    require_super_admin(&claims)?;

    let snap = state.slots_snapshot();
    let mut out: Vec<SlotStatus> = Vec::with_capacity(snap.len());

    for (name, entry) in snap {
        match entry {
            Some((config, scheduler)) => {
                let has_draft = scheduler.has_draft();
                let has_vision = scheduler.has_mmproj().await;
                let stats = scheduler.stats().await.map(|s| {
                    serde_json::json!({
                        "active_seqs": s.active_seqs,
                        "pending_submits": s.pending_submits,
                        "pending_vision": s.pending_vision,
                        "pending_spec": s.pending_spec,
                        "n_seq_max": s.n_seq_max,
                        "total_decode_ticks": s.total_decode_ticks,
                        "total_seqs_served": s.total_seqs_served,
                        "drain_barrier_ticks": s.drain_barrier_ticks,
                        "vision_wait_p99_ms": s.vision_wait_p99_ms,
                    })
                });
                out.push(SlotStatus {
                    name,
                    configured: true,
                    config: Some(config),
                    stats,
                    has_draft,
                    has_vision,
                });
            }
            None => {
                out.push(SlotStatus {
                    name,
                    configured: false,
                    config: None,
                    stats: None,
                    has_draft: false,
                    has_vision: false,
                });
            }
        }
    }

    Ok(Json(SlotsListResponse { slots: out }))
}

/// `POST /admin/llm/slots/:slot_name` — configure ou reconfigure un slot.
#[utoipa::path(
    post,
    path = "/admin/llm/slots/{slot_name}",
    params(
        ("slot_name" = String, Path, description = "Nom du slot (`ra_rapide` ou `ra_equilibre`)"),
    ),
    request_body = ConfigureSlotRequest,
    responses(
        (status = 200, description = "Slot configuré avec succès"),
        (status = 400, description = "Validation KO (slot inconnu, params invalides, fichier manquant)"),
        (status = 403, description = "Forbidden — super-admin requis"),
        (status = 500, description = "Erreur de chargement du GGUF (RAM, format invalide, etc.)"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state, body))]
pub async fn configure_slot(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(slot_name): Path<String>,
    Json(mut body): Json<ConfigureSlotRequest>,
) -> ApiResult<Json<SlotStatus>> {
    require_super_admin(&claims)?;

    // Validation slot name
    if !crate::llm_slots::is_valid_slot_name(&slot_name) {
        return Err(ApiError::Validation(format!(
            "Slot inconnu '{}'. Valides : {}",
            slot_name,
            crate::llm_slots::SLOT_NAMES.join(", ")
        )));
    }

    // ── Auto-fill draft depuis le preset si absent ────────────────────────
    if body.draft_gguf_path.is_none() {
        if let Some(preset) = crate::llm_slots::get_slot_preset(&slot_name) {
            if let Some(draft_name) = preset.recommended_draft {
                let draft_path = format!("/models/{}", draft_name);
                if std::path::Path::new(&draft_path).exists() {
                    body.draft_gguf_path = Some(draft_path);
                }
            }
        }
    }

    // Validation bornes
    if !(256..=1_048_576).contains(&body.n_ctx) {
        return Err(ApiError::Validation(
            "n_ctx doit être dans [256, 1 048 576]".into(),
        ));
    }
    if !(1..=256).contains(&body.n_seq_max) {
        return Err(ApiError::Validation(
            "n_seq_max doit être dans [1, 256]".into(),
        ));
    }

    // Validation fichiers
    if !std::path::Path::new(&body.main_gguf_path).exists() {
        return Err(ApiError::NotFound(format!(
            "main GGUF introuvable : {}",
            body.main_gguf_path
        )));
    }
    if let Some(draft) = &body.draft_gguf_path {
        if !std::path::Path::new(draft).exists() {
            return Err(ApiError::NotFound(format!(
                "draft GGUF introuvable : {}",
                draft
            )));
        }
    }
    if let Some(mmproj) = &body.mmproj_path {
        if !std::path::Path::new(mmproj).exists() {
            return Err(ApiError::NotFound(format!(
                "mmproj introuvable : {}",
                mmproj
            )));
        }
    }

    let config = crate::llm_slots::SlotConfig {
        main_gguf_path: body.main_gguf_path,
        draft_gguf_path: body.draft_gguf_path,
        mmproj_path: body.mmproj_path,
        n_ctx: body.n_ctx,
        kv_mode: body.kv_mode,
        n_seq_max: body.n_seq_max,
        threads: body.threads,
    };

    info!(
        "🔧 configure slot '{}' : main={} draft={} mmproj={} n_ctx={} n_seq_max={}",
        slot_name,
        config.main_gguf_path,
        config.draft_gguf_path.as_deref().unwrap_or("none"),
        config.mmproj_path.as_deref().unwrap_or("none"),
        config.n_ctx,
        config.n_seq_max,
    );

    // Le chargement Engine::load est CPU+disk bound — isole sur blocking thread.
    let state_for_load = state.clone();
    let slot_name_for_load = slot_name.clone();
    let config_for_load = config.clone();
    tokio::task::spawn_blocking(move || {
        state_for_load.configure_slot(&slot_name_for_load, config_for_load)
    })
    .await
    .map_err(|e| ApiError::Inference(format!("join blocking: {}", e)))?
    .map_err(ApiError::Inference)?;

    // Renvoie l'état du slot après config.
    let snap = state.slots_snapshot();
    let entry = snap
        .into_iter()
        .find(|(n, _)| n == &slot_name)
        .and_then(|(_, e)| e);

    let (config_out, scheduler) = match entry {
        Some(pair) => pair,
        None => {
            return Err(ApiError::Inference(
                "slot configuré puis disparu — race condition".into(),
            ))
        }
    };
    let has_draft = scheduler.has_draft();
    let has_vision = scheduler.has_mmproj().await;

    Ok(Json(SlotStatus {
        name: slot_name,
        configured: true,
        config: Some(config_out),
        stats: None, // tout juste configuré, stats vides
        has_draft,
        has_vision,
    }))
}

/// `DELETE /admin/llm/slots/:slot_name` — vide un slot.
#[utoipa::path(
    delete,
    path = "/admin/llm/slots/{slot_name}",
    params(
        ("slot_name" = String, Path, description = "Nom du slot à vider"),
    ),
    responses(
        (status = 204, description = "Slot vidé"),
        (status = 400, description = "Slot inconnu"),
        (status = 403, description = "Forbidden — super-admin requis"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
    tag = "admin",
)]
#[instrument(skip(state))]
pub async fn clear_slot(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(slot_name): Path<String>,
) -> ApiResult<axum::http::StatusCode> {
    require_super_admin(&claims)?;

    state.clear_slot(&slot_name).map_err(ApiError::Validation)?;
    info!("🗑️  slot '{}' vidé", slot_name);
    Ok(axum::http::StatusCode::NO_CONTENT)
}
