//! Handler `/v1/user/preferences` — GET / PATCH des préférences user.
//!
//! Côté DB : table `user_preferences` (cf. migrations/20260518_user_preferences.sql).
//! Côté cache : `AppState.user_prefs_cache` (Moka, TTL 60s).
//!
//! Le PATCH invalide le cache de l'user pour que les prochaines requêtes
//! (notamment `/v1/answer`) lisent immédiatement la nouvelle valeur.

use axum::{extract::State, Json};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::instrument;
use utoipa::ToSchema;

use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::Claims;
use crate::models::AppState;
use crate::user_prefs::{AnswerDepth, UserPreferences};

#[derive(Debug, Serialize, ToSchema)]
pub struct PreferencesResponse {
    pub answer_depth: AnswerDepth,
    pub extra: serde_json::Value,
}

impl From<UserPreferences> for PreferencesResponse {
    fn from(p: UserPreferences) -> Self {
        Self {
            answer_depth: p.answer_depth,
            extra: p.extra,
        }
    }
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PreferencesPatch {
    /// Profondeur de recherche par défaut pour `/v1/answer`.
    #[serde(default)]
    pub answer_depth: Option<AnswerDepth>,

    /// Patch partiel JSON pour `extra` — merge avec l'existant côté serveur.
    #[serde(default)]
    pub extra: Option<serde_json::Value>,
}

/// `GET /v1/user/preferences` — renvoie les préférences user (defaults si rien en DB).
#[utoipa::path(
    get,
    path = "/v1/user/preferences",
    tag = "user",
    responses(
        (status = 200, description = "Préférences user", body = PreferencesResponse),
        (status = 401, description = "Non authentifié"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn get_preferences(
    State(state): State<Arc<AppState>>,
    claims: Claims,
) -> ApiResult<Json<PreferencesResponse>> {
    let prefs = crate::user_prefs::get_or_default(&state, claims.user_id.clone()).await;
    Ok(Json(prefs.into()))
}

/// `PATCH /v1/user/preferences` — merge les champs envoyés sur la ligne user
/// (insert si la ligne n'existait pas). Renvoie l'état final.
#[utoipa::path(
    patch,
    path = "/v1/user/preferences",
    tag = "user",
    request_body = PreferencesPatch,
    responses(
        (status = 200, description = "Préférences mises à jour", body = PreferencesResponse),
        (status = 400, description = "Patch invalide"),
        (status = 401, description = "Non authentifié"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn patch_preferences(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(patch): Json<PreferencesPatch>,
) -> ApiResult<Json<PreferencesResponse>> {
    // Charge l'état actuel (defaults si pas de ligne).
    let current = crate::user_prefs::get_or_default(&state, claims.user_id.clone()).await;

    let new_depth = patch.answer_depth.unwrap_or(current.answer_depth);

    // Merge JSON : on remplace clés présentes dans `patch.extra` sur top de current.extra.
    let new_extra = match patch.extra {
        Some(serde_json::Value::Object(patch_map)) => {
            let mut merged = match current.extra {
                serde_json::Value::Object(m) => m,
                _ => serde_json::Map::new(),
            };
            for (k, v) in patch_map {
                merged.insert(k, v);
            }
            serde_json::Value::Object(merged)
        }
        Some(other) => other, // remplace direct si patch.extra n'est pas un objet
        None => current.extra,
    };

    // UPSERT.
    sqlx::query(
        r#"
        INSERT INTO user_preferences (user_id, answer_depth, extra, updated_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET
            answer_depth = EXCLUDED.answer_depth,
            extra        = EXCLUDED.extra,
            updated_at   = NOW()
        "#,
    )
    .bind(claims.user_id.clone())
    .bind(new_depth.as_str())
    .bind(&new_extra)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    // Invalide le cache pour que les prochaines requêtes /v1/answer lisent
    // la nouvelle valeur dans la même seconde.
    crate::user_prefs::invalidate_cache(&state, claims.user_id.clone()).await;

    Ok(Json(PreferencesResponse {
        answer_depth: new_depth,
        extra: new_extra,
    }))
}
