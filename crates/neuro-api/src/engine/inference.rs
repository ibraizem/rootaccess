//! Helpers d'inférence haut-niveau au-dessus du [`CbScheduler`].
//!
//! Encapsule le pattern verbeux **tokenize → apply chat template → submit →
//! drain mpsc** pour que les handlers HTTP ne le réimplémentent pas N fois.
//!
//! Deux modes :
//!
//! - **Blocking** ([`generate_text_blocking`]) : collecte tous les chunks et
//!   renvoie une `String` complète. Pour les flows non-streaming (`/v1/answer`
//!   mode sync, `/v1/translate`, `/v1/rephrase`).
//! - **Streaming** ([`generate_text_stream`]) : renvoie le `mpsc::Receiver<ChunkResult>`
//!   directement — le handler le forward token-par-token au client SSE.
//!
//! Cancel : passe un `Arc<AtomicBool>`. Set à `true` → le scheduler libère le
//! slot au prochain tick (cf. scheduler.rs).

use crate::engine::scheduler::{CbScheduler, ChunkResult};
use crate::engine::SamplingParams;

use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
pub struct GenerateOutput {
    pub text: String,
}

/// Auto-route : si le scheduler a un draft engine chargé, utilise le path
/// speculative (gain latence 1.5–3×). Sinon, path CB classique.
///
/// C'est cette variante qui doit être utilisée par défaut dans les handlers
/// HTTP — elle bénéficie automatiquement du spec decoding quand un draft est
/// configuré, sans changement côté caller.
pub fn generate_text_stream_auto(
    scheduler: &CbScheduler,
    prompt: &str,
    max_new_tokens: usize,
    params: SamplingParams,
    cancel: Arc<AtomicBool>,
) -> Result<mpsc::Receiver<ChunkResult>, String> {
    let tokenizer = scheduler.tokenizer();
    let tokens = tokenizer
        .tokenize(prompt, true)
        .map_err(|e| format!("tokenize failed: {}", e))?;
    if tokens.is_empty() {
        return Err("empty prompt tokens".into());
    }
    if scheduler.has_draft() {
        // Fallback : si le spec decode échoue (KV cache, etc.), on retente
        // sans draft (CB classique) — vaut mieux une réponse lente que pas de
        // réponse du tout.
        let tokens_for_retry = tokens.clone();
        let params_for_retry = params.clone();
        let cancel_for_retry = cancel.clone();
        match scheduler.submit_with_draft(tokens, max_new_tokens, DEFAULT_K_DRAFT, params, cancel) {
            Ok(rx) => Ok(rx),
            Err(e) => {
                tracing::warn!("submit_with_draft failed ({}), fallback CB", e);
                scheduler
                    .submit(tokens_for_retry, max_new_tokens, params_for_retry, cancel_for_retry)
                    .map_err(|e| e.to_string())
            }
        }
    } else {
        scheduler
            .submit(tokens, max_new_tokens, params, cancel)
            .map_err(|e| e.to_string())
    }
}

/// Variante blocking de [`generate_text_stream_auto`].
pub async fn generate_text_blocking_auto(
    scheduler: &CbScheduler,
    prompt: &str,
    max_new_tokens: usize,
    params: SamplingParams,
    cancel: Arc<AtomicBool>,
) -> Result<GenerateOutput, String> {
    let mut rx = generate_text_stream_auto(scheduler, prompt, max_new_tokens, params, cancel)?;
    let mut out = String::with_capacity(max_new_tokens * 4);
    while let Some(evt) = rx.recv().await {
        match evt {
            ChunkResult::Token(piece) => out.push_str(&piece),
            ChunkResult::Done(_) => break,
            ChunkResult::Error(msg) => return Err(msg),
        }
    }
    Ok(GenerateOutput { text: out })
}

/// Nombre de tokens proposés par le draft à chaque tick (sweet spot 4–6 pour
/// la majorité des modèles avec acceptance ~70%).
const DEFAULT_K_DRAFT: usize = 4;

/// Variante vision (mmproj/mtmd) : envoie prompt + N images au scheduler. Le
/// scheduler attend que les seqs CB en cours finissent avant d'exécuter (path
/// exclusif car `generate_with_images` reset le KV cache).
pub async fn generate_with_images_blocking(
    scheduler: &CbScheduler,
    prompt_with_markers: &str,
    images: Vec<Vec<u8>>,
    max_new_tokens: usize,
    params: SamplingParams,
    cancel: Arc<AtomicBool>,
) -> Result<GenerateOutput, String> {
    let mut rx = scheduler
        .submit_vision(
            prompt_with_markers.to_string(),
            images,
            max_new_tokens,
            params,
            cancel,
        )
        .map_err(|e| e.to_string())?;
    let mut out = String::with_capacity(max_new_tokens * 4);
    while let Some(evt) = rx.recv().await {
        match evt {
            ChunkResult::Token(piece) => out.push_str(&piece),
            ChunkResult::Done(_) => break,
            ChunkResult::Error(msg) => return Err(msg),
        }
    }
    Ok(GenerateOutput { text: out })
}

/// Apply chat template **avec détection automatique** par famille de modèle.
///
/// Heuristique sur `model_name` (nom GGUF ou alias config). Cf.
/// [`ChatTemplate::detect_from_name`]. Si l'heuristique ne match pas, fallback
/// ChatML (le format le plus courant chez les SLMs open-source).
///
/// À privilégier dans tous les handlers qui prompt-engineerent (chat, answer,
/// search, translate, rephrase, scoring) — sinon Llama-2/3 + Mistral + Gemma
/// + Phi-3 hallucinent silencieusement.
pub fn apply_chat_template_for(
    messages: &[(String, String)],
    add_assistant: bool,
    model_name: &str,
) -> String {
    let template = super::chat_template::ChatTemplate::detect_from_name(model_name);
    super::chat_template::apply(template, messages, add_assistant)
}

