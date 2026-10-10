//! Handlers REST pour la gestion des clés BYOK utilisateur.
//!
//! Endpoints (auth JWT requis, pas de billing — les clés sont gratuites à gérer) :
//!   - `POST   /v1/byok/keys`         enregistre une nouvelle clé pour un provider
//!   - `GET    /v1/byok/keys`         liste les clés actives du user
//!   - `DELETE /v1/byok/keys/:id`     révoque une clé (soft delete)
//!
//! Si `BYOK_ENCRYPTION_KEY` est absent au boot, ces routes renvoient 503.

use crate::byok::{ByokError, ByokStorage};
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use secrecy::SecretString;
use serde::Deserialize;
use sqlx::types::Uuid;
use std::sync::Arc;
use tracing::{info, warn};

/// Body du POST /v1/byok/keys.
#[derive(Debug, Deserialize)]
pub struct RegisterKeyRequest {
    /// Provider cible : "openai" | "anthropic" | "cerebras".
    pub provider: String,
    /// Clé API à stocker. Validation minimale (longueur >= 8) côté serveur ;
    /// la validation réelle se fait au premier appel.
    pub api_key: String,
    /// Nom user-friendly optionnel.
    #[serde(default)]
    pub label: Option<String>,
}

fn to_api_error(err: ByokError) -> ApiError {
    match err {
        ByokError::Disabled => ApiError::Inference(
            "BYOK désactivé — BYOK_ENCRYPTION_KEY absent au boot.".to_string(),
        ),
        ByokError::DuplicateActiveKey => ApiError::BadRequest(
            "Une clé active existe déjà pour ce provider. Révoque-la d'abord.".to_string(),
        ),
        ByokError::NotFound => ApiError::NotFound("Clé BYOK introuvable ou déjà révoquée.".to_string()),
        ByokError::InvalidProvider(p) => ApiError::Validation(format!(
            "provider invalide : '{}' (attendu : openai, anthropic, cerebras)",
            p
        )),
        ByokError::Crypto(e) => ApiError::Inference(format!("chiffrement BYOK : {}", e)),
        ByokError::Database(e) => ApiError::Inference(format!("DB BYOK : {}", e)),
    }
}

pub async fn register_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(body): Json<RegisterKeyRequest>,
) -> Result<(StatusCode, Json<serde_json::Value>), ApiError> {
    let master = state
        .byok_encryption_key
        .as_ref()
        .ok_or_else(|| ApiError::Inference("BYOK désactivé — BYOK_ENCRYPTION_KEY absent au boot.".to_string()))?;

    let api_key_trim = body.api_key.trim();
    if api_key_trim.len() < 8 {
        return Err(ApiError::Validation(
            "api_key trop courte (min 8 chars)".to_string(),
        ));
    }
    if let Some(ref label) = body.label {
        if label.len() > 100 {
            return Err(ApiError::Validation("label > 100 chars".to_string()));
        }
    }

    let storage = ByokStorage::new(&state.db_pool, Some(master));
    let secret = SecretString::new(api_key_trim.to_string());
    let meta = storage
        .register(claims.user_id.clone(), &body.provider, &secret, body.label.as_deref())
        .await
        .map_err(to_api_error)?;

    info!(
        "BYOK key registered: user={} provider={} key_id={}",
        claims.user_id.clone(), meta.provider, meta.id
    );

    Ok((
        StatusCode::CREATED,
        Json(serde_json::json!({
            "id": meta.id,
            "provider": meta.provider,
            "label": meta.label,
            "created_at": meta.created_at,
        })),
    ))
}

pub async fn list_keys(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> Result<Json<serde_json::Value>, ApiError> {
    if state.byok_encryption_key.is_none() {
        return Err(ApiError::Inference(
            "BYOK désactivé — BYOK_ENCRYPTION_KEY absent au boot.".to_string(),
        ));
    }
    let storage = ByokStorage::new(&state.db_pool, state.byok_encryption_key.as_deref());
    let keys = storage.list(claims.user_id.clone()).await.map_err(to_api_error)?;
    Ok(Json(serde_json::json!({
        "count": keys.len(),
        "keys": keys,
    })))
}

pub async fn revoke_key(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Path(key_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if state.byok_encryption_key.is_none() {
        return Err(ApiError::Inference(
            "BYOK désactivé — BYOK_ENCRYPTION_KEY absent au boot.".to_string(),
        ));
    }
    let storage = ByokStorage::new(&state.db_pool, state.byok_encryption_key.as_deref());
    match storage.revoke(claims.user_id.clone(), key_id, Some("user_requested")).await {
        Ok(()) => {
            info!("BYOK key revoked: user={} key_id={}", claims.user_id.clone(), key_id);
            Ok(StatusCode::NO_CONTENT)
        }
        Err(e) => {
            warn!("BYOK revoke failed: {:?}", e);
            Err(to_api_error(e))
        }
    }
}
