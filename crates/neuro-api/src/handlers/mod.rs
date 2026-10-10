pub mod admin;
pub mod admin_slots;
pub mod admin_embedding_slots;
pub mod search;
pub mod crawl;
pub mod crawl_stream;
pub mod documents;
pub mod answer;
pub mod transcript;
pub mod map;
pub mod scrape;
pub mod keys;
pub mod dashboard;
pub mod stripe;
pub mod usage;
pub mod neuro_web;
pub mod chat;
pub mod route;
pub mod permalink;
pub mod answer_ws;
pub mod conversations;
pub mod corpus;
pub mod maps;
pub mod maps_jobs;
pub mod monitor;
pub mod status;
pub mod byok;
pub mod translate;
pub mod rephrase;
pub mod structured;
pub mod brand;
pub mod diff;
pub mod batch;
pub mod embed;
pub mod list_models;
pub mod user_preferences;
pub mod connectors;
pub mod extract;

/// Whisper STT — speech-to-text (whisper.cpp FFI). Disabled at compile time
/// if libwhisper.so was not found during build (cfg whisper_enabled).
#[cfg(whisper_enabled)]
pub mod whisper;
#[cfg(not(whisper_enabled))]
pub mod whisper {
    use axum::response::Json;
    use serde_json::Value;
    use crate::error::ApiError;
    use axum::extract::{State, Multipart};
    use std::sync::Arc;
    use crate::models::AppState;

    pub async fn transcribe_handler(
        _state: State<Arc<AppState>>,
        _multipart: Multipart,
    ) -> Result<Json<Value>, ApiError> {
        Err(ApiError::InternalError("STT not available: whisper was not compiled. Rebuild with libwhisper.so.".into()))
    }

    pub async fn whisper_info_handler(
        _state: State<Arc<AppState>>,
    ) -> Result<Json<Value>, ApiError> {
        Ok(Json(serde_json::json!({ "loaded": false, "reason": "not compiled" })))
    }
}

/// `/v1/leads/*` — pipeline lead-gen composite : discover (search+maps) →
/// extract (map+rank+scrape+brand+LeadExtractor) → jobs bulk async via Redis
/// Streams consommés par `neuro-worker`.
pub mod leads;
pub mod leads_v2;

/// Dédup contre le CRM client + priorisation ICP (V2 premium) : helpers purs
/// `contactability_factor`, `best_contactability`, `priority_score`.
pub mod leads_crm_dedup;

/// Orchestration de l'enrichissement firmographique V2 : trait `EnrichmentSource`,
/// type `FieldCandidate`, et merge par priorité de source (cascade + résolution
/// de conflits). Squelette pour le moteur Allax Lead V2.
pub mod leads_enrich;

/// Sources d'enrichissement externes (pappers, societe.com, pjpro, datalegal)
/// scrapées via ra-pilot, plus le parseur de page d'entreprise réutilisant
/// `LeadExtractor`. Implémente `EnrichmentSource` du module `leads_enrich`.
pub mod leads_enrich_sources;

/// Résolution des décideurs (V2) : fusion LLM + dirigeant INSEE, inférence du
/// format email de la société, génération + vérification des emails nominatifs.
pub mod leads_decision_makers;

/// Accès au registre INSEE local (`sirene_unite_legale`) pour l'enrichissement
/// V2 : normalisation de dénomination, lookup exact par SIREN, match flou par
/// dénomination via trigram.
pub mod leads_sirene;

/// Lookup d'enrichissement sur la table locale `enrichment_contacts` (bases
/// B2C/B2B du user) : cascade entreprise (SIREN/SIRET/raison sociale) → personne.
pub mod leads_contacts_db;

/// Module partagé entre `/v1/leads/*` et `/v2/leads/*` : DTOs union v1+v2,
/// helpers, pipeline functions, et handlers internes paramétrés par `LeadsConfig`.
pub mod leads_shared;

/// Signaux d'intention datés (V2) : helpers purs récence + boost de fraîcheur.
pub mod leads_intent;

/// Chasse de décideurs par rôle (V2) : recherche publique + extraction LLM,
/// injectée comme DecisionMaker dans le cluster C.
pub mod leads_role_harvest;

/// Chasse de numéros du directeur de magasin (V2) : extraction tél FR,
/// requêtes annuaire (Pages Blanches / PagesJaunes), garde anti-homonyme.
pub mod leads_phone_finder;

/// Helper partagé V2 sync + sweeper background : enrichissement LinkedIn des
/// décideurs (cap, sémaphore concurrence, cache Moka, validation slug match).
/// Voir module pour les invariants.
pub mod leads_dorking;

/// POST /v1/scrape/compare — SHA-256 majority consensus across all tiers.
pub mod compare;

pub mod public_leads;

/// `/v1/workspaces/*` — Allax Research "Brain" workspaces (CRUD + ingest URL/
/// texte + deep search fusion web+corpus + sessions + export markdown).
pub mod workspaces;

/// Extended RAG : fan-out fetch des sources websurfx via ra-pilot-fetch +
/// fallback ra-pilot V8. Utilisé par `/v1/answer` modes Balanced/Deep pour
/// donner au LLM le contenu réel des pages, pas juste les snippets ~150 chars.
pub mod sources_fetch;



/// Stratégie de fetch unifiée pour 1 URL — cascade tier 1 webclaw → tier 2
/// V8 stealth. Utilisé par /v1/scrape, /v1/brand, /v1/diff, /v1/documents
/// (HTML). Centralise le min_content_chars threshold + timeouts + fallback.
pub mod fetch_strategy;

pub mod tts;

/// Google Maps POI scraper via HTTP direct (port Rust de gosom). Pas de browser.
/// 1 endpoint maps.google.com/search?pb=... → JSON imbriqué → Vec<Poi>.
pub mod maps_gosom;

/// Solar Intelligence — moteur économique pur (barèmes, simulation financière,
/// score de potentiel 0-100) + analyse PVGIS + estimation emprise toiture.
/// Utilisé par Allax CRM pour l'analyse et la simulation solaire des leads.
pub mod solar;

// Re-exports pour le routeur
pub use search::search_handler;
pub use scrape::scrape_handler;
pub use map::map_handler;
pub use answer::answer_handler;
pub use transcript::transcript_handler;
pub use crawl::crawl_handler;
pub use documents::{documents_handler, parse_bytes_handler};
pub use usage::usage_handler;
pub use route::route_handler;
pub use permalink::permalink_handler;

use axum::response::IntoResponse;
pub async fn health_check() -> impl IntoResponse {
    axum::http::StatusCode::OK
}

/// GET /v1/model/info — Renvoie UNIQUEMENT l'état (loaded/online) du moteur LLM.
///
/// Endpoint public sans auth, conçu pour que le frontend puisse afficher un
/// statut "LLM online/offline" SANS jamais leak l'identité du modèle.
/// Le nom, le chemin, les paramètres runtime sont exposés exclusivement via
/// `/admin/system/diagnostics` (require_super_admin).
pub async fn model_info(
    axum::extract::State(state): axum::extract::State<std::sync::Arc<crate::models::AppState>>,
) -> impl IntoResponse {
    axum::Json(serde_json::json!({
        "loaded": state.acquire_engine().is_some(),
    }))
}
