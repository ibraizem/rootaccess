//! Handler /public/neuro-web/stream — RAG SSE (search + LLM synthèse).
//!
//! Pipeline événementiel :
//!   1. SSE `Status { message: "Recherche…" }`
//!   2. Websurfx → top sources
//!   3. SSE `Sources { sources: [...] }`
//!   4. SSE `Status { message: "Synthèse…" }`
//!   5. Engine::generate (FFI oul-c) avec callback → `AnswerChunk` par token
//!   6. SSE `Done { total_tokens }`
//!
//! Protocole SSE : `data: <JSON flat>` avec champ `event` discriminant.
//! Format identique pour `/public/neuro-web/chat` (cf. `chat.rs`).

use crate::engine::SamplingParams;
use crate::error::ApiError;
use crate::llm_slots::{BackendResolutionError, LlmBackend};
use crate::models::{AppState, SearchResultItem};
use crate::providers::{stream_chat_completion, Provider, ProviderConfig};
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
use serde::{Deserialize, Serialize};
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;

#[derive(Debug, Deserialize, Clone)]
pub struct NeuroWebMessage {
    pub role: String,
    pub content: String,
}

/// Body accepté en deux variantes :
///   - `{ "query": "...", "focus": "..." }` (forme legacy / one-shot)
///   - `{ "messages": [{role, content}, ...] }` (forme conversationnelle —
///     le dernier message `user` sert de query pour la recherche).
///
/// `focus` biaise la recherche Websurfx. Valeurs reconnues (sinon ignoré) :
///   - `"news"`        → suffixe `" news latest"` + `time_range("year")`
///   - `"academic"`    → suffixe `" research paper"` + retrait du time range
///   - `"code"`        → suffixe `" site:github.com OR site:stackoverflow.com"`
///   - `"reddit"`      → suffixe `" site:reddit.com"`
///   - `"finance"`     → suffixe `" market analysis"` + `time_range("month")`
#[derive(Debug, Deserialize)]
pub struct NeuroWebRequest {
    #[serde(default)]
    pub query: Option<String>,
    #[serde(default)]
    pub focus: Option<String>,
    #[serde(default)]
    pub messages: Option<Vec<NeuroWebMessage>>,
    /// Modèle local explicite (chargé via la console superadmin). None → default.
    #[serde(default)]
    pub model: Option<String>,
}

impl NeuroWebRequest {
    /// Extrait la query principale (dernier message user) + l'historique
    /// conversationnel à passer au chat template + le `focus` éventuel
    /// pour biaiser la recherche.
    fn into_query_and_history(self) -> Result<(String, Vec<(String, String)>, Option<String>), String> {
        let focus = self.focus.clone().filter(|s| !s.trim().is_empty());
        let (q, history) = Self::extract_query_and_history(self)?;
        Ok((q, history, focus))
    }

    fn extract_query_and_history(self) -> Result<(String, Vec<(String, String)>), String> {
        if let Some(msgs) = self.messages.filter(|m| !m.is_empty()) {
            let last_user = msgs
                .iter()
                .rev()
                .find(|m| m.role == "user")
                .ok_or_else(|| "messages: aucun message 'user'".to_string())?
                .content
                .clone();
            let history = msgs.into_iter().map(|m| (m.role, m.content)).collect();
            Ok((last_user, history))
        } else {
            let q = self.query.unwrap_or_default();
            if q.trim().is_empty() {
                return Err("query ou messages requis".to_string());
            }
            Ok((q.clone(), vec![("user".to_string(), q)]))
        }
    }
}

/// Évents SSE émis par les endpoints `/public/neuro-web/{stream,chat}`.
///
/// Format JSON flat : `#[serde(tag = "event")]` produit
/// `{"event": "AnswerChunk", "chunk": "..."}` (et non un wrapping `data`).
///
/// **Phases** : `Phase` permet au frontend d'afficher une timeline de progression
/// (planning → searching → drafting). `Status` est conservé pour la rétro-compat
/// (consommé par `Landing.tsx`) — `Phase` est la version structurée avec timing.
#[derive(Debug, Serialize, Clone)]
#[serde(tag = "event")]
pub enum SseEvent {
    /// Phase courante du pipeline (timeline UX). `name` ∈ {planning, searching, drafting}.
    /// `ms` = millisecondes depuis le début de la requête.
    Phase { name: String, message: String, ms: u64 },
    /// Message libre de statut (legacy — `Phase` recommandé pour les nouveaux clients).
    Status { message: String },
    Sources { sources: Vec<SearchResultItem> },
    /// Émis exactement UNE fois, juste avant le premier `AnswerChunk` nettoyé.
    /// Le frontend doit reset le buffer côté UI sur réception pour effacer un
    /// éventuel préambule CoT qui serait passé en avance (défense en profondeur).
    /// Aligné avec l'event `AnswerStart` du handler `/v1/answer`.
    AnswerStart,
    /// Chunk de réponse. `index` est `Some(i)` pour les endpoints batch
    /// (translate/rephrase stream) qui multiplexent N items en parallèle ; `None`
    /// pour les usages mono-stream (chat, answer, neuro_web).
    AnswerChunk {
        #[serde(skip_serializing_if = "Option::is_none")]
        index: Option<usize>,
        chunk: String,
    },
    /// Émis au début du stream pour un item de batch (translate/rephrase).
    /// `source_chars` est le nombre de caractères de la source pour cet item.
    ItemStart { index: usize, source_chars: usize },
    /// Émis à la fin du stream pour un item de batch. `text` est la version
    /// post-processée (strip preface/quotes) — le frontend doit remplacer le
    /// buffer live par cette valeur.
    ItemEnd { index: usize, text: String },
    /// Émis si un item de batch échoue mi-stream. Les autres items continuent.
    ItemError { index: usize, message: String },
    /// Fin de stream. `latency_ms` total + breakdown optionnel par phase.
    /// `total_characters`, `cost`, `cached` sont remplis uniquement pour les
    /// endpoints `/v1/translate/stream` et `/v1/rephrase/stream` (aligné sur
    /// `TranslateResponse.total_characters` / `RephraseResponse.total_characters`
    /// pour rester iso avec la version blocking). Sur ces endpoints,
    /// `latency_breakdown` reste `None` (pas de pipeline RAG multi-phases).
    Done {
        total_tokens: usize,
        #[serde(skip_serializing_if = "Option::is_none")]
        latency_ms: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        latency_breakdown: Option<LatencyBreakdown>,
        #[serde(skip_serializing_if = "Option::is_none")]
        total_characters: Option<usize>,
        #[serde(skip_serializing_if = "Option::is_none")]
        cost: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        cached: Option<bool>,
    },
    Error { message: String },
}

/// Latence par phase du pipeline RAG (millisecondes), émise dans `Done`.
#[derive(Debug, Default, Serialize, Clone)]
pub struct LatencyBreakdown {
    pub planning_ms: u64,
    pub search_ms: u64,
    pub template_ms: u64,
    pub generate_ms: u64,
    pub total_ms: u64,
}

#[derive(Debug, Serialize)]
pub struct ErrorBody {
    pub error: String,
    pub detail: String,
}

pub async fn neuro_web_stream(
    State(state): State<Arc<AppState>>,
    Json(req): Json<NeuroWebRequest>,
) -> Result<axum::response::Response, ApiError> {
    crate::llm_slots::validate_public_model_name(req.model.as_deref())?;

    // Résout le backend avec fallback Cerebras transparent quand les slots
    // locaux sont vides. Aligne le comportement public avec `/v1/answer`
    // (jamais 503 si la clé Cerebras admin est dispo).
    let backend = match crate::llm_slots::resolve_local_or_cerebras(&state, req.model.as_deref()) {
        Ok(b) => b,
        Err(BackendResolutionError::Unavailable) => {
            return Ok((
                StatusCode::SERVICE_UNAVAILABLE,
                Json(ErrorBody {
                    error: "engine_unavailable".to_string(),
                    detail: "Aucun modèle disponible. Réessayez plus tard.".to_string(),
                }),
            )
                .into_response());
        }
        Err(BackendResolutionError::UnknownModel(unknown)) => {
            return Ok((
                StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: "model_not_found".to_string(),
                    detail: format!(
                        "Modèle '{}' inconnu. {}",
                        unknown,
                        crate::llm_slots::public_models_help()
                    ),
                }),
            )
                .into_response());
        }
    };

    // Capture le nom du modèle AVANT que `req` soit consumé par
    // `into_query_and_history()` — sert au chat template par famille
    // (Llama-2/3, Mistral, Gemma, Phi-3, ChatML) côté path Local. Pour le
    // path Cerebras, le template est géré par le provider distant.
    let picked_model_name: String = match &backend {
        LlmBackend::Local { picked_name, .. } => picked_name.clone(),
        LlmBackend::Cerebras => String::new(),
    };

    let (query_text, history, focus) = match req.into_query_and_history() {
        Ok(v) => v,
        Err(detail) => {
            return Ok((
                StatusCode::BAD_REQUEST,
                Json(ErrorBody { error: "bad_request".to_string(), detail }),
            )
                .into_response());
        }
    };

    let (tx, rx) = mpsc::channel::<SseEvent>(1024);
    let search_client = state.search_client.clone();
    let route_mem = state.search_route_memory.clone();
    let start = std::time::Instant::now();

    tokio::spawn(async move {
        let mut breakdown = LatencyBreakdown::default();
        breakdown.planning_ms = start.elapsed().as_millis() as u64;

        // Phase searching — annonce structurée + Status legacy pour compat Landing.tsx.
        let searching_ms = start.elapsed().as_millis() as u64;
        let _ = tx
            .send(SseEvent::Phase {
                name: "searching".to_string(),
                message: "Recherche des sources web…".to_string(),
                ms: searching_ms,
            })
            .await;
        crate::middleware::inference_metrics::record_phase_latency(
            &crate::providers::Provider::Local,
            "searching",
            searching_ms,
        );
        let _ = tx
            .send(SseEvent::Status { message: "Recherche des sources…".to_string() })
            .await;

        let search_start = std::time::Instant::now();
        let (biased_query, focus_time_range) = apply_focus(&query_text, focus.as_deref());
        let mut q = SearchQuery::new(&biased_query).count(5);
        if let Some(tr) = focus_time_range {
            q = q.time_range(tr);
        }
        let sources_raw = match search_client.search(&q, Some(route_mem.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await {
            Ok(v) => v,
            Err(e) => {
                // Websurfx down ou unreachable : pas une erreur fatale, on
                // continue avec les connaissances générales du LLM. On émet un
                // `Status` informatif (et non `Error` qui serait affiché en
                // bandeau d'échec côté UI).
                tracing::warn!("Websurfx unreachable, fallback connaissances générales: {}", e);
                let _ = tx
                    .send(SseEvent::Status {
                        message: "Sources web indisponibles — réponse sur connaissances générales du modèle.".to_string(),
                    })
                    .await;
                Vec::new()
            }
        };

        let sources: Vec<SearchResultItem> = sources_raw
            .into_iter()
            .map(|r| SearchResultItem {
                title: r.title,
                link: r.url,
                snippet: r.description,
                source: String::new(),
                published_date: None,
            })
            .collect();
        breakdown.search_ms = search_start.elapsed().as_millis() as u64;

        // Cross-encoder rerank (BGE-reranker-v2-m3) — réordonne par pertinence
        let sources = if sources.len() > 1 {
            let candidates: Vec<String> = sources
                .iter()
                .map(|s| format!("{} {}", s.title, s.snippet))
                .collect();
            if let Ok(ranked) = crate::reranker::rerank(&query_text, candidates, 0).await {
                ranked.into_iter().map(|(_, idx)| sources[idx].clone()).collect()
            } else {
                sources
            }
        } else {
            sources
        };

        let _ = tx.send(SseEvent::Sources { sources: sources.clone() }).await;

        // Phase drafting (préparation prompt + génération).
        let template_start = std::time::Instant::now();
        let drafting_ms = start.elapsed().as_millis() as u64;
        let _ = tx
            .send(SseEvent::Phase {
                name: "drafting".to_string(),
                message: "Génération de la réponse…".to_string(),
                ms: drafting_ms,
            })
            .await;
        crate::middleware::inference_metrics::record_phase_latency(
            &crate::providers::Provider::Local,
            "drafting",
            drafting_ms,
        );
        let _ = tx
            .send(SseEvent::Status { message: "Synthèse en cours…".to_string() })
            .await;

        // Construit le bloc `Sources` injecté en system message, puis ré-écrit
        // l'historique : on remplace le dernier message user par
        // `Sources:\n…\nQuestion : <query>` pour que le LLM voit le contexte
        // RAG sans perdre la mémoire conversationnelle.
        let mut context = String::new();
        for (i, s) in sources.iter().enumerate() {
            context.push_str(&format!(
                "[{}] {}\n{}\n{}\n\n",
                i + 1,
                s.title,
                s.link,
                s.snippet
            ));
        }
        if context.is_empty() {
            context.push_str("(aucune source — réponds sur tes connaissances)\n");
        }

        let mut messages: Vec<(String, String)> = Vec::with_capacity(history.len() + 1);
        // Prompt durci : interdit tout préambule chain-of-thought visible
        // (Let me…, Now…, I will…, First, I…, Source N:…, Based on the
        // provided sources…). Force la 1re ligne à être un heading markdown
        // pour donner un signal de démarrage propre au ScratchpadStripper.
        // Aligné avec le system prompt de `/v1/answer`.
        messages.push((
            "system".to_string(),
            "Tu réponds à la question en t'appuyant sur les sources fournies. \
             Cite chaque source par son numéro [N]. Sois concis et factuel.\n\n\
             RÈGLES IMPÉRATIVES :\n\
             - N'écris JAMAIS de préambule type \"Let me…\", \"Now…\", \"I will…\", \
             \"First, I…\", \"Based on the provided sources:\", \"Source N: …\" \
             (énumération avant la réponse).\n\
             - N'explique pas ce que tu vas faire. Écris directement la réponse.\n\
             - La PREMIÈRE ligne de ta réponse DOIT être un titre markdown \
             (`## Titre`) qui résume la question.\n\
             - Cite les sources inline `[1]`, `[2]`, … aux endroits pertinents."
                .to_string(),
        ));
        // Recopie l'historique sans toucher au contenu, sauf le DERNIER user
        // qu'on enrichit avec le bloc Sources.
        let last_user_idx = history.iter().rposition(|(r, _)| r == "user");
        for (idx, (role, content)) in history.into_iter().enumerate() {
            if Some(idx) == last_user_idx {
                messages.push((
                    role,
                    format!("Sources :\n{}\nQuestion : {}", context, content),
                ));
            } else {
                messages.push((role, content));
            }
        }

        breakdown.template_ms = template_start.elapsed().as_millis() as u64;

        let gen_start = std::time::Instant::now();
        let cancel = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let mut total_tokens: usize = 0;
        let mut errored = false;
        let mut err_msg = String::new();

        // Strippers `<think>` + scratchpad communs aux deux backends.
        // Local : on consomme `ChunkResult` séquentiellement, donc pas besoin
        //         de Mutex.
        // Cerebras : la closure `on_token` est appelée depuis l'async future
        //            de `stream_chat_completion`, on partage donc les
        //            strippers via `Arc<Mutex<_>>` entre la closure et le
        //            flush final.
        match backend {
            LlmBackend::Local { scheduler, .. } => {
                let prompt =
                    crate::engine::apply_chat_template_for(&messages, true, &picked_model_name);
                let params = SamplingParams::default();
                let mut chunk_rx = match crate::engine::generate_text_stream_auto(
                    &scheduler,
                    &prompt,
                    1024,
                    params,
                    cancel,
                ) {
                    Ok(rx) => rx,
                    Err(e) => {
                        let _ = tx
                            .send(SseEvent::Error {
                                message: format!("inference: {}", e),
                            })
                            .await;
                        return;
                    }
                };
                let mut think_stripper = crate::utils::ThinkStripper::new();
                // neuro_web sert les SLM locaux (ra_rapide etc.) — pas de
                // CoT à stripper, on utilise le passthrough pour minimiser le TTFS.
                let mut scratch_stripper = crate::utils::ScratchpadStripper::passthrough();
                while let Some(evt) = chunk_rx.recv().await {
                    match evt {
                        crate::engine::ChunkResult::Token(piece) => {
                            let post_think = think_stripper.feed(&piece);
                            if post_think.is_empty() {
                                continue;
                            }
                            let emitted = scratch_stripper.feed(&post_think);
                            if scratch_stripper.should_emit_start() {
                                if tx.send(SseEvent::AnswerStart).await.is_err() {
                                    crate::middleware::inference_metrics::record_sse_drop(
                                        "neuro_web",
                                    );
                                    return;
                                }
                            }
                            if emitted.is_empty() {
                                continue;
                            }
                            if tx
                                .send(SseEvent::AnswerChunk { index: None, chunk: emitted })
                                .await
                                .is_err()
                            {
                                crate::middleware::inference_metrics::record_sse_drop("neuro_web");
                                return;
                            }
                        }
                        crate::engine::ChunkResult::Done(n) => {
                            total_tokens = n;
                            let trailing_think = think_stripper.flush();
                            if !trailing_think.is_empty() {
                                let emitted = scratch_stripper.feed(&trailing_think);
                                if scratch_stripper.should_emit_start() {
                                    let _ = tx.send(SseEvent::AnswerStart).await;
                                }
                                if !emitted.is_empty() {
                                    let _ = tx
                                        .send(SseEvent::AnswerChunk {
                                            index: None,
                                            chunk: emitted,
                                        })
                                        .await;
                                }
                            }
                            let trailing_scratch = scratch_stripper.flush();
                            if scratch_stripper.should_emit_start() {
                                let _ = tx.send(SseEvent::AnswerStart).await;
                            }
                            if !trailing_scratch.is_empty() {
                                let _ = tx
                                    .send(SseEvent::AnswerChunk {
                                        index: None,
                                        chunk: trailing_scratch,
                                    })
                                    .await;
                            }
                            break;
                        }
                        crate::engine::ChunkResult::Error(msg) => {
                            errored = true;
                            err_msg = msg;
                            break;
                        }
                    }
                }
            }
            LlmBackend::Cerebras => {
                let think_stripper = Arc::new(std::sync::Mutex::new(
                    crate::utils::ThinkStripper::new(),
                ));
                let scratch_stripper = Arc::new(std::sync::Mutex::new(
                    crate::utils::ScratchpadStripper::new(),
                ));
                let token_count = Arc::new(std::sync::atomic::AtomicUsize::new(0));

                let tx_cb = tx.clone();
                let think_cb = think_stripper.clone();
                let scratch_cb = scratch_stripper.clone();
                let token_cb = token_count.clone();
                let cancel_cb = cancel.clone();

                let cfg = ProviderConfig::from_env();
                let result = stream_chat_completion(
                    Provider::Cerebras,
                    &cfg,
                    "gpt-oss-120b",
                    &messages,
                    1024,
                    0.7,
                    move |chunk| {
                        if cancel_cb.load(std::sync::atomic::Ordering::Relaxed) {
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
                        if emit_start
                            && tx_cb.try_send(SseEvent::AnswerStart).is_err()
                        {
                            crate::middleware::inference_metrics::record_sse_drop("neuro_web");
                            return false;
                        }
                        if emitted.is_empty() {
                            return true;
                        }
                        token_cb.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        match tx_cb
                            .try_send(SseEvent::AnswerChunk { index: None, chunk: emitted })
                        {
                            Ok(_) => true,
                            Err(_) => {
                                crate::middleware::inference_metrics::record_sse_drop(
                                    "neuro_web",
                                );
                                false
                            }
                        }
                    },
                )
                .await;

                let trailing_think = match think_stripper.lock() {
                    Ok(mut s) => s.flush(),
                    Err(_) => String::new(),
                };
                if !trailing_think.is_empty() {
                    let (emitted, emit_start) = match scratch_stripper.lock() {
                        Ok(mut s) => (s.feed(&trailing_think), s.should_emit_start()),
                        Err(_) => (String::new(), false),
                    };
                    if emit_start {
                        let _ = tx.send(SseEvent::AnswerStart).await;
                    }
                    if !emitted.is_empty() {
                        let _ = tx
                            .send(SseEvent::AnswerChunk { index: None, chunk: emitted })
                            .await;
                    }
                }
                let (trailing_scratch, emit_start_final) = match scratch_stripper.lock() {
                    Ok(mut s) => (s.flush(), s.should_emit_start()),
                    Err(_) => (String::new(), false),
                };
                if emit_start_final {
                    let _ = tx.send(SseEvent::AnswerStart).await;
                }
                if !trailing_scratch.is_empty() {
                    let _ = tx
                        .send(SseEvent::AnswerChunk {
                            index: None,
                            chunk: trailing_scratch,
                        })
                        .await;
                }
                match result {
                    Ok(_) => {
                        total_tokens =
                            token_count.load(std::sync::atomic::Ordering::Relaxed);
                    }
                    Err(e) => {
                        errored = true;
                        err_msg = format!("cerebras: {}", e);
                    }
                }
            }
        }

        crate::middleware::inference_metrics::ENGINE_GENERATE_MS
            .observe(gen_start.elapsed().as_millis() as f64);
        breakdown.generate_ms = gen_start.elapsed().as_millis() as u64;
        breakdown.total_ms = start.elapsed().as_millis() as u64;

        if errored {
            let _ = tx.send(SseEvent::Error { message: err_msg }).await;
        } else {
            let _ = tx
                .send(SseEvent::Done {
                    total_tokens,
                    latency_ms: Some(breakdown.total_ms),
                    latency_breakdown: Some(breakdown),
                    total_characters: None,
                    cost: None,
                    cached: None,
                })
                .await;
        }
    });

    let stream = ReceiverStream::new(rx).map(|ev| {
        let json = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".to_string());
        Ok::<_, Infallible>(Event::default().data(json))
    });

    Ok(Sse::new(stream).keep_alive(KeepAlive::default()).into_response())
}

/// Biais la query selon le `focus` demandé. Retourne `(query_biased, time_range_optionnel)`.
/// Si `focus` non reconnu ou absent, renvoie la query inchangée.
fn apply_focus(query: &str, focus: Option<&str>) -> (String, Option<String>) {
    let f = match focus.map(|s| s.trim().to_lowercase()) {
        Some(f) if !f.is_empty() => f,
        _ => return (query.to_string(), None),
    };
    match f.as_str() {
        "news"     => (format!("{query} news latest"), Some("year".to_string())),
        "academic" => (format!("{query} research paper"), None),
        "code"     => (format!("{query} site:github.com OR site:stackoverflow.com"), None),
        "reddit"   => (format!("{query} site:reddit.com"), None),
        "finance"  => (format!("{query} market analysis"), Some("month".to_string())),
        _          => (query.to_string(), None),
    }
}

#[cfg(test)]
mod sse_event_tests {
    use super::*;

    #[test]
    fn answer_start_serializes_with_event_tag_only() {
        // Variant unit → uniquement le champ tag, pas de payload.
        // Aligné avec `/v1/answer` qui émet `{"event": "AnswerStart"}`.
        let ev = SseEvent::AnswerStart;
        let json = serde_json::to_string(&ev).unwrap();
        assert_eq!(json, r#"{"event":"AnswerStart"}"#);
    }

    #[test]
    fn item_start_serializes_with_event_tag_and_index() {
        let ev = SseEvent::ItemStart { index: 2, source_chars: 1234 };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""event":"ItemStart""#));
        assert!(json.contains(r#""index":2"#));
        assert!(json.contains(r#""source_chars":1234"#));
    }

    #[test]
    fn item_end_serializes_text() {
        let ev = SseEvent::ItemEnd { index: 0, text: "bonjour".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert_eq!(
            json,
            r#"{"event":"ItemEnd","index":0,"text":"bonjour"}"#
        );
    }

    #[test]
    fn item_error_serializes_message() {
        let ev = SseEvent::ItemError { index: 1, message: "timeout".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""event":"ItemError""#));
        assert!(json.contains(r#""message":"timeout""#));
    }

    #[test]
    fn answer_chunk_omits_index_when_none() {
        let ev = SseEvent::AnswerChunk { index: None, chunk: "x".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert_eq!(json, r#"{"event":"AnswerChunk","chunk":"x"}"#);
    }

    #[test]
    fn answer_chunk_includes_index_when_some() {
        let ev = SseEvent::AnswerChunk { index: Some(3), chunk: "y".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""index":3"#));
        assert!(json.contains(r#""chunk":"y""#));
    }

    #[test]
    fn done_omits_translate_specific_fields_when_none() {
        let ev = SseEvent::Done {
            total_tokens: 42,
            latency_ms: Some(100),
            latency_breakdown: None,
            total_characters: None,
            cost: None,
            cached: None,
        };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""total_tokens":42"#));
        assert!(json.contains(r#""latency_ms":100"#));
        assert!(!json.contains("total_characters"));
        assert!(!json.contains("\"cost\""));
        assert!(!json.contains("\"cached\""));
    }

    #[test]
    fn done_includes_translate_specific_fields_when_some() {
        let ev = SseEvent::Done {
            total_tokens: 0,
            latency_ms: Some(50),
            latency_breakdown: None,
            total_characters: Some(1500),
            cost: Some(0.0075),
            cached: Some(false),
        };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""total_characters":1500"#));
        assert!(json.contains(r#""cost":0.0075"#));
        assert!(json.contains(r#""cached":false"#));
    }
}
