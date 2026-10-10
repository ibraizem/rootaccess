//! Handler WebSocket pour `/v1/answer/ws` — version bidirectionnelle de
//! `/v1/answer?stream=true`.
//!
//! Permet :
//!   1. Interruption en cours de génération (envoyer `{type:"stop"}`).
//!   2. Follow-up : continuer la conversation en réutilisant les sources
//!      déjà cherchées (skip la phase search → réponse en ~1s).
//!   3. Pipeline complet identique au SSE : même events (`phase`, `subquery`,
//!      `sources`, `note`, `gapcheck`, `chunk`, `done`, `error`).
//!
//! **Auth** : token JWT passé en query param `?token=<JWT>` car le navigateur
//! ne permet pas d'envoyer des headers custom sur la WebSocket. Validation
//! avant l'upgrade — un token invalide retourne 401 sans upgrade.
//!
//! **Protocole client → serveur** (JSON, un message par ligne) :
//! ```json
//! { "type": "start", "params": { "query": "...", "model": "...", ... } }
//! { "type": "stop" }
//! { "type": "follow_up", "params": { "query": "...", ... }, "reuse_sources": true }
//! ```

use crate::handlers::answer::{
    run_streaming_pipeline_with_options, AnswerSseEvent, CancelFlag,
};
use crate::handlers::conversations;
use crate::middleware::auth::{decode_token, Claims};
use crate::models::{AnswerRequest, AppState, SearchResultItem};
use crate::providers::Provider;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use futures::{SinkExt, StreamExt};
use secrecy::ExposeSecret;
use serde::Deserialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::{mpsc, Mutex as TokioMutex};
use tracing::warn;
use uuid::Uuid;

/// Métadonnées du turn en cours, alimentées par `dispatch_pipeline` au moment
/// du start/follow_up et consommées par la task forward au `Done` pour
/// persister dans `conversation_turns`.
#[derive(Clone)]
struct CurrentTurn {
    query: String,
    model: String,
    is_follow_up: bool,
    reused_sources: bool,
}

#[derive(Deserialize)]
pub struct WsAuthQuery {
    token: String,
    /// Format de sérialisation : `"json"` (défaut) ou `"msgpack"`. MessagePack
    /// est ~40% plus petit sur les gros chunks et ~3-5× plus rapide à parser
    /// côté browser. Côté serveur, c'est le même `AnswerSseEvent` ; seule
    /// l'encoding diffère (Text vs Binary). Le client peut envoyer ses
    /// commandes en MessagePack via Message::Binary aussi.
    #[serde(default = "default_wire")]
    wire: String,
}

fn default_wire() -> String { "json".to_string() }

/// Mode de transport WebSocket. Persisté par session (la négociation se fait
/// au handshake via `?wire=`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Wire {
    Json,
    Msgpack,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsClientCmd {
    /// Démarre une nouvelle génération. Annule toute génération en cours.
    /// Si `conversation_slug` est fourni, le 1er done sera append à cette
    /// conversation existante (au lieu de créer un nouveau thread).
    Start {
        params: AnswerRequest,
        #[serde(default)]
        conversation_slug: Option<String>,
    },
    /// Interrompt la génération en cours. Idempotent.
    Stop,
    /// Continue la conversation. Si `reuse_sources=true` (défaut), réutilise
    /// les sources de la dernière réponse — saute toute la phase search/RAG
    /// et va direct au drafting.
    FollowUp {
        params: AnswerRequest,
        #[serde(default = "default_reuse_sources")]
        reuse_sources: bool,
        /// Slug de la conv à laquelle attacher ce turn — requis quand la
        /// session WS vient d'être ouverte sur un thread existant (reload).
        #[serde(default)]
        conversation_slug: Option<String>,
    },
}

fn default_reuse_sources() -> bool {
    true
}

/// Handler principal : valide le token avant l'upgrade WebSocket.
pub async fn answer_ws_handler(
    State(state): State<Arc<AppState>>,
    Query(auth): Query<WsAuthQuery>,
    ws: WebSocketUpgrade,
) -> Response {
    let secret = state.config.jwt_secret.expose_secret().clone();
    let claims = match decode_token(&auth.token, &secret) {
        Ok(c) => c,
        Err(_) => {
            return (StatusCode::UNAUTHORIZED, "invalid token").into_response();
        }
    };
    let wire = match auth.wire.as_str() {
        "msgpack" | "mp" => Wire::Msgpack,
        _ => Wire::Json,
    };
    ws.on_upgrade(move |socket| handle_socket(state, claims, socket, wire))
}

/// Boucle principale de la session WebSocket.
async fn handle_socket(state: Arc<AppState>, claims: Claims, socket: WebSocket, wire: Wire) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (events_tx, mut events_rx) = mpsc::channel::<AnswerSseEvent>(1024);

    // ── État partagé entre la boucle réceptrice et la task forward ────
    // Sources de la dernière réponse — actualisées via la task forward dès
    // qu'un event `Sources` passe. Utilisé par les follow-ups pour skip search.
    let current_sources: Arc<TokioMutex<Vec<SearchResultItem>>> =
        Arc::new(TokioMutex::new(Vec::new()));
    // Cancel flag de la génération en cours (None si idle).
    let current_cancel: Arc<TokioMutex<Option<CancelFlag>>> = Arc::new(TokioMutex::new(None));
    // Conversation thread courant (None = pas encore créé pour cette session).
    let current_conversation: Arc<TokioMutex<Option<Uuid>>> = Arc::new(TokioMutex::new(None));
    // Métadonnées du turn en cours (Some pendant un run, None entre les runs).
    let current_turn: Arc<TokioMutex<Option<CurrentTurn>>> = Arc::new(TokioMutex::new(None));
    // Buffer accumulateur de la réponse en cours — clearé après chaque turn persisté.
    let answer_buf: Arc<TokioMutex<String>> = Arc::new(TokioMutex::new(String::new()));

    // ── Task forward : events_rx → ws_tx + persistance conversations ─
    let state_fw = state.clone();
    let claims_user_fw = claims.user_id.clone();
    let sources_fw = current_sources.clone();
    let conversation_fw = current_conversation.clone();
    let turn_fw = current_turn.clone();
    let answer_buf_fw = answer_buf.clone();
    let forward_task = tokio::spawn(async move {
        while let Some(ev) = events_rx.recv().await {
            // ── Side-effects par type d'event ─────────────────────────
            match &ev {
                AnswerSseEvent::Sources { sources } => {
                    *sources_fw.lock().await = sources.clone();
                }
                AnswerSseEvent::Chunk { text } => {
                    answer_buf_fw.lock().await.push_str(text);
                }
                AnswerSseEvent::Done { permalink, latency_ms, .. } => {
                    persist_turn(
                        &state_fw,
                        claims_user_fw.clone(),
                        &conversation_fw,
                        &turn_fw,
                        &sources_fw,
                        &answer_buf_fw,
                        permalink.as_deref(),
                        *latency_ms,
                        &mut ws_tx,
                        wire,
                    )
                    .await;
                }
                _ => {}
            }
            // ── Forward au client (toujours, après les side-effects) ──
            let msg = match wire {
                Wire::Json => match serde_json::to_string(&ev) {
                    Ok(s) => Message::Text(s),
                    Err(_) => continue,
                },
                Wire::Msgpack => match rmp_serde::to_vec_named(&ev) {
                    Ok(b) => Message::Binary(b),
                    Err(_) => continue,
                },
            };
            if ws_tx.send(msg).await.is_err() {
                break;
            }
        }
        let _ = ws_tx.send(Message::Close(None)).await;
    });

    // ── Boucle réceptrice : parse client cmds ───────────────────────
    while let Some(msg) = ws_rx.next().await {
        let msg = match msg {
            Ok(m) => m,
            Err(e) => {
                warn!("WS recv error: {}", e);
                break;
            }
        };
        // Mode mixte : on accepte Text JSON et Binary MessagePack quelle que
        // soit la wire négociée pour les RÉPONSES — utile si le client préfère
        // envoyer ses cmds en JSON même quand le serveur lui répond en mp.
        let cmd: WsClientCmd = match msg {
            Message::Text(t) => match serde_json::from_str(&t) {
                Ok(c) => c,
                Err(e) => {
                    warn!("WS bad JSON command: {}", e);
                    let _ = events_tx
                        .send(AnswerSseEvent::Error {
                            message: format!("commande invalide: {}", e),
                        })
                        .await;
                    continue;
                }
            },
            Message::Binary(bytes) => match rmp_serde::from_slice(&bytes) {
                Ok(c) => c,
                Err(e) => {
                    warn!("WS bad msgpack command: {}", e);
                    let _ = events_tx
                        .send(AnswerSseEvent::Error {
                            message: format!("commande msgpack invalide: {}", e),
                        })
                        .await;
                    continue;
                }
            },
            Message::Ping(_) | Message::Pong(_) => continue,
            Message::Close(_) => break,
        };

        match cmd {
            WsClientCmd::Start { params, conversation_slug } => {
                // Si conversation_slug fourni : attach à cette conv (le 1er done
                // sera append au thread existant). Sinon : reset = nouveau thread.
                let resolved = attach_conversation(
                    &state,
                    claims.user_id.clone(),
                    conversation_slug.as_deref(),
                )
                .await;
                *current_conversation.lock().await = resolved;
                *current_turn.lock().await = Some(CurrentTurn {
                    query: params.query.clone(),
                    model: params.model.clone(),
                    is_follow_up: resolved.is_some(),
                    reused_sources: false,
                });
                answer_buf.lock().await.clear();
                dispatch_pipeline(
                    &state,
                    &claims,
                    &events_tx,
                    &current_cancel,
                    params,
                    None,
                )
                .await;
            }
            WsClientCmd::Stop => {
                if let Some(c) = current_cancel.lock().await.as_ref() {
                    c.store(true, Ordering::SeqCst);
                }
            }
            WsClientCmd::FollowUp { params, reuse_sources, conversation_slug } => {
                // Si la session vient d'être ouverte sur un thread existant
                // (reload depuis ?conv=), conversation_slug est fourni → resolve.
                // Sinon on conserve le thread actuel (créé au 1er start).
                if conversation_slug.is_some() {
                    let resolved = attach_conversation(
                        &state,
                        claims.user_id.clone(),
                        conversation_slug.as_deref(),
                    )
                    .await;
                    if resolved.is_some() {
                        *current_conversation.lock().await = resolved;
                    }
                }
                let precomputed = if reuse_sources {
                    let snap = current_sources.lock().await.clone();
                    if snap.is_empty() {
                        None
                    } else {
                        Some(snap)
                    }
                } else {
                    None
                };
                *current_turn.lock().await = Some(CurrentTurn {
                    query: params.query.clone(),
                    model: params.model.clone(),
                    is_follow_up: true,
                    reused_sources: precomputed.is_some(),
                });
                answer_buf.lock().await.clear();
                dispatch_pipeline(
                    &state,
                    &claims,
                    &events_tx,
                    &current_cancel,
                    params,
                    precomputed,
                )
                .await;
            }
        }
    }

    // Cleanup : annule toute génération en cours puis arrête la task forward.
    if let Some(c) = current_cancel.lock().await.take() {
        c.store(true, Ordering::SeqCst);
    }
    drop(events_tx); // ferme le channel pour que forward_task termine
    let _ = forward_task.await;
}

/// Lance un nouveau pipeline (start ou follow_up). Annule la génération en
/// cours s'il y en a une, puis spawn la nouvelle.
async fn dispatch_pipeline(
    state: &Arc<AppState>,
    claims: &Claims,
    events_tx: &mpsc::Sender<AnswerSseEvent>,
    current_cancel: &Arc<TokioMutex<Option<CancelFlag>>>,
    params: AnswerRequest,
    precomputed: Option<Vec<SearchResultItem>>,
) {
    // Cancel previous run (idempotent).
    if let Some(prev) = current_cancel.lock().await.take() {
        prev.store(true, Ordering::SeqCst);
    }
    let cancel: CancelFlag = Arc::new(AtomicBool::new(false));
    *current_cancel.lock().await = Some(cancel.clone());

    let provider = Provider::detect(&params.model);
    let engine = if provider == Provider::Local {
        match state.acquire_engine_for(Some(&params.model)) {
            Ok(Some((picked, e))) => {
                if picked != params.model {
                    tracing::warn!("/answer/ws: model='{}' indispo → fallback '{}'", params.model, picked);
                }
                Some(e)
            }
            Ok(None) => None,
            Err(unknown) => {
                let available = state.available_models_snapshot().join(", ");
                let _ = events_tx
                    .send(AnswerSseEvent::Error {
                        message: format!(
                            "Modèle local '{}' inconnu. Disponibles : [{}]",
                            unknown, available
                        ),
                    })
                    .await;
                return;
            }
        }
    } else {
        state.acquire_engine()
    };
    // Provider Local nécessite un engine sauf en mode reuse (où le draft peut
    // tout de même réussir si engine_arc est None... non, le draft fait
    // toujours appel à un LLM. Donc : Local + engine None = erreur).
    if provider == Provider::Local && engine.is_none() {
        let _ = events_tx
            .send(AnswerSseEvent::Error {
                message: "Provider local mais aucun GGUF chargé. Utilisez un model distant.".to_string(),
            })
            .await;
        return;
    }

    let owner = Some(claims.user_id.clone());
    let claims_cl = Some(claims.clone());
    let tx_cl = events_tx.clone();
    let state_cl = state.clone();
    let start = std::time::Instant::now();
    tokio::spawn(async move {
        run_streaming_pipeline_with_options(
            state_cl, engine, provider, params, owner, claims_cl, start, tx_cl, cancel, precomputed,
        )
        .await;
    });
}

/// Résout un éventuel `conversation_slug` fourni par le client en UUID
/// validé (owner check). Renvoie `None` si slug absent / inexistant / non-owned.
async fn attach_conversation(
    state: &Arc<AppState>,
    user_id: String,
    slug: Option<&str>,
) -> Option<Uuid> {
    let s = slug?;
    match conversations::resolve_owned_conversation(state, s, user_id).await {
        Ok(opt) => opt,
        Err(e) => {
            warn!("attach_conversation: resolve KO ({}), ignored", e);
            None
        }
    }
}

/// Persiste un tour de conversation dans la base. Crée la conversation si
/// elle n'existe pas encore (premier `done` d'une session WS) — émet alors
/// un event `conversation_started` au client.
///
/// Fail-soft : toute erreur SQL est warnée et ignorée, la réponse principale
/// reste fonctionnelle pour le client.
#[allow(clippy::too_many_arguments)]
async fn persist_turn(
    state: &Arc<AppState>,
    user_id: String,
    conversation: &Arc<TokioMutex<Option<Uuid>>>,
    current_turn: &Arc<TokioMutex<Option<CurrentTurn>>>,
    sources: &Arc<TokioMutex<Vec<SearchResultItem>>>,
    answer_buf: &Arc<TokioMutex<String>>,
    answer_slug: Option<&str>,
    latency_ms: u64,
    ws_tx: &mut futures::stream::SplitSink<WebSocket, Message>,
    wire: Wire,
) {
    let meta = match current_turn.lock().await.take() {
        Some(m) => m,
        None => return, // nothing in flight (devrait pas arriver)
    };
    let answer_text = {
        let mut buf = answer_buf.lock().await;
        let s = buf.clone();
        buf.clear();
        s
    };
    if answer_text.trim().is_empty() {
        return; // probablement un interrupted
    }
    let srcs = sources.lock().await.clone();
    let provider_str = match Provider::detect(&meta.model) {
        Provider::Local => "local",
        Provider::Cerebras => "cerebras",
        Provider::OpenAI => "openai",
        Provider::Anthropic => "anthropic",
        Provider::Groq => "groq",
        Provider::Google => "google",
    };

    // 1. Récupère ou crée la conversation.
    let mut conv_lock = conversation.lock().await;
    let conv_id = if let Some(id) = *conv_lock {
        id
    } else {
        match conversations::start_conversation(state, Some(user_id), &meta.query, &meta.model).await {
            Ok((id, slug)) => {
                *conv_lock = Some(id);
                // Notifie le client que la conv vient d'être créée.
                let payload = serde_json::json!({
                    "event": "conversation_started",
                    "data": { "slug": slug }
                });
                let msg = match wire {
                    Wire::Json => Message::Text(payload.to_string()),
                    Wire::Msgpack => match rmp_serde::to_vec_named(&payload) {
                        Ok(b) => Message::Binary(b),
                        Err(_) => Message::Text(payload.to_string()),
                    },
                };
                let _ = ws_tx.send(msg).await;
                id
            }
            Err(e) => {
                warn!("conversation creation KO: {}", e);
                return;
            }
        }
    };
    drop(conv_lock);

    // 2. Append le turn.
    if let Err(e) = conversations::append_turn(
        state,
        conv_id,
        &meta.query,
        &answer_text,
        &srcs,
        &meta.model,
        provider_str,
        latency_ms,
        meta.is_follow_up,
        meta.reused_sources,
        answer_slug,
    )
    .await
    {
        warn!("conversation append_turn KO: {}", e);
    }
}
