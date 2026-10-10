//! `GET /v1/models` — Liste des modèles disponibles (compat OpenAI).
//!
//! Source unique de vérité publique. **Ne retourne JAMAIS** les noms internes
//! des fichiers GGUF chargés derrière les slots. Le user ne voit que :
//!
//!   - **`ra_rapide`** + **`ra_equilibre`** (Standard, locaux) — toujours listés.
//!     Si le slot n'est pas configuré, le fallback Cerebras (sur `/v1/answer`)
//!     ou un 503 (sur les autres routes) prend le relais.
//!   - **`rootaccess-fast`** (Pro Cerebras) si la clé admin Cerebras est dispo.
//!   - **Préfixes BYOK** : exemples sous chaque provider dont la clé est
//!     configurée (`openai/gpt-4o`, `anthropic/claude-sonnet-4-6`, etc.).

use axum::{extract::State, Json};
use serde::Serialize;
use std::sync::Arc;
use tracing::instrument;
use utoipa::ToSchema;

use crate::models::AppState;

#[derive(Debug, Serialize, ToSchema)]
pub struct ModelInfo {
    pub id: String,
    pub object: &'static str,
    pub owned_by: &'static str,
    pub created: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ListModelsResponse {
    pub object: &'static str,
    pub data: Vec<ModelInfo>,
    pub default: Option<String>,
}

#[utoipa::path(
    get,
    path = "/v1/models",
    tag = "models",
    responses(
        (status = 200, description = "Modèles disponibles (locaux + distants)", body = ListModelsResponse),
    ),
)]
#[instrument(skip(state))]
pub async fn list_models_handler(
    State(state): State<Arc<AppState>>,
) -> Json<ListModelsResponse> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut data: Vec<ModelInfo> = Vec::new();

    // Slots locaux publics — **toujours listés**, même si non configurés
    // (le fallback Cerebras / 503 décide au moment de la requête).
    let configured: std::collections::HashSet<String> = state
        .available_models_snapshot()
        .into_iter()
        .collect();
    for slot in crate::llm_slots::SLOT_NAMES {
        let is_active = configured.contains(*slot);
        data.push(ModelInfo {
            id: slot.to_string(),
            object: "model",
            owned_by: "rootaccess",
            created: now,
            description: Some(if is_active {
                "Standard tier — local high-performance LLM".to_string()
            } else {
                "Standard tier — fallback to Cerebras when not active".to_string()
            }),
        });
    }

    // Pro tier Cerebras (revente via clé admin) — exposé seulement si clé admin.
    let cerebras_admin_available = std::env::var("CEREBRAS_API_KEY")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .is_some();
    if cerebras_admin_available {
        data.push(ModelInfo {
            id: "rootaccess-fast".to_string(),
            object: "model",
            owned_by: "rootaccess",
            created: now,
            description: Some("Pro tier — high-speed remote inference".to_string()),
        });
    }
    // Pas de listing automatique des modèles BYOK (openai/*, anthropic/*,
    // groq/*, gemini/*). Le user en BYOK connaît son modèle et le passe
    // directement dans `model: "openai/gpt-4o"` etc. — sa clé est lookup
    // au moment de la requête via /v1/byok/keys. Ne pas exposer une liste
    // statique côté serveur évite la surface de divergence avec les vraies
    // capabilities BYOK du user.

    Json(ListModelsResponse {
        object: "list",
        data,
        default: state.default_model_name_snapshot(),
    })
}
