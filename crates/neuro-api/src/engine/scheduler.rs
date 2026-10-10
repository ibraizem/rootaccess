//! Continuous-batching scheduler — sert K séquences simultanées sur 1 seul
//! `llama_context`.
//!
//! ## Pourquoi
//!
//! Le pattern legacy (cf. `wrapper.rs::Engine::generate`) sérialise toutes les
//! requêtes derrière un `Mutex<Engine>` : 1 contexte = 1 inférence à la fois.
//! Avec un `EnginePool` de N slots, on a au mieux N inférences en parallèle au
//! prix de N × (model_weights + KV cache).
//!
//! llama.cpp supporte nativement le **continuous batching** : 1 seul
//! `llama_context` peut faire avancer K séquences indépendantes (chacune avec
//! son `seq_id` distinct), en mixant leurs tokens dans un même
//! `llama_batch` → 1 seul `llama_decode` pour K avancées d'1 token.
//!
//! Coût mémoire : `model_weights + K × KV_per_seq` au lieu de
//! `K × (model + KV)` → division par K du coût modèle.
//!
//! ## Architecture
//!
//! ```text
//!   Handler answer.rs                Handler chat.rs        ...
//!         │                                │
//!         │  scheduler.submit(prompt, params)
//!         ▼                                ▼
//!   ┌──────────────────────────────────────────────────────┐
//!   │ mpsc::UnboundedSender<SchedulerCmd>                 │
//!   └─────────────────┬────────────────────────────────────┘
//!                     ▼
//!   ┌──────────────────────────────────────────────────────┐
//!   │ Scheduler thread (std::thread::spawn, blocking)     │
//!   │                                                      │
//!   │ Loop {                                              │
//!   │   1. Drain cmd_rx (try_recv) → file `pending`        │
//!   │   2. Allouer slots libres aux pending                │
//!   │   3. Construire batch mixte (1 token / seq active)   │
//!   │   4. llama_decode UNE fois                           │
//!   │   5. Sample next_token par seq → push chunk via mpsc │
//!   │   6. EOG / max_tokens → libère slot, clear_kv_seq    │
//!   │ }                                                    │
//!   └──────────────────────────────────────────────────────┘
//!                     │
//!                     ▼ (1 channel par seq)
//!         mpsc::Sender<ChunkResult> → client receveur
//! ```
//!
//! ## Limites V1
//!
//! - Le scheduler tourne dans un `std::thread::spawn` (blocking) car les FFI
//!   `llama_decode` sont synchrones et la boucle ne peut pas céder le thread.
//!   Le canal de commandes est tokio-mpsc (Send) → pont sync↔async transparent.
//! - Pas de priorité entre seqs : round-robin pur.
//! - Pas de prefill chunking inter-seqs : si une seq a un prompt > `n_batch`,
//!   son prefill consomme plusieurs ticks (les autres seqs continuent à avancer
//!   d'1 token chacune en parallèle pendant ce temps, c'est OK).
//! - Cancel : si le client drop son `mpsc::Receiver<ChunkResult>`, la
//!   `try_send` du scheduler échoue → le slot est libéré au tick suivant.

use crate::engine::ffi;
use crate::engine::wrapper::{drain_utf8, sample_token, Engine, SamplingParams};
use crate::engine::chat_template::ChatTemplate;

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

// ─────────────────────────────────────────────────────────────────────────────
// API publique
// ─────────────────────────────────────────────────────────────────────────────

/// Façade asynchrone vers le scheduler interne.
///
/// Construit avec [`CbScheduler::spawn`], cloneable (l'`Arc` est partagé entre
/// tous les handlers). Le scheduler vit pour toute la durée du process — un
/// `Drop` envoie un signal de shutdown via le canal.
#[derive(Clone)]
pub struct CbScheduler {
    cmd_tx: mpsc::UnboundedSender<SchedulerCmd>,
    tokenizer: Arc<TokenizerHandle>,
    n_seq_max: usize,
    n_ctx: u32,
    vocab_size: i32,
    n_batch: u32,
    /// Indique si un draft engine a été chargé en parallèle du main (active
    /// le path speculative decoding via `submit_with_draft`).
    has_draft: bool,
    /// Chat template détecté depuis le GGUF du modèle chargé.
    template: ChatTemplate,
    /// Stats acceptance ratio cumulés depuis le boot du scheduler.
    /// Tuple : (tokens proposés, tokens acceptés). Pour exposer l'acceptance
    /// rate dans Diagnostics / Engines tab.
    spec_stats: Arc<std::sync::Mutex<SpecStatsInner>>,
}

#[derive(Debug, Default, Clone, Copy)]
struct SpecStatsInner {
    drafted: u64,
    accepted: u64,
    requests: u64,
}

/// Wrapper Send+Sync autour du pointeur immuable `*const llama_vocab`. Permet
/// aux handlers de tokeniser un prompt sans devoir transiter par le scheduler
/// thread (le vocab est read-only après load_model).
pub struct TokenizerHandle {
    vocab: *const ffi::llama_vocab,
    bos_token: Option<i32>,
}

// SAFETY : llama_vocab est immutable après load_from_file. `llama_tokenize` et
// `llama_token_to_piece` sont thread-safe car ils n'écrivent rien sur le vocab.
unsafe impl Send for TokenizerHandle {}
unsafe impl Sync for TokenizerHandle {}

impl TokenizerHandle {
    pub fn tokenize(&self, text: &str, add_special: bool) -> Result<Vec<i32>, String> {
        let text_c = text.as_bytes();
        let mut buf = vec![0i32; text.len() + 8];
        let n = unsafe {
            ffi::llama_tokenize(
                self.vocab,
                text_c.as_ptr() as *const std::os::raw::c_char,
                text_c.len() as i32,
                buf.as_mut_ptr(),
                buf.len() as i32,
                add_special,
                true,
            )
        };
        if n < 0 {
            buf.resize((-n) as usize, 0);
            let n2 = unsafe {
                ffi::llama_tokenize(
                    self.vocab,
                    text_c.as_ptr() as *const std::os::raw::c_char,
                    text_c.len() as i32,
                    buf.as_mut_ptr(),
                    buf.len() as i32,
                    add_special,
                    false,
                )
            };
            if n2 < 0 {
                return Err(format!("tokenize failed: {}", n2));
            }
            buf.truncate(n2 as usize);
        } else {
            buf.truncate(n as usize);
        }
        Ok(buf)
    }

    /// BOS si dispo pour le modèle (utile pour préfixer le prompt si besoin).
    pub fn bos_token(&self) -> Option<i32> {
        self.bos_token
    }
}

impl CbScheduler {
    /// Lance le scheduler. Consomme l'`Engine` (qui devient propriété du thread
    /// scheduler). Le caller doit avoir préalablement chargé le modèle avec
    /// `n_seq_max ≥ K` côté FFI (cf. `LoadOpts.n_seq_max`).
    pub fn spawn(engine: Engine, n_seq_max: usize) -> Self {
        Self::spawn_with_draft(engine, None, n_seq_max)
    }

    /// Variante qui charge en parallèle un draft engine pour le **speculative
    /// decoding**. Le draft tourne séquentiellement dans le même thread
    /// scheduler (path exclusif comme la vision — drain CB d'abord).
    ///
    /// Architecture : draft propose K tokens (sample_token greedy), main fait
    /// 1 forward pass batch sur les K tokens, on accept les tokens dont
    /// l'argmax main matche le draft, on stop au premier mismatch (+1 bonus
    /// token sampled par main). Si tous K sont accepted → +1 bonus = K+1 tokens
    /// par tick. Speedup typique 1.5–3× selon le ratio draft/main et le taux
    /// d'acceptance.
    pub fn spawn_with_draft(
        engine: Engine,
        draft_engine: Option<Engine>,
        n_seq_max: usize,
    ) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::unbounded_channel();
        let n_ctx = engine.n_ctx();
        let vocab_size = engine.vocab_size();
        let n_batch = engine.n_batch();
        let has_draft = draft_engine.is_some();
        let template = engine.detect_template();
        let tokenizer = Arc::new(TokenizerHandle {
            vocab: engine.vocab_raw(),
            bos_token: None,
        });
        let spec_stats = Arc::new(std::sync::Mutex::new(SpecStatsInner::default()));
        let spec_stats_loop = spec_stats.clone();

        std::thread::Builder::new()
            .name("cb-scheduler".to_string())
            .spawn(move || scheduler_loop(engine, draft_engine, cmd_rx, n_seq_max, spec_stats_loop))
            .expect("scheduler thread spawn");

        Self {
            cmd_tx,
            tokenizer,
            n_seq_max,
            n_ctx,
            vocab_size,
            n_batch,
            has_draft,
            template,
            spec_stats,
        }
    }

    /// Indique si un draft engine a été chargé (speculative decoding actif).
    pub fn has_draft(&self) -> bool {
        self.has_draft
    }

    /// Chat template détecté depuis le GGUF du modèle (tokenizer.chat_template).
    pub fn chat_template(&self) -> ChatTemplate {
        self.template
    }

    /// Snapshot des stats spec decode : (drafted, accepted, requests).
    /// Acceptance rate = accepted / drafted.
    pub fn spec_stats(&self) -> (u64, u64, u64) {
        match self.spec_stats.lock() {
            Ok(g) => (g.drafted, g.accepted, g.requests),
            Err(_) => (0, 0, 0),
        }
    }

    /// Soumet une requête en mode speculative decoding. Renvoie une erreur
    /// immédiate si aucun draft engine n'a été chargé pour ce scheduler.
    ///
    /// `k_draft` : nombre de tokens proposés par le draft à chaque tick (4-8
    /// typiquement, plus = plus de speedup si acceptance >0.7, moins si <0.5).
    pub fn submit_with_draft(
        &self,
        prompt_tokens: Vec<i32>,
        max_new_tokens: usize,
        k_draft: usize,
        params: SamplingParams,
        cancel: Arc<AtomicBool>,
    ) -> Result<mpsc::Receiver<ChunkResult>, &'static str> {
        if !self.has_draft {
            return Err("no draft engine configured for this scheduler");
        }
        if prompt_tokens.is_empty() {
            return Err("empty prompt");
        }
        let (chunk_tx, chunk_rx) = mpsc::channel(256);
        self.cmd_tx
            .send(SchedulerCmd::SubmitSpec {
                prompt_tokens,
                max_new_tokens,
                k_draft: k_draft.clamp(1, 16),
                params,
                chunk_tx,
                cancel,
            })
            .map_err(|_| "scheduler thread dropped")?;
        Ok(chunk_rx)
    }

    /// Helper de tokenisation accessible côté handler (sans transiter par le
    /// scheduler thread). Le vocab étant immuable après `load_model`, l'appel
    /// est safe et thread-safe.
    pub fn tokenizer(&self) -> Arc<TokenizerHandle> {
        self.tokenizer.clone()
    }

    pub fn n_batch(&self) -> u32 {
        self.n_batch
    }

    /// Soumet une séquence à générer. Retourne un canal qui émet :
    /// - `ChunkResult::Token(piece)` pour chaque chunk UTF-8 streamé
    /// - `ChunkResult::Done(produced)` quand EOG ou max_tokens atteint
    /// - `ChunkResult::Error(msg)` en cas d'erreur (FFI decode, capacité dépassée)
    ///
    /// Si tous les slots sont occupés, la séquence attend en file (FIFO).
    /// Pour annuler côté caller : set `cancel.store(true)` ou drop le receveur.
    pub fn submit(
        &self,
        prompt_tokens: Vec<i32>,
        max_new_tokens: usize,
        params: SamplingParams,
        cancel: Arc<AtomicBool>,
    ) -> Result<mpsc::Receiver<ChunkResult>, &'static str> {
        if prompt_tokens.is_empty() {
            return Err("empty prompt");
        }
        // Buffer généreux : un seq rapide produit ~50 tok/s, un slow client
        // peut consommer plus lentement → on évite un drop intempestif.
        let (chunk_tx, chunk_rx) = mpsc::channel(256);
        self.cmd_tx
            .send(SchedulerCmd::Submit {
                prompt_tokens,
                max_new_tokens,
                params,
                chunk_tx,
                cancel,
            })
            .map_err(|_| "scheduler thread dropped")?;
        Ok(chunk_rx)
    }

    /// Snapshot des stats du scheduler (utile pour /admin/queues + metrics).
    pub async fn stats(&self) -> Option<SchedulerStats> {
        let (tx, rx) = oneshot::channel();
        self.cmd_tx.send(SchedulerCmd::Stats(tx)).ok()?;
        rx.await.ok()
    }

    /// Indique si le modèle chargé a un encoder vision (mmproj/mtmd) actif.
    /// Round-trip via le scheduler thread car l'`Engine` y est confiné.
    pub async fn has_mmproj(&self) -> bool {
        let (tx, rx) = oneshot::channel();
        if self.cmd_tx.send(SchedulerCmd::HasMmproj(tx)).is_err() {
            return false;
        }
        rx.await.unwrap_or(false)
    }

    /// Soumet une requête vision (texte + N images). Le scheduler attend que
    /// tous les slots CB soient libres avant d'exécuter `generate_with_images`
    /// car ce dernier reset le KV cache (incompatible avec les seqs CB en cours).
    pub fn submit_vision(
        &self,
        prompt_with_markers: String,
        images: Vec<Vec<u8>>,
        max_new_tokens: usize,
        params: SamplingParams,
        cancel: Arc<AtomicBool>,
    ) -> Result<mpsc::Receiver<ChunkResult>, &'static str> {
        if prompt_with_markers.is_empty() {
            return Err("empty prompt");
        }
        let (chunk_tx, chunk_rx) = mpsc::channel(256);
        self.cmd_tx
            .send(SchedulerCmd::SubmitVision {
                prompt_with_markers,
                images,
                max_new_tokens,
                params,
                chunk_tx,
                cancel,
            })
            .map_err(|_| "scheduler thread dropped")?;
        Ok(chunk_rx)
    }

    pub fn n_seq_max(&self) -> usize {
        self.n_seq_max
    }

    pub fn n_ctx(&self) -> u32 {
        self.n_ctx
    }

    pub fn vocab_size(&self) -> i32 {
        self.vocab_size
    }
}

impl Drop for CbScheduler {
    fn drop(&mut self) {
        // Le drop n'arrive qu'à la fin du process (l'Arc est en static-like).
        // Best-effort : signale au thread de sortir proprement.
        let _ = self.cmd_tx.send(SchedulerCmd::Shutdown);
    }
}

/// Événement émis par le scheduler pour une séquence en cours.
#[derive(Debug, Clone)]
pub enum ChunkResult {
    /// Chunk UTF-8 streamé (1 ou plusieurs tokens combinés en piece lisible).
    Token(String),
    /// Génération terminée — `produced` = nb de tokens générés (hors prompt).
    Done(usize),
    /// Erreur fatale pour cette seq — slot libéré.
    Error(String),
}

/// Stats agrégées du scheduler — exposable via /admin/queues.
#[derive(Debug, Clone)]
pub struct SchedulerStats {
    pub active_seqs: usize,
    pub pending_submits: usize,
    pub pending_vision: usize,
    pub pending_spec: usize,
    pub n_seq_max: usize,
    pub total_decode_ticks: u64,
    pub total_seqs_served: u64,
    /// Nombre de fois où le drain barrier a bloqué un nouveau dispatch CB
    /// pour laisser passer une vision/spec en tête de queue. Pic = signal
    /// que la charge mixte vision+CB est élevée — utile pour décider
    /// d'ajouter un 2e engine séparé pour la vision si nécessaire.
    pub drain_barrier_ticks: u64,
    /// Latence d'attente p99 d'une requête vision (ms) — mesure du temps
    /// entre l'arrivée dans la queue et le dispatch effectif. Idle quand
    /// pas de vision récente.
    pub vision_wait_p99_ms: u64,
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

enum SchedulerCmd {
    Submit {
        prompt_tokens: Vec<i32>,
        max_new_tokens: usize,
        params: SamplingParams,
        chunk_tx: mpsc::Sender<ChunkResult>,
        cancel: Arc<AtomicBool>,
    },
    /// Requête vision (mmproj/mtmd) — exclusive : draine d'abord les seqs CB
    /// actives car `Engine::generate_with_images` reset le KV cache.
    SubmitVision {
        prompt_with_markers: String,
        images: Vec<Vec<u8>>,
        max_new_tokens: usize,
        params: SamplingParams,
        chunk_tx: mpsc::Sender<ChunkResult>,
        cancel: Arc<AtomicBool>,
    },
    /// Requête speculative decoding — exclusive comme la vision. Le draft
    /// engine propose K tokens, le main verify en 1 forward pass batch, on
    /// accepte tant que les argmax matchent.
    SubmitSpec {
        prompt_tokens: Vec<i32>,
        max_new_tokens: usize,
        k_draft: usize,
        params: SamplingParams,
        chunk_tx: mpsc::Sender<ChunkResult>,
        cancel: Arc<AtomicBool>,
    },
    HasMmproj(oneshot::Sender<bool>),
    Stats(oneshot::Sender<SchedulerStats>),
    Shutdown,
}

struct SeqState {
    seq_id: i32,
    chunk_tx: mpsc::Sender<ChunkResult>,
    cancel: Arc<AtomicBool>,

    /// Position d'écriture suivante dans le KV cache pour ce seq_id.
    pos: i32,

    /// Tokens à pousser dans le prochain `llama_decode` (jamais > n_batch).
    pending_decode: Vec<i32>,

    /// Reste du prompt à prefill (vide une fois passé en `Decoding`).
    prompt_remaining: Vec<i32>,

    phase: SeqPhase,

    // Sampling state
    params: SamplingParams,
    recent: VecDeque<i32>,
    rng: rand::rngs::SmallRng,
    byte_carry: Vec<u8>,

    // Budget
    max_new_tokens: usize,
    produced: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum SeqPhase {
    /// Prompt en cours d'ingestion (multi-tick si > n_batch).
    Prefilling,
    /// Prompt ingéré, on génère 1 token / tick avec sample.
    Decoding,
}

/// Boucle principale du scheduler — tourne dans un `std::thread`.
///
/// Convention : on consomme les commandes sans bloquer (`try_recv`), on
/// alloue les slots libres aux pending submits, on construit un batch
/// avec 1 token de chaque seq active, on `llama_decode` UNE FOIS, on sample
/// pour chaque seq et on push le chunk au receveur. Loop infini.
fn scheduler_loop(
    mut engine: Engine,
    mut draft_engine: Option<Engine>,
    mut cmd_rx: mpsc::UnboundedReceiver<SchedulerCmd>,
    n_seq_max: usize,
    spec_stats: Arc<std::sync::Mutex<SpecStatsInner>>,
) {
    use rand::SeedableRng;

    let ctx = engine.ctx_raw();
    let vocab_size = engine.vocab_size() as usize;
    let n_batch = engine.n_batch() as usize;
    let n_ctx = engine.n_ctx();

    // Slots : indexé par seq_id (0..n_seq_max). None = libre.
    let mut slots: Vec<Option<SeqState>> = (0..n_seq_max).map(|_| None).collect();
    let mut free_slots: VecDeque<usize> = (0..n_seq_max).collect();

    // Soumissions en attente de slot libre (FIFO).
    let mut pending: VecDeque<SchedulerCmd> = VecDeque::new();
    // Requêtes vision en attente — traitées en exclusif quand slots vides.
    // Le `Instant` parallèle = quand la commande est entrée dans cette queue,
    // utilisé pour mesurer le temps d'attente effectif au dispatch.
    let mut pending_vision: VecDeque<SchedulerCmd> = VecDeque::new();
    let mut pending_vision_at: VecDeque<std::time::Instant> = VecDeque::new();
    // Requêtes speculative decoding — idem, exclusif.
    let mut pending_spec: VecDeque<SchedulerCmd> = VecDeque::new();
    let mut pending_spec_at: VecDeque<std::time::Instant> = VecDeque::new();

    // Stats
    let mut total_decode_ticks: u64 = 0;
    let mut total_seqs_served: u64 = 0;
    let mut drain_barrier_ticks: u64 = 0;
    // Sliding window des dernières latences vision (ms) — pour p99 approx.
    // 64 échantillons suffisent pour une métrique cheap : pic visible en
    // moins de 64 vision requests.
    let mut vision_wait_window: VecDeque<u64> = VecDeque::with_capacity(64);

    // Capacité max d'un batch envoyé à llama_decode. On reste sous `n_batch`
    // (limite imposée par cparams.n_batch — au-delà c'est un re-allocate côté C).
    let batch_capacity = n_batch.max(256);

    'outer: loop {
        // ── 1. Drain les commandes (non-bloquant) ─────────────────────────
        loop {
            match cmd_rx.try_recv() {
                Ok(SchedulerCmd::Shutdown) => break 'outer,
                Ok(cmd @ SchedulerCmd::Submit { .. }) => pending.push_back(cmd),
                Ok(cmd @ SchedulerCmd::SubmitVision { .. }) => {
                    pending_vision.push_back(cmd);
                    pending_vision_at.push_back(std::time::Instant::now());
                }
                Ok(cmd @ SchedulerCmd::SubmitSpec { .. }) => {
                    pending_spec.push_back(cmd);
                    pending_spec_at.push_back(std::time::Instant::now());
                }
                Ok(SchedulerCmd::HasMmproj(tx)) => {
                    let _ = tx.send(engine.has_mmproj());
                }
                Ok(SchedulerCmd::Stats(tx)) => {
                    let active = slots.iter().filter(|s| s.is_some()).count();
                    // p99 approximé : on prend le max de la sliding window.
                    // Pour 64 samples, le max sur-estime un peu p99 mais reste
                    // un signal honnête. À remplacer par hdrhistogram si on
                    // veut une vraie distribution un jour.
                    let p99 = vision_wait_window.iter().copied().max().unwrap_or(0);
                    let _ = tx.send(SchedulerStats {
                        active_seqs: active,
                        pending_submits: pending.len(),
                        pending_vision: pending_vision.len(),
                        pending_spec: pending_spec.len(),
                        n_seq_max,
                        total_decode_ticks,
                        total_seqs_served,
                        drain_barrier_ticks,
                        vision_wait_p99_ms: p99,
                    });
                }
                Err(mpsc::error::TryRecvError::Empty) => break,
                Err(mpsc::error::TryRecvError::Disconnected) => break 'outer,
            }
        }

        // ── 1bis. Path exclusif vision : exécuté quand aucun slot CB actif.
        // `generate_with_images` reset le KV cache → incompatible avec les
        // seqs CB en vol. On attend que les slots se vident avant de dispatch.
        let cb_idle = slots.iter().all(|s| s.is_none());

        // ── 1ter. Path exclusif speculative : draft propose K tokens, main verify.
        // Idem vision : on attend cb_idle car le main_ctx KV doit être réservé
        // exclusivement à la seq en cours de spec decode.
        if cb_idle && !pending_spec.is_empty() && draft_engine.is_some() {
            if let Some(SchedulerCmd::SubmitSpec {
                prompt_tokens,
                max_new_tokens,
                k_draft,
                params,
                chunk_tx,
                cancel,
            }) = pending_spec.pop_front()
            {
                // Pop l'Instant correspondant pour la métrique d'attente.
                let _ = pending_spec_at.pop_front();
                let draft = draft_engine.as_mut().unwrap();
                let (drafted, accepted) = run_speculative(
                    &mut engine,
                    draft,
                    prompt_tokens,
                    max_new_tokens,
                    k_draft,
                    &params,
                    &chunk_tx,
                    &cancel,
                );
                if let Ok(mut g) = spec_stats.lock() {
                    g.drafted = g.drafted.saturating_add(drafted as u64);
                    g.accepted = g.accepted.saturating_add(accepted as u64);
                    g.requests = g.requests.saturating_add(1);
                }
                total_seqs_served += 1;
                engine.clear_kv();
                draft.clear_kv();
                continue;
            }
        }

        if cb_idle && !pending_vision.is_empty() {
            if let Some(SchedulerCmd::SubmitVision {
                prompt_with_markers,
                images,
                max_new_tokens,
                params,
                chunk_tx,
                cancel,
            }) = pending_vision.pop_front()
            {
                // Mesure le temps d'attente effectif (queue → dispatch).
                if let Some(enqueued_at) = pending_vision_at.pop_front() {
                    let wait_ms = enqueued_at.elapsed().as_millis() as u64;
                    if vision_wait_window.len() >= 64 {
                        vision_wait_window.pop_front();
                    }
                    vision_wait_window.push_back(wait_ms);
                    if wait_ms > 2000 {
                        tracing::warn!(
                            "vision dispatched after {wait_ms} ms wait (CB drain barrier under heavy load — consider dedicated vision engine)"
                        );
                    }
                }
                let images_refs: Vec<&[u8]> = images.iter().map(|v| v.as_slice()).collect();
                let cancel_for_cb = cancel.clone();
                let tx_for_cb = chunk_tx.clone();
                let result = engine.generate_with_images(
                    &prompt_with_markers,
                    &images_refs,
                    max_new_tokens,
                    &params,
                    move |chunk| {
                        if cancel_for_cb.load(Ordering::Relaxed) {
                            return false;
                        }
                        tx_for_cb
                            .try_send(ChunkResult::Token(chunk.to_string()))
                            .is_ok()
                    },
                );
                match result {
                    Ok(produced) => {
                        let _ = chunk_tx.try_send(ChunkResult::Done(produced));
                    }
                    Err(e) => {
                        let _ = chunk_tx.try_send(ChunkResult::Error(e));
                    }
                }
                total_seqs_served += 1;
                // Clear le KV cache au cas où il en reste après vision.
                engine.clear_kv();
                continue;
            }
        }

        // ── 2. Affecte les pending aux slots libres ───────────────────────
        //
        // **Drain barrier** : si une requête vision OU speculative attend
        // dans sa queue, on **ARRÊTE** d'admettre de nouvelles seqs CB dans
        // les slots libres. Sinon, sous charge continue, `pending` se remplit
        // plus vite que les slots se libèrent → `cb_idle` n'est jamais atteint
        // → la vision famine indéfiniment.
        //
        // Avec cette barrière :
        //   - les seqs CB déjà actives terminent naturellement leur génération
        //   - aucune nouvelle Submit n'entre dans les slots → cb_idle finit
        //     par devenir true → la vision/spec en tête de queue exécute
        //   - quand la vision/spec termine, le drain barrier disparaît et
        //     les Submit accumulées dans `pending` reprennent leur dispatch.
        //
        // Le user voit une *latence* ajoutée sur les Submit pendant le drain
        // (au pire ≈ temps qu'il reste à la plus longue seq CB active à
        // terminer), mais le throughput global ne s'effondre plus à 0 par
        // famine — et le user vision n'attend pas indéfiniment.
        let exclusive_pending = !pending_vision.is_empty() || !pending_spec.is_empty();
        if exclusive_pending && !free_slots.is_empty() && !pending.is_empty() {
            // Compteur observabilité : le drain barrier a empêché un dispatch
            // qui aurait pu avoir lieu. Pic = signal de contention.
            drain_barrier_ticks = drain_barrier_ticks.saturating_add(1);
        }
        // Boucle de dispatch CB : court-circuitée pendant le drain barrier
        // (vision/spec en attente). On utilise `loop { break }` à la place du
        // `while let` pour pouvoir court-circuiter via un seul `break`.
        while !exclusive_pending {
            let Some(&slot_idx) = free_slots.front() else {
                break;
            };
            let Some(cmd) = pending.pop_front() else {
                break;
            };
            let SchedulerCmd::Submit {
                prompt_tokens,
                max_new_tokens,
                params,
                chunk_tx,
                cancel,
            } = cmd
            else {
                continue;
            };
            free_slots.pop_front();
            let seq_id = slot_idx as i32;

            // Reset le KV cache de ce slot avant utilisation (au cas où un
            // précédent reliquat traînait).
            //
            // SAFETY : on a accès exclusif au ctx via la single-thread loop.
            unsafe {
                let mem = ffi::llama_get_memory(ctx as *const _);
                if !mem.is_null() {
                    ffi::llama_memory_seq_rm(mem, seq_id, -1, -1);
                }
            }

            // Split du prompt : 1ʳᵉ tranche dans pending_decode (taille max
            // ≈ batch_capacity / max(1, len(active_seqs)) pour ne pas saturer
            // le batch global). En pratique on commence avec `min(prompt_len, n_batch / 4)`
            // pour laisser de la place aux autres seqs.
            let initial_chunk_size = (n_batch / 4).max(64).min(prompt_tokens.len());
            let pending_decode: Vec<i32> = prompt_tokens.iter().take(initial_chunk_size).copied().collect();
            let prompt_remaining: Vec<i32> = prompt_tokens.iter().skip(initial_chunk_size).copied().collect();

            let phase = if prompt_remaining.is_empty() {
                // Le prompt entier tient dans le 1er chunk → fin de prefill au
                // prochain decode (logits=1 sur le dernier token, puis on sample).
                SeqPhase::Prefilling
            } else {
                SeqPhase::Prefilling
            };

            let recent: VecDeque<i32> = prompt_tokens
                .iter()
                .rev()
                .take(params.repetition_window.max(1))
                .copied()
                .collect();
            let recent: VecDeque<i32> = recent.into_iter().rev().collect();

            let seq = SeqState {
                seq_id,
                chunk_tx,
                cancel,
                pos: 0,
                pending_decode,
                prompt_remaining,
                phase,
                params,
                recent,
                rng: rand::rngs::SmallRng::from_entropy(),
                byte_carry: Vec::with_capacity(8),
                max_new_tokens,
                produced: 0,
            };
            slots[slot_idx] = Some(seq);
            total_seqs_served += 1;
        }

        // ── 3. Identifie les slots actifs avec tokens à décoder ───────────
        // Skip aussi les slots dont le client a annulé.
        let mut to_drop: Vec<usize> = Vec::new();
        let mut active_slots: Vec<usize> = Vec::new();
        for (i, slot) in slots.iter().enumerate() {
            let Some(s) = slot else { continue };
            if s.cancel.load(Ordering::Relaxed) {
                to_drop.push(i);
                continue;
            }
            if !s.pending_decode.is_empty() {
                active_slots.push(i);
            }
        }
        for i in to_drop {
            if let Some(s) = slots[i].take() {
                let _ = s.chunk_tx.try_send(ChunkResult::Done(s.produced));
                unsafe {
                    let mem = ffi::llama_get_memory(ctx as *const _);
                    if !mem.is_null() {
                        ffi::llama_memory_seq_rm(mem, i as i32, -1, -1);
                    }
                }
                free_slots.push_back(i);
            }
        }

        if active_slots.is_empty() {
            // Rien à décoder : sleep court pour éviter busy-loop.
            // (Optimisation future : blocking_recv sur cmd_rx avec timeout)
            std::thread::sleep(Duration::from_millis(2));
            continue;
        }

        // ── 3bis. Safety: sync s.pos avec le KV cache réel ──────────────
        // Si s.pos est en décalage par rapport au KV (ex: bug de tracking
        // ou interference vision/spec), on corrige avant de construire le
        // batch pour éviter "pos_min(s) != pos_max(s) + 1" dans llama.cpp.
        {
            let mem = unsafe { ffi::llama_get_memory(ctx as *const _) };
            if !mem.is_null() {
                for &slot_idx in &active_slots {
                    let s = slots[slot_idx].as_mut().unwrap();
                    let kv_max = unsafe { ffi::llama_memory_seq_pos_max(mem, s.seq_id) };
                    let expected_pos = kv_max + 1; // position d'écriture suivante
                    if expected_pos >= 0 && expected_pos != s.pos {
                        tracing::warn!(
                            "pos desync seq_id={} : s.pos={}, kv_pos_max={}, correction → {}",
                            s.seq_id, s.pos, kv_max, expected_pos
                        );
                        s.pos = expected_pos;
                    }
                }
            }
        }

        // ── 4. Construit le batch mixte ───────────────────────────────────
        // Budget total : batch_capacity tokens. Priorité : 1 token / seq.
        // Reste = redistribué aux seqs qui ont du prefill à pousser.
        let n_active = active_slots.len();
        let mut alloc_per_seq: Vec<usize> = active_slots
            .iter()
            .map(|&i| slots[i].as_ref().unwrap().pending_decode.len().min(batch_capacity / n_active.max(1)))
            .collect();
        // S'assurer qu'aucune seq n'aura 0 token (sinon elle ne progresse pas).
        for (idx, alloc) in alloc_per_seq.iter_mut().enumerate() {
            if *alloc == 0 {
                let avail = slots[active_slots[idx]].as_ref().unwrap().pending_decode.len();
                if avail > 0 {
                    *alloc = avail.min(1);
                }
            }
        }
        let total_tokens: usize = alloc_per_seq.iter().sum();
        if total_tokens == 0 {
            std::thread::sleep(Duration::from_millis(2));
            continue;
        }

        let mut batch = unsafe { ffi::llama_batch_init(total_tokens as i32, 0, 1) };

        // Pour récupérer les logits après decode, on track quel batch_idx
        // correspond à quel slot (et si c'est un token "logits-worthy").
        let mut sampleable: Vec<(usize, i32)> = Vec::with_capacity(n_active); // (slot_idx, batch_idx du token logits=1)

        let mut batch_n: usize = 0;
        for (act_idx, &slot_idx) in active_slots.iter().enumerate() {
            let s = slots[slot_idx].as_mut().unwrap();
            let take = alloc_per_seq[act_idx].min(s.pending_decode.len());
            if take == 0 {
                continue;
            }
            let consumed: Vec<i32> = s.pending_decode.drain(..take).collect();
            let n_consumed = consumed.len();
            let last_local_idx = n_consumed - 1;

            // Décide si on a besoin des logits sur le dernier token de cette
            // tranche : OUI si après cette tranche c'est la fin du prefill
            // (plus rien dans prompt_remaining ET pending_decode vide).
            let after_remaining_empty = s.prompt_remaining.is_empty();
            let after_pending_empty = s.pending_decode.is_empty();
            let logits_on_last = match s.phase {
                SeqPhase::Prefilling => after_remaining_empty && after_pending_empty,
                SeqPhase::Decoding => true, // toujours sample en mode decoding
            };

            for (i, &tok) in consumed.iter().enumerate() {
                unsafe {
                    *batch.token.add(batch_n) = tok;
                    *batch.pos.add(batch_n) = s.pos + i as i32;
                    *batch.n_seq_id.add(batch_n) = 1;
                    *(*batch.seq_id.add(batch_n)).add(0) = s.seq_id;
                    let want_logits = logits_on_last && i == last_local_idx;
                    *batch.logits.add(batch_n) = if want_logits { 1 } else { 0 };
                    if want_logits {
                        sampleable.push((slot_idx, batch_n as i32));
                    }
                }
                batch_n += 1;
            }

            s.pos += n_consumed as i32;

            // Si on a vidé le prefill, on bascule en Decoding pour la suite.
            if matches!(s.phase, SeqPhase::Prefilling) && after_remaining_empty && after_pending_empty {
                s.phase = SeqPhase::Decoding;
            } else if matches!(s.phase, SeqPhase::Prefilling) && after_pending_empty {
                // pending_decode vidé mais prompt_remaining non-vide : on
                // pousse la tranche suivante dans pending_decode pour le
                // prochain tick.
                let next_take = (n_batch / 4).max(64).min(s.prompt_remaining.len());
                s.pending_decode = s.prompt_remaining.drain(..next_take).collect();
            }
        }

        batch.n_tokens = batch_n as i32;

        // ── 5. llama_decode ───────────────────────────────────────────────
        let rc = unsafe { ffi::llama_decode(ctx, batch) };
        total_decode_ticks += 1;
        if rc != 0 {
            // Erreur fatale : on signale aux seqs actives et on les libère.
            let err_msg = format!("llama_decode failed: rc={}", rc);
            for &slot_idx in &active_slots {
                if let Some(s) = slots[slot_idx].take() {
                    let _ = s.chunk_tx.try_send(ChunkResult::Error(err_msg.clone()));
                    unsafe {
                        let mem = ffi::llama_get_memory(ctx as *const _);
                        if !mem.is_null() {
                            ffi::llama_memory_seq_rm(mem, slot_idx as i32, -1, -1);
                        }
                    }
                    free_slots.push_back(slot_idx);
                }
            }
            unsafe {
                ffi::llama_batch_free(batch);
            }
            continue;
        }

        // ── 6. Pour chaque seq sampleable : récupère logits → sample → push chunk
        for (slot_idx, batch_idx) in sampleable {
            // Récup ptr logits depuis le batch_idx (position dans le batch).
            let logits_ptr = unsafe { ffi::llama_get_logits_ith(ctx, batch_idx) };
            if logits_ptr.is_null() {
                if let Some(s) = slots[slot_idx].take() {
                    let _ = s
                        .chunk_tx
                        .try_send(ChunkResult::Error("logits null after decode".into()));
                    unsafe {
                        let mem = ffi::llama_get_memory(ctx as *const _);
                        if !mem.is_null() {
                            ffi::llama_memory_seq_rm(mem, slot_idx as i32, -1, -1);
                        }
                    }
                    free_slots.push_back(slot_idx);
                }
                continue;
            }

            let logits: &[f32] = unsafe { std::slice::from_raw_parts(logits_ptr, vocab_size) };
            // Bloc isolé pour limiter le borrow mutable sur slots[slot_idx].
            let next_id = {
                let s = slots[slot_idx].as_ref().unwrap();
                let recent_slice: Vec<i32> = s.recent.iter().copied().collect();
                let mut rng = s.rng.clone();
                let nid = sample_token(logits, &s.params, &recent_slice, &mut rng);
                nid
            };

            let s = slots[slot_idx].as_mut().unwrap();
            // Reseed le rng pour persister son advance.
            s.rng = rand::rngs::SmallRng::from_entropy();

            // EOG → fin propre.
            if engine.eog(next_id) {
                let produced = s.produced;
                // Flush byte_carry restant
                let tail = std::mem::take(&mut s.byte_carry);
                if !tail.is_empty() {
                    if let Ok(piece) = std::str::from_utf8(&tail) {
                        let _ = s.chunk_tx.try_send(ChunkResult::Token(piece.to_string()));
                    }
                }
                let _ = s.chunk_tx.try_send(ChunkResult::Done(produced));
                drop(slots[slot_idx].take());
                unsafe {
                    let mem = ffi::llama_get_memory(ctx as *const _);
                    if !mem.is_null() {
                        ffi::llama_memory_seq_rm(mem, slot_idx as i32, -1, -1);
                    }
                }
                free_slots.push_back(slot_idx);
                continue;
            }

            // Stream le chunk décodé.
            let token_bytes = engine.token_to_bytes(next_id);
            s.byte_carry.extend_from_slice(&token_bytes);
            let piece = drain_utf8(&mut s.byte_carry);
            if !piece.is_empty() {
                if s.chunk_tx.try_send(ChunkResult::Token(piece)).is_err() {
                    // Receveur dropped (client cancelled brutalement).
                    drop(slots[slot_idx].take());
                    unsafe {
                        let mem = ffi::llama_get_memory(ctx as *const _);
                        if !mem.is_null() {
                            ffi::llama_memory_seq_rm(mem, slot_idx as i32, -1, -1);
                        }
                    }
                    free_slots.push_back(slot_idx);
                    continue;
                }
            }

            // Update recent + budget + queue next decode.
            s.recent.push_back(next_id);
            let win = s.params.repetition_window.max(1);
            if s.recent.len() > win {
                s.recent.pop_front();
            }
            s.produced += 1;
            s.pending_decode = vec![next_id];

            if s.produced >= s.max_new_tokens || s.pos as u32 >= n_ctx {
                let produced = s.produced;
                let _ = s.chunk_tx.try_send(ChunkResult::Done(produced));
                drop(slots[slot_idx].take());
                unsafe {
                    let mem = ffi::llama_get_memory(ctx as *const _);
                    if !mem.is_null() {
                        ffi::llama_memory_seq_rm(mem, slot_idx as i32, -1, -1);
                    }
                }
                free_slots.push_back(slot_idx);
            }
        }

        unsafe {
            ffi::llama_batch_free(batch);
        }
    }

    tracing::info!("cb-scheduler thread terminé");
}

/// Boucle speculative decoding séquentielle.
///
/// Algorithme (cf. Leviathan et al. 2023 — "Fast Inference from Transformers
/// via Speculative Decoding") :
///
/// 1. Prefill main + draft sur le prompt complet (seq_id=0 sur les 2 ctx).
/// 2. À chaque tick :
///    a. Draft sample greedy K_DRAFT tokens en avançant son KV cache.
///    b. Main forward pass batch sur les K tokens → K logits.
///    c. Verify : pour i=0..K, argmax(main_logits[i]) vs draft[i]. Accept tant
///       que match. Le bonus token = main argmax sur la position d'arrêt.
///    d. Rollback KV draft sur les rejected positions, sync les accepted dans
///       les 2 KV caches (le verify a déjà ajouté les K tokens au KV main —
///       on doit pop le rejected suffix).
/// 3. Stream chaque accepted+bonus token au caller.
///
/// Retourne `(n_drafted_total, n_accepted_total)` pour calcul acceptance rate.
fn run_speculative(
    main: &mut Engine,
    draft: &mut Engine,
    prompt_tokens: Vec<i32>,
    max_new_tokens: usize,
    k_draft: usize,
    params: &SamplingParams,
    chunk_tx: &mpsc::Sender<ChunkResult>,
    cancel: &Arc<AtomicBool>,
) -> (usize, usize) {
    use rand::SeedableRng;

    main.clear_kv();
    draft.clear_kv();
    // Nettoyage explicite de seq 0 : assure qu'aucun reliquat KV ne subsiste
    // (clear_kv via llama_memory_clear peut être buggé selon la version llama.cpp).
    main.clear_kv_seq(0);
    draft.clear_kv_seq(0);

    // Prefill identique sur les 2 ctx.
    if let Err(e) = main.prefill_seq(&prompt_tokens, 0) {
        let _ = chunk_tx.try_send(ChunkResult::Error(format!("prefill main: {}", e)));
        return (0, 0);
    }
    if let Err(e) = draft.prefill_seq(&prompt_tokens, 0) {
        let _ = chunk_tx.try_send(ChunkResult::Error(format!("prefill draft: {}", e)));
        return (0, 0);
    }

    let n_ctx_main = main.n_ctx();
    let vocab_main = main.vocab_size() as usize;
    let vocab_draft = draft.vocab_size() as usize;
    if vocab_main != vocab_draft {
        let _ = chunk_tx.try_send(ChunkResult::Error(format!(
            "vocab mismatch main={} draft={} — les modèles doivent partager le même tokenizer",
            vocab_main, vocab_draft
        )));
        return (0, 0);
    }

    let mut pos_main: i32 = prompt_tokens.len() as i32;
    let mut pos_draft: i32 = pos_main;
    let mut produced: usize = 0;
    let mut total_drafted: usize = 0;
    let mut total_accepted: usize = 0;

    let mut recent: VecDeque<i32> = prompt_tokens
        .iter()
        .rev()
        .take(params.repetition_window.max(1))
        .copied()
        .rev()
        .collect();
    let mut rng = rand::rngs::SmallRng::from_entropy();
    let mut byte_carry: Vec<u8> = Vec::with_capacity(16);

    // Le draft propose toujours en greedy sur ses propres logits (le bénéfice
    // du spec decode vient de la fréquence d'accord, pas du sampling draft).
    let draft_params = SamplingParams {
        temperature: 0.0,
        ..params.clone()
    };

    // ── Récupère le 1er logits du draft après prefill (token suivant le prompt).
    // Idem pour main (utilisé pour le bonus / fallback si K=0).
    while produced < max_new_tokens {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        if (pos_main as u32) >= n_ctx_main {
            break;
        }

        // ── 1. Draft propose K tokens (greedy) ────────────────────────────
        let mut draft_tokens: Vec<i32> = Vec::with_capacity(k_draft);
        let mut draft_pos = pos_draft;
        for _ in 0..k_draft {
            let logits_ptr = unsafe { ffi::llama_get_logits_ith(draft.ctx_raw(), -1) };
            if logits_ptr.is_null() {
                break;
            }
            let logits: &[f32] = unsafe { std::slice::from_raw_parts(logits_ptr, vocab_draft) };
            let recent_slice: Vec<i32> = recent.iter().copied().collect();
            let tok = sample_token(logits, &draft_params, &recent_slice, &mut rng);
            draft_tokens.push(tok);
            // Avance le KV draft.
            if let Err(e) = draft.decode_batch_seq(&[tok], draft_pos, 0) {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("draft decode: {}", e)));
                return (total_drafted, total_accepted);
            }
            draft_pos += 1;
            if draft.eog(tok) {
                break;
            }
        }
        if draft_tokens.is_empty() {
            break;
        }
        total_drafted += draft_tokens.len();

        // ── 2. Main verify : 1 forward pass batch sur K draft tokens ──────
        let main_logits = match main.decode_batch_get_logits(&draft_tokens, pos_main, 0) {
            Ok(v) => v,
            Err(e) => {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("main verify: {}", e)));
                return (total_drafted, total_accepted);
            }
        };

        // ── 3. Accept tant que argmax(main[i]) == draft[i] ───────────────
        let mut n_accepted_this_tick = 0usize;
        let mut stopped_early = false;
        let mut bonus_token: Option<i32> = None;
        let mut hit_eog = false;

        for i in 0..draft_tokens.len() {
            let recent_slice: Vec<i32> = recent.iter().copied().collect();
            let main_pick = sample_token(&main_logits[i], params, &recent_slice, &mut rng);
            if main_pick == draft_tokens[i] {
                // Accept ce token draft.
                if !push_token(main_pick, main, &mut recent, &mut byte_carry, chunk_tx, params) {
                    return (total_drafted, total_accepted + n_accepted_this_tick);
                }
                n_accepted_this_tick += 1;
                produced += 1;
                if main.eog(main_pick) {
                    hit_eog = true;
                    break;
                }
                if produced >= max_new_tokens {
                    break;
                }
            } else {
                // Reject : on prend le token sampled par main comme bonus.
                bonus_token = Some(main_pick);
                stopped_early = true;
                break;
            }
        }
        total_accepted += n_accepted_this_tick;

        if hit_eog {
            break;
        }

        // ── 4. Sync KV caches selon le résultat ───────────────────────────
        // Le main verify a poussé les K draft_tokens dans son KV. On pop ceux
        // qui ont été rejetés (positions >= pos_main + n_accepted).
        let n_drafted = draft_tokens.len();
        if stopped_early || n_accepted_this_tick < n_drafted {
            // Pop suffixe non accepté du main KV.
            main.pop_kv_seq(0, pos_main + n_accepted_this_tick as i32);
            // Pop suffixe non accepté du draft KV.
            draft.pop_kv_seq(0, pos_main + n_accepted_this_tick as i32);
        }

        pos_main += n_accepted_this_tick as i32;
        pos_draft = pos_main;

        // ── 5. Bonus token (token "gratuit" produit par main) ─────────────
        if let Some(bt) = bonus_token {
            if !push_token(bt, main, &mut recent, &mut byte_carry, chunk_tx, params) {
                return (total_drafted, total_accepted);
            }
            produced += 1;
            if main.eog(bt) {
                break;
            }
            // Avance le KV main + draft d'un token (le bonus).
            if let Err(e) = main.decode_batch_seq(&[bt], pos_main, 0) {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("main bonus decode: {}", e)));
                return (total_drafted, total_accepted);
            }
            if let Err(e) = draft.decode_batch_seq(&[bt], pos_main, 0) {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("draft bonus decode: {}", e)));
                return (total_drafted, total_accepted);
            }
            pos_main += 1;
            pos_draft += 1;
        } else if n_accepted_this_tick == n_drafted {
            // Tous les K acceptés. Le draft KV est déjà à jour ; le main KV aussi.
            // On prend un bonus = main sample sur le dernier logits.
            let recent_slice: Vec<i32> = recent.iter().copied().collect();
            let bonus = sample_token(
                &main_logits[n_drafted - 1],
                params,
                &recent_slice,
                &mut rng,
            );
            // Wait — le main logits[n_drafted-1] est le logit pour PRÉDIRE le
            // token suivant draft_tokens[n_drafted-1]. C'est le bon endroit
            // pour sample le bonus. Mais on doit l'avancer dans les 2 KV.
            // Note : le draft KV a poussé le draft_tokens[K-1], le main aussi.
            // Donc pos_main / pos_draft pointent juste après. On pousse le bonus.
            if !push_token(bonus, main, &mut recent, &mut byte_carry, chunk_tx, params) {
                return (total_drafted, total_accepted);
            }
            produced += 1;
            if main.eog(bonus) {
                break;
            }
            if let Err(e) = main.decode_batch_seq(&[bonus], pos_main, 0) {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("main bonus decode: {}", e)));
                return (total_drafted, total_accepted);
            }
            if let Err(e) = draft.decode_batch_seq(&[bonus], pos_main, 0) {
                let _ = chunk_tx.try_send(ChunkResult::Error(format!("draft bonus decode: {}", e)));
                return (total_drafted, total_accepted);
            }
            pos_main += 1;
            pos_draft += 1;
        }
    }

    // Flush byte_carry restant.
    if !byte_carry.is_empty() {
        if let Ok(piece) = std::str::from_utf8(&byte_carry) {
            let _ = chunk_tx.try_send(ChunkResult::Token(piece.to_string()));
        }
    }
    let _ = chunk_tx.try_send(ChunkResult::Done(produced));
    (total_drafted, total_accepted)
}

/// Helper : push un token au caller (UTF-8 streaming via byte_carry), MAJ recent.
/// Retourne `false` si le receveur a été dropped (caller annulé).
fn push_token(
    tok: i32,
    engine: &Engine,
    recent: &mut VecDeque<i32>,
    byte_carry: &mut Vec<u8>,
    chunk_tx: &mpsc::Sender<ChunkResult>,
    params: &SamplingParams,
) -> bool {
    byte_carry.extend_from_slice(&engine.token_to_bytes(tok));
    let piece = drain_utf8(byte_carry);
    if !piece.is_empty() {
        if chunk_tx.try_send(ChunkResult::Token(piece)).is_err() {
            return false;
        }
    }
    recent.push_back(tok);
    let win = params.repetition_window.max(1);
    if recent.len() > win {
        recent.pop_front();
    }
    true
}
