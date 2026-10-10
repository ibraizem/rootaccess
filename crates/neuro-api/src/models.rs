//! Modèles de données et État de l'Application
//!
//! Ce module centralise toutes les structures de données partagées et les DTOs
//! (Data Transfer Objects) pour l'API RootAccess.

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::sync::Semaphore;
use utoipa::ToSchema;
use validator::Validate; //validator dans Cargo.toml

// Imports existants re-localisés
use neuro_models::DbPool;
use redis::aio::MultiplexedConnection;
use sqlx::postgres::PgPoolOptions;

// Imports des modules internes
use crate::byok::EncryptionKey as ByokEncryptionKey;
use crate::config::AppConfig;
use crate::search_engine::WebSearchClient;

#[cfg(whisper_enabled)]
use crate::handlers::whisper::WhisperContext;

// --- Application State ---

/// État global partagé de l'application (V2 — FFI oul-c)
///
/// Contient les singletons pour:
/// - Base de Données (Postgres) — inclut le cache search persistant `search_cache`
/// - Cache (Redis) — rate limiting + idempotency + system:settings
/// - Recherche (websurfx HTTP + ra-pilot DDG fallback)
/// - Inférence (FFI vers libllama.so via `Engine`)
/// - Scraping (ra-pilot — browser-in-Rust avec V8 + TLS-fingerprint Chromium)
pub struct AppState {
    pub config: AppConfig,
    pub db_pool: DbPool,
    pub redis_conn: MultiplexedConnection,

    /// Scheduler de continuous batching pour le modèle par défaut. `None` si
    /// aucun GGUF n'a été chargé au boot. Derrière `RwLock` pour permettre le
    /// hot-swap depuis `/admin/lab/model/load` sans redémarrer le process.
    ///
    /// **DEPRECATED** — sera retiré quand tous les call sites auront migré
    /// vers `acquire_engine_for(Some(slot_name))` qui passe par `slots`.
    pub engine: std::sync::RwLock<Option<Arc<crate::engine::CbScheduler>>>,

    /// Map `nom → CbScheduler` legacy. Synchronisée à partir de `slots`
    /// pour conserver la rétro-compat des call sites qui lisent encore
    /// `engines` directement. **DEPRECATED** — à virer après migration.
    pub engines: std::sync::RwLock<std::collections::HashMap<String, Arc<crate::engine::CbScheduler>>>,

    /// **DEPRECATED** — `slots` n'a plus de concept "default" : `ra_rapide`
    /// est le défaut implicite. Conservé pour rétro-compat ; sera retiré.
    pub default_model_name: std::sync::RwLock<Option<String>>,

    /// **DEPRECATED** — dérivable de `slots` (liste des slots configurés).
    /// Conservé pour les call sites legacy. À retirer.
    pub available_models: std::sync::RwLock<Vec<String>>,

    /// Slots LLM — **source de vérité**. Map de tous les slots configurés
    /// (publics + internes). Un slot **absent** = pas configuré. Un slot
    /// **présent** = configuré et chargé (main GGUF + draft optionnel +
    /// mmproj optionnel). Derrière `RwLock` pour hot-swap depuis la
    /// superadmin console sans redémarrer.
    ///
    /// Les noms des fichiers GGUF derrière chaque slot sont stockés dans
    /// `SlotState.config` — exposés à l'admin via `/admin/llm/slots`, jamais
    /// au user public. L'API publique ne connaît que les noms `ra_*`.
    pub slots: std::sync::RwLock<std::collections::HashMap<String, crate::llm_slots::SlotState>>,

    /// Slots **embeddings** publics — symétrique de `slots` mais pour les
    /// modèles d'embedding. Deux modes :
    ///   - Candle (`allax_embed_*`) : chargé depuis HuggingFace
    ///   - GGUF (`ra_embed`) : chargé via llama.cpp avec embeddings=true
    /// Hot-load via la superadmin console (tab Embeddings) sans redémarrer.
    pub embedding_slots: std::sync::RwLock<
        std::collections::HashMap<String, std::sync::Arc<crate::embedding_slots::EmbeddingSlotState>>,
    >,

    /// Slot embedding par défaut. Utilisé par `embed_texts(state, ...)` quand
    /// le caller ne précise pas. Si `None` → le pipeline embedding est
    /// désactivé et les callers (search rerank, leads rank, route classify,
    /// RAG sources) tombent sur leurs fallback heuristiques.
    pub default_embedding_slot: std::sync::RwLock<Option<String>>,

    /// Client de recherche Web (ra-pilot tier-1, SearXNG tier-2, DDG-html tier-3).
    /// Cf. `crate::search_engine::WebSearchClient`. Plus de Websurfx en V2.
    pub search_client: WebSearchClient,

    /// Mémoire de routage search par domaine — enregistre quel moteur a donné
    /// des résultats pour chaque domaine. Optionnel (noop si Redis indisponible).
    pub search_route_memory: Arc<dyn crate::search_engines::SearchRouteMemory>,

    /// Cache pour les Clés d'API (Évite le bottle-neck DB sur chaque requête)
    pub api_keys_cache: DefaultCache<String, crate::middleware::auth::Claims>,

    /// Cache pour le Billing (Évite le SELECT credits_remaining bloquant)
    /// Keyed sur `organization_id` (cuid string depuis JWT).
    pub billing_cache: DefaultCache<String, f64>,

    /// Cache pour les résultats de recherche (TTL 5min)
    pub search_cache: DefaultCache<String, SearchResponse>,

    /// Cache pour les réponses Answer (TTL 10min — key = hash(query+depth+model+langue)).
    /// Évite de relancer le pipeline complet (search+enrich+rerank+compress+LLM)
    /// pour des queries identiques. Taille bornée à 200 entrées (~2MB).
    pub answer_cache: DefaultCache<String, crate::handlers::answer::CachedAnswer>,

    /// Cache pour les résultats Google Maps POI (TTL 24h — les POIs changent
    /// rarement, et chaque scrape coûte cher (browser headless ~3-8s)).
    pub maps_cache: DefaultCache<String, MapsSearchResponse>,

    /// Cache pour les reviews POI (TTL 24h, scrape ~5-12s avec scroll lazy-load).
    pub maps_reviews_cache: DefaultCache<String, MapsReviewsResponse>,

    /// Cache pour les traductions /v1/translate (TTL 24h — texte + langue
    /// source/cible + formality + modèle. Le coût est facturé une seule fois,
    /// les hits cache sont gratuits côté usage).
    pub translate_cache: DefaultCache<String, TranslateResponse>,

    /// Cache pour les réécritures /v1/rephrase (TTL 24h, clé = texte + style
    /// + tone + target_lang + model + context).
    pub rephrase_cache: DefaultCache<String, RephraseResponse>,

    /// Cache pour les préférences user (table `user_preferences`) — évite le
    /// SELECT par requête sur les endpoints qui lisent des défauts user-side
    /// (notamment `/v1/answer.depth`). TTL 60s : un changement dans Settings
    /// se propage rapidement sans cogner la DB à chaque appel API.
    pub user_prefs_cache: DefaultCache<String, crate::user_prefs::UserPreferences>,

    /// Limiteur de concurrence pour endpoints lourds (anti-DoS)
    pub scrape_semaphore: Arc<Semaphore>,
    pub crawl_semaphore: Arc<Semaphore>,

    /// Modèle GGUF actuellement chargé (chemin)
    pub active_main_model: Arc<Mutex<Option<String>>>,

    /// État des conversions en cours (Path -> Progress 0..1)
    pub conversion_status: Arc<Mutex<std::collections::HashMap<String, f32>>>,

    /// Master encryption key BYOK (AES-256-GCM). `None` → feature désactivée
    /// (les routes `/v1/byok/*` renvoient 503, le routeur `/v1/answer` skip
    /// le lookup BYOK et utilise toujours les clés serveur).
    pub byok_encryption_key: Option<Arc<ByokEncryptionKey>>,

    /// Client JWKS pour valider les JWT émis par Allax CRM (better-auth plugin
    /// `jwt`). `Some(_)` quand l'env `JWT_JWKS_URL` est défini (mode prod / CRM
    /// branché). `None` → fallback HS256 avec `state.config.jwt_secret`
    /// (mode dev local sans CRM lancé). Cf. `middleware/auth_jwks.rs`.
    pub jwks_client: Option<Arc<crate::middleware::auth_jwks::JwksClient>>,

    /// Whisper context for speech-to-text. Initialized from WHISPER_MODEL_PATH
    /// env var at boot. `None` → STT endpoint returns 503.
    #[cfg(whisper_enabled)]
    pub whisper: std::sync::Mutex<Option<WhisperContext>>,
}

// Alias pour le type de cache Moka par défaut
type DefaultCache<K, V> = moka::future::Cache<K, V>;

impl AppState {
    /// Variante multi-pool : prend une liste ordonnée `(nom, pool)` et le nom
    /// du modèle par défaut. Utilisée par `main.rs` quand le bootstrap MODEL_PATH est
    /// présent. Prend `Vec<(name, Engine, n_seq_max)>` — chaque Engine est
    /// consommé par un `CbScheduler::spawn` (continuous batching).
    pub async fn new_with_engines(
        config: AppConfig,
        engines_in: Vec<(
            String,
            crate::engine::Engine,
            Option<crate::engine::Engine>,
            usize,
        )>,
        default_model_name: Option<String>,
        byok_encryption_key: Option<ByokEncryptionKey>,
    ) -> anyhow::Result<Self> {
        use secrecy::ExposeSecret;

        let db_pool = PgPoolOptions::new()
            .max_connections(config.database_pool_size)
            .connect(config.database_url.expose_secret())
            .await?;

        let redis_client = redis::Client::open(config.redis_url.clone())?;
        let redis_conn = redis_client.get_multiplexed_async_connection().await?;

        let search_client = WebSearchClient::new()?;

        // Caches
        let api_keys_cache = moka::future::Cache::builder()
            .max_capacity(10_000)
            .time_to_live(std::time::Duration::from_secs(60))
            .build();

        let billing_cache = moka::future::Cache::builder()
            .max_capacity(100_000)
            .time_to_live(std::time::Duration::from_secs(30))
            .build();

        // Cache search réduit : 100 entries Moka pour le hot path (queries
        // répétées dans le même process). Les hits cold-path passent par la
        // table Postgres `search_cache` (cf. handlers/search.rs::search_handler).
        // RAM ≈ 100 × ~5KB = ~500KB vs 10k × 5KB = ~50MB avant.
        let search_cache = moka::future::Cache::builder()
            .max_capacity(100)
            .time_to_live(std::time::Duration::from_secs(300))
            .build();

        // Cache answer : 200 entrées, TTL 10min. Évite de relancer le pipeline
        // complet pour des queries identiques. Clé = SHA256(query+depth+model+lang).
        let answer_cache = moka::future::Cache::builder()
            .max_capacity(200)
            .time_to_live(std::time::Duration::from_secs(600))
            .build();

        let maps_cache = moka::future::Cache::builder()
            .max_capacity(1_000)
            .time_to_live(std::time::Duration::from_secs(24 * 3600))
            .build();

        let maps_reviews_cache = moka::future::Cache::builder()
            .max_capacity(2_000)
            .time_to_live(std::time::Duration::from_secs(24 * 3600))
            .build();

        let translate_cache = moka::future::Cache::builder()
            .max_capacity(20_000)
            .time_to_live(std::time::Duration::from_secs(24 * 3600))
            .build();

        let rephrase_cache = moka::future::Cache::builder()
            .max_capacity(20_000)
            .time_to_live(std::time::Duration::from_secs(24 * 3600))
            .build();

        let user_prefs_cache = moka::future::Cache::builder()
            .max_capacity(50_000)
            .time_to_live(std::time::Duration::from_secs(60))
            .build();

        let scrape_concurrency: usize = std::env::var("SCRAPE_CONCURRENCY")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(10);
        let crawl_concurrency: usize = std::env::var("CRAWL_CONCURRENCY")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(5);

        // Multi-engine : spawn 1 scheduler par modèle.
        let available_models: Vec<String> = {
            let mut ordered: Vec<String> =
                engines_in.iter().map(|(name, _, _, _)| name.clone()).collect();
            if let Some(d) = &default_model_name {
                if ordered.iter().any(|n| n == d) {
                    ordered.retain(|n| n != d);
                    ordered.insert(0, d.clone());
                }
            }
            ordered
        };
        let mut engines_map: std::collections::HashMap<String, Arc<crate::engine::CbScheduler>> =
            std::collections::HashMap::with_capacity(engines_in.len());
        for (name, eng, draft, n_seq_max) in engines_in {
            let n_seq = n_seq_max.max(1);
            tracing::info!(
                "🧵 Spawn CbScheduler '{}' n_seq_max={} draft={}",
                name,
                n_seq,
                draft.is_some()
            );
            let scheduler = crate::engine::CbScheduler::spawn_with_draft(eng, draft, n_seq);
            engines_map.insert(name, Arc::new(scheduler));
        }

        // Alias auto supprimés (phase E V3) : les slots sont désormais
        // des entités à part entière, configurés explicitement via la
        // superadmin console. Plus de promotion auto.
        let available_models = available_models;

        // Legacy `engine` field = scheduler du default (ou premier si pas de default).
        let legacy_engine = default_model_name
            .as_deref()
            .and_then(|d| engines_map.get(d).cloned())
            .or_else(|| {
                available_models
                    .first()
                    .and_then(|n| engines_map.get(n).cloned())
            });

        let active_model_path = if !engines_map.is_empty() {
            Some(config.model_path.clone())
        } else {
            None
        };

        // Initialise la map `slots` (vide au boot — l'admin configure via la
        // console). Les slots sont remplis par `configure_slot` appelé depuis
        // `bootstrap_ra_slots_from_env` ou la console admin.
        let slots_map: std::collections::HashMap<String, crate::llm_slots::SlotState> =
            std::collections::HashMap::new();

        Ok(Self {
            config: config.clone(),
            db_pool,
            redis_conn,
            engine: std::sync::RwLock::new(legacy_engine),
            engines: std::sync::RwLock::new(engines_map),
            default_model_name: std::sync::RwLock::new(default_model_name),
            available_models: std::sync::RwLock::new(available_models),
            slots: std::sync::RwLock::new(slots_map),
            embedding_slots: std::sync::RwLock::new(std::collections::HashMap::new()),
            default_embedding_slot: std::sync::RwLock::new(None),
            search_client,
            search_route_memory: Arc::new(crate::search_engines::RedisSearchRouteMemory::new(redis_client.clone())),
            api_keys_cache,
            billing_cache,
            search_cache,
            answer_cache,
            maps_cache,
            maps_reviews_cache,
            translate_cache,
            rephrase_cache,
            user_prefs_cache,
            scrape_semaphore: Arc::new(Semaphore::new(scrape_concurrency.max(1))),
            crawl_semaphore: Arc::new(Semaphore::new(crawl_concurrency.max(1))),
            active_main_model: Arc::new(Mutex::new(active_model_path)),
            conversion_status: Arc::new(Mutex::new(std::collections::HashMap::new())),
            byok_encryption_key: byok_encryption_key.map(Arc::new),
            // JWKS client : initialisé seulement si JWT_JWKS_URL est défini.
            // Sinon le middleware tombe en fallback HS256 (cf. middleware/auth.rs).
            jwks_client: std::env::var("JWT_JWKS_URL").ok().map(|url| {
                let issuer = std::env::var("JWT_ISSUER").unwrap_or_else(|_| "allax-crm".to_string());
                let audience = std::env::var("JWT_AUDIENCE").unwrap_or_else(|_| "allax-api".to_string());
                Arc::new(crate::middleware::auth_jwks::JwksClient::new(url, issuer, audience))
            }),

            #[cfg(whisper_enabled)]
            whisper: std::sync::Mutex::new(None),
        })
    }

    /// Récupère le scheduler du modèle par défaut (legacy alias).
    pub fn acquire_engine(&self) -> Option<Arc<crate::engine::CbScheduler>> {
        self.engine.read().ok().and_then(|g| g.clone())
    }

    /// Liste figée des modèles disponibles côté API publique.
    ///
    /// **Source de vérité = `slots` configurés** (ra_rapide, ra_equilibre, etc.).
    /// Plus de leak des noms de fichiers GGUF internes. Utilisé pour
    /// `/v1/models` et les messages d'erreur 400 user-facing.
    pub fn available_models_snapshot(&self) -> Vec<String> {
        match self.slots.read() {
            Ok(slots) => crate::llm_slots::SLOT_NAMES
                .iter()
                .filter(|name| slots.contains_key(**name))
                .map(|s| s.to_string())
                .collect(),
            Err(_) => Vec::new(),
        }
    }

    /// Nom du modèle "défaut" — défini comme le **premier slot configuré**
    /// dans l'ordre canonique `SLOT_NAMES` (ra_rapide en premier).
    /// `None` si aucun slot configuré (les requêtes user font fallback
    /// Cerebras ou 503 selon la config admin).
    pub fn default_model_name_snapshot(&self) -> Option<String> {
        let slots = self.slots.read().ok()?;
        for name in crate::llm_slots::SLOT_NAMES.iter() {
            if slots.contains_key(*name) {
                return Some(name.to_string());
            }
        }
        None
    }

    /// Chat template à utiliser pour `model` (ou le default si None).
    /// Heuristique par nom de modèle — cf. [`crate::engine::ChatTemplate::detect_from_name`].
    /// Fallback `ChatTemplate::Chatml` si pas de modèle nommé. Utiliser pour
    /// formatter correctement les prompts selon la famille (Llama-2/3, Mistral,
    /// Mixtral, Gemma, Phi-3, ChatML).
    pub fn chat_template_for(&self, model: Option<&str>) -> crate::engine::ChatTemplate {
        let name = match model.filter(|s| !s.trim().is_empty()) {
            Some(n) => n.to_string(),
            None => self.default_model_name_snapshot().unwrap_or_default(),
        };
        if name.is_empty() {
            return crate::engine::ChatTemplate::Chatml;
        }
        crate::engine::ChatTemplate::detect_from_name(&name)
    }

    /// Sélection de modèle avec **fallback chain slot-aware** :
    ///
    /// 1. **`model` explicite valide** (ra_rapide, ra_equilibre, etc.) → si le slot
    ///    est configuré, l'utilise. Sinon → fallback vers les autres slots.
    ///    Sinon → `Ok(None)` (le caller peut tenter Cerebras).
    /// 2. **`model` absent ou vide** → tente `ra_rapide`, puis les autres
    ///    slots dans l'ordre canonique, puis `Ok(None)`.
    /// 3. **`model` est un nom de slot inconnu** → `Err(name)` pour que le
    ///    caller renvoie 400 avec la liste valide.
    ///
    /// Lit `self.slots` (source de vérité). Si vide, lit `engines`
    /// en fallback rétro-compat (suppression en phase E).
    pub fn acquire_engine_for(
        &self,
        model: Option<&str>,
    ) -> Result<Option<(String, Arc<crate::engine::CbScheduler>)>, String> {
        // 1. Détermine le slot demandé (ou ra_rapide par défaut).
        let requested = match model.map(|s| s.trim()).filter(|s| !s.is_empty()) {
            Some(name) => name,
            None => crate::llm_slots::SLOT_NAMES.first().copied().unwrap_or("ra_rapide"),
        };

        // 2. Si le nom n'est pas un slot valide, c'est une erreur (le user a
        //    tenté `qwen-7b` ou autre nom interne). Le caller transforme en 400.
        //    Exception : tant que `engines` legacy contient ce nom (transition),
        //    on l'autorise. À retirer en phase E.
        if !crate::llm_slots::is_valid_slot_name(requested) {
            // Legacy fallback : si engines (map ouverte) contient le nom, OK.
            if let Ok(engines) = self.engines.read() {
                if let Some(sched) = engines.get(requested) {
                    return Ok(Some((requested.to_string(), sched.clone())));
                }
            }
            return Err(requested.to_string());
        }

        // 3. Slot demandé → lookup dans `slots` (source de vérité) avec
        //    fallback vers les autres slots configurés.
        if let Ok(slots) = self.slots.read() {
            if let Some(state) = slots.get(requested) {
                return Ok(Some((requested.to_string(), state.scheduler.clone())));
            }
            for other in crate::llm_slots::other_slot_names(requested) {
                if let Some(state) = slots.get(other) {
                    return Ok(Some((other.to_string(), state.scheduler.clone())));
                }
            }
        }

        // 4. Legacy fallback : si `slots` est vide (transition) mais `engines`
        //    contient un scheduler sous ce nom (chargé via ancien admin
        //    endpoint), on l'utilise. Retiré en phase E.
        if let Ok(engines) = self.engines.read() {
            if let Some(sched) = engines.get(requested) {
                return Ok(Some((requested.to_string(), sched.clone())));
            }
            for other in crate::llm_slots::other_slot_names(requested) {
                if let Some(sched) = engines.get(other) {
                    return Ok(Some((other.to_string(), sched.clone())));
                }
            }
        }

        // 5. Tous slots vides → caller peut tenter Cerebras (cf. handler).
        Ok(None)
    }

    /// Hot-swap d'un modèle (utilisé par `admin_load_model`). Charge un
    /// nouvel `Engine` (+ optionnellement un draft engine pour spec decoding),
    /// spawn un `CbScheduler` dédié, remplace l'entrée du HashMap sous write
    /// lock. L'ancien Arc se libère quand toutes les requêtes en vol terminent
    /// (Drop du dernier Arc → shutdown thread).
    pub fn hot_swap_engine(
        &self,
        name: &str,
        engine: crate::engine::Engine,
        draft_engine: Option<crate::engine::Engine>,
        n_seq_max: usize,
        set_as_default: bool,
    ) -> Result<(), String> {
        let scheduler = Arc::new(crate::engine::CbScheduler::spawn_with_draft(
            engine,
            draft_engine,
            n_seq_max,
        ));

        let mut engines = self
            .engines
            .write()
            .map_err(|_| "engines write lock poisoned".to_string())?;
        let was_present = engines.contains_key(name);
        engines.insert(name.to_string(), scheduler.clone());
        drop(engines);

        if !was_present {
            let mut list = self
                .available_models
                .write()
                .map_err(|_| "available_models lock poisoned".to_string())?;
            if !list.iter().any(|n| n == name) {
                list.push(name.to_string());
            }
        }

        // Alias auto supprimés (phase E V3).
        // Les slots publics sont gérés exclusivement par `configure_slot`.

        if set_as_default {
            *self
                .default_model_name
                .write()
                .map_err(|_| "default_model_name lock poisoned".to_string())? =
                Some(name.to_string());
            *self
                .engine
                .write()
                .map_err(|_| "engine lock poisoned".to_string())? =
                Some(scheduler);
        } else if self
            .default_model_name
            .read()
            .ok()
            .and_then(|g| g.clone())
            .as_deref()
            == Some(name)
        {
            // Le modèle qu'on hot-swap est le default actuel → MAJ le legacy field.
            *self
                .engine
                .write()
                .map_err(|_| "engine lock poisoned".to_string())? =
                Some(scheduler);
        }

        Ok(())
    }

    /// Configure (ou reconfigure) un slot LLM public — méthode atomique
    /// utilisée par les endpoints admin `/admin/llm/slots/:name`.
    ///
    /// Charge le main GGUF (+ draft optionnel + mmproj optionnel), spawn un
    /// `CbScheduler`, et insère le `SlotState` dans `self.slots`. Si un
    /// `SlotState` existait déjà pour ce slot, son `Arc<CbScheduler>` est
    /// dropé — les requêtes en vol terminent puis le thread scheduler s'arrête.
    ///
    /// Renvoie `Err` si :
    ///   - `slot_name` n'est pas dans `llm_slots::SLOT_NAMES`
    ///   - le main GGUF n'a pas pu être chargé
    ///   - le draft GGUF (si fourni) n'a pas pu être chargé
    ///   - le mmproj (si fourni) n'a pas pu être attaché
    pub fn configure_slot(
        &self,
        slot_name: &str,
        config: crate::llm_slots::SlotConfig,
    ) -> Result<(), String> {
        if !crate::llm_slots::is_valid_slot_name(slot_name) {
            return Err(format!(
                "Slot inconnu '{}'. Valides : {}",
                slot_name,
                crate::llm_slots::SLOT_NAMES.join(", ")
            ));
        }

        // 1. Charge le main GGUF.
        let n_threads = config.threads.unwrap_or_else(|| {
            std::thread::available_parallelism()
                .map(|n| n.get() as i32)
                .unwrap_or(4)
        });
        let main_opts = crate::engine::LoadOpts {
            path: config.main_gguf_path.clone(),
            n_ctx: config.n_ctx,
            n_threads,
            kv_mode: config.kv_mode.clone(),
            embeddings: false,
            n_seq_max: config.n_seq_max,
        };
        let mut main_engine = crate::engine::Engine::load(&main_opts)
            .map_err(|e| format!("load main GGUF '{}': {}", config.main_gguf_path, e))?;

        // 2. Attache mmproj (vision) si fourni.
        if let Some(mmproj) = &config.mmproj_path {
            main_engine
                .load_mmproj(mmproj, n_threads)
                .map_err(|e| format!("attach mmproj '{}': {}", mmproj, e))?;
        }

        // 3. Charge draft GGUF (speculative decoding) si fourni.
        let draft_engine = if let Some(draft_path) = &config.draft_gguf_path {
            let draft_opts = crate::engine::LoadOpts {
                path: draft_path.clone(),
                n_ctx: config.n_ctx,
                n_threads,
                kv_mode: config.kv_mode.clone(),
                embeddings: false,
                n_seq_max: 1, // draft = 1 seq exclusif
            };
            Some(
                crate::engine::Engine::load(&draft_opts)
                    .map_err(|e| format!("load draft GGUF '{}': {}", draft_path, e))?,
            )
        } else {
            None
        };

        // 4. Spawn le scheduler CB (avec ou sans draft).
        let scheduler = Arc::new(crate::engine::CbScheduler::spawn_with_draft(
            main_engine,
            draft_engine,
            config.n_seq_max as usize,
        ));

        // 5. Insère le SlotState dans la map. Drop atomique de l'ancien (si
        //    existait) — les requêtes en vol terminent leur génération.
        let new_state = crate::llm_slots::SlotState {
            config: config.clone(),
            scheduler: scheduler.clone(),
        };
        {
            let mut slots = self
                .slots
                .write()
                .map_err(|_| "slots write lock poisoned".to_string())?;
            slots.insert(slot_name.to_string(), new_state);
        }

        // 6. Pendant la phase de transition, on synchronise aussi le legacy
        //    `engines` pour que les anciens call sites continuent de marcher.
        //    Sera retiré en phase E.
        {
            let mut engines = self
                .engines
                .write()
                .map_err(|_| "engines write lock poisoned".to_string())?;
            engines.insert(slot_name.to_string(), scheduler.clone());
            let mut list = self
                .available_models
                .write()
                .map_err(|_| "available_models lock poisoned".to_string())?;
            if !list.iter().any(|n| n == slot_name) {
                list.push(slot_name.to_string());
            }
        }

        // 7. Si c'est le 1er slot configuré, on en fait le default legacy.
        {
            let default_is_none = self
                .default_model_name
                .read()
                .map(|g| g.is_none())
                .unwrap_or(true);
            if default_is_none {
                *self
                    .default_model_name
                    .write()
                    .map_err(|_| "default_model_name lock poisoned".to_string())? =
                    Some(slot_name.to_string());
                *self
                    .engine
                    .write()
                    .map_err(|_| "engine lock poisoned".to_string())? =
                    Some(scheduler);
            }
        }

        Ok(())
    }

    /// Vide un slot — drop son scheduler et le retire de la map.
    /// Les requêtes en vol terminent leur génération avant le shutdown du
    /// scheduler thread (via Drop de l'Arc).
    pub fn clear_slot(&self, slot_name: &str) -> Result<(), String> {
        if !crate::llm_slots::is_valid_slot_name(slot_name) {
            return Err(format!("Slot inconnu '{}'", slot_name));
        }
        {
            let mut slots = self
                .slots
                .write()
                .map_err(|_| "slots write lock poisoned".to_string())?;
            slots.remove(slot_name);
        }
        // Sync legacy
        {
            let mut engines = self
                .engines
                .write()
                .map_err(|_| "engines write lock poisoned".to_string())?;
            engines.remove(slot_name);
            let mut list = self
                .available_models
                .write()
                .map_err(|_| "available_models lock poisoned".to_string())?;
            list.retain(|n| n != slot_name);
        }
        Ok(())
    }

    /// Snapshot de l'état de tous les slots. Pour `GET /admin/llm/slots`.
    /// Retourne `(slot_name, Some(SlotConfig)) | (slot_name, None)`.
    pub fn slots_snapshot(
        &self,
    ) -> Vec<(String, Option<(crate::llm_slots::SlotConfig, Arc<crate::engine::CbScheduler>)>)>
    {
        let slots = self.slots.read();
        let map = match slots.as_ref() {
            Ok(g) => g,
            Err(_) => return Vec::new(),
        };
        crate::llm_slots::SLOT_NAMES
            .iter()
            .map(|name| {
                let entry = map
                    .get(*name)
                    .map(|s| (s.config.clone(), s.scheduler.clone()));
                (name.to_string(), entry)
            })
            .collect()
    }

    // ── Embedding slots — symétrique LLM slots ─────────────────────────────

    /// Snapshot du nom du slot embedding par défaut. `None` si aucun slot
    /// n'est configuré (le pipeline embedding est alors désactivé et les
    /// callers tombent sur leurs fallback heuristiques).
    pub fn default_embedding_slot_snapshot(&self) -> Option<String> {
        self.default_embedding_slot
            .read()
            .ok()
            .and_then(|g| g.clone())
    }

    /// Récupère le slot embedding configuré pour un nom précis.
    /// Fallback vers les autres slots si le demandé est vide.
    /// Retourne `None` si aucun slot embedding n'est dispo.
    pub fn acquire_embedding_slot(
        &self,
        slot_name: &str,
    ) -> Option<Arc<crate::embedding_slots::EmbeddingSlotState>> {
        let map = self.embedding_slots.read().ok()?;
        if let Some(state) = map.get(slot_name) {
            return Some(state.clone());
        }
        for other in crate::embedding_slots::other_slot_names(slot_name) {
            if let Some(state) = map.get(other) {
                return Some(state.clone());
            }
        }
        None
    }

    /// Liste tous les slots embeddings configurés et leur état (`config` +
    /// `dim`). Utilisé par `GET /admin/embedding/list`.
    pub fn embedding_slots_snapshot(
        &self,
    ) -> Vec<(String, Option<crate::embedding_slots::EmbeddingSlotConfig>, Option<usize>)> {
        let map = match self.embedding_slots.read() {
            Ok(g) => g,
            Err(_) => return Vec::new(),
        };
        crate::embedding_slots::SLOT_NAMES
            .iter()
            .map(|name| {
                let entry = map.get(*name);
                let config = entry.map(|s| s.config.clone());
                let dim = entry.map(|s| s.embedding_dim());
                (name.to_string(), config, dim)
            })
            .collect()
    }

    /// Charge (ou recharge) un slot embedding. Atomique : si le download +
    /// load HF réussit, l'ancien `Arc<EmbeddingModel>` est dropé (les requêtes
    /// en vol terminent leur batch puis la RAM se libère).
    ///
    /// Si `set_as_default = true`, met aussi à jour `default_embedding_slot`.
    /// Si c'est le premier slot chargé et que `default_embedding_slot` est
    /// `None`, le promeut automatiquement default (cohérent avec llm_slots).
    pub async fn configure_embedding_slot(
        &self,
        slot_name: &str,
        config: crate::embedding_slots::EmbeddingSlotConfig,
        set_as_default: bool,
    ) -> Result<(), String> {
        if !crate::embedding_slots::is_valid_slot_name(slot_name) {
            return Err(format!(
                "Slot inconnu '{}'. Valides : {}",
                slot_name,
                crate::embedding_slots::SLOT_NAMES.join(", ")
            ));
        }

        let inner = if config.is_gguf() {
            let gguf_path = config.main_gguf_path.as_deref().ok_or_else(|| {
                "main_gguf_path requis en mode gguf".to_string()
            })?;
            let n_ctx = config.n_ctx.unwrap_or(4096);
            let n_seq_max = config.n_seq_max.unwrap_or(4);
            let model = crate::embeddings::GgufEmbeddingModel::load(
                gguf_path,
                n_ctx,
                config.kv_mode.as_deref(),
                n_seq_max,
            )
            .map_err(|e| format!("load gguf embedding: {e}"))?;
            crate::embedding_slots::EmbeddingSlotInner::Gguf(Arc::new(model))
        } else {
            let hf_repo = config.hf_repo.as_deref().ok_or_else(|| {
                "hf_repo requis en mode candle".to_string()
            })?;
            let model = crate::embeddings::EmbeddingModel::load(
                hf_repo,
                config.hf_revision.as_deref(),
            )
            .await
            .map_err(|e| format!("load embedding {}: {e}", hf_repo))?;
            crate::embedding_slots::EmbeddingSlotInner::Candle(Arc::new(model))
        };

        let state = Arc::new(crate::embedding_slots::EmbeddingSlotState {
            config,
            inner,
        });

        let auto_default = {
            let mut map = self
                .embedding_slots
                .write()
                .map_err(|_| "embedding_slots write lock poisoned".to_string())?;
            map.insert(slot_name.to_string(), state);

            // Si c'est le premier slot chargé et qu'il n'y a pas de default,
            // promeut automatiquement.
            let default_guard = self
                .default_embedding_slot
                .read()
                .map_err(|_| "default_embedding_slot read lock poisoned".to_string())?;
            default_guard.is_none()
        };

        if set_as_default || auto_default {
            *self
                .default_embedding_slot
                .write()
                .map_err(|_| "default_embedding_slot write lock poisoned".to_string())? =
                Some(slot_name.to_string());
        }

        Ok(())
    }

    /// Décharge un slot embedding (utilisé par `DELETE /admin/embedding/:slot`).
    /// Si le slot retiré était le default, le default repasse à un autre slot
    /// configuré (le premier de `SLOT_NAMES`) ou à `None` si aucun ne reste.
    pub fn unload_embedding_slot(&self, slot_name: &str) -> Result<(), String> {
        let mut map = self
            .embedding_slots
            .write()
            .map_err(|_| "embedding_slots write lock poisoned".to_string())?;
        if map.remove(slot_name).is_none() {
            return Err(format!("Slot '{}' n'est pas chargé", slot_name));
        }

        // Si on a viré le default, repromote un slot survivant.
        let mut default_guard = self
            .default_embedding_slot
            .write()
            .map_err(|_| "default_embedding_slot write lock poisoned".to_string())?;
        if default_guard.as_deref() == Some(slot_name) {
            *default_guard = crate::embedding_slots::SLOT_NAMES
                .iter()
                .find(|n| map.contains_key(**n))
                .map(|n| n.to_string());
        }
        Ok(())
    }

    /// Promote un slot existant comme default. Utilisé par
    /// `POST /admin/embedding/set-default`.
    pub fn set_default_embedding_slot(&self, slot_name: &str) -> Result<(), String> {
        let map = self
            .embedding_slots
            .read()
            .map_err(|_| "embedding_slots read lock poisoned".to_string())?;
        if !map.contains_key(slot_name) {
            return Err(format!(
                "Slot '{}' n'est pas chargé. Charge-le d'abord via POST /admin/embedding/load.",
                slot_name
            ));
        }
        drop(map);
        *self
            .default_embedding_slot
            .write()
            .map_err(|_| "default_embedding_slot write lock poisoned".to_string())? =
            Some(slot_name.to_string());
        Ok(())
    }
}

// --- DTOs (Data Transfer Objects) ---

// 1. Endpoint /v1/search
#[allow(dead_code)]
#[derive(Debug, Deserialize, Validate, Default, ToSchema)]
pub struct SearchRequest {
    #[validate(length(min = 1, max = 200))]
    pub query: String,

    /// Type de recherche: 'general' | 'news' | 'images' | 'videos' | 'shopping' | 'academic'
    #[serde(default = "default_search_category")]
    pub search_type: String,

    #[serde(default = "default_country")]
    pub country: String,

    /// Récence: 'hour' | 'day' | 'week' | 'month' | 'year'
    #[serde(default)]
    pub freshness: Option<String>,

    /// Langue des résultats: 'fr' | 'en' | 'es' ...
    #[serde(default)]
    pub lang: Option<String>,

    /// Filtre de domaine: 'site1.com,site2.org' ou '-excluded.com'
    #[serde(default)]
    pub domains: Option<String>,

    #[serde(default)]
    pub published_after: Option<String>, // YYYY-MM-DD
    #[serde(default)]
    pub published_before: Option<String>,

    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_limit")]
    pub limit: u32,

    #[serde(default)]
    pub denoise: Option<bool>,

    #[serde(default)]
    pub expand: Option<bool>,

    #[serde(default)]
    pub mode: Option<String>,

    #[serde(default)]
    pub cluster: Option<bool>,

    /// Rerank cosine via BGE-m3 (candle) après fetch des résultats. Embed
    /// query + N snippets en 1 batch, score cosine, resort desc. Best-effort :
    /// si le modèle n'est pas chargeable, fallback sur scoring lexical legacy.
    /// Activé par défaut en mode pro.
    #[serde(default)]
    pub rerank: Option<bool>,
}

fn default_search_category() -> String {
    "general".to_string()
}
fn default_country() -> String {
    "us".to_string()
}
fn default_page() -> u32 {
    1
}
fn default_limit() -> u32 {
    10
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct SearchResponse {
    pub results: Vec<SearchResultItem>,
    pub metadata: SearchMetadata,

    #[serde(skip_serializing_if = "Option::is_none")]
    pub clusters: Option<Vec<SearchCluster>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct SearchCluster {
    pub label: String,
    pub results: Vec<SearchResultItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct SearchResultItem {
    pub title: String,
    pub link: String,
    pub snippet: String,
    pub source: String,
    pub published_date: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct SearchMetadata {
    pub query: String,
    pub total_results: usize,
    pub latency_ms: u64,
    pub page: u32,
    pub limit: u32,
    pub search_type: String,
    pub language_used: Option<String>,
}

// 2. Endpoint /v1/scrape
#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct ScrapeRequest {
    #[validate(url)]
    pub url: String,

    #[serde(default = "default_format")]
    pub format: String, // 'markdown', 'text', 'html'

    /// Extraire uniquement le contenu principal (supprime nav/footer/pub)
    #[serde(default = "default_true")]
    pub main_content_only: bool,

    /// Inclure les images (URLs + alt text) dans la sortie Markdown
    #[serde(default)]
    pub include_images: bool,

    /// Inclure les hyperliens dans la sortie
    #[serde(default)]
    pub include_links: bool,

    /// Activer le proxy résidentiel rotatif pour contourner l'anti-bot
    #[serde(default)]
    pub advanced_proxy: bool,

    /// Forcer le moteur ra-pilot (browser-in-Rust avec JS + TLS fingerprint
    /// Chromium) en tier-1. Utile pour les sites avec anti-bot fort (Cloudflare).
    /// Alias `obscura_force` conservé pour rétrocompat des clients existants.
    #[serde(default, alias = "obscura_force")]
    pub stealth: bool,

    /// Code pays ISO 3166-1 alpha-2 (ex `"NZ"`, `"US"`, `"DE"`) pour router la
    /// requête sortante via un proxy résident dans ce pays. Nécessite que la
    /// variable d'environnement `OBSCURA_PROXY_<COUNTRY>` (uppercased) soit
    /// définie côté serveur. Sans config matching, le param est ignoré et la
    /// requête part en direct (fail-soft).
    #[serde(default)]
    pub proxy_country: Option<String>,
}

fn default_true() -> bool {
    true
}

fn default_format() -> String {
    "markdown".to_string()
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ScrapeResponse {
    pub url: String,
    pub title: String,
    pub content: String,
    pub metadata: ScrapeMetadata,
    /// Tier utilisé pour le fetch : `"http"` | `"stealth"` | `"chromium"`.
    pub tier_used: String,
    /// F6 — Données structurées extraites (JSON-LD schema.org, __NEXT_DATA__,
    /// Open Graph, Twitter Card, meta tags). Toutes optionnelles, présentes
    /// seulement si extraites avec succès. Voir `handlers::structured`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub structured: Option<crate::handlers::structured::StructuredData>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ScrapeMetadata {
    pub content_type: String, // 'markdown', 'text'
    pub token_count: usize,
    pub latency_ms: u64,
}

// 3. Endpoint /v1/map
#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct MapRequest {
    #[validate(url)]
    pub domain_url: String,

    #[serde(default = "default_map_limit")]
    #[validate(range(min = 1, max = 100000))]
    pub url_limit: usize,

    #[serde(default = "default_map_timeout")]
    #[validate(range(min = 1000, max = 60000))]
    pub timeout: u64,

    /// Profondeur maximale du crawl (si BFS utilisé)
    #[serde(default = "default_map_max_depth")]
    #[validate(range(min = 1, max = 10))]
    pub max_depth: u32,

    #[serde(default)]
    pub search_filter: Option<String>,

    #[serde(default)]
    pub ignore_sitemap: bool,

    #[serde(default)]
    pub include_subdomains: bool,

    /// Code pays ISO 3166-1 alpha-2 pour router la requête via un proxy
    /// résident dans ce pays (cf. doc `ScrapeRequest.proxy_country`).
    #[serde(default)]
    pub proxy_country: Option<String>,
}

fn default_map_limit() -> usize {
    5000
}
fn default_map_timeout() -> u64 {
    15000
}
fn default_map_max_depth() -> u32 {
    2
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MapResponse {
    pub urls: Vec<String>,
    pub total: usize,
    pub source: String, // 'sitemap', 'crawl'
}

// ── Endpoint /v1/maps/search (Google Maps POI scraper) ───────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct MapsSearchRequest {
    /// Mot-clé ou catégorie : "restaurants paris 11", "boulangerie", "vétérinaire 75011".
    #[validate(length(min = 1, max = 200))]
    pub query: String,

    /// Localisation optionnelle. Accepte 3 formats :
    ///   - texte libre ("Paris", "75011", "Lyon centre")
    ///   - couple lat,lng (ex "48.8566,2.3522")
    ///   - code postal
    #[validate(length(max = 100))]
    #[serde(default)]
    pub location: Option<String>,

    /// Nombre max de POIs retournés. Range 1-50, défaut 20.
    #[serde(default = "default_maps_limit")]
    pub limit: u32,

    /// Code langue ISO 639-1. Défaut "fr". Influence l'UI Google Maps
    /// (catégorie traduite, hours format, etc.).
    #[serde(default = "default_maps_language")]
    pub language: String,
}

fn default_maps_limit() -> u32 { 20 }
fn default_maps_language() -> String { "fr".to_string() }

/// 1 Point Of Interest extrait de Google Maps. Les champs `Option` reflètent
/// le fait que Google n'expose pas systématiquement tous les attributs dans
/// le feed (certains nécessiteraient un click sur le POI = coût ×N latence).
#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct PoiDTO {
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub address: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rating: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub review_count: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub website: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hours_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lat: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lng: Option<f64>,
    /// Lien canonique Google Maps (toujours présent — c'est le sélecteur racine).
    pub google_url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price_range: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail_url: Option<String>,
}

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct MapsSearchResponse {
    pub query: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    pub count: usize,
    pub pois: Vec<PoiDTO>,
    pub latency_ms: u64,
    /// Coût facturé pour cette requête (en USD).
    pub cost: f64,
    /// `true` si la réponse vient du cache Moka (vs scrape live).
    pub cached: bool,
}

// ── Endpoint /v1/maps/jobs (bulk async) ───────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct MapsJobRequest {
    /// Liste de queries à scraper séquentiellement. 1-100 entrées.
    #[validate(length(min = 1, max = 100))]
    pub queries: Vec<String>,
    #[serde(default = "default_maps_language")]
    pub language: String,
    /// Limite POIs par query. Cap absolu 50 (cohérent avec /search).
    #[serde(default = "default_maps_limit")]
    pub limit_per_query: u32,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MapsJobCreated {
    pub id: String,
    pub total: usize,
    pub status: String,
}

/// Réponse partielle pour une query du job. Stocké dans la colonne
/// `maps_jobs.results` comme array indexé sur `queries[]`.
#[derive(Debug, Serialize, Deserialize, Clone, Default, ToSchema)]
pub struct MapsJobQueryResult {
    pub query: String,
    pub count: usize,
    pub pois: Vec<PoiDTO>,
    pub latency_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

// ── Endpoint /v1/maps/reviews ─────────────────────────────────────────

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct MapsReviewsRequest {
    /// URL canonique Google Maps du POI (champ `google_url` de `PoiDTO`).
    #[validate(url)]
    pub google_url: String,
    /// Nb max de reviews retournées (1-50, défaut 20).
    #[serde(default = "default_reviews_limit")]
    pub limit: u32,
}

fn default_reviews_limit() -> u32 { 20 }

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct ReviewDTO {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rating: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub date_text: Option<String>,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub owner_response: Option<String>,
}

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct MapsReviewsResponse {
    pub google_url: String,
    pub count: usize,
    pub reviews: Vec<ReviewDTO>,
    pub latency_ms: u64,
    pub cost: f64,
    pub cached: bool,
}

// ─── /v1/maps/photos ──────────────────────────────────────────────────────
//
// Galerie photos d'un POI Google Maps (au-delà du thumbnail unique exposé
// dans `/v1/maps/search`). Scrape la page POI pour extraire toutes les URLs
// `lh3.googleusercontent.com` du carousel principal.

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct MapsPhotosRequest {
    /// URL canonique Google Maps du POI (champ `google_url` de `PoiDTO`).
    #[validate(url)]
    pub google_url: String,
    /// Nb max de photos retournées (1-50, défaut 10).
    #[serde(default = "default_photos_limit")]
    pub limit: u32,
}

fn default_photos_limit() -> u32 { 10 }

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct MapsPhotoDTO {
    /// URL CDN signée (lh3.googleusercontent.com). Valide quelques jours
    /// puis se périme — re-scraper si besoin de longue conservation.
    pub url: String,
    /// Largeur originale en pixels (extraite du paramètre URL `=w<n>-h<m>`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
}

#[derive(Debug, Serialize, Clone, ToSchema)]
pub struct MapsPhotosResponse {
    pub google_url: String,
    pub count: usize,
    pub photos: Vec<MapsPhotoDTO>,
    pub latency_ms: u64,
    pub cost: f64,
    pub cached: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MapsJobStatusDTO {
    pub id: String,
    pub status: String, // pending | running | completed | failed | cancelled
    pub total: i32,
    pub completed: i32,
    pub language: String,
    pub limit_per_query: i32,
    pub queries: Vec<String>,
    pub results: Vec<MapsJobQueryResult>,
    pub total_cost: f64,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
    pub completed_at: Option<chrono::DateTime<chrono::Utc>>,
}

// 4. Endpoint /v1/answer
#[allow(dead_code)]
#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct AnswerRequest {
    // --- Core ---
    #[validate(length(min = 1, max = 2000))]
    pub query: String,

    /// Modèle d'inférence : slot Liquid AI configuré via la console superadmin
    /// (ex. `ra_rapide`, `ra_equilibre`, `ra_profonde`, `ra_max`,
    /// `rootaccess-fast` pour le tier Pro).
    #[serde(default = "default_answer_model")]
    pub model: String,

    /// Prompt système personnalisé (override du prompt interne)
    #[serde(default)]
    pub system_prompt: Option<String>,

    // --- Inférence ---
    /// Nombre max de tokens de sortie
    #[serde(default = "default_max_output_tokens")]
    pub max_output_tokens: u32,

    /// Température de sampling (0.0 = déterministe, 1.0 = créatif)
    #[serde(default = "default_temperature")]
    pub temperature: f32,

    // --- Paramètres de recherche ---
    /// Type de recherche: 'general' | 'news' | 'finance' | 'academic'
    #[serde(default = "default_search_type")]
    pub search_type: String,

    /// Récence: 'any' | 'hour' | 'day' | 'week' | 'month' | 'year'
    #[serde(default = "default_recency")]
    pub recency: String,

    /// Code pays ISO 3166-1 alpha-2 (ex: 'fr', 'us', 'de')
    #[serde(default = "default_country")]
    pub country: String,

    /// Langue de recherche: 'auto' | 'fr' | 'en' | ...
    #[serde(default = "default_language")]
    pub language: String,

    /// Profondeur de recherche : `fast` (1 query × 3 sources × 1 LLM, ~1.5-2s)
    /// | `balanced` (1 query × 5 sources × 1 LLM, ~2-3s, **défaut**) |
    /// `deep` (decompose 5-8 sub-queries × 5-10 sources/sub × 2 rounds gap-check, ~15-25s).
    ///
    /// Si absent, le handler lit la préférence user (`user_preferences.answer_depth`)
    /// — settable depuis le dashboard. Si l'user n'a pas de préférence → `balanced`.
    #[serde(default)]
    pub depth: Option<crate::user_prefs::AnswerDepth>,

    /// Filtre de domaine: '"+site.com, -excluded.com"'
    #[serde(default)]
    pub domain_filter: Option<String>,

    // --- Paramètres de sortie ---
    /// Format de sortie: 'markdown' | 'html' | 'json'
    #[serde(default = "default_answer_format")]
    pub format: String,

    /// Inclure les citations inline [1] dans la réponse
    #[serde(default = "default_true")]
    pub include_citations: bool,

    /// Retourner la liste des sources dans la réponse
    #[serde(default = "default_true")]
    pub return_sources: bool,

    /// Activer le streaming SSE (Server-Sent Events)
    #[serde(default)]
    pub stream: Option<bool>,

    /// UUID d'un corpus privé à interroger en plus (ou à la place) du web.
    /// Si présent, le pipeline ajoute les top-K chunks RAG aux sources finales
    /// avec `source: "private"`. Search hybride pgvector + BM25 + RRF fusion.
    #[serde(default)]
    pub corpus_id: Option<String>,

    /// Images jointes au prompt, sous forme de **data URIs** base64 :
    #[serde(default)]
    pub images: Option<Vec<String>>,

    /// Si true, ignore complètement la recherche web et répond uniquement
    /// sur la base des connaissances du modèle. Utile quand le moteur de
    /// search est indisponible ou quand le prompt contient déjà tout le
    /// contexte nécessaire.
    #[serde(default)]
    pub skip_search: Option<bool>,
}

/// Default vide → laisse `acquire_engine_for` tomber sur le `default_model_name`
/// chargé côté serveur (peu importe le vrai nom GGUF). Les noms publics
/// `ra_*` (ra_rapide, ra_equilibre, etc.) ne doivent jamais être hardcoded
/// comme default — sinon les modèles custom chargés via `/admin/lab/model/load`
/// rejettent toute requête sans `model` explicite.
fn default_answer_model() -> String {
    String::new()
}
fn default_max_output_tokens() -> u32 {
    2000
}
fn default_temperature() -> f32 {
    0.7
}
fn default_search_type() -> String {
    "general".to_string()
}
fn default_recency() -> String {
    "any".to_string()
}
fn default_language() -> String {
    "auto".to_string()
}
fn default_answer_format() -> String {
    "markdown".to_string()
}

/// Latence par phase du pipeline RAG (millisecondes).
#[derive(Debug, Default, Clone, Serialize, ToSchema)]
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

#[derive(Debug, Serialize, ToSchema)]
pub struct AnswerResponse {
    pub answer: String,
    pub sources: Vec<SearchResultItem>,
    pub latency_ms: u64,
    pub metadata: AnswerMetadata,
    /// Slug du permalink public (`/r/:slug`), si la réponse a été persistée.
    /// `None` si l'INSERT a échoué ou si la table `answers` n'existe pas encore.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub permalink: Option<String>,
    /// Détail des latences par phase (absent en mode non-streaming si non disponible).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latency_breakdown: Option<LatencyBreakdown>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AnswerMetadata {
    pub model: String,
    pub tokens: Option<usize>,
    pub sources_count: usize,
    pub search_type: String,
    pub format: String,
}

// 5. Endpoint /v1/transcript
#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct TranscriptRequest {
    #[validate(url)]
    pub video_url: String,

    #[serde(default)]
    pub lang: Option<String>, // ex: "fr", "en"
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TranscriptResponse {
    pub video_id: String,
    pub title: String,
    pub transcript: Vec<TranscriptSegment>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct TranscriptSegment {
    pub start: f64,
    pub duration: f64,
    pub text: String,
}

// 6. Endpoint /v1/crawl
#[derive(Debug, Clone, Deserialize, Validate, ToSchema)]
pub struct CrawlRequest {
    #[validate(url)]
    pub url: String,

    /// Profondeur maximale de crawl (1 = liens directs, 2 = liens de liens, max 5)
    #[serde(default = "default_crawl_depth")]
    #[validate(range(min = 1, max = 5))]
    pub max_depth: u32,

    /// Nombre maximal de pages à crawler (défaut 50, max 500)
    #[serde(default = "default_max_pages")]
    #[validate(range(min = 1, max = 500))]
    pub max_pages: u32,

    /// Format de sortie du contenu: 'markdown' | 'text' | 'html'
    #[serde(default = "default_format")]
    pub format: String,

    /// Forcer le moteur ra-pilot (browser stealth in-process) pour chaque page
    /// crawlée — plus lent, contourne les anti-bots Cloudflare/captcha.
    /// Alias `obscura_force` conservé pour rétrocompat.
    #[serde(default, alias = "obscura_force")]
    pub stealth: bool,

    /// Mots-clés pour filtrer les pages retournées (case-insensitive, OR-logic).
    /// Si fourni et non vide, seules les pages dont le titre OU le contenu
    /// extrait contient au moins un des mots-clés sont incluses dans la réponse.
    /// Idéal pour la veille thématique : ex. `["RGPD", "CNIL", "cookies"]` sur
    /// un site juridique. Le crawl explore tout le site puis filtre — la
    /// facturation reste sur les pages crawlées avec succès, pas sur les pages
    /// retournées.
    #[serde(default)]
    pub keywords: Option<Vec<String>>,

    /// Code pays ISO 3166-1 alpha-2 pour router la requête via un proxy
    /// résident dans ce pays (cf. doc `ScrapeRequest.proxy_country`).
    #[serde(default)]
    pub proxy_country: Option<String>,

    /// Pré-seed le frontier BFS avec les URLs du sitemap.xml du domaine
    /// (parse robots.txt + paths communs + recursion bornée 3 niveaux).
    /// Défaut: true. Set `false` pour désactiver et n'utiliser que le BFS.
    #[serde(default)]
    pub use_sitemap: Option<bool>,

    /// Filtre glob d'inclusion : la page n'est crawlée que si son path
    /// matche au moins un pattern (ex: `["/blog/*", "/articles/*"]`).
    /// Vide ou None = pas de filtre d'inclusion.
    #[serde(default)]
    pub include_patterns: Option<Vec<String>>,

    /// Filtre glob d'exclusion : la page est skip si son path matche au
    /// moins un pattern (ex: `["/admin/*", "/wp-*"]`).
    #[serde(default)]
    pub exclude_patterns: Option<Vec<String>>,

    /// Profil browser à utiliser pour les requêtes : `chrome` (défaut),
    /// `chrome-macos`, `firefox`, `safari-ios`, `edge`. SafariIos contourne
    /// DataDome (immobiliare.it, idealista.it).
    #[serde(default)]
    pub browser_profile: Option<String>,

    /// Respecter robots.txt du domaine cible. Défaut: `true`.
    /// `false` = ignore robots.txt — utile en debug quand le site interdit
    /// tout sauf la racine (typique des installations WordPress par défaut),
    /// ou pour scraper son propre site.
    #[serde(default)]
    pub respect_robots: Option<bool>,

    /// Autoriser le crawl des sous-domaines (ex: `blog.example.com` depuis
    /// `example.com`). Défaut: `false`. Mettre `true` est aussi le bon
    /// réflexe quand on part de `www.example.com` mais que les liens
    /// internes pointent vers `example.com` (cas classique).
    #[serde(default)]
    pub allow_subdomains: Option<bool>,
}

fn default_crawl_depth() -> u32 {
    2
}
fn default_max_pages() -> u32 {
    50
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CrawlResponse {
    pub pages: Vec<CrawlPage>,
    pub total_pages: usize,
    pub root_url: String,
    pub latency_ms: u64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CrawlPage {
    pub url: String,
    pub title: String,
    pub content: String,
    pub depth: u32,
    pub links_found: usize,
}

// 7. Endpoint /v1/documents
#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct DocumentRequest {
    /// URL du document à extraire (PDF, HTML, texte brut)
    #[validate(url)]
    pub url: String,

    /// Format de sortie: 'markdown' | 'text'
    #[serde(default = "default_doc_format")]
    pub format: String,
}

fn default_doc_format() -> String {
    "markdown".to_string()
}

#[derive(Debug, Serialize, ToSchema)]
pub struct DocumentResponse {
    pub url: String,
    pub title: String,
    pub content: String,
    pub doc_type: String, // 'pdf', 'html', 'text'
    pub page_count: Option<u32>,
    pub word_count: usize,
    pub latency_ms: u64,
}

// ── Endpoint /v1/translate (alternative DeepL / Google Translate) ─────

/// Input texte : soit une string unique (cas usuel API DeepL `text` simple),
/// soit un array pour batch — chaque item est traduit indépendamment et
/// retourné dans le même ordre dans `translations[]`.
#[derive(Debug, Clone, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum TranslateInput {
    Single(String),
    Batch(Vec<String>),
}

impl TranslateInput {
    pub fn items(&self) -> Vec<String> {
        match self {
            TranslateInput::Single(s) => vec![s.clone()],
            TranslateInput::Batch(v) => v.clone(),
        }
    }
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct TranslateRequest {
    /// Texte à traduire — string unique ou array (batch).
    pub text: TranslateInput,

    /// Code langue cible (ISO 639-1, optionnellement variant : "EN-US",
    /// "PT-BR"). Insensible à la casse. Requis.
    #[validate(length(min = 2, max = 10))]
    pub target_lang: String,

    /// Code langue source. "auto" pour détection automatique. Défaut "auto".
    #[serde(default = "default_translate_source")]
    #[validate(length(min = 2, max = 10))]
    pub source_lang: String,

    /// Niveau de formalité. Valeurs : "default" | "more" | "less".
    /// Utile pour DE, FR, IT, ES, NL, PL, PT, JA, RU. Ignoré pour les
    /// autres langues.
    #[serde(default = "default_translate_formality")]
    pub formality: String,

    /// Contexte additionnel non traduit. Aide la désambiguïsation
    /// (équivalent du paramètre `context` de DeepL).
    #[serde(default)]
    pub context: Option<String>,

    /// Préserver le formatage et la casse exacte (defaut: true).
    #[serde(default = "default_true")]
    pub preserve_formatting: bool,

    /// Modèle public :
    ///   - `"ra_rapide"` (défaut) : slot local rapide.
    ///   - `"ra_equilibre"`       : slot local équilibré.
    ///   - `"ra_profonde"`        : slot local profond.
    ///   - `"ra_max"`             : slot local qualité maximale.
    ///   - `"rootaccess-fast"`    : Cerebras (Pro tier), sub-seconde.
    ///
    /// Si l'admin n'a pas configuré le slot demandé et que la clé
    /// Cerebras est disponible, fallback automatique sur `rootaccess-fast`.
    /// Sinon, retourne 503. BYOK n'est pas exposé sur cet endpoint.
    #[serde(default = "default_translate_model")]
    pub model: String,

    /// Glossaire optionnel : map `terme_source -> terme_cible`. Les paires
    /// sont injectées dans le system prompt avec instruction stricte de
    /// préserver les traductions données.
    #[serde(default)]
    pub glossary: Option<std::collections::HashMap<String, String>>,
}

fn default_translate_source() -> String { "auto".to_string() }
fn default_translate_formality() -> String { "default".to_string() }
fn default_translate_model() -> String { "ra_rapide".to_string() }

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct TranslationItem {
    /// Langue source effectivement utilisée. Vaut le code source si fourni,
    /// sinon la détection du modèle.
    pub detected_source_lang: String,
    /// Texte traduit.
    pub text: String,
    /// Nombre de caractères facturés (= `chars().count()` du texte source, codepoints UTF-8).
    pub billed_characters: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct TranslateResponse {
    /// Une entrée par texte fourni (ordre préservé).
    pub translations: Vec<TranslationItem>,
    /// Total caractères source facturés pour cette requête (somme sur le batch).
    pub total_characters: usize,
    /// Coût en EUR HT pour cette requête (0 si hit cache).
    pub cost: f64,
    /// Modèle public effectivement utilisé (ra_rapide | ra_equilibre | ra_profonde | ra_max | rootaccess-fast).
    pub model: String,
    /// `true` si la totalité de la requête est un hit cache.
    pub cached: bool,
    pub latency_ms: u64,
}

// ── Endpoint /v1/rephrase (Write API — réécriture + grammaire + style) ───

/// Input texte : soit une string unique soit un array pour batch.
#[derive(Debug, Clone, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum RephraseInput {
    Single(String),
    Batch(Vec<String>),
}

impl RephraseInput {
    pub fn items(&self) -> Vec<String> {
        match self {
            RephraseInput::Single(s) => vec![s.clone()],
            RephraseInput::Batch(v) => v.clone(),
        }
    }
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct RephraseRequest {
    /// Texte à réécrire — string unique ou array (batch).
    pub text: RephraseInput,

    /// Langue cible de la réécriture. Si absent ou "auto", la même langue que
    /// l'input est utilisée (corrige grammaire + style sans traduire). Si
    /// présent et différent de la source, le texte est traduit ET réécrit
    /// dans le style demandé.
    #[serde(default = "default_rephrase_target")]
    pub target_lang: String,

    /// Style de réécriture. Valeurs :
    ///   - `"default"`   : neutre, corrige juste grammaire + fluidité
    ///   - `"academic"`  : registre académique, prudent, structuré
    ///   - `"business"`  : registre professionnel, direct, courtois
    ///   - `"casual"`    : registre informel, contractions OK
    ///   - `"simple"`    : simplifie le vocabulaire et la syntaxe (B2/B1)
    ///   - `"concise"`   : raccourcit drastiquement sans perdre de sens
    #[serde(default = "default_rephrase_style")]
    pub style: String,

    /// Tonalité. Valeurs : `"default"` | `"enthusiastic"` | `"friendly"`
    /// | `"confident"` | `"diplomatic"`.
    #[serde(default = "default_rephrase_tone")]
    pub tone: String,

    /// Contexte additionnel non réécrit (cadre, public cible, etc.).
    #[serde(default)]
    pub context: Option<String>,

    /// Modèle public — mêmes valeurs que `/v1/translate` :
    ///   - `"ra_rapide"` (défaut) : slot local rapide.
    ///   - `"ra_equilibre"`       : slot local équilibré.
    ///   - `"ra_profonde"`        : slot local profond.
    ///   - `"ra_max"`             : slot local qualité maximale.
    ///   - `"rootaccess-fast"`    : Cerebras (Pro tier).
    ///
    /// BYOK non exposé sur cet endpoint.
    #[serde(default = "default_translate_model")]
    pub model: String,
}

fn default_rephrase_target() -> String { "auto".to_string() }
fn default_rephrase_style() -> String { "default".to_string() }
fn default_rephrase_tone() -> String { "default".to_string() }

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct RephraseItem {
    /// Langue source détectée (= input lang).
    pub detected_source_lang: String,
    /// Langue effectivement écrite en sortie.
    pub target_lang: String,
    /// Texte réécrit.
    pub text: String,
    /// Caractères source facturés (= `chars().count()` du texte d'entrée, codepoints UTF-8).
    pub billed_characters: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct RephraseResponse {
    pub rephrases: Vec<RephraseItem>,
    pub total_characters: usize,
    /// Coût en EUR HT pour cette requête (0 si hit cache).
    pub cost: f64,
    /// Modèle public effectivement utilisé (ra_rapide | ra_equilibre | ra_profonde | ra_max | rootaccess-fast).
    pub model: String,
    pub style: String,
    pub tone: String,
    pub cached: bool,
    pub latency_ms: u64,
}
