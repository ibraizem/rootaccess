//! Slots LLM — architecture Liquid AI multi-slot.
//!
//! Chaque endpoint qui utilise un LLM a son propre slot avec le modèle
//! Liquid AI spécialisé correspondant. Les noms publics (`ra_*`) ne
//! révèlent jamais le nom technique, la taille ou le provider du modèle.
//!
//! ## Slots publics (user-selectable)
//!
//! | Slot | Usage | Profondeur |
//! |------|-------|------------|
//! | `ra_rapide` | Answer Fast | Fast (~1.5-2s) |
//! | `ra_equilibre` | Answer Balanced | Balanced (~2-3s) |
//! | `ra_profonde` | Answer Deep | Deep (~15-25s) |
//! | `ra_max` | Answer Max Quality | — |
//! | `ra_rephrase` | `/v1/rephrase` | — |
//! | `ra_translate` | `/v1/translate` | — |
//! | `ra_transcript` | `/v1/transcript` | — |
//! | `ra_extract` | `/v2/extract` | — |
//! | `ra_chat` | `/v1/chat` | — |
//! | `ra_classify` | `/v1/route` (GRATUIT) | — |
//!
//! ## Slots internes (pas exposés au user)
//!
//! | Slot | Usage |
//! |------|-------|
//! | `ra_expand` | Query expansion (search) |
//! | `ra_colbert` | Reranking search + answer |
//! | `ra_scoring` | Lead scoring async |
//! | `ra_documents` | Document OCR |
//!
//! ## Fallback chain
//!
//! Quand un slot demandé n'est pas configuré :
//!   1. Slot demandé → l'utilise
//!   2. Sinon → fallback vers le slot suivant dans l'ordre canonique
//!   3. Sinon → Cerebras (clé admin) — décision côté handler
//!
//! Le user ne voit **jamais** le vrai nom du GGUF. Il tape `model: "ra_rapide"`
//! et notre infra route sur le modèle configuré derrière.

use crate::engine::CbScheduler;
use std::sync::Arc;

/// Noms de TOUS les slots LLM (publics + internes).
///
/// **Source de vérité** : pour ajouter un slot, append ici + redémarrer.
/// Un slot non listé sera rejeté par les endpoints admin de configuration.
pub const SLOT_NAMES: &[&str] = &[
    // Publics (user-selectable)
    "ra_rapide",
    "ra_equilibre",
    "ra_profonde",
    "ra_max",
    "ra_rephrase",
    "ra_translate",
    "ra_transcript",
    "ra_extract",
    "ra_chat",
    "ra_classify",
    // Internes (jamais exposés)
    "ra_expand",
    "ra_colbert",
    "ra_scoring",
    "ra_documents",
];

/// Slots publics uniquement (ceux que le user peut sélectionner via `model`).
pub const PUBLIC_SLOT_NAMES: &[&str] = &[
    "ra_rapide",
    "ra_equilibre",
    "ra_profonde",
    "ra_max",
    "ra_rephrase",
    "ra_translate",
    "ra_transcript",
    "ra_extract",
    "ra_chat",
    "ra_classify",
];

/// `true` si `name` est un nom de slot valide (public ou interne).
pub fn is_valid_slot_name(name: &str) -> bool {
    SLOT_NAMES.contains(&name)
}

/// Itère sur tous les noms de slots dans l'ordre canonique. Utilisé par le
/// fallback chain pour proposer un slot alternatif quand celui demandé est vide.
pub fn other_slot_names(current: &str) -> impl Iterator<Item = &'static str> + '_ {
    SLOT_NAMES.iter().copied().filter(move |n| *n != current)
}

/// Modèles publics REMOTE non-locaux (Pro tier — Cerebras revendu via clé admin).
pub const REMOTE_PUBLIC_MODELS: &[&str] = &["rootaccess-fast"];

/// Préfixes BYOK acceptés (le user fournit sa propre clé via `/v1/byok/keys`).
pub const BYOK_PREFIXES: &[&str] = &[
    "openai/",
    "anthropic/",
    "gemini/",
    "groq/",
    "cerebras/",
];

/// Tous les noms de modèles valides côté API publique :
///   - slots publics (`ra_rapide`, `ra_equilibre`, etc.)
///   - remote pro (`rootaccess-fast`)
///   - préfixes BYOK (`openai/...`, etc.)
///
/// **Rejette tous les autres** (notamment les vrais noms de fichiers GGUF
/// internes — l'utilisateur ne doit jamais pouvoir taper `LFM2-1.2B-RAG`
/// directement).
pub fn is_public_model_name(name: &str) -> bool {
    let n = name.trim();
    if n.is_empty() {
        return true; // empty = défaut implicite (ra_rapide)
    }
    if PUBLIC_SLOT_NAMES.contains(&n) {
        return true;
    }
    if REMOTE_PUBLIC_MODELS.contains(&n) {
        return true;
    }
    BYOK_PREFIXES.iter().any(|p| n.starts_with(p))
}

/// Message d'erreur user-friendly listant les modèles publics acceptés.
/// Utilisé pour la réponse 400 quand un user tape un nom invalide.
pub fn public_models_help() -> String {
    format!(
        "Modèles valides : {} (Standard local) · {} (Pro Cerebras) · BYOK avec préfixe {} (votre clé via /v1/byok/keys).",
        PUBLIC_SLOT_NAMES.join(", "),
        REMOTE_PUBLIC_MODELS.join(", "),
        BYOK_PREFIXES.join(", ")
    )
}

/// `true` si la clé Cerebras admin est configurée côté serveur.
///
/// Lue à chaque appel (cheap, juste un `std::env::var`). Si demain on veut
/// une rotation à chaud, on remplacera par un cache 60s dans `AppState`.
pub fn cerebras_admin_key_available() -> bool {
    std::env::var("CEREBRAS_API_KEY")
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false)
}

/// Helper de validation à appeler au tout début de chaque handler qui
/// accepte un `model` user-fourni. Renvoie `Err(ApiError::Validation)`
/// avec un message clair et la liste valide si le nom n'est pas dans la
/// whitelist publique. `None` et chaîne vide sont acceptés (= défaut
/// implicite, `ra_rapide`).
pub fn validate_public_model_name(model: Option<&str>) -> Result<(), crate::error::ApiError> {
    let name = model.map(|s| s.trim()).unwrap_or("");
    if is_public_model_name(name) {
        Ok(())
    } else {
        Err(crate::error::ApiError::Validation(format!(
            "Modèle '{}' invalide. {}",
            name,
            public_models_help()
        )))
    }
}

/// Backend résolu pour les handlers texte (Answer, chat, scoring async…).
///
///   - `Local{scheduler, picked_name}` : un slot local est chargé et prêt.
///     `picked_name` peut différer du nom demandé (fallback vers un autre slot).
///   - `Cerebras` : aucun slot local, mais la clé Cerebras admin est dispo
///     → on bascule transparent sur `gpt-oss-120b` via `stream_chat_completion`.
pub enum LlmBackend {
    Local {
        scheduler: Arc<CbScheduler>,
        picked_name: String,
    },
    Cerebras,
}

/// Erreur de résolution du backend LLM. Le caller traduit en réponse HTTP
/// adaptée à son schéma de body (chaque handler a son propre `ErrorBody`).
pub enum BackendResolutionError {
    /// Aucun slot local + pas de clé Cerebras admin → 503.
    Unavailable,
    /// Le user a demandé un nom de modèle qui n'est pas un slot connu → 400.
    UnknownModel(String),
}

/// Résout le backend pour les handlers publics texte avec fallback Cerebras
/// transparent.
///
/// Quand aucun slot local n'est chargé MAIS que la clé Cerebras admin est
/// configurée, on sert via `rootaccess-fast` (gpt-oss-120b) plutôt que de
/// renvoyer 503. La prod reste up pendant les reconfigs admin.
pub fn resolve_local_or_cerebras(
    state: &Arc<crate::models::AppState>,
    model: Option<&str>,
) -> Result<LlmBackend, BackendResolutionError> {
    match state.acquire_engine_for(model) {
        Ok(Some((picked_name, scheduler))) => Ok(LlmBackend::Local { scheduler, picked_name }),
        Ok(None) => {
            if cerebras_admin_key_available() {
                Ok(LlmBackend::Cerebras)
            } else {
                Err(BackendResolutionError::Unavailable)
            }
        }
        Err(unknown) => Err(BackendResolutionError::UnknownModel(unknown)),
    }
}

/// Configuration d'un slot — décrit ce qui est chargé (paths + params engine).
/// Sérialisable pour `GET /admin/llm/slots` (la réponse expose juste les
/// chemins de fichiers à l'admin, jamais au user public).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, utoipa::ToSchema)]
pub struct SlotConfig {
    /// Chemin du fichier GGUF du modèle principal. Requis.
    pub main_gguf_path: String,
    /// Chemin du fichier GGUF du draft model (speculative decoding).
    /// `None` = pas de speculative, le main décode directement.
    #[serde(default)]
    pub draft_gguf_path: Option<String>,
    /// Chemin du fichier mmproj pour la vision. `None` = slot text-only.
    #[serde(default)]
    pub mmproj_path: Option<String>,
    /// Taille du contexte (tokens). Borné côté config admin (256..=1_048_576).
    pub n_ctx: u32,
    /// Quantization du KV cache. `None` = default llama.cpp (f16).
    /// Valeurs courantes : `"q8_0"`, `"q5_0"`, `"q4_0"`, `"iq4_nl"`, `"f16"`.
    #[serde(default)]
    pub kv_mode: Option<String>,
    /// Nombre max de séquences concurrentes servies par continuous batching.
    /// Plus c'est haut, plus on sert de users en parallèle mais plus chaque
    /// seq partage le batch capacity → throughput/latence trade-off.
    pub n_seq_max: u32,
    /// Threads CPU pour le forward pass. `None` = `available_parallelism()`.
    #[serde(default)]
    pub threads: Option<i32>,
}

/// Preset non-modifiable pour un slot — params engine + draft recommandé.
#[derive(Debug, Clone, Copy)]
#[allow(dead_code)] // fields lus par admin_slots.rs via get_slot_preset()
pub struct SlotPreset {
    pub n_ctx: u32,
    pub kv_mode: Option<&'static str>,
    pub n_seq_max: u32,
    pub threads: Option<i32>,
    pub recommended_draft: Option<&'static str>,
}

/// Retourne le preset pour un slot connu. `None` = slot custom → pas de preset.
pub fn get_slot_preset(slot_name: &str) -> Option<SlotPreset> {
    match slot_name {
        "ra_rapide" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 4, threads: None, recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_equilibre" => Some(SlotPreset { n_ctx: 16384, kv_mode: Some("q8_0"), n_seq_max: 4, threads: Some(8), recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_profonde" => Some(SlotPreset { n_ctx: 32768, kv_mode: Some("q8_0"), n_seq_max: 2, threads: Some(8), recommended_draft: Some("LFM2.5-1.2B-Instruct-Q4_K_M.gguf") }),
        "ra_max" => Some(SlotPreset { n_ctx: 32768, kv_mode: Some("f16"), n_seq_max: 1, threads: Some(8), recommended_draft: Some("LFM2.5-1.2B-Instruct-Q4_K_M.gguf") }),
        "ra_rephrase" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 8, threads: None, recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_translate" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 8, threads: None, recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_transcript" => Some(SlotPreset { n_ctx: 16384, kv_mode: Some("q8_0"), n_seq_max: 4, threads: Some(8), recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_extract" => Some(SlotPreset { n_ctx: 16384, kv_mode: Some("q8_0"), n_seq_max: 4, threads: Some(8), recommended_draft: None }),
        "ra_chat" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 16, threads: None, recommended_draft: Some("LFM2.5-350M-Q8_0.gguf") }),
        "ra_classify" => Some(SlotPreset { n_ctx: 4096, kv_mode: Some("q8_0"), n_seq_max: 32, threads: None, recommended_draft: None }),
        "ra_expand" => Some(SlotPreset { n_ctx: 4096, kv_mode: Some("q8_0"), n_seq_max: 32, threads: None, recommended_draft: None }),
        "ra_colbert" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 16, threads: None, recommended_draft: None }),
        "ra_scoring" => Some(SlotPreset { n_ctx: 8192, kv_mode: Some("q8_0"), n_seq_max: 4, threads: None, recommended_draft: None }),
        "ra_documents" => Some(SlotPreset { n_ctx: 16384, kv_mode: Some("q8_0"), n_seq_max: 4, threads: Some(8), recommended_draft: None }),
        _ => None,
    }
}

/// État runtime d'un slot configuré.
///
/// Un slot **non configuré** n'apparaît tout simplement pas dans la map de
/// `AppState.slots`. Il n'y a pas d'état "configured but not loaded" — le
/// chargement est atomique côté admin : soit `Engine::load` réussit et on
/// insère, soit on échoue et on retourne l'erreur sans toucher la map.
pub struct SlotState {
    pub config: SlotConfig,
    pub scheduler: Arc<CbScheduler>,
}

impl std::fmt::Debug for SlotState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SlotState")
            .field("config", &self.config)
            .field("scheduler", &"<Arc<CbScheduler>>")
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slot_names_contains_ra_slots() {
        assert!(is_valid_slot_name("ra_rapide"));
        assert!(is_valid_slot_name("ra_equilibre"));
        assert!(is_valid_slot_name("ra_profonde"));
        assert!(is_valid_slot_name("ra_max"));
        assert!(is_valid_slot_name("ra_rephrase"));
        assert!(is_valid_slot_name("ra_translate"));
        assert!(is_valid_slot_name("ra_transcript"));
        assert!(is_valid_slot_name("ra_extract"));
        assert!(is_valid_slot_name("ra_chat"));
        assert!(is_valid_slot_name("ra_classify"));
        assert!(is_valid_slot_name("ra_expand"));
        assert!(is_valid_slot_name("ra_colbert"));
        assert!(is_valid_slot_name("ra_scoring"));
        assert!(is_valid_slot_name("ra_documents"));
        // Anciens noms plus valides
        assert!(!is_valid_slot_name("ra_rapide"));
        assert!(!is_valid_slot_name("ra_equilibre"));
        assert!(!is_valid_slot_name("qwen-7b"));
    }

    #[test]
    fn public_slots_only_user_selectable() {
        assert!(is_public_slot_name("ra_rapide"));
        assert!(is_public_slot_name("ra_max"));
        assert!(!is_public_slot_name("ra_expand"));
        assert!(!is_public_slot_name("ra_colbert"));
        assert!(!is_public_slot_name("ra_scoring"));
        assert!(!is_public_slot_name("ra_documents"));
    }

    #[test]
    fn is_public_model_name_accepts_valid() {
        assert!(is_public_model_name("ra_rapide"));
        assert!(is_public_model_name("ra_max"));
        assert!(is_public_model_name("rootaccess-fast"));
        assert!(is_public_model_name("openai/gpt-4"));
        assert!(is_public_model_name("")); // empty = default
    }

    #[test]
    fn is_public_model_name_rejects_invalid() {
        assert!(!is_public_model_name("qwen-7b"));
        assert!(!is_public_model_name("LFM2-1.2B"));
        assert!(!is_public_model_name("ra_expand")); // interne
    }

    #[test]
    fn other_slot_names_excludes_current() {
        let others: Vec<&str> = other_slot_names("ra_rapide").collect();
        assert!(!others.contains(&"ra_rapide"));
        assert!(others.contains(&"ra_equilibre"));
        assert!(others.contains(&"ra_profonde"));
    }
}
