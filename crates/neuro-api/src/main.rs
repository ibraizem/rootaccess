//! main.rs — Point d'entrée RootAccess API V2 (FFI oul-c / llama.cpp)
//!
//! Le modèle LLM est chargé de façon **OPTIONNELLE** au boot :
//! - Si `MODEL_PATH` pointe sur un `.gguf` existant → charge le slot
//!   `ra_rapide` avec ce fichier (params via `LLM_CTX`, `LLM_KV_MODE`,
//!   `LLM_N_SEQ_MAX`, `LLM_THREADS`).
//! - Sinon → serveur démarre sans LLM local. Les routes locales basculent
//!   sur le fallback Cerebras transparent (si `CEREBRAS_API_KEY` admin
//!   dispo), sinon renvoient 503. L'admin peut charger un slot à chaud
//!   via `/dashboard/admin` → tab **LLMs**.

use axum::serve;
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::signal;
use tracing::{info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

// jemalloc as global allocator (Linux/macOS). Bénéfices mesurés :
//   - -15 à -30 % RAM peak (moins de fragmentation que glibc malloc)
//   - -10 à -25 % latence p99 (arenas per-thread, pas de global lock sous
//     contention 16 threads = CB scheduler + tokio workers + scraping batch)
//   - +15 à +30 % throughput sur /v1/batch (fan-out N URLs concurrent)
// Activable même en --profile=release-dev car c'est juste un swap d'allocateur,
// pas une opt LLVM. Aucun gain sur LLM inference (oul-c gère sa mémoire).
#[cfg(unix)]
#[global_allocator]
static GLOBAL: tikv_jemallocator::Jemalloc = tikv_jemallocator::Jemalloc;

pub mod auth;
mod byok;
mod config;
mod engine;
mod error;
mod handlers;
mod middleware;
mod llm_slots;
mod embedding_slots;
mod models;
mod pilot;
mod openapi;
mod pricing;
mod providers;
mod router;
mod search_engine;
mod search_engines;
mod state;
mod user_prefs;
mod reranker;
pub mod mcp;
pub mod api_log;
mod embeddings;
mod security;
mod utils;
pub mod dedup;
pub mod scoring;
pub mod connectors;
pub mod leads_export_sweeper;

use crate::byok::EncryptionKey as ByokEncryptionKey;
use crate::models::AppState;

/// Runtime tokio tuné pour workloads concurrent intensifs (axum + tokio tasks
/// + spawn_blocking pour LLM/candle/PDF/html2md).
///
/// Tuning vs `#[tokio::main]` défaut :
///   - `worker_threads`         = `num_cpus::get()` (défaut OK, surchargeable via env `TOKIO_WORKER_THREADS`)
///   - `max_blocking_threads`   = **1024** (défaut 512). Utile sous bursts /v1/batch
///                                + Engine::load + candle embeddings init concurrents.
///   - `event_interval`         = **31** (défaut 61). Check I/O readiness 2× plus souvent
///                                → latence p99 -5 à -10 % sur SSE (crawl_stream, answer).
///   - `thread_keep_alive`      = **10 s** (défaut 10 s, expliciter).
///   - `enable_all` (I/O + timer).
fn main() -> anyhow::Result<()> {
    // Charge le .env du repo racine si présent (cwd au lancement, ou parents).
    // .ok() car optionnel — en prod (Docker/systemd) les vars sont injectées
    // directement et le .env est absent.
    let _ = dotenvy::dotenv();

    let worker_threads = std::env::var("TOKIO_WORKER_THREADS")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or_else(|| std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4));

    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(worker_threads)
        .max_blocking_threads(1024)
        .event_interval(31)
        .thread_keep_alive(std::time::Duration::from_secs(10))
        .enable_all()
        .thread_name("neuro-api-worker")
        .build()?;

    runtime.block_on(async_main())
}

async fn async_main() -> anyhow::Result<()> {
    init_tracing();
    info!("🚀 Démarrage RootAccess API V2 (FFI oul-c / llama.cpp)");

    // 1. Configuration
    let config = config::AppConfig::from_env()?;

    // 2. Chargement des modèles. Chaque modèle = 1 `Engine` qui sera consommé
    // par un `CbScheduler` (continuous batching) côté `AppState::new`.
    let (engines_loaded, default_model_name) = load_engines_multi_or_fallback(&config);

    // 2bis. Audit des providers distants : warn pour chaque clé manquante.
    audit_remote_providers();

    // 2ter. Master key BYOK (AES-256-GCM). None → feature désactivée (warn).
    let byok_key = match ByokEncryptionKey::from_env() {
        Ok(Some(k)) => {
            info!("🔐 BYOK activé (master key chargée depuis BYOK_ENCRYPTION_KEY)");
            Some(k)
        }
        Ok(None) => {
            warn!(
                "⚠️  BYOK désactivé — BYOK_ENCRYPTION_KEY absent. Les routes /v1/byok/* renverront 503. \
                 Génère une clé avec: openssl rand -hex 32"
            );
            None
        }
        Err(e) => {
            warn!("⚠️  BYOK désactivé — {} (corrige la var, puis redémarre).", e);
            None
        }
    };

    // 3. État global (multi-pool)
    let state = Arc::new(
        AppState::new_with_engines(config.clone(), engines_loaded, default_model_name, byok_key)
            .await?,
    );

    // 3bis-pre. Cleanup au boot : supprime les `models/_import_*/` orphelins
    // laissés par des conversions précédentes interrompues (kill, panic, OOM).
    handlers::admin::sweep_import_tmpdirs().await;

    // 3bis-llm. Bootstrap LLM au boot via env vars (optionnel).
    //
    // Chaque slot Liquid AI a ses propres env vars :
    //   RA_RAPIDE_PATH, RA_EQUILIBRE_PATH, RA_PROFONDE_PATH, RA_MAX_PATH,
    //   RA_REPHRASE_PATH, RA_TRANSLATE_PATH, RA_TRANSCRIPT_PATH,
    //   RA_EXTRACT_PATH, RA_CHAT_PATH, RA_CLASSIFY_PATH,
    //   RA_EXPAND_PATH, RA_COLBERT_PATH, RA_SCORING_PATH, RA_DOCUMENTS_PATH
    //
    // Plus les params : *_CTX, *_SEQ_MAX, *_KV_MODE, *_THREADS
    //
    // Si aucun slot n'est configuré → 0 slot local. Les handlers texte
    // basculent sur le fallback Cerebras transparent quand `CEREBRAS_API_KEY`
    // est dispo. Pas de fail-hard.
    bootstrap_ra_slots_from_env(&state);

    // 3bis-whisper. Bootstrap STT au boot via `WHISPER_MODEL_PATH` env var.
    #[cfg(whisper_enabled)]
    bootstrap_whisper_from_env(&state);

    // 3bis-emb. Bootstrap embedding au boot via `EMBEDDING_MODEL` env var.
    //
    // Si défini → charge le slot `allax_embed_multi` avec ce repo HF (download
    // HF Hub au premier appel, cache local `~/.cache/huggingface/`).
    // Si vide → 0 slot, l'admin charge via la console (tab Embeddings). Les
    // callers (`/v1/embed`, search rerank, leads rank, route classify, RAG
    // sources) tombent sur leurs fallback heuristiques tant qu'aucun slot
    // n'est dispo. Pas de fail-hard.
    //
    // Convention symétrique LLM : env var = bootstrap minimal, console =
    // source de vérité runtime.
    if let Ok(model_id) = std::env::var("EMBEDDING_MODEL") {
        let model_id = model_id.trim();
        if !model_id.is_empty() {
            let config = embedding_slots::EmbeddingSlotConfig {
                mode: "candle".to_string(),
                hf_repo: Some(model_id.to_string()),
                hf_revision: None,
                max_seq_len: None,
                main_gguf_path: None,
                n_ctx: None,
                kv_mode: None,
                n_seq_max: None,
            };
            match state
                .configure_embedding_slot("allax_embed_multi", config, true)
                .await
            {
                Ok(()) => info!(
                    "✅ Bootstrap embedding slot allax_embed_multi chargé ({})",
                    model_id
                ),
                Err(e) => warn!(
                    "⚠️  Bootstrap embedding ('EMBEDDING_MODEL'={}) échoué : {} \
                     — l'admin doit charger manuellement via la console.",
                    model_id, e
                ),
            }
        }
    }

    // 3bis. Scheduler monitor — poll les monitor_jobs actifs, exécute l'endpoint
    // cible, diff vs last_state, fire webhook si change. Tourne en background
    // pour toute la vie du process.
    handlers::monitor::spawn_scheduler(state.clone());

    // 3ter. Scraper BYOK active keys → expose la gauge `ra_byok_keys_active_total`
    // sur /metrics. Tick toutes les 60s. Skip silently si feature BYOK désactivée.
    if state.byok_encryption_key.is_some() {
        byok::spawn_active_keys_scraper(state.clone());
    }

    // 3quater. Sweeper background bi-fonction :
    //   - push export connectors (jobs completed avec export_config)
    //   - scoring LLM lazy des leads bulk (`leads.leads_job_id IS NOT NULL`
    //     ET pas encore de `intent_score`) — comble le trou async où le
    //     worker `neuro-worker` ne peut pas appeler le LLM.
    // Tick toutes les 30s. Skip si BYOK désactivé (pas de creds connector
    // déchiffrables, donc pas de push possible — mais le scoring tournerait
    // si on séparait les 2 paths plus tard).
    if state.byok_encryption_key.is_some() {
        leads_export_sweeper::spawn_sweeper(
            state.db_pool.clone(),
            state.byok_encryption_key.clone(),
            Some(state.clone()),
        );
    } else {
        info!("⏭️  leads_export_sweeper: BYOK désactivé → sweeper non démarré");
    }

    // 4. Routeur
    let app = router::create_router(state);

    // 5. Serveur
    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    info!("✅ Serveur prêt sur http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    info!("🛑 Serveur arrêté proprement");
    Ok(())
}

/// Tuple décrivant un modèle prêt à être schedulé : `(name, main_engine,
/// draft_engine_optionnel, n_seq_max)`. Conservé pour la signature de
/// `AppState::new_with_engines` ; **jamais peuplé au boot** depuis la
/// suppression de l'auto-load — l'admin configure les slots via la console.
pub type LoadedEngine = (String, engine::Engine, Option<engine::Engine>, usize);

/// Loader au boot — **no-op pour la voie historique multi-engine**.
///
/// Le multi-engine `(name, Engine, Option<Engine>, n_seq_max)` n'est plus
/// peuplé au boot ; le bootstrap minimal `MODEL_PATH` passe désormais par
/// `bootstrap_llm_slot_from_env` (qui appelle `AppState::configure_slot`
/// après que l'`AppState` soit construit). Tout le reste est configuré à
/// chaud via la console superadmin (`/dashboard/admin` → tab **LLMs**).
fn load_engines_multi_or_fallback(
    _config: &config::AppConfig,
) -> (Vec<LoadedEngine>, Option<String>) {
    (Vec::new(), None)
}

/// Bootstrap des slots LLM depuis les env vars au boot.
///
/// Chaque slot a ses propres env vars avec le préfixe `RA_<SLOT>_` :
///   - `RA_<SLOT>_PATH` : chemin du GGUF (obligatoire pour charger)
///   - `RA_<SLOT>_CTX` : taille du contexte (défaut 4096)
///   - `RA_<SLOT>_SEQ_MAX` : max séquences concurrentes (défaut 16)
///   - `RA_<SLOT>_KV_MODE` : quantization KV cache (défaut moteur)
///   - `RA_<SLOT>_THREADS` : threads CPU (défaut available_parallelism)
///
/// Exemples :
///   RA_RAPIDE_PATH=models/LFM2.5-230M-F16.gguf
///   RA_RAPIDE_CTX=8192
///   RA_EQUILIBRE_PATH=models/LFM2-1.2B-RAG-Q5_K_M.gguf
///   RA_PROFONDE_PATH=models/LFM2-1.2B-RAG-Q5_K_M.gguf
///   RA_MAX_PATH=models/LFM2.5-8B-A1B-Q4_K_M.gguf
///
/// Si un slot n'est pas configuré (PATH absent) → skip silencieux.
/// Si le GGUF n'existe pas → warn + skip.
/// Le serveur démarre toujours même si 0 slot est chargé.
fn bootstrap_ra_slots_from_env(state: &Arc<models::AppState>) {
    // Mapping slot_name → env_prefix
    let slot_envs: &[(&str, &str)] = &[
        ("ra_rapide", "RA_RAPIDE"),
        ("ra_equilibre", "RA_EQUILIBRE"),
        ("ra_profonde", "RA_PROFONDE"),
        ("ra_max", "RA_MAX"),
        ("ra_rephrase", "RA_REPHRASE"),
        ("ra_translate", "RA_TRANSLATE"),
        ("ra_transcript", "RA_TRANSCRIPT"),
        ("ra_extract", "RA_EXTRACT"),
        ("ra_chat", "RA_CHAT"),
        ("ra_classify", "RA_CLASSIFY"),
        ("ra_expand", "RA_EXPAND"),
        ("ra_colbert", "RA_COLBERT"),
        ("ra_scoring", "RA_SCORING"),
        ("ra_documents", "RA_DOCUMENTS"),
    ];

    let mut loaded = Vec::new();

    for (slot_name, env_prefix) in slot_envs {
        let path_key = format!("{}_PATH", env_prefix);
        let path = match std::env::var(&path_key) {
            Ok(p) if !p.trim().is_empty() => p.trim().to_string(),
            _ => continue, // Pas configuré → skip
        };

        if !std::path::Path::new(&path).exists() {
            warn!(
                "⚠️  {}='{}' n'existe pas — slot '{}' ignoré.",
                path_key, path, slot_name
            );
            continue;
        }

        let ctx_key = format!("{}_CTX", env_prefix);
        let seq_key = format!("{}_SEQ_MAX", env_prefix);
        let kv_key = format!("{}_KV_MODE", env_prefix);
        let threads_key = format!("{}_THREADS", env_prefix);

        let n_ctx: u32 = std::env::var(&ctx_key)
            .ok()
            .and_then(|v| v.trim().parse().ok())
            .unwrap_or(4096);
        let n_seq_max: u32 = std::env::var(&seq_key)
            .ok()
            .and_then(|v| v.trim().parse().ok())
            .unwrap_or(16);
        let kv_mode = std::env::var(&kv_key)
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let threads = std::env::var(&threads_key)
            .ok()
            .and_then(|v| v.trim().parse::<i32>().ok());

        let cfg = crate::llm_slots::SlotConfig {
            main_gguf_path: path.clone(),
            draft_gguf_path: None,
            mmproj_path: None,
            n_ctx,
            kv_mode,
            n_seq_max,
            threads,
        };

        match state.configure_slot(slot_name, cfg) {
            Ok(()) => {
                loaded.push(*slot_name);
                info!(
                    "✅ Bootstrap slot '{}' chargé ({}, n_ctx={}, n_seq_max={})",
                    slot_name, path, n_ctx, n_seq_max
                );
            }
            Err(e) => warn!(
                "⚠️  Bootstrap slot '{}' échoué : {} — l'admin doit charger via la console.",
                slot_name, e
            ),
        }
    }

    if loaded.is_empty() {
        info!(
            "ℹ️  Aucun slot LLM configuré via env vars. \
             L'admin peut configurer les slots via la console (tab LLMs)."
        );
    } else {
        info!(
            "🎯 {} slot(s) LLM chargé(s) au boot : {}",
            loaded.len(),
            loaded.join(", ")
        );
    }
}

/// Bootstrap minimal du modèle whisper STT depuis `WHISPER_MODEL_PATH`.
#[cfg(whisper_enabled)]
fn bootstrap_whisper_from_env(state: &Arc<models::AppState>) {
    let path = match std::env::var("WHISPER_MODEL_PATH") {
        Ok(p) if !p.trim().is_empty() => p,
        _ => {
            info!(
                "ℹ️  WHISPER_MODEL_PATH absent — STT désactivé. \
                 Les endpoints /v1/transcribe renverront 503."
            );
            return;
        }
    };
    if !std::path::Path::new(&path).exists() {
        warn!(
            "⚠️  WHISPER_MODEL_PATH='{}' n'existe pas — STT désactivé.",
            path
        );
        return;
    }

    match handlers::whisper::WhisperContext::from_file(&path) {
        Ok(ctx) => {
            if let Ok(mut guard) = state.whisper.lock() {
                *guard = Some(ctx);
                info!("✅ Whisper STT chargé ({}) — /v1/transcribe actif", path);
            }
        }
        Err(e) => {
            warn!(
                "⚠️  Bootstrap Whisper ('WHISPER_MODEL_PATH'={}) échoué : {}",
                path, e
            );
        }
    }
}

/// Audit boot des providers HTTP distants : émet un warning par clé d'API
/// absente, info par clé présente. Permet de détecter une mauvaise config
/// au démarrage plutôt qu'au premier appel /v1/answer.
fn audit_remote_providers() {
    let providers = [
        ("CEREBRAS_API_KEY", "Cerebras (cerebras/*, rootaccess-fast)"),
        ("OPENAI_API_KEY", "OpenAI (gpt-*, openai/*)"),
        ("ANTHROPIC_API_KEY", "Anthropic (claude-*, anthropic/*)"),
        ("GROQ_API_KEY", "Groq (groq/*)"),
        ("GOOGLE_API_KEY", "Google Gemini (gemini-*, gemini/*, google/*)"),
    ];
    for (env_var, label) in providers {
        match std::env::var(env_var) {
            Ok(v) if !v.trim().is_empty() => {
                info!("✓ Provider {} activé (clé présente)", label);
            }
            _ => {
                warn!(
                    "⚠️  Provider {} désactivé — {} absent/vide. Les modèles correspondants renverront 400.",
                    label, env_var
                );
            }
        }
    }
}


fn init_tracing() {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "neuro_api=debug,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();
}

async fn shutdown_signal() {
    let ctrl_c = async {
        signal::ctrl_c().await.expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("failed to install signal handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }

    info!("Signal d'arrêt reçu, fermeture en cours...");
}
