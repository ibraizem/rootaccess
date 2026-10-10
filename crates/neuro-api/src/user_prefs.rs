//! User preferences — défauts comportementaux par user, lus par les handlers
//! API et cachés en mémoire (Moka) pour éviter un SELECT par requête.
//!
//! Table : `user_preferences` (cf. `migrations/20260518_user_preferences.sql`).
//! Cache : `AppState::user_prefs_cache` (TTL 60s) — un changement dans Settings
//! se propage rapidement sans cogner la DB à chaque appel API.

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use utoipa::ToSchema;

/// Profondeur de recherche pour `/v1/answer` (cf. CLAUDE.md §"3 niveaux").
///
/// - `Fast` : 1 query × 3 sources × 1 LLM (~1.5–2s).
/// - `Balanced` : 1 query × 5 sources × 1 LLM (~2–3s). **Défaut**.
/// - `Deep` : decompose 5–8 sub-queries × 5–10 sources/sub × 2 rounds gap-check (~15–25s).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum AnswerDepth {
    Fast,
    Balanced,
    Deep,
}

impl Default for AnswerDepth {
    fn default() -> Self {
        AnswerDepth::Balanced
    }
}

impl AnswerDepth {
    pub fn as_str(self) -> &'static str {
        match self {
            AnswerDepth::Fast => "fast",
            AnswerDepth::Balanced => "balanced",
            AnswerDepth::Deep => "deep",
        }
    }

    pub fn from_str_or_balanced(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "fast" => AnswerDepth::Fast,
            "deep" => AnswerDepth::Deep,
            _ => AnswerDepth::Balanced,
        }
    }
}

/// Préférences complètes d'un user. Hydraté depuis la table `user_preferences`
/// au premier accès, puis caché 60s.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UserPreferences {
    /// Profondeur de recherche par défaut pour `/v1/answer`.
    #[serde(default)]
    pub answer_depth: AnswerDepth,

    /// Préférences additionnelles (futurs endpoints). Stocké en JSONB côté DB.
    #[serde(default)]
    pub extra: serde_json::Value,
}

impl Default for UserPreferences {
    fn default() -> Self {
        Self {
            answer_depth: AnswerDepth::default(),
            extra: serde_json::json!({}),
        }
    }
}

/// Récupère les préférences d'un user — cache hit-or-fetch.
///
/// Si l'user n'a aucune ligne en DB → renvoie les defaults (`balanced`, `{}`).
/// Si erreur DB → fallback defaults + warn log (fail-soft, on ne casse pas
/// /v1/answer pour un problème de prefs).
pub async fn get_or_default(
    state: &Arc<crate::models::AppState>,
    user_id: String,
) -> UserPreferences {
    if let Some(cached) = state.user_prefs_cache.get(&user_id).await {
        return cached;
    }

    let row: Option<(String, serde_json::Value)> = sqlx::query_as(
        "SELECT answer_depth, extra FROM user_preferences WHERE user_id = $1",
    )
    .bind(&user_id)
    .fetch_optional(&state.db_pool)
    .await
    .unwrap_or_else(|e| {
        tracing::warn!("user_preferences SELECT failed for {}: {}", user_id, e);
        None
    });

    let prefs = match row {
        Some((depth, extra)) => UserPreferences {
            answer_depth: AnswerDepth::from_str_or_balanced(&depth),
            extra,
        },
        None => UserPreferences::default(),
    };

    state.user_prefs_cache.insert(user_id, prefs.clone()).await;
    prefs
}

/// Invalide le cache pour un user — à appeler après un PATCH des préférences.
pub async fn invalidate_cache(state: &Arc<crate::models::AppState>, user_id: String) {
    state.user_prefs_cache.invalidate(&user_id).await;
}
