//! Handler /v1/answer — RAG (search → context → LLM).
//!
//! Deux modes selon `req.stream` :
//!   - `false`/absent → réponse JSON `AnswerResponse` (génération bloquante).
//!   - `true`         → SSE Server-Sent Events. Pipeline phasé :
//!     `phase(planning) → phase(searching) → sources → phase(drafting) → chunk* → done`.
//!     Les events `phase` permettent au frontend d'afficher une timeline de progression.
//!     `done` contient un `latency_breakdown` détaillant le temps par phase.

use crate::engine::SamplingParams;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AnswerMetadata, AnswerRequest, AnswerResponse, AppState, SearchResultItem};
use crate::providers::{stream_chat_completion_mm, AttachedImage, Provider, ProviderConfig};
use sha2::{Digest, Sha256};

/// Réponse cachée pour le cache answer-level. Contient la réponse complète
/// + les métadonnées pour reconstruire la réponse JSON.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CachedAnswer {
    pub answer: String,
    pub sources: Vec<SearchResultItem>,
    pub latency_ms: u64,
    pub metadata: AnswerMetadata,
    pub permalink: Option<String>,
}

/// Génère une clé de cache pour le answer-level. SHA256(query + depth + model + lang).
fn answer_cache_key(query: &str, depth: &str, model: &str, lang: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(query.as_bytes());
    hasher.update(b"|");
    hasher.update(depth.as_bytes());
    hasher.update(b"|");
    hasher.update(model.as_bytes());
    hasher.update(b"|");
    hasher.update(lang.as_bytes());
    format!("answer:{:x}", hasher.finalize())
}

/// Génère une clé de cache pour le search dans le contexte answer.
/// SHA256(query + count + search_type + freshness + country + language).
fn answer_search_cache_key(
    query: &str,
    count: u8,
    search_type: &str,
    freshness: &str,
    country: &str,
    language: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(query.as_bytes());
    hasher.update(b"|");
    hasher.update(count.to_string().as_bytes());
    hasher.update(b"|");
    hasher.update(search_type.as_bytes());
    hasher.update(b"|");
    hasher.update(freshness.as_bytes());
    hasher.update(b"|");
    hasher.update(country.as_bytes());
    hasher.update(b"|");
    hasher.update(language.as_bytes());
    format!("answer_search:{:x}", hasher.finalize())
}

/// Search avec cache Moka pour le pipeline Answer. Vérifie le cache avant
/// de lancer la recherche multi-engine. Les résultats sont mis en cache
/// pendant 5 minutes (TTL court car les search engines changent souvent).
async fn search_cached(
    state: &Arc<AppState>,
    query: &str,
    count: u8,
    search_type: &str,
    freshness: &str,
    country: &str,
    language: &str,
) -> Vec<SearchResultItem> {
    let cache_key = answer_search_cache_key(query, count, search_type, freshness, country, language);

    // Cache hit Moka
    if let Some(cached) = state.search_cache.get(&cache_key).await {
        tracing::info!("🎯 ANSWER SEARCH CACHE HIT for '{}'", query);
        return cached.results;
    }

    // Cache miss → search engine
    let sq = neuro_lib::web_search::SearchQuery::new(query).count(count);
    let route_mem = Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory);
    match state.search_client.search(&sq, route_mem).await {
        Ok(v) => {
            let results: Vec<SearchResultItem> = v
                .into_iter()
                .map(|r| SearchResultItem {
                    title: r.title,
                    link: r.url,
                    snippet: r.description,
                    source: String::new(),
                    published_date: None,
                })
                .collect();
            // Met en cache
            let response = crate::models::SearchResponse {
                results: results.clone(),
                metadata: crate::models::SearchMetadata {
                    query: query.to_string(),
                    total_results: results.len(),
                    latency_ms: 0,
                    page: 1,
                    limit: count as u32,
                    search_type: "general".to_string(),
                    language_used: None,
                },
                clusters: None,
            };
            state.search_cache.insert(cache_key, response).await;
            results
        }
        Err(e) => {
            tracing::warn!("Answer search KO: {} — réponse sans sources", e);
            Vec::new()
        }
    }
}

/// Résout le mode de profondeur effectif pour une requête `/v1/answer` :
///   1. Si `req.depth` est explicite dans la requête → on l'utilise.
///   2. Sinon, on lit la préférence user via `user_prefs::get_or_default` (cache Moka 60s).
///   3. Si pas d'user_id (clé API anonyme) → défaut `balanced`.
async fn resolve_depth(
    state: &Arc<AppState>,
    user_id: Option<String>,
    req_depth: Option<crate::user_prefs::AnswerDepth>,
) -> crate::user_prefs::AnswerDepth {
    if let Some(d) = req_depth {
        return d;
    }
    if let Some(uid) = user_id {
        return crate::user_prefs::get_or_default(state, uid).await.answer_depth;
    }
    crate::user_prefs::AnswerDepth::default()
}

/// Auto-downgrade de la profondeur si le KV cache disponible par seq est trop
/// petit. llama.cpp partitionne le KV cache en `n_seq_max` slots de
/// `n_ctx / n_seq_max` tokens chacun (cf. `engine/wrapper.rs::LoadOpts`). Un
/// prompt qui dépasse ce budget provoque `init_batch: failed to prepare
/// attention ubatches` côté oul-c — la génération crashe silencieusement et
/// le user voit une réponse vide.
///
/// Budgets ciblés (prompt + max_output_tokens) :
///   - Fast     : ~1500 tokens — tient même en 2k
///   - Balanced : ~3500 tokens — exige ≥ 4k
///   - Deep     : ~7000 tokens — exige ≥ 8k
///
/// Si `engine_arc` est None (provider distant), on ne downgrade pas (Cerebras/
/// OpenAI/Anthropic ont 100k+ ctx). Retourne aussi `Some(original)` quand un
/// downgrade a été appliqué, pour permettre au caller de logger / annoncer.
fn effective_depth_for_engine(
    requested: crate::user_prefs::AnswerDepth,
    engine_arc: Option<&Arc<crate::engine::CbScheduler>>,
) -> (crate::user_prefs::AnswerDepth, Option<crate::user_prefs::AnswerDepth>) {
    use crate::user_prefs::AnswerDepth;
    let Some(engine) = engine_arc else {
        return (requested, None);
    };
    let n_ctx = engine.n_ctx();
    let n_seq_max = engine.n_seq_max().max(1) as u32;
    let n_ctx_per_seq = n_ctx / n_seq_max;
    let effective = match requested {
        AnswerDepth::Deep if n_ctx_per_seq >= 8192 => AnswerDepth::Deep,
        AnswerDepth::Deep if n_ctx_per_seq >= 4096 => AnswerDepth::Balanced,
        AnswerDepth::Deep => AnswerDepth::Fast,
        AnswerDepth::Balanced if n_ctx_per_seq >= 4096 => AnswerDepth::Balanced,
        AnswerDepth::Balanced => AnswerDepth::Fast,
        AnswerDepth::Fast => AnswerDepth::Fast,
    };
    if effective != requested {
        (effective, Some(requested))
    } else {
        (effective, None)
    }
}

/// Récupère l'`organization_id` d'un user depuis la table `users` (cache léger
/// possible plus tard via Moka — pour V1 query directe, ~1 ms en pratique).
async fn get_user_org(state: &Arc<AppState>, user_id: String) -> Option<sqlx::types::Uuid> {
    sqlx::query_scalar::<_, sqlx::types::Uuid>(
        "SELECT organization_id FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_optional(&state.db_pool)
    .await
    .ok()
    .flatten()
}

/// Parse une data URI `data:image/<mime>;base64,XXXXX` et retourne `(mime, bytes)`.
/// Retourne `None` si le format est invalide ou si l'image n'est pas un type
/// supporté (`png`, `jpeg`, `webp`, `gif`).
use crate::llm_slots::cerebras_admin_key_available;

fn decode_data_uri(uri: &str) -> Option<AttachedImage> {
    use base64::Engine as _;
    let rest = uri.strip_prefix("data:")?;
    let (header, b64) = rest.split_once(',')?;
    let (mime, encoding) = header.split_once(';').unwrap_or((header, ""));
    if encoding != "base64" {
        return None;
    }
    let mime = mime.trim().to_lowercase();
    if !matches!(
        mime.as_str(),
        "image/png" | "image/jpeg" | "image/webp" | "image/gif"
    ) {
        return None;
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64.trim()).ok()?;
    // Limit anti-DoS : 8 MB max par image.
    if bytes.len() > 8 * 1024 * 1024 {
        return None;
    }
    Some((mime, bytes))
}
use axum::{
    extract::State,
    http::StatusCode,
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse,
    },
    Json,
};
use neuro_lib::web_search::SearchQuery;
use serde::Serialize;
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;
use tracing::{debug, info, instrument, warn};

#[derive(Debug, Serialize)]
pub struct AnswerErrorBody {
    pub error: String,
    pub detail: String,
}

/// Latence par phase du pipeline RAG, émise dans `Done`.
///
/// Tous les champs sont en millisecondes, mesurés depuis le début de la requête
/// (start) ou depuis la phase précédente. `total_ms` couvre la requête entière.
#[derive(Debug, Default, Serialize, Clone)]
pub struct LatencyBreakdown {
    pub planning_ms: u64,
    pub search_ms: u64,
    pub enrich_ms: u64,
    pub rerank_ms: u64,
    pub compress_ms: u64,
    pub template_ms: u64,
    pub generate_ms: u64,
    pub total_ms: u64,
}

#[derive(Debug, Serialize)]
#[serde(tag = "event", content = "data")]
pub enum AnswerSseEvent {
    /// Phase courante du pipeline. `name` ∈ {planning, searching, drafting,
    /// decomposing, synthesizing} selon le mode (deep ou non).
    /// `ms` = temps écoulé depuis le début de la requête.
    Phase { name: String, message: String, ms: u64 },
    /// Émis en mode `deep` après la décomposition LLM. Chaque sub-query est
    /// streamée individuellement pour que le frontend puisse afficher la
    /// planification de la recherche en temps réel.
    Subquery { idx: usize, query: String },
    /// Émis 1 à N fois pendant le pipeline streaming :
    /// - Mode Deep : broad seed (immédiatement après le join décompose+recherche),
    ///   puis fusion sub-Q + corpus enrichi, puis rerank.
    /// - Modes Fast/Balanced : émis une fois après la recherche initiale,
    ///   puis après rerank si applicable.
    /// Le client DOIT remplacer sa liste à chaque event (replacement semantics,
    /// pas append).
    Sources { sources: Vec<SearchResultItem> },
    /// Émis juste AVANT le fan-out fetch (Extended RAG). Permet au frontend
    /// d'afficher "fetching N pages…" pendant la latence (~2-10s selon depth).
    /// `top_k` = nombre de sources qui seront fetchées en contenu complet.
    Fetching { total: usize, top_k: usize },
    /// Émis APRÈS le fan-out fetch. Donne les stats (combien fetchées en HTTP,
    /// combien en V8 fallback, combien failed, latence globale). Permet au
    /// frontend de montrer quels sources ont du contenu complet vs snippet-only.
    SourcesEnriched {
        stats: crate::handlers::sources_fetch::EnrichmentStats,
        /// Méthode par source (même ordre que `Sources`). `"http"` | `"stealth"`
        /// | `"snippet"` | `"failed"`.
        methods: Vec<&'static str>,
    },
    /// Note de synthèse intermédiaire produite par le LLM pour UNE sub-query.
    /// Stream UNIQUEMENT en mode `deep`. `source_indices` = indices (1-based)
    /// des sources globales effectivement utilisées dans cette note.
    Note {
        subquery_idx: usize,
        content: String,
        source_indices: Vec<usize>,
    },
    /// Gap-check : émis après les notes initiales, indique si le LLM estime
    /// que des sous-questions de suivi sont nécessaires. `follow_ups` ⊆ {0,1,2}.
    GapCheck {
        found_gaps: bool,
        follow_ups: Vec<String>,
    },

    /// Émis EXACTEMENT UNE FOIS juste avant le premier `Chunk` qui contient
    /// la vraie réponse (post strip scratchpad CoT). Le frontend doit
    /// réinitialiser son accumulateur de chunks à la réception de cet
    /// événement — tout ce qu'il aurait pu accumuler avant (notes, etc.) ne
    /// doit pas contaminer la réponse finale.
    AnswerStart,
    /// Token/chunk de génération du LLM (format inchangé, compat frontend).
    Chunk { text: String },
    /// Fin de stream. `latency_breakdown` détaille le temps par phase.
    /// `permalink` est le slug `/r/:slug` si la réponse a été persistée
    /// (fail-soft : `None` si la table `answers` n'existe pas ou si l'INSERT
    /// a échoué, on ne casse pas le stream pour autant).
    Done {
        sources_count: usize,
        latency_ms: u64,
        latency_breakdown: LatencyBreakdown,
        #[serde(skip_serializing_if = "Option::is_none")]
        permalink: Option<String>,
    },
    Error { message: String },
}

#[utoipa::path(
    post,
    path = "/v1/answer",
    tag = "answer",
    request_body = AnswerRequest,
    responses(
        (status = 200, description = "Either JSON answer (stream=false) or SSE stream of phase/sources/chunk/done events", body = crate::models::AnswerResponse),
        (status = 400, description = "Validation error (bad query, model, etc.)"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Local engine not loaded and remote provider unconfigured for the requested model"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims))]
pub async fn answer_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(mut req): Json<AnswerRequest>,
) -> Result<axum::response::Response, ApiError> {
    // Whitelist : refuse les noms internes de fichiers GGUF, accepte
    // uniquement `ra_rapide`, `ra_equilibre`, `rootaccess-fast`, et préfixes BYOK.
    crate::llm_slots::validate_public_model_name(Some(&req.model))?;

    let start = std::time::Instant::now();
    let stream_mode = req.stream.unwrap_or(false);
    let mut provider = Provider::detect(&req.model);
    let owner_user_id = Some(claims.user_id.clone());
    info!(
        "/v1/answer query='{}' model='{}' provider={:?} stream={} user={}",
        req.query, req.model, provider, stream_mode, claims.user_id
    );

    // Métrique : compteur global par provider + stream mode.
    crate::middleware::inference_metrics::record_answer_request(&provider, stream_mode);

    // Si le model cible le moteur local, on exige un engine chargé.
    // Pour les providers distants, l'absence d'engine est acceptable.
    // Multi-pool : `acquire_engine_for(req.model)` fallback chain
    // explicite → default → premier dispo → None.
    let engine_arc = if provider == Provider::Local {
        match state.acquire_engine_for(Some(&req.model)) {
            Ok(Some((picked_name, engine))) => {
                if picked_name != req.model {
                    info!("/v1/answer: model='{}' indispo → fallback '{}'", req.model, picked_name);
                }
                Some(engine)
            }
            Ok(None) => None,
            Err(unknown) => {
                let available = state.available_models_snapshot().join(", ");
                return Ok((
                    StatusCode::BAD_REQUEST,
                    Json(AnswerErrorBody {
                        error: "model_not_found".to_string(),
                        detail: format!(
                            "Modèle local '{}' inconnu. Disponibles : [{}]. Ou utilisez un model distant : openai/*, anthropic/*, cerebras/*, rootaccess-fast.",
                            unknown, available
                        ),
                    }),
                ).into_response());
            }
        }
    } else {
        state.acquire_engine()
    };

    // **Fallback Cerebras** : si le user demande un slot local (`allax_*`)
    // mais qu'aucun slot n'est configuré ET que la clé Cerebras admin est
    // disponible → bascule automatique sur le provider Cerebras avec le
    // modèle `rootaccess-fast` (mappé sur gpt-oss-120b côté provider).
    //
    // Garantit que la prod reste up même quand les LLM locaux sont en cours
    // de reconfiguration (admin a unload pour swap, redémarrage en cours…).
    // Le user voit toujours sa requête répondre, sans 503.
    //
    // **Pas de fallback automatique vers BYOK / OpenAI / etc.** — on n'utilise
    // que notre propre clé Cerebras (revente, déjà facturée).
    if provider == Provider::Local
        && engine_arc.is_none()
        && cerebras_admin_key_available()
    {
        info!(
            "/v1/answer: slots locaux vides → fallback Cerebras (rootaccess-fast) — model demandé='{}'",
            req.model
        );
        provider = Provider::Cerebras;
        req.model = "rootaccess-fast".to_string();
    }

    if provider == Provider::Local && engine_arc.is_none() {
        return Ok((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(AnswerErrorBody {
                error: "engine_unavailable".to_string(),
                detail: "Aucun modèle disponible. L'admin doit configurer au moins un slot LLM local (`ra_rapide`/`ra_equilibre`) ou activer la clé Cerebras. Ou utilise une clé BYOK : openai/*, anthropic/*, gemini/*, groq/*.".to_string(),
            }),
        )
            .into_response());
    }

    // En mode streaming, on émet d'abord la phase "planning" puis on bascule
    // tout le pipeline RAG dans une tâche tokio pour que le SSE commence à
    // flusher immédiatement (sans attendre la fin du search bloquant).
    if stream_mode {
        let (tx, rx) = mpsc::channel::<AnswerSseEvent>(1024);

        let planning_ms = start.elapsed().as_millis() as u64;
        let _ = tx
            .send(AnswerSseEvent::Phase {
                name: "planning".to_string(),
                message: "Décomposition de la requête…".to_string(),
                ms: planning_ms,
            })
            .await;
        crate::middleware::inference_metrics::record_phase_latency(&provider, "planning", planning_ms);

        let state_cl = state.clone();
        let engine_arc_cl = engine_arc.clone();
        let req_cl = req;
        let claims_cl = Some(claims.clone());

        tokio::spawn(async move {
            run_streaming_pipeline(state_cl, engine_arc_cl, provider, req_cl, owner_user_id, claims_cl, start, tx).await;
        });

        let stream = ReceiverStream::new(rx).map(|ev| {
            let event_name = match &ev {
                AnswerSseEvent::Phase { .. } => "phase",
                AnswerSseEvent::Subquery { .. } => "subquery",
                AnswerSseEvent::Sources { .. } => "sources",
                AnswerSseEvent::Fetching { .. } => "fetching",
                AnswerSseEvent::SourcesEnriched { .. } => "sources_enriched",
                AnswerSseEvent::Note { .. } => "note",
                AnswerSseEvent::GapCheck { .. } => "gapcheck",

                AnswerSseEvent::AnswerStart => "answer_start",
                AnswerSseEvent::Chunk { .. } => "chunk",
                AnswerSseEvent::Done { .. } => "done",
                AnswerSseEvent::Error { .. } => "error",
            };
            let json = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".to_string());
            Ok::<_, Infallible>(Event::default().event(event_name).data(json))
        });
        return Ok(Sse::new(stream).keep_alive(KeepAlive::default()).into_response());
    }

    // ── Mode JSON synchrone pour tout provider ─────────────────────────
    // Pour les providers distants (Cerebras, OpenAI, etc.) en non-stream,
    // on lance le pipeline streaming en tâche de fond et on collecte les
    // events SSE pour retourner une réponse JSON unique (le client n'a pas
    // à gérer le SSE).
    if provider != Provider::Local {
        let (tx, mut rx) = mpsc::channel::<AnswerSseEvent>(1024);

        let planning_ms = start.elapsed().as_millis() as u64;
        let _ = tx
            .send(AnswerSseEvent::Phase {
                name: "planning".to_string(),
                message: "Décomposition de la requête…".to_string(),
                ms: planning_ms,
            })
            .await;
        crate::middleware::inference_metrics::record_phase_latency(&provider, "planning", planning_ms);

        let state_cl = state.clone();
        let engine_arc_cl = engine_arc.clone();
        let claims_cl = Some(claims.clone());

        tokio::spawn(async move {
            run_streaming_pipeline(state_cl, engine_arc_cl, provider, req, owner_user_id, claims_cl, start, tx).await;
        });

        let mut answer_text = String::new();
        let mut sources: Vec<SearchResultItem> = Vec::new();
        let mut latency_ms: u64 = 0;
        let mut error_msg: Option<String> = None;
        let mut permalink: Option<String> = None;

        while let Some(evt) = rx.recv().await {
            match evt {
                AnswerSseEvent::Chunk { text } => answer_text.push_str(&text),
                AnswerSseEvent::Done {
                    latency_ms: lm,
                    permalink: p,
                    ..
                } => {
                    latency_ms = lm;
                    permalink = p;
                    break;
                }
                AnswerSseEvent::Sources { sources: s } => sources = s,
                AnswerSseEvent::Error { message } => {
                    error_msg = Some(message);
                    break;
                }
                _ => {}
            }
        }

        if let Some(msg) = error_msg {
            return Ok((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AnswerErrorBody {
                    error: "inference_error".to_string(),
                    detail: msg,
                }),
            )
                .into_response());
        }

        let clean_answer = crate::utils::strip_think_tags(&answer_text);
        let sources_count = sources.len();

        let response = AnswerResponse {
            answer: clean_answer,
            sources,
            latency_ms,
            metadata: AnswerMetadata {
                model: String::new(),
                tokens: None,
                sources_count,
                search_type: "general".to_string(),
                format: "markdown".to_string(),
            },
            permalink,
            latency_breakdown: None,
        };

        return Ok(Json(response).into_response());
    }
    let engine_arc = engine_arc.expect("engine_arc Some garanti par le 503-check Local");

    // ── Mode JSON synchrone (non-streaming) ────────────────────────────
    // Profondeur résolue depuis req.depth ou préférence user (fallback balanced).
    //
    // Pipeline Extended RAG (alignement avec l'intention originelle de
    // AnswerDepth — voir handlers/sources_fetch.rs) :
    //   1. websurfx → top N URLs + snippets ~150 chars
    //   2. ENRICHISSEMENT : fan-out fetch parallèle des top K URLs
    //      → ra-pilot-fetch (HTTP tier 1) + fallback ra-pilot V8 (tier 2 en deep)
    //      → markdown propre 3-4k chars par source
    //   3. Contexte LLM = snippet + contenu réel (pas juste snippet ~150 chars)
    //
    // Fast     : K=0, snippets-only,  ~1s
    // Balanced : K=3, HTTP only,     ~2-3s
    // Deep     : K=5, HTTP + V8 OK,  ~5-10s
    let depth_sync = resolve_depth(&state, Some(claims.user_id.clone()), req.depth).await;
    let (depth_sync, downgraded_from) = effective_depth_for_engine(depth_sync, Some(&engine_arc));
    if let Some(orig) = downgraded_from {
        let n_ctx_per_seq = engine_arc.n_ctx() / engine_arc.n_seq_max().max(1) as u32;
        warn!(
            "/v1/answer: depth downgraded {:?} → {:?} (n_ctx_per_seq={} < seuil — reload modèle avec n_seq_max plus bas pour plus de marge)",
            orig, depth_sync, n_ctx_per_seq
        );
    }

    // ── Answer cache check ────────────────────────────────────────────
    // Cache HIT : même query + depth + model → réponse immédiate (pas de search, pas de LLM).
    // Seulement pour les requêtes non-streaming et sans skip_search.
    if !req.skip_search.unwrap_or(false) {
        let depth_str = format!("{:?}", depth_sync).to_lowercase();
        let cache_key = answer_cache_key(&req.query, &depth_str, &req.model, &req.language);
        if let Some(cached) = state.answer_cache.get(&cache_key).await {
            info!("🎯 ANSWER CACHE HIT for '{}' (depth={:?})", req.query, depth_sync);
            let response = AnswerResponse {
                answer: cached.answer,
                sources: if req.return_sources { cached.sources } else { Vec::new() },
                latency_ms: 0, // cache hit, no real latency
                metadata: cached.metadata,
                permalink: cached.permalink,
                latency_breakdown: None,
            };
            return Ok(Json(response).into_response());
        }
    }

    let n_sources = match depth_sync {
        crate::user_prefs::AnswerDepth::Fast => 3u8,
        crate::user_prefs::AnswerDepth::Balanced => 5,
        crate::user_prefs::AnswerDepth::Deep => 8,
    };
    let sources = if req.skip_search.unwrap_or(false) {
        info!("skip_search=true — réponse sans recherche web");
        Vec::new()
    } else {
        search_cached(
            &state,
            &req.query,
            n_sources,
            &req.search_type,
            &req.recency,
            &req.country,
            &req.language,
        )
        .await
    };

    // Fan-out fetch des top-K URLs (Extended RAG).
    let enrichment_cfg = crate::handlers::sources_fetch::EnrichmentConfig::for_depth(depth_sync);
    let (enriched, enrichment_stats) = crate::handlers::sources_fetch::enrich_sources(
        sources.clone(),
        enrichment_cfg,
    ).await;

    // Rerank + compression désactivés — le SLM + system prompt suffisent
    let context = crate::handlers::sources_fetch::build_context_for_llm(&enriched);
    info!(
        "📚 answer: depth={:?} sources={} enriched_http={} stealth={} failed={} fetch_ms={}",
        depth_sync,
        enrichment_stats.total_sources,
        enrichment_stats.fetched_http,
        enrichment_stats.fetched_stealth,
        enrichment_stats.failed,
        enrichment_stats.total_fetch_ms,
    );

    let system_prompt = req.system_prompt.clone().unwrap_or_else(|| {
        if matches!(depth_sync, crate::user_prefs::AnswerDepth::Fast) {
            "Réponds court et précis en 2-4 phrases. Cite les sources [N]. Pas de préambule.".to_string()
        } else {
            "Tu es un assistant factuel et direct. Tu reçois des extraits de pages web comme sources.\n\n\
             INSTRUCTIONS :\n\
             1. Lis TOUTES les sources fournies.\n\
             2. Réponds à la question en 3 à 8 phrases complètes et détaillées.\n\
             3. Chaque phrase doit contenir une information concrète issue des sources.\n\
             4. Cite les sources par leur numéro [N] après chaque affirmation.\n\
             5. Si les sources ne couvrent pas totalement la question, dis ce qui manque.\n\n\
             FORMAT :\n\
             - Pas de préambule type 'Selon les sources' ou 'Voici ce que j'ai trouvé'.\n\
             - Commence DIRECTEMENT par la réponse factuelle.\n\
             - Utilise des paragraphes si la réponse est longue.\n\
             - Termine par une phrase de synthèse si pertinent.\n\n\
             INTERDITS : `Let me`, `Now`, `I will`, `First`, `Based on`, réciter la liste des sources,\
             ou tout texte qui n'est pas la réponse elle-même.".to_string()
        }
    });
    let messages = vec![
        ("system".to_string(), system_prompt),
        ("user".to_string(), format!(
            "Voici les extraits de pages web trouvés par la recherche :\n\n{}\n\n---\n\
             Question : {}\n\n\
             Réponds à la question en t'appuyant sur les sources ci-dessus. Sois précis et cite [N].",
            context, req.query
        )),
    ];

    let prompt = crate::engine::apply_chat_template_for(&messages, true, &req.model);

    // Fast mode : on plafonne à 150 tokens pour un TTTS < 2s sur SLM 350M.
    let max_tokens = if matches!(depth_sync, crate::user_prefs::AnswerDepth::Fast) {
        req.max_output_tokens.min(150) as usize
    } else {
        req.max_output_tokens.min(4096) as usize
    };
    let mut params = SamplingParams::default();
    params.temperature = req.temperature;
    // Encourage le modèle à générer du contenu diversifié (évite les loops
    // de répétition et les réponses trop courtes sur les petits SLM).
    params.repetition_penalty = 1.15;
    params.presence_penalty = 0.3;
    params.frequency_penalty = 0.2;

    // ── 3b. Mode JSON synchrone — via CbScheduler (continuous batching) ──
    let gen_start = std::time::Instant::now();
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let out = crate::engine::generate_text_blocking_auto(
        &engine_arc,
        &prompt,
        max_tokens,
        params.clone(),
        cancel,
    )
    .await
    .map_err(ApiError::Inference)?;
    crate::middleware::inference_metrics::ENGINE_GENERATE_MS
        .observe(gen_start.elapsed().as_millis() as f64);
    // Strip `<think>` des reasoning models — sinon le user voit le
    // raisonnement brut au lieu de la réponse finale.
    let answer_text = crate::utils::strip_think_tags(&out.text);

    let latency = start.elapsed().as_millis() as u64;
    let sources_n = sources.len();

    // Permalink : fail-soft (warn et continue si la table answers n'existe
    // pas ou si l'INSERT échoue — on ne casse pas la réponse principale).
    let permalink = match crate::handlers::permalink::store_answer(
        &state,
        &req.query,
        &answer_text,
        &sources,
        &req.model,
        "local",
        latency,
        owner_user_id,
    )
    .await
    {
        Ok(slug) => Some(slug),
        Err(e) => {
            warn!("permalink store_answer KO (ignoré): {}", e);
            crate::middleware::inference_metrics::record_permalink_error("insert_failed");
            None
        }
    };

    let response = AnswerResponse {
        answer: answer_text,
        sources: if req.return_sources { sources.clone() } else { Vec::new() },
        latency_ms: latency,
        metadata: AnswerMetadata {
            model: req.model.clone(),
            tokens: None,
            sources_count: sources_n,
            search_type: req.search_type.clone(),
            format: req.format.clone(),
        },
        permalink,
        latency_breakdown: None,
    };

    // ── Answer cache write ────────────────────────────────────────────
    // Stocke la réponse dans le cache pour les requêtes identiques.
    // Skip si skip_search (réponses sans sources = moins utiles à cacher).
    if !req.skip_search.unwrap_or(false) {
        let depth_str = format!("{:?}", depth_sync).to_lowercase();
        let cache_key = answer_cache_key(&req.query, &depth_str, &req.model, &req.language);
        let cached = CachedAnswer {
            answer: response.answer.clone(),
            sources: sources.clone(),
            latency_ms: latency,
            metadata: response.metadata.clone(),
            permalink: response.permalink.clone(),
        };
        state.answer_cache.insert(cache_key, cached).await;
    }

    // Billing : déduit les crédits + log API (sync path = toujours Provider::Local).
    let cost = crate::byok::answer_cost_eur(&Provider::Local, &req.model, false);
    crate::api_log::ApiLogger::log_usage(
        state.clone(),
        claims.clone(),
        "/v1/answer".to_string(),
        crate::utils::tokens::estimate_tokens(&req.query),
        crate::utils::tokens::estimate_tokens(&response.answer),
        latency as i32,
        cost,
        200,
    );

    Ok(Json(response).into_response())
}

/// Génère un texte non-streamé (mode blocking) via le bon backend. Utilisé
/// pour les LLM calls auxiliaires comme la décomposition de query en mode
/// Deep Research.
///
/// Retourne le texte complet ou une erreur lisible. Le temps écoulé est
/// imputé au caller (la fonction ne mesure rien elle-même).
async fn generate_text(
    provider: Provider,
    engine_arc: Option<&Arc<crate::engine::CbScheduler>>,
    provider_cfg: &ProviderConfig,
    model: &str,
    messages: &[(String, String)],
    max_tokens: usize,
    temperature: f32,
) -> Result<String, String> {
    if provider == Provider::Local {
        let engine_arc = engine_arc.ok_or_else(|| "engine local requis".to_string())?;
        let prompt = crate::engine::apply_chat_template_for(messages, true, model);
        let mut params = SamplingParams::default();
        params.temperature = temperature;
        let cancel = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let gen_start = std::time::Instant::now();
        let out = crate::engine::generate_text_blocking_auto(engine_arc, &prompt, max_tokens, params, cancel)
            .await?;
        crate::middleware::inference_metrics::ENGINE_GENERATE_MS
            .observe(gen_start.elapsed().as_millis() as f64);
        Ok(out.text)
    } else {
        let model_remote = provider.strip_prefix(model);
        let buf = Arc::new(std::sync::Mutex::new(String::new()));
        let buf2 = buf.clone();
        stream_chat_completion_mm(
            provider,
            provider_cfg,
            &model_remote,
            messages,
            &[], // pas d'images pour les LLM auxiliaires (decompose/notes/gap-check)
            max_tokens,
            temperature,
            move |chunk| {
                if let Ok(mut b) = buf2.lock() {
                    b.push_str(chunk);
                }
                true
            },
        )
        .await?;
        Ok(buf.lock().map(|b| b.clone()).unwrap_or_default())
    }
}

/// Note intermédiaire de Deep Research : synthèse 3-5 phrases d'une sub-query
/// à partir des sources globales, avec les indices des sources réellement citées.
#[derive(Debug, Clone)]
struct SubqueryNote {
    subquery_idx: usize,
    query: String,
    content: String,
    /// Indices 1-based dans le pool `sources` global. Extraits depuis les `[N]`.
    source_indices: Vec<usize>,
}

/// Produit une note synthétique pour une sub-query en s'appuyant sur le pool
/// de sources global. Le LLM choisit lui-même les sources pertinentes via les
/// citations `[N]`. Retourne `None` si la note générée est vide.
async fn generate_subquery_note(
    provider: Provider,
    engine_arc: Option<&Arc<crate::engine::CbScheduler>>,
    provider_cfg: &ProviderConfig,
    model: &str,
    sub_idx: usize,
    sub_query: &str,
    sources_block: &str,
    n_sources: usize,
) -> Option<SubqueryNote> {
    let messages = vec![
        (
            "system".to_string(),
            "Tu es un analyste de recherche. Pour la SOUS-QUESTION fournie, rédige une \
             note synthétique de 3 à 5 phrases en t'appuyant EXCLUSIVEMENT sur les sources \
             ci-dessous. Cite chaque fait par `[N]` où N est le numéro de la source utilisée. \
             Si aucune source ne traite la sous-question, écris : `Aucune source ne couvre directement ce point.` \
             N'ajoute ni introduction ni conclusion."
                .to_string(),
        ),
        (
            "user".to_string(),
            format!(
                "Sources :\n{}\n\nSOUS-QUESTION : {}",
                sources_block, sub_query
            ),
        ),
    ];
    let raw_with_think = match generate_text(provider, engine_arc, provider_cfg, model, &messages, 400, 0.4).await {
        Ok(t) => t,
        Err(e) => {
            warn!("note sub-query #{} KO: {}", sub_idx, e);
            return None;
        }
    };
    // Strip le `<think>` des reasoning models avant parsing des citations.
    let raw = crate::utils::strip_think_tags(&raw_with_think);
    if raw.is_empty() {
        return None;
    }
    // Parse `[N]` → indices uniques bornés à n_sources.
    let mut indices: Vec<usize> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let bytes = raw.as_bytes();
    let mut i = 0;
    while i + 2 < bytes.len() {
        if bytes[i] == b'[' {
            let mut j = i + 1;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                j += 1;
            }
            if j > i + 1 && j < bytes.len() && bytes[j] == b']' {
                if let Ok(n) = std::str::from_utf8(&bytes[i + 1..j]).unwrap_or("0").parse::<usize>() {
                    if n >= 1 && n <= n_sources && seen.insert(n) {
                        indices.push(n);
                    }
                }
                i = j + 1;
                continue;
            }
        }
        i += 1;
    }
    Some(SubqueryNote {
        subquery_idx: sub_idx,
        query: sub_query.to_string(),
        content: raw,
        source_indices: indices,
    })
}

/// Demande au LLM si les notes existantes couvrent la question principale ou
/// s'il manque des sous-questions critiques. Retourne au plus 2 follow-ups.
async fn check_research_gaps(
    provider: Provider,
    engine_arc: Option<&Arc<crate::engine::CbScheduler>>,
    provider_cfg: &ProviderConfig,
    model: &str,
    main_query: &str,
    notes: &[SubqueryNote],
) -> Vec<String> {
    if notes.is_empty() {
        return Vec::new();
    }
    let notes_block = notes
        .iter()
        .map(|n| format!("- ({}) {} → {}", n.subquery_idx + 1, n.query, n.content))
        .collect::<Vec<_>>()
        .join("\n");
    let messages = vec![
        (
            "system".to_string(),
            "Tu es un critique de recherche. Tu reçois la QUESTION PRINCIPALE et les NOTES \
             synthétiques produites jusqu'ici. Identifie AU MAXIMUM 2 sous-questions \
             CRITIQUES qui ne sont PAS couvertes et qui empêcheraient une réponse complète. \
             Réponds STRICTEMENT par un JSON object : {\"gaps\": [\"...\", \"...\"]}. \
             Si tout est couvert, renvoie {\"gaps\": []}. Aucun autre texte."
                .to_string(),
        ),
        (
            "user".to_string(),
            format!(
                "QUESTION PRINCIPALE : {}\n\nNOTES :\n{}",
                main_query, notes_block
            ),
        ),
    ];
    let raw = match generate_text(provider, engine_arc, provider_cfg, model, &messages, 256, 0.2).await {
        Ok(t) => t,
        Err(e) => {
            warn!("gap-check KO: {}", e);
            return Vec::new();
        }
    };
    // Strip `<think>` AVANT le slice JSON, sinon `find('{')` peut tomber sur
    // un `{` à l'intérieur du raisonnement et casser le parsing.
    let cleaned = crate::utils::strip_think_tags(&raw);
    let trimmed = cleaned.trim();
    let json_slice = if let (Some(s), Some(e)) = (trimmed.find('{'), trimmed.rfind('}')) {
        &trimmed[s..=e]
    } else {
        trimmed
    };
    #[derive(serde::Deserialize)]
    struct GapResp {
        gaps: Vec<String>,
    }
    match serde_json::from_str::<GapResp>(json_slice) {
        Ok(g) => g
            .gaps
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && s.len() >= 5)
            .take(2)
            .collect(),
        Err(_) => Vec::new(),
    }
}

/// Décompose une query en 3-5 sous-questions via LLM. Robuste aux sorties
/// non-JSON (fallback ligne-par-ligne, fallback ultime = `[query]`).
async fn decompose_query(
    provider: Provider,
    engine_arc: Option<&Arc<crate::engine::CbScheduler>>,
    provider_cfg: &ProviderConfig,
    model: &str,
    query: &str,
) -> Vec<String> {
    let messages = vec![
        (
            "system".to_string(),
            "Tu es un agent de recherche. Décompose la question utilisateur en 3 à 5 \
             sous-questions précises qui, ensemble, permettent d'y répondre exhaustivement. \
             Réponds STRICTEMENT par un JSON array de strings, rien d'autre. \
             Exemple : [\"sous-question 1\", \"sous-question 2\", \"sous-question 3\"]"
                .to_string(),
        ),
        ("user".to_string(), query.to_string()),
    ];

    let raw = match generate_text(provider, engine_arc, provider_cfg, model, &messages, 512, 0.3).await {
        Ok(t) => t,
        Err(e) => {
            warn!("decompose_query: LLM call KO ({}), fallback query unique", e);
            return vec![query.to_string()];
        }
    };

    // Reasoning models (Qwen3-Thinking, DeepSeek-R1) crachent leur chain-of-thought
    // dans des tags `<think>...</think>` AVANT le JSON. Sans strip, le parser JSON
    // échoue puis le fallback ligne-par-ligne envoie chaque ligne de raisonnement
    // comme sub-query — c'est ce qui provoque les recherches `<think>` /
    // `We need to break down…` qu'on voyait dans les logs.
    let text = crate::utils::strip_think_tags(&raw);

    // Tentative 1 : parser comme JSON array de strings.
    let trimmed = text.trim();
    let json_slice = if let (Some(s), Some(e)) = (trimmed.find('['), trimmed.rfind(']')) {
        &trimmed[s..=e]
    } else {
        trimmed
    };
    if let Ok(arr) = serde_json::from_str::<Vec<String>>(json_slice) {
        let cleaned: Vec<String> = arr
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(5)
            .collect();
        if !cleaned.is_empty() {
            return cleaned;
        }
    }

    // Tentative 2 : extraire ligne par ligne les lignes "1." "2)" "- " "* " ou
    // celles qui se terminent par `?`. On rejette explicitement les intros
    // style "Voici les sous-questions :" et les lignes meta qui n'ont ni
    // préfixe de liste ni point d'interrogation.
    let extracted: Vec<String> = trimmed
        .lines()
        .filter_map(|raw| {
            let line = raw.trim();
            if line.is_empty() {
                return None;
            }
            let has_list_prefix = looks_like_list_item(line);
            let cleaned = line
                .trim_start_matches(|c: char| c.is_ascii_digit() || ".)-*•\"' ".contains(c))
                .trim()
                .trim_end_matches(|c: char| ".,\"'".contains(c));
            if cleaned.len() < 10 {
                return None;
            }
            // Intros ("Voici les …:", "Sub-questions:")
            if cleaned.ends_with(':') {
                return None;
            }
            // Accepte uniquement si on a un vrai indicateur de question.
            if !has_list_prefix && !cleaned.contains('?') {
                return None;
            }
            Some(cleaned.to_string())
        })
        .take(5)
        .collect();
    if !extracted.is_empty() {
        return extracted;
    }

    // Fallback ultime : query originale.
    vec![query.to_string()]
}

/// Vrai si `line` ressemble à un item de liste (`- foo`, `* foo`, `1. foo`,
/// `2) foo`, `• foo`). Utilisé pour discriminer les sub-queries des intros
/// dans le fallback ligne-par-ligne de `decompose_query`.
fn looks_like_list_item(line: &str) -> bool {
    let bytes = line.as_bytes();
    if bytes.len() < 2 {
        return false;
    }
    // Puces simples.
    if (bytes[0] == b'-' || bytes[0] == b'*' || bytes[0] == b'+') && bytes[1] == b' ' {
        return true;
    }
    if line.starts_with('•') || line.starts_with('▪') || line.starts_with('●') {
        return true;
    }
    // Numérotation : `1.` / `1)` / `12.` …
    let mut digit_count = 0usize;
    for c in line.chars() {
        if c.is_ascii_digit() {
            digit_count += 1;
        } else {
            break;
        }
    }
    if digit_count == 0 || digit_count >= line.len() {
        return false;
    }
    let next = line.as_bytes()[digit_count];
    matches!(next, b'.' | b')' | b'-' | b':' | b' ')
}

/// Pipeline RAG streamé, exécuté en tâche tokio pour libérer la réponse SSE.
///
/// Émet successivement : `Phase{searching}` → `Sources` → `Phase{drafting}` →
/// `Chunk*` → `Done{latency_breakdown}`. La phase `planning` est émise par
/// `answer_handler` AVANT le spawn pour que le client reçoive un signal de
/// progression dès que la connexion SSE est établie.
///
/// `provider` détermine le backend de génération :
///   - `Provider::Local` → utilise `engine_arc` (Engine FFI oul-c, requis)
///   - autres            → appel HTTP distant via `providers::stream_chat_completion`
///
/// Si `req.deep == Some(true)`, ajoute une phase de décomposition LLM avant
/// la recherche : la query est éclatée en 3-5 sub-queries, chacune émise via
/// un `Subquery` event ; les sources de toutes les sub-queries sont
/// consolidées (dédup par URL) avant la phase drafting. Le system prompt
/// final demande au LLM une structure markdown en sections `##`.
/// Type alias pour le cancellation token partagé. Set à `true` interrompt :
/// (a) le callback de génération (retour `false` → llama.cpp stoppe),
/// (b) le callback HTTP des providers distants (idem),
/// (c) les vérifications inter-phases (early return du pipeline).
pub type CancelFlag = Arc<std::sync::atomic::AtomicBool>;

/// Fusionne deux listes de sources en dédupliquant par URL.
///
/// **Pure logic** — pas d'I/O, testable en isolation. L'ordre des `primary`
/// est conservé (apparaît d'abord), puis les `secondary` dont l'URL est
/// inconnue sont appendés à la suite. Utilisé par le pipeline Deep mode
/// pour fusionner les sources de la recherche large (broad search sur
/// query originale) avec celles du fan-out sub-Q.
///
/// Retourne `(merged, seen_urls)` :
/// - `merged` : liste fusionnée ordonnée.
/// - `seen_urls` : set des URLs présentes (utilisable pour continuer la
///   dédup contre d'autres sources downstream — corpus, follow-up, etc.).
fn fuse_sources_by_url(
    primary: Vec<SearchResultItem>,
    secondary: Vec<SearchResultItem>,
) -> (Vec<SearchResultItem>, std::collections::HashSet<String>) {
    let cap = primary.len() + secondary.len();
    let mut merged: Vec<SearchResultItem> = Vec::with_capacity(cap);
    let mut seen: std::collections::HashSet<String> =
        std::collections::HashSet::with_capacity(cap);
    for s in primary {
        if seen.insert(s.link.clone()) {
            merged.push(s);
        }
    }
    for s in secondary {
        if seen.insert(s.link.clone()) {
            merged.push(s);
        }
    }
    (merged, seen)
}

/// Résultat du rerank sémantique des sources enrichies.


async fn run_streaming_pipeline(
    state: Arc<AppState>,
    engine_arc: Option<Arc<crate::engine::CbScheduler>>,
    provider: Provider,
    req: AnswerRequest,
    owner_user_id: Option<String>,
    claims: Option<Claims>,
    start: std::time::Instant,
    tx: mpsc::Sender<AnswerSseEvent>,
) {
    run_streaming_pipeline_with_options(
        state,
        engine_arc,
        provider,
        req,
        owner_user_id,
        claims,
        start,
        tx,
        Arc::new(std::sync::atomic::AtomicBool::new(false)),
        None,
    )
    .await
}

/// Variante avec options avancées (cancel + sources pré-calculées). Utilisée
/// par le handler WebSocket pour permettre l'interruption en cours de
/// génération et le mode follow-up qui réutilise les sources précédentes.
#[allow(clippy::too_many_arguments)]
pub async fn run_streaming_pipeline_with_options(
    state: Arc<AppState>,
    engine_arc: Option<Arc<crate::engine::CbScheduler>>,
    provider: Provider,
    req: AnswerRequest,
    owner_user_id: Option<String>,
    claims: Option<Claims>,
    start: std::time::Instant,
    tx: mpsc::Sender<AnswerSseEvent>,
    cancel: CancelFlag,
    precomputed_sources: Option<Vec<SearchResultItem>>,
) {
    use std::sync::atomic::Ordering;
    /// Helper macro : émet un Phase + vérifie cancel + early-return.
    macro_rules! check_cancel {
        () => {
            if cancel.load(Ordering::Relaxed) {
                let _ = tx
                    .send(AnswerSseEvent::Error { message: "interrupted".to_string() })
                    .await;
                return;
            }
        };
    }
    /// Émet un event Phase **et** enregistre la latence dans Prometheus.
    /// Bénéfice : un seul appel pour le pipeline UX + l'observabilité.
    macro_rules! emit_phase {
        ($name:expr, $message:expr) => {{
            let ms = start.elapsed().as_millis() as u64;
            let _ = tx
                .send(AnswerSseEvent::Phase {
                    name: $name.to_string(),
                    message: $message.to_string(),
                    ms,
                })
                .await;
            crate::middleware::inference_metrics::record_phase_latency(&provider, $name, ms);
        }};
    }
    let mut breakdown = LatencyBreakdown::default();
    breakdown.planning_ms = start.elapsed().as_millis() as u64;

    // Mode follow-up : on a déjà les sources d'une réponse précédente.
    // On skip alors decomposing + searching + summarizing + gap-check pour
    // aller directement au drafting (le user re-pose une question sur le
    // même corpus de sources).
    let reused_sources = precomputed_sources.is_some();
    let mut provider_cfg = ProviderConfig::from_env();

    // ── BYOK : si l'utilisateur a une clé enregistrée pour le provider cible,
    // on l'utilise au lieu de celle du serveur. Seul le routing fee est facturé.
    // Skip pour Provider::Local (pas de clé externe nécessaire).
    let mut used_byok = false;
    if provider != Provider::Local {
        if let (Some(master), Some(user_id)) = (state.byok_encryption_key.as_ref(), owner_user_id.as_ref()) {
            let storage = crate::byok::ByokStorage::new(&state.db_pool, Some(master.as_ref()));
            let provider_str = match provider {
                Provider::Cerebras => "cerebras",
                Provider::OpenAI => "openai",
                Provider::Anthropic => "anthropic",
                Provider::Groq => "groq",
                Provider::Google => "google",
                Provider::Local => unreachable!(),
            };
            match storage.lookup_active(user_id.clone(), provider_str).await {
                Ok(Some(byok_key)) => match byok_key.decrypt_with(master.as_ref()) {
                    Ok(plain) => {
                        use secrecy::ExposeSecret as _;
                        provider_cfg = provider_cfg.with_override(provider, plain.expose_secret());
                        used_byok = true;
                        crate::middleware::inference_metrics::record_byok_lookup(&provider, true);
                        tracing::info!(
                            "BYOK key used for /v1/answer: user={} provider={:?} key_id={}",
                            user_id, provider, byok_key.id
                        );
                    }
                    Err(e) => tracing::warn!("BYOK decrypt failed (fallback server key): {:?}", e),
                },
                Ok(None) => {
                    crate::middleware::inference_metrics::record_byok_lookup(&provider, false);
                }
                Err(e) => tracing::warn!("BYOK lookup failed (fallback server key): {:?}", e),
            }
        }
    }
    // `used_byok` est consommé plus bas par `byok::answer_cost_eur(&provider,
    // &req.model, used_byok)` qui applique `ANSWER_BYOK_ROUTING_FEE_EUR` (=0)
    // sur les requêtes BYOK et le tarif Standard/Pro sinon.

    // Profondeur résolue depuis req.depth ou préférence user (fallback balanced).
    let depth_mode_requested = resolve_depth(
        &state,
        claims.as_ref().map(|c| c.user_id.clone()),
        req.depth,
    )
    .await;
    let (depth_mode, downgraded_from) =
        effective_depth_for_engine(depth_mode_requested, engine_arc.as_ref());
    if let Some(orig) = downgraded_from {
        if let Some(eng) = engine_arc.as_ref() {
            let n_ctx_per_seq = eng.n_ctx() / eng.n_seq_max().max(1) as u32;
            tracing::warn!(
                "/v1/answer streaming: depth downgraded {:?} → {:?} (n_ctx_per_seq={} < seuil — reload modèle avec n_seq_max plus bas pour Deep full quality)",
                orig, depth_mode, n_ctx_per_seq
            );
        }
    }
    let deep_mode = matches!(depth_mode, crate::user_prefs::AnswerDepth::Deep) && !reused_sources;

    check_cancel!();

    // ── Phase decomposing (Deep Research uniquement, skip si reused) ──
    //
    // **Optimisation parallèle** : en mode Deep, le `decompose_query` LLM call
    // prend 5-10s et masque toute progression visible. On lance EN PARALLÈLE
    // une recherche large sur la query originale (broad search, 8 résultats)
    // pendant que le LLM décompose — quand le broad search revient en ~3-5s
    // on émet déjà les sources au frontend, sans attendre la décomposition.
    //
    //   • Decompose seul     : 5-10s avant la 1ère source visible.
    //   • Parallèle (join!)  : 3-5s (max(decompose, broad)) — TTFS divisée.
    //
    // Fail-soft :
    //   • decompose échoue → on fallback sur la query originale seule
    //     (≈ Balanced mode avec les sources broad). Pipeline ne crash pas.
    //   • broad search échoue → log warn, on garde la sequential behavior
    //     (les sub-Q feront leur propre search un peu plus tard).
    //   • Les deux échouent → liste sources vide, le drafting continuera
    //     sur connaissances générales (cf. enrichment fallback).
    //
    // Les `Sources` events sont CUMULATIFS côté front : on en émet plusieurs
    // dans la pipeline (broad → fusion sub-Q → corpus → follow-up → rerank).
    // Cf. note ligne ~177 dans la doc de `AnswerSseEvent::Sources`.
    const BROAD_SEARCH_COUNT: u8 = 8;
    let mut broad_seed_sources: Vec<SearchResultItem> = Vec::new();
    let queries: Vec<String> = if deep_mode {
        emit_phase!("decomposing", "Décomposition de la question en sous-recherches…");

        // Future 1 : décomposition LLM.
        let decompose_fut = decompose_query(
            provider,
            engine_arc.as_ref(),
            &provider_cfg,
            &req.model,
            &req.query,
        );

        // Future 2 : recherche large sur la query originale (silencieuse,
        // on n'émet pas de phase "searching_broad" pour ne pas confondre
        // l'UX timeline — la phase "searching" reste réservée au fan-out
        // sub-Q juste après). Les sources broad seront émises via `Sources`.
        let state_broad = state.clone();
        let broad_query = req.query.clone();
        let broad_st = req.search_type.clone();
        let broad_fr = req.recency.clone();
        let broad_co = req.country.clone();
        let broad_la = req.language.clone();
        let broad_fut = async move {
            search_cached(&state_broad, &broad_query, BROAD_SEARCH_COUNT, &broad_st, &broad_fr, &broad_co, &broad_la).await
        };

        // join! : annulation propre sur drop (les deux futures sont read-only,
        // pas de side effect persistant). Le cancel flag du pipeline est
        // checked juste après le join via `check_cancel!()`.
        let (subs, broad_sources) = tokio::join!(decompose_fut, broad_fut);

        // Convertit la recherche large en SearchResultItem + émet immédiatement.
        if !broad_sources.is_empty() {
            broad_seed_sources = broad_sources;
            // Émission ANTICIPÉE : le frontend peut afficher des sources
            // avant même que les sub-Q fan-out search soient lancées.
            let _ = tx
                .send(AnswerSseEvent::Sources {
                    sources: broad_seed_sources.clone(),
                })
                .await;
        }

        // Fallback decompose : si on n'a aucune sub-Q exploitable (cas
        // limite — `decompose_query` retourne déjà `vec![query]` en dernier
        // recours, donc subs n'est jamais vide en pratique, mais on guard
        // par défense).
        let subs = if subs.is_empty() {
            vec![req.query.clone()]
        } else {
            subs
        };

        for (i, sq) in subs.iter().enumerate() {
            let _ = tx
                .send(AnswerSseEvent::Subquery { idx: i, query: sq.clone() })
                .await;
        }
        subs
    } else {
        vec![req.query.clone()]
    };

    check_cancel!();

    // ── Phase searching (skip si follow-up avec sources réutilisées) ──
    let (mut sources, mut seen_urls, per_query_count): (
        Vec<SearchResultItem>,
        std::collections::HashSet<String>,
        u8,
    );
    // Nombre de sources base par mode (deep mode multiplie via decompose).
    let n_sources: u8 = match depth_mode {
        crate::user_prefs::AnswerDepth::Fast => 3,
        crate::user_prefs::AnswerDepth::Balanced => 5,
        crate::user_prefs::AnswerDepth::Deep => 8, // sources par sub-query
    };
    if let Some(pre) = precomputed_sources {
        // Follow-up : on ré-émet les sources telles quelles pour que le
        // frontend les affiche immédiatement, puis on saute au drafting.
        sources = pre;
        seen_urls = sources.iter().map(|s| s.link.clone()).collect();
        per_query_count = n_sources as u8;
        breakdown.search_ms = 0;
        let _ = tx
            .send(AnswerSseEvent::Sources { sources: sources.clone() })
            .await;
    } else {
        let search_start = std::time::Instant::now();
        let searching_msg = if deep_mode {
            format!("Recherche en parallèle ({} sous-questions)…", queries.len())
        } else {
            "Recherche des sources web…".to_string()
        };
        emit_phase!("searching", &searching_msg);

        per_query_count = if deep_mode {
            // Deep mode : n_sources = 8 (par sub-query). Le plan : 5–10 sources par sub-query.
            // On garde n_sources tel quel pour deep, clampé 5..=10.
            n_sources.clamp(5, 10)
        } else {
            n_sources
        };

        // Seed avec les sources broad déjà émises pour Deep mode : le
        // sub-Q search dédupe contre elles, évite de re-fetch les mêmes URLs.
        // `fuse_sources_by_url` gère les doublons internes au broad search
        // (rare mais possible en haute charge).
        let (seeded, seeded_seen) =
            fuse_sources_by_url(broad_seed_sources.clone(), Vec::new());
        sources = seeded;
        seen_urls = seeded_seen;

        let mut search_futures = Vec::with_capacity(queries.len());
        for q in &queries {
            let state_cl = state.clone();
            let q_clone = q.clone();
            let count = per_query_count;
            let st = req.search_type.clone();
            let fr = req.recency.clone();
            let co = req.country.clone();
            let la = req.language.clone();
            search_futures.push(async move {
                search_cached(&state_cl, &q_clone, count, &st, &fr, &co, &la).await
            });
        }
        let results = futures::future::join_all(search_futures).await;

        let n_before_fan = sources.len();
        for res in results {
            for r in res {
                if seen_urls.insert(r.link.clone()) {
                    sources.push(r);
                }
            }
        }
        breakdown.search_ms = search_start.elapsed().as_millis() as u64;

        // Re-émet la liste fusionnée (broad + sub-Q) seulement si on a
        // ajouté de nouvelles sources. Sinon le `Sources` déjà émis suffit.
        if sources.len() > n_before_fan {
            let _ = tx
                .send(AnswerSseEvent::Sources { sources: sources.clone() })
                .await;
        }
    }
    let _ = &seen_urls;
    let _ = per_query_count;

    // ── RAG corpus privé (optionnel) : append hits aux sources web ────
    if let Some(corpus_id_str) = req.corpus_id.as_deref() {
        if let Ok(corpus_id) = sqlx::types::Uuid::parse_str(corpus_id_str) {
            // Auth check : owner, ou même org + visibility ∈ {org, public}, ou public.
            let allowed = match owner_user_id.as_ref() {
                Some(uid) => {
                    let org = get_user_org(&state, uid.clone())
                        .await
                        .unwrap_or_default();
                    crate::handlers::corpus::check_read_access(&state, corpus_id, uid.clone(), org)
                        .await
                        .unwrap_or(false)
                }
                None => false,
            };
            if !allowed {
                warn!("corpus {} : accès refusé pour user {:?} — skip RAG", corpus_id, owner_user_id);
            } else if engine_arc.is_some() {
                emit_phase!("corpus-search", "Recherche dans le corpus privé…");
                let top_k = if deep_mode { 10 } else { 5 };
                match crate::handlers::corpus::search_corpus(&state, corpus_id, &req.query, top_k).await {
                    Ok(hits) => {
                        let mut added: Vec<SearchResultItem> =
                            hits.into_iter().map(Into::into).collect();
                        if !added.is_empty() {
                            sources.append(&mut added);
                            let _ = tx
                                .send(AnswerSseEvent::Sources { sources: sources.clone() })
                                .await;
                        }
                    }
                    Err(e) => warn!("corpus search KO (ignoré): {}", e),
                }
            } else {
                warn!("corpus_id fourni mais engine local absent — embedding impossible");
            }
        }
    }

    check_cancel!();

    // ── Phase summarizing + gap-check (Deep Research uniquement) ──────
    // Pour chaque sub-query, on génère une NOTE intermédiaire à partir du
    // pool de sources global ; puis un gap-check global qui peut déclencher
    // un 2e round de search + notes (1 niveau de récursion max).
    let mut all_notes: Vec<SubqueryNote> = Vec::new();
    let mut all_queries = queries.clone(); // pour passer au prompt final
    if deep_mode && !sources.is_empty() {
        let summarizing_msg = format!("Synthèse intermédiaire ({} sous-questions)…", queries.len());
        emit_phase!("summarizing", &summarizing_msg);

        let mut sources_block = String::with_capacity(4096);
        for (i, s) in sources.iter().enumerate() {
            sources_block.push_str(&format!("[{}] {}\n{}\n{}\n\n", i + 1, s.title, s.link, s.snippet));
        }
        let n_sources_total = sources.len();

        // join_all : parallèle pour providers HTTP, sériel-par-Mutex pour local.
        // Le for-sériel local est acceptable (3-5 calls × ~400 tokens, <30s).
        let note_futures: Vec<_> = queries
            .iter()
            .enumerate()
            .map(|(i, q)| {
                generate_subquery_note(
                    provider,
                    engine_arc.as_ref(),
                    &provider_cfg,
                    &req.model,
                    i,
                    q,
                    &sources_block,
                    n_sources_total,
                )
            })
            .collect();
        let notes_results = futures::future::join_all(note_futures).await;
        for note_opt in notes_results.into_iter().flatten() {
            let _ = tx
                .send(AnswerSseEvent::Note {
                    subquery_idx: note_opt.subquery_idx,
                    content: note_opt.content.clone(),
                    source_indices: note_opt.source_indices.clone(),
                })
                .await;
            all_notes.push(note_opt);
        }

        // ── Phase gap-check + boucle adaptative (1 niveau max) ────────
        emit_phase!("gap-checking", "Vérification de couverture des sous-questions…");

        let gaps = check_research_gaps(
            provider,
            engine_arc.as_ref(),
            &provider_cfg,
            &req.model,
            &req.query,
            &all_notes,
        )
        .await;

        let _ = tx
            .send(AnswerSseEvent::GapCheck {
                found_gaps: !gaps.is_empty(),
                follow_ups: gaps.clone(),
            })
            .await;

        if !gaps.is_empty() {
            // ── Round adaptatif : nouvelles sub-queries → search + notes ──
            let followup_msg = format!("{} follow-up(s) détecté(s) — recherche additionnelle…", gaps.len());
            emit_phase!("follow-up", &followup_msg);

            let base_sub_idx = queries.len();
            for (i, g) in gaps.iter().enumerate() {
                let _ = tx
                    .send(AnswerSseEvent::Subquery {
                        idx: base_sub_idx + i,
                        query: g.clone(),
                    })
                    .await;
                all_queries.push(g.clone());
            }

            // Search pour les follow-ups, dédup contre sources existantes.
            let mut followup_futures = Vec::with_capacity(gaps.len());
            for g in &gaps {
                let search_client = state.search_client.clone();
                let route_mem = state.search_route_memory.clone();
                let sq = SearchQuery::new(g).count(per_query_count);
                followup_futures.push(async move {
                    let rm = Some(route_mem.as_ref() as &dyn crate::search_engines::SearchRouteMemory);
                    search_client.search(&sq, rm).await
                });
            }
            let fu_results = futures::future::join_all(followup_futures).await;
            let n_before = sources.len();
            for res in fu_results {
                if let Ok(v) = res {
                    for r in v {
                        if seen_urls.insert(r.url.clone()) {
                            sources.push(SearchResultItem {
                                title: r.title,
                                link: r.url,
                                snippet: r.description,
                                source: String::new(),
                                published_date: None,
                            });
                        }
                    }
                }
            }
            if sources.len() > n_before {
                // Re-stream les sources élargies pour que le frontend mette à jour.
                let _ = tx
                    .send(AnswerSseEvent::Sources { sources: sources.clone() })
                    .await;
            }

            // Notes pour les follow-ups avec le pool de sources élargi.
            let mut sources_block2 = String::with_capacity(4096);
            for (i, s) in sources.iter().enumerate() {
                sources_block2
                    .push_str(&format!("[{}] {}\n{}\n{}\n\n", i + 1, s.title, s.link, s.snippet));
            }
            let n_total2 = sources.len();
            let fu_note_futures: Vec<_> = gaps
                .iter()
                .enumerate()
                .map(|(i, q)| {
                    generate_subquery_note(
                        provider,
                        engine_arc.as_ref(),
                        &provider_cfg,
                        &req.model,
                        base_sub_idx + i,
                        q,
                        &sources_block2,
                        n_total2,
                    )
                })
                .collect();
            let fu_notes_results = futures::future::join_all(fu_note_futures).await;
            for note_opt in fu_notes_results.into_iter().flatten() {
                let _ = tx
                    .send(AnswerSseEvent::Note {
                        subquery_idx: note_opt.subquery_idx,
                        content: note_opt.content.clone(),
                        source_indices: note_opt.source_indices.clone(),
                    })
                    .await;
                all_notes.push(note_opt);
            }
        }
    }

    // ── Phase cross-encoder rerank (BGE-reranker-v2-m3) ────────────────
    // Réordonne les sources par pertinence réelle (joint query+doc encoding)
    // AVANT le fan-out fetch. Impact : +28% NDCG@10, -35% hallucinations.
    if !sources.is_empty() && sources.len() > 1 {
        let rerank_start = std::time::Instant::now();
        let candidates: Vec<String> = sources
            .iter()
            .map(|s| format!("{} {}", s.title, s.snippet))
            .collect();
        if let Ok(ranked) = crate::reranker::rerank(&req.query, candidates, 0).await {
            let reranked: Vec<SearchResultItem> = ranked
                .into_iter()
                .map(|(_, idx)| sources[idx].clone())
                .collect();
            debug!(
                "🧬 answer cross-encoder rerank: {} sources en {}ms",
                reranked.len(),
                rerank_start.elapsed().as_millis()
            );
            sources = reranked;
        }
    }

    // ── Phase Extended RAG : fan-out fetch des top-K sources ───────────
    // Le LLM voit le CONTENU REEL des pages (3-4k chars), pas seulement les
    // snippets ~150 chars de websurfx. Aligné avec l'intention originelle de
    // AnswerDepth (voir handlers/sources_fetch.rs + memory/extended-rag-intent).
    //
    // - Fast     : K=0, snippets-only,  ~0s overhead
    // - Balanced : K=3, HTTP only,     ~1-3s
    // - Deep     : K=5, HTTP + V8 OK,  ~3-8s
    let enrichment_cfg = crate::handlers::sources_fetch::EnrichmentConfig::for_depth(depth_mode);
    let enriched = if enrichment_cfg.fetch_top_k > 0 && !sources.is_empty() {
        let _ = tx
            .send(AnswerSseEvent::Fetching {
                total: sources.len(),
                top_k: enrichment_cfg.fetch_top_k.min(sources.len()),
            })
            .await;
        emit_phase!("fetching", &format!(
            "Lecture du contenu réel de {} pages…",
            enrichment_cfg.fetch_top_k.min(sources.len())
        ));
        let (enriched, stats) = crate::handlers::sources_fetch::enrich_sources(
            sources.clone(),
            enrichment_cfg,
        ).await;
        let methods: Vec<&'static str> = enriched.iter().map(|e| e.fetch_method).collect();
        let _ = tx
            .send(AnswerSseEvent::SourcesEnriched {
                stats: stats.clone(),
                methods,
            })
            .await;
        enriched
    } else {
        sources
            .iter()
            .cloned()
            .map(|s| crate::handlers::sources_fetch::EnrichedSource {
                title: s.title,
                link: s.link,
                snippet: s.snippet,
                content: None,
                compressed: None,
                fetch_method: "snippet",
                fetch_ms: None,
                word_count: 0,
            })
            .collect()
    };

    check_cancel!();

    // ── Phase template (construction prompt RAG) ───────────────────────
    let template_start = std::time::Instant::now();
    let mut context = crate::handlers::sources_fetch::build_context_for_llm(&enriched);
    if enriched.is_empty() {
        context = String::from("(aucune source disponible — réponds sur tes connaissances générales)\n");
    }

    // Notes consolidées (mode deep) : injectées AVANT les sources brutes pour
    // donner au LLM de synthèse un contexte pré-mâché de qualité supérieure.
    let notes_block = if !all_notes.is_empty() {
        let mut s = String::with_capacity(2048);
        s.push_str("Notes de recherche par sous-question (déjà synthétisées) :\n");
        for n in &all_notes {
            s.push_str(&format!(
                "• Sous-question #{} — « {} »\n  {}\n  Sources utilisées : {:?}\n\n",
                n.subquery_idx + 1,
                n.query,
                n.content,
                n.source_indices
            ));
        }
        s
    } else {
        String::new()
    };

    let system_prompt = req.system_prompt.unwrap_or_else(|| {
        if deep_mode {
            "Tu es un analyste de recherche. À partir des sources web fournies, rédige un \
             rapport markdown STRUCTURÉ EN SECTIONS pour répondre exhaustivement à la question. \
             Utilise des titres `##` pour les sections principales (3 à 6 sections). \
             Commence par une section `## Synthèse` qui résume en 3-4 phrases la réponse. \
             Cite chaque source par son numéro entre crochets `[N]` à l'endroit où elle est utilisée. \
             Si les sources se contredisent, signale-le explicitement. \
             Termine par une section `## Limites` qui pointe les zones d'incertitude.\n\n\
             RÈGLE STRICTE : la première ligne de ta réponse DOIT être exactement `## Synthèse`. \
             AUCUN texte avant. AUCUN préambule, AUCUNE méta-réflexion, AUCUN récapitulatif des sources. \
             Interdits absolus : `Let me…`, `Now,…`, `I will structure…`, `First, I…`, \
             `Source 1:`, `Source 2:`, `Based on the provided sources…`. \
             Si tu écris quoi que ce soit avant `## Synthèse`, c'est un échec. \
             Commence directement par `## Synthèse`.".to_string()
        } else if matches!(depth_mode, crate::user_prefs::AnswerDepth::Fast) {
            // Prompt compact pour Fast mode : moins de tokens = prefill + decode plus rapides.
            "Réponds court et précis en 2-4 phrases. Cite les sources [N]. Pas de préambule.".to_string()
        } else {
            "Tu es un assistant factuel et direct. Tu reçois des extraits de pages web comme sources.\n\n\
             INSTRUCTIONS :\n\
             1. Lis TOUTES les sources fournies.\n\
             2. Réponds à la question en 3 à 8 phrases complètes et détaillées.\n\
             3. Chaque phrase doit contenir une information concrète issue des sources.\n\
             4. Cite les sources par leur numéro [N] après chaque affirmation.\n\
             5. Si les sources ne couvrent pas totalement la question, dis ce qui manque.\n\n\
             FORMAT :\n\
             - Pas de préambule type 'Selon les sources' ou 'Voici ce que j'ai trouvé'.\n\
             - Commence DIRECTEMENT par la réponse factuelle.\n\
             - Utilise des paragraphes si la réponse est longue.\n\
             - Termine par une phrase de synthèse si pertinent.\n\n\
             INTERDITS : `Let me`, `Now`, `I will`, `First`, `Based on`, réciter la liste des sources,\
             ou tout texte qui n'est pas la réponse elle-même.".to_string()
        }
    });
    let user_prompt = if deep_mode && all_queries.len() > 1 {
        format!(
            "Sous-questions de recherche (à couvrir TOUTES) :\n{queries}\n\n{notes}Sources web consolidées :\n{ctx}\n\nQuestion principale : {q}",
            queries = all_queries
                .iter()
                .enumerate()
                .map(|(i, q)| format!("{}. {}", i + 1, q))
                .collect::<Vec<_>>()
                .join("\n"),
            notes = notes_block,
            ctx = context,
            q = req.query
        )
    } else {
        format!(
            "Voici les extraits de pages web trouvés par la recherche :\n\n{}\n\n---\n\
             Question : {}\n\n\
             Réponds à la question en t'appuyant sur les sources ci-dessus. Sois précis et cite [N].",
            context, req.query
        )
    };
    let messages = vec![
        ("system".to_string(), system_prompt),
        ("user".to_string(), user_prompt),
    ];

    breakdown.template_ms = template_start.elapsed().as_millis() as u64;

    // ── Phase drafting (génération) ────────────────────────────────────
    emit_phase!("drafting", "Génération de la réponse…");

    let gen_start = std::time::Instant::now();
    let max_tokens = if matches!(depth_mode, crate::user_prefs::AnswerDepth::Fast) {
        req.max_output_tokens.min(150) as usize
    } else {
        req.max_output_tokens.min(4096) as usize
    };
    let temperature = req.temperature;
    let sources_n = sources.len();

    // Décode les images data:URIs (filtre silencieusement les invalides).
    let attached_images: Vec<AttachedImage> = req
        .images
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .filter_map(|uri| decode_data_uri(uri))
        .take(4) // hard cap : 4 images max par requête
        .collect();
    let has_images = !attached_images.is_empty();

    // Accumulateur du texte généré — alimenté en parallèle du SSE pour pouvoir
    // persister la réponse complète à la fin (permalink). Le sender SSE
    // continue de pousser chaque chunk au client sans attendre la fin.
    let answer_buf: Arc<std::sync::Mutex<String>> = Arc::new(std::sync::Mutex::new(String::new()));

    if provider == Provider::Local {
        // Branche locale : engine FFI oul-c. apply_chat_template + Engine::generate.
        let Some(engine_arc) = engine_arc else {
            let _ = tx
                .send(AnswerSseEvent::Error {
                    message: "Provider::Local mais engine non chargé".to_string(),
                })
                .await;
            return;
        };
        // Si on a des images, on injecte le marker `<image>` × N dans le
        // DERNIER message user (post chat-template, mtmd helper interprète).
        // En l'absence de mtmd, generate_with_images forward au path texte
        // standard et les markers seront ignorés (dégradation gracieuse).
        let messages_with_markers: Vec<(String, String)> = if has_images {
            let last_user_idx = messages.iter().rposition(|(r, _)| r == "user");
            messages
                .iter()
                .enumerate()
                .map(|(i, (r, c))| {
                    if last_user_idx == Some(i) {
                        let markers: String =
                            std::iter::repeat("<image>").take(attached_images.len()).collect();
                        (r.clone(), format!("{}\n{}", markers, c))
                    } else {
                        (r.clone(), c.clone())
                    }
                })
                .collect()
        } else {
            messages.clone()
        };

        // Vision mode (images attached) → temporairement indisponible avec le
        // scheduler continuous batching. Skip silencieux (réponse text-only
        // basée sur les sources web + l'historique de chat).
        if !attached_images.is_empty() {
            tracing::warn!(
                "answer streaming: images attachées ignorées (vision mmproj non bridgée au scheduler)"
            );
        }

        let prompt = crate::engine::apply_chat_template_for(&messages_with_markers, true, &req.model);

        let mut params = SamplingParams::default();
        params.temperature = temperature;
        let cancel_gen = cancel.clone();
        let gen_inner_start = std::time::Instant::now();
        let mut chunk_rx = match crate::engine::generate_text_stream_auto(
            &engine_arc,
            &prompt,
            max_tokens,
            params,
            cancel_gen,
        ) {
            Ok(rx) => rx,
            Err(e) => {
                let _ = tx
                    .send(AnswerSseEvent::Error { message: format!("inference: {}", e) })
                    .await;
                return;
            }
        };
        // Filtre `<think>...</think>` à la volée — les reasoning models
        // (Qwen3-Thinking, DeepSeek-R1) émettent le raisonnement avant la
        // réponse user-facing. Sans ce stripper, l'utilisateur voit le
        // chain-of-thought brut au lieu de la réponse propre.
        //
        // Pour les SLM non-thinking (LFM2.5-350M, LFM2.5-1.2B-Instruct),
        // on utilise le mode passthrough pour éviter le buffering inutile
        // (0-5s de latence supplémentaire au TTFS).
        let is_thinking = req.model.contains("Thinking") || req.model.contains("R1")
            || req.model.contains("QwQ") || req.model.contains("-think");
        let mut think_stripper = crate::utils::ThinkStripper::new();
        let mut scratch_stripper = if is_thinking {
            crate::utils::ScratchpadStripper::new()
        } else {
            crate::utils::ScratchpadStripper::passthrough()
        };
        while let Some(evt) = chunk_rx.recv().await {
            match evt {
                crate::engine::ChunkResult::Token(piece) => {
                    let post_think = think_stripper.feed(&piece);
                    if post_think.is_empty() {
                        continue;
                    }
                    let emitted = scratch_stripper.feed(&post_think);
                    if scratch_stripper.should_emit_start() {
                        if tx.send(AnswerSseEvent::AnswerStart).await.is_err() {
                            crate::middleware::inference_metrics::record_sse_drop("answer");
                            break;
                        }
                    }
                    if emitted.is_empty() {
                        continue;
                    }
                    if let Ok(mut b) = answer_buf.lock() {
                        b.push_str(&emitted);
                    }
                    if tx
                        .send(AnswerSseEvent::Chunk { text: emitted })
                        .await
                        .is_err()
                    {
                        crate::middleware::inference_metrics::record_sse_drop("answer");
                        break;
                    }
                }
                crate::engine::ChunkResult::Done(_) => {
                    // Flush think_stripper d'abord (peut produire du texte
                    // qui était bloqué derrière un `</think>` à cheval).
                    let trailing_think = think_stripper.flush();
                    if !trailing_think.is_empty() {
                        let emitted = scratch_stripper.feed(&trailing_think);
                        if scratch_stripper.should_emit_start() {
                            let _ = tx.send(AnswerSseEvent::AnswerStart).await;
                        }
                        if !emitted.is_empty() {
                            if let Ok(mut b) = answer_buf.lock() {
                                b.push_str(&emitted);
                            }
                            let _ = tx
                                .send(AnswerSseEvent::Chunk { text: emitted })
                                .await;
                        }
                    }
                    // Puis flush scratchpad : si on n'a jamais franchi le guard,
                    // on émet AnswerStart + le buffer nettoyé maintenant.
                    let trailing_scratch = scratch_stripper.flush();
                    if scratch_stripper.should_emit_start() {
                        let _ = tx.send(AnswerSseEvent::AnswerStart).await;
                    }
                    if !trailing_scratch.is_empty() {
                        if let Ok(mut b) = answer_buf.lock() {
                            b.push_str(&trailing_scratch);
                        }
                        let _ = tx
                            .send(AnswerSseEvent::Chunk { text: trailing_scratch })
                            .await;
                    }
                    break;
                }
                crate::engine::ChunkResult::Error(msg) => {
                    let _ = tx
                        .send(AnswerSseEvent::Error { message: msg })
                        .await;
                    return;
                }
            }
        }
        crate::middleware::inference_metrics::ENGINE_GENERATE_MS
            .observe(gen_inner_start.elapsed().as_millis() as f64);
    } else {
        // Branche distante : HTTP vers Cerebras/OpenAI/Anthropic.
        // ⚠ Le callback `on_token` est invoqué depuis l'async future de
        // `stream_chat_completion`, donc on NE peut PAS utiliser
        // `blocking_send` (panic en contexte async). On utilise `try_send`
        // — le channel a un buffer 256 et le consommateur SSE draine en
        // parallèle ; en pratique on ne devrait jamais saturer.
        let model_remote = provider.strip_prefix(&req.model);
        let tx_for_gen = tx.clone();
        let buf_for_gen = answer_buf.clone();
        let cancel_gen = cancel.clone();
        // Strippers partagés entre callback (push) et flush final.
        let is_thinking_remote = req.model.contains("Thinking") || req.model.contains("R1")
            || req.model.contains("QwQ") || req.model.contains("-think");
        let think_stripper = Arc::new(std::sync::Mutex::new(crate::utils::ThinkStripper::new()));
        let scratch_stripper = Arc::new(std::sync::Mutex::new(
            if is_thinking_remote {
                crate::utils::ScratchpadStripper::new()
            } else {
                crate::utils::ScratchpadStripper::passthrough()
            },
        ));
        let think_cb = think_stripper.clone();
        let scratch_cb = scratch_stripper.clone();
        let result = stream_chat_completion_mm(
            provider,
            &provider_cfg,
            &model_remote,
            &messages,
            &attached_images,
            max_tokens,
            temperature,
            move |chunk| {
                if cancel_gen.load(std::sync::atomic::Ordering::Relaxed) {
                    return false;
                }
                let post_think = match think_cb.lock() {
                    Ok(mut s) => s.feed(chunk),
                    Err(_) => String::new(),
                };
                if post_think.is_empty() {
                    return true;
                }
                let (emitted, emit_start) = match scratch_cb.lock() {
                    Ok(mut s) => {
                        let e = s.feed(&post_think);
                        let es = s.should_emit_start();
                        (e, es)
                    }
                    Err(_) => (String::new(), false),
                };
                if emit_start {
                    if tx_for_gen.try_send(AnswerSseEvent::AnswerStart).is_err() {
                        crate::middleware::inference_metrics::record_sse_drop("answer");
                        return false;
                    }
                }
                if emitted.is_empty() {
                    return true;
                }
                if let Ok(mut b) = buf_for_gen.lock() {
                    b.push_str(&emitted);
                }
                match tx_for_gen
                    .try_send(AnswerSseEvent::Chunk { text: emitted })
                {
                    Ok(_) => true,
                    Err(_) => {
                        crate::middleware::inference_metrics::record_sse_drop("answer");
                        false
                    }
                }
            },
        )
        .await;
        // Flush trailing content (en cas où le stream finit sans `</think>`
        // explicite à la fin, ou contenu post-`</think>` resté en buffer).
        // On drop les MutexGuards AVANT l'await — sinon le future n'est pas Send.
        let trailing_think = match think_stripper.lock() {
            Ok(mut s) => s.flush(),
            Err(_) => String::new(),
        };
        if !trailing_think.is_empty() {
            let (emitted, emit_start) = match scratch_stripper.lock() {
                Ok(mut s) => {
                    let e = s.feed(&trailing_think);
                    let es = s.should_emit_start();
                    (e, es)
                }
                Err(_) => (String::new(), false),
            };
            if emit_start {
                let _ = tx.send(AnswerSseEvent::AnswerStart).await;
            }
            if !emitted.is_empty() {
                if let Ok(mut b) = answer_buf.lock() {
                    b.push_str(&emitted);
                }
                let _ = tx
                    .send(AnswerSseEvent::Chunk { text: emitted })
                    .await;
            }
        }
        let (trailing_scratch, emit_start_final) = match scratch_stripper.lock() {
            Ok(mut s) => {
                let t = s.flush();
                let es = s.should_emit_start();
                (t, es)
            }
            Err(_) => (String::new(), false),
        };
        if emit_start_final {
            let _ = tx.send(AnswerSseEvent::AnswerStart).await;
        }
        if !trailing_scratch.is_empty() {
            if let Ok(mut b) = answer_buf.lock() {
                b.push_str(&trailing_scratch);
            }
            let _ = tx
                .send(AnswerSseEvent::Chunk { text: trailing_scratch })
                .await;
        }
        if let Err(e) = result {
            let _ = tx
                .send(AnswerSseEvent::Error {
                    message: format!("provider {:?}: {}", provider, e),
                })
                .await;
            return;
        }
    }

    breakdown.generate_ms = gen_start.elapsed().as_millis() as u64;
    breakdown.total_ms = start.elapsed().as_millis() as u64;

    // Récupère le texte généré tôt — utilisé par billing + permalink.
    let answer_text = answer_buf
        .lock()
        .map(|b| b.clone())
        .unwrap_or_default();

    // ── Billing : déduire le coût + log API via ApiLogger (fail-soft). ─
    // Cost = BYOK_ROUTING_FEE_EUR si used_byok, sinon tarif Standard/Pro selon provider+model.
    let cost = crate::byok::answer_cost_eur(&provider, &req.model, used_byok);
    if used_byok {
        crate::middleware::inference_metrics::record_byok_routing_fee(&provider, cost);
    }
    let input_toks = crate::utils::tokens::estimate_tokens(&req.query);
    let output_toks = crate::utils::tokens::estimate_tokens(&answer_text);
    if let Some(c) = claims.clone() {
        // Chemin nominal : Claims complets → ApiLogger débite credits + insert
        // api_logs avec api_key_id (utile pour dashboard `usage/keys`).
        crate::api_log::ApiLogger::log_usage(
            state.clone(),
            c,
            "/v1/answer".to_string(),
            input_toks,
            output_toks,
            breakdown.total_ms as i32,
            cost,
            200,
        );
    } else if let Some(uid) = owner_user_id.as_ref() {
        // Fallback : pas de Claims (legacy callers) → résolution user → org_id
        // et INSERT sans api_key_id. Log_usage exige Claims, on doit faire à la main.
        if let Some(org_id) = get_user_org(&state, uid.clone()).await {
            let _ = sqlx::query(
                "UPDATE organizations SET credits_remaining = credits_remaining - $1 \
                 WHERE id = $2 AND credits_remaining >= $1",
            )
            .bind(cost)
            .bind(org_id.clone())
            .execute(&state.db_pool)
            .await;
            let _ = sqlx::query(
                "INSERT INTO api_logs (organization_id, endpoint, input_tokens, output_tokens, latency_ms, cost, status_code) \
                 VALUES ($1, $2, $3, $4, $5, $6, $7)",
            )
            .bind(org_id.clone())
            .bind("/v1/answer")
            .bind(input_toks)
            .bind(output_toks)
            .bind(breakdown.total_ms as i32)
            .bind(cost)
            .bind(200i32)
            .execute(&state.db_pool)
            .await;
        }
    }

    // Persistance permalink (fail-soft : pas d'impact sur le stream si KO).
    let provider_str = match provider {
        Provider::Local => "local",
        Provider::Cerebras => "cerebras",
        Provider::OpenAI => "openai",
        Provider::Anthropic => "anthropic",
        Provider::Groq => "groq",
        Provider::Google => "google",
    };
    let permalink = if answer_text.is_empty() {
        None
    } else {
        match crate::handlers::permalink::store_answer(
            &state,
            &req.query,
            &answer_text,
            &sources,
            &req.model,
            provider_str,
            breakdown.total_ms,
            owner_user_id,
        )
        .await
        {
            Ok(slug) => Some(slug),
            Err(e) => {
                warn!("permalink store_answer (SSE) KO (ignoré): {}", e);
                crate::middleware::inference_metrics::record_permalink_error("insert_failed_sse");
                None
            }
        }
    };

    let _ = tx
        .send(AnswerSseEvent::Done {
            sources_count: sources_n,
            latency_ms: breakdown.total_ms,
            latency_breakdown: breakdown,
            permalink,
        })
        .await;
}

#[cfg(test)]
mod rerank_tests {
    use super::*;
    use crate::handlers::sources_fetch::EnrichedSource;

    /// Builder court pour fabriquer une source minimale en test.
    fn mk_source(title: &str) -> EnrichedSource {
        EnrichedSource {
            title: title.to_string(),
            link: format!("https://example.com/{}", title),
            snippet: String::new(),
            content: None,
            compressed: None,
            fetch_method: "snippet",
            fetch_ms: None,
            word_count: 0,
        }
    }

    #[test]
    fn rank_and_truncate_empty_input() {
        let (kept, indices) = rank_and_truncate(vec![], vec![], 8);
        assert!(kept.is_empty());
        assert!(indices.is_empty());
    }

    #[test]
    fn rank_and_truncate_single_source() {
        let sources = vec![mk_source("a")];
        let (kept, indices) = rank_and_truncate(vec![0.42], sources, 8);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].title, "a");
        assert_eq!(indices, vec![0]);
    }

    #[test]
    fn rank_and_truncate_top_k_larger_than_len() {
        let sources = vec![mk_source("a"), mk_source("b"), mk_source("c")];
        // scores [0.1, 0.9, 0.5] → ordre DESC = [1, 2, 0]
        let (kept, indices) = rank_and_truncate(vec![0.1, 0.9, 0.5], sources, 10);
        assert_eq!(kept.len(), 3);
        assert_eq!(indices, vec![1, 2, 0]);
        assert_eq!(kept[0].title, "b");
        assert_eq!(kept[1].title, "c");
        assert_eq!(kept[2].title, "a");
    }

    #[test]
    fn rank_and_truncate_normal_descending() {
        let sources = vec![
            mk_source("a"),
            mk_source("b"),
            mk_source("c"),
            mk_source("d"),
            mk_source("e"),
        ];
        // scores [0.1, 0.9, 0.5, 0.7, 0.2] → DESC = [1 (0.9), 3 (0.7), 2 (0.5), 4 (0.2), 0 (0.1)]
        let (kept, indices) = rank_and_truncate(vec![0.1, 0.9, 0.5, 0.7, 0.2], sources, 3);
        assert_eq!(kept.len(), 3);
        assert_eq!(indices, vec![1, 3, 2]);
        assert_eq!(kept[0].title, "b");
        assert_eq!(kept[1].title, "d");
        assert_eq!(kept[2].title, "c");
    }

    #[test]
    fn rank_and_truncate_nan_scores() {
        // Tous les scores NaN — total_cmp doit produire un ordre déterministe,
        // pas paniquer. On vérifie juste taille + pas de crash.
        let sources = vec![mk_source("a"), mk_source("b"), mk_source("c")];
        let scores = vec![f32::NAN, f32::NAN, f32::NAN];
        let (kept, indices) = rank_and_truncate(scores, sources, 2);
        assert_eq!(kept.len(), 2);
        assert_eq!(indices.len(), 2);
        // Les indices retournés doivent être valides (< 3) et distincts.
        for &i in &indices {
            assert!(i < 3, "indice hors-borne: {}", i);
        }
        assert_ne!(indices[0], indices[1], "indices doivent être distincts");
    }

    #[test]
    fn rank_and_truncate_ties() {
        // Scores égaux — pas de panique, taille respectée, indices valides.
        let sources = vec![mk_source("a"), mk_source("b"), mk_source("c")];
        let (kept, indices) = rank_and_truncate(vec![0.5, 0.5, 0.5], sources, 2);
        assert_eq!(kept.len(), 2);
        assert_eq!(indices.len(), 2);
        for &i in &indices {
            assert!(i < 3, "indice hors-borne: {}", i);
        }
        assert_ne!(indices[0], indices[1], "indices doivent être distincts");
    }
}

#[cfg(test)]
mod fuse_tests {
    use super::*;

    fn mk_item(link: &str) -> SearchResultItem {
        SearchResultItem {
            title: format!("title-{link}"),
            link: link.to_string(),
            snippet: format!("snippet-{link}"),
            source: String::new(),
            published_date: None,
        }
    }

    #[test]
    fn fuse_both_empty() {
        let (merged, seen) = fuse_sources_by_url(vec![], vec![]);
        assert!(merged.is_empty());
        assert!(seen.is_empty());
    }

    #[test]
    fn fuse_no_overlap_preserves_order() {
        let primary = vec![mk_item("a"), mk_item("b")];
        let secondary = vec![mk_item("c"), mk_item("d")];
        let (merged, seen) = fuse_sources_by_url(primary, secondary);
        assert_eq!(merged.len(), 4);
        assert_eq!(merged[0].link, "a");
        assert_eq!(merged[1].link, "b");
        assert_eq!(merged[2].link, "c");
        assert_eq!(merged[3].link, "d");
        assert_eq!(seen.len(), 4);
        for k in ["a", "b", "c", "d"] {
            assert!(seen.contains(k), "url manquante dans seen: {}", k);
        }
    }

    #[test]
    fn fuse_overlap_keeps_primary_entry() {
        // primary apporte `a`, secondary `b`, et "a" en doublon : on garde
        // l'entrée de primary (titre/snippet d'origine).
        let primary = vec![
            SearchResultItem {
                title: "primary-a".to_string(),
                link: "a".to_string(),
                snippet: "primary-snippet".to_string(),
                source: String::new(),
                published_date: None,
            },
        ];
        let secondary = vec![
            mk_item("b"),
            SearchResultItem {
                title: "secondary-a".to_string(),
                link: "a".to_string(),
                snippet: "secondary-snippet".to_string(),
                source: String::new(),
                published_date: None,
            },
        ];
        let (merged, seen) = fuse_sources_by_url(primary, secondary);
        assert_eq!(merged.len(), 2);
        // L'ordre : primary "a" en premier, puis "b" du secondary.
        assert_eq!(merged[0].link, "a");
        assert_eq!(merged[0].title, "primary-a", "doit garder l'entrée primary");
        assert_eq!(merged[1].link, "b");
        assert_eq!(seen.len(), 2);
    }

    #[test]
    fn fuse_handles_internal_duplicates_in_primary() {
        // primary lui-même contient des doublons → on ne garde que la 1ère
        // occurrence. Important quand le broad search renvoie 2x la même URL.
        let primary = vec![mk_item("a"), mk_item("a"), mk_item("b")];
        let (merged, seen) = fuse_sources_by_url(primary, vec![]);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].link, "a");
        assert_eq!(merged[1].link, "b");
        assert_eq!(seen.len(), 2);
    }

    #[test]
    fn fuse_handles_internal_duplicates_in_secondary() {
        let secondary = vec![mk_item("a"), mk_item("a"), mk_item("b")];
        let (merged, seen) = fuse_sources_by_url(vec![], secondary);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].link, "a");
        assert_eq!(merged[1].link, "b");
        assert!(seen.contains("a"));
        assert!(seen.contains("b"));
    }
}
