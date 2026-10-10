//! Helpers partagés entre les handlers blocking et stream de `/v1/rephrase`.
//!
//! Tout le calcul métier (system prompt, normalisation style/tone, cache key,
//! strip post-process) vit ici pour garantir que les deux entrées (POST
//! /v1/rephrase et POST /v1/rephrase/stream) produisent exactement la même
//! réécriture. Cf. invariant prod-ready #6 (sync == async pipeline).

use crate::error::ApiError;
use crate::handlers::neuro_web::SseEvent;
use crate::models::AppState;
use crate::providers::{Provider, ProviderConfig};
use std::sync::Arc;
use tokio::sync::mpsc;

/// Coût par 1000 caractères source (EUR).
pub(super) const COST_PER_1K_CHARS: f64 = crate::pricing::REPHRASE_PER_1K_CHARS_EUR;

/// Cap absolu sur la longueur d'un texte unique.
pub(super) const MAX_CHARS_PER_TEXT: usize = 128 * 1024;

/// Cap sur la taille du batch.
pub(super) const MAX_BATCH_SIZE: usize = 50;

pub(super) const VALID_STYLES: &[&str] = &["default", "academic", "business", "casual", "simple", "concise"];
pub(super) const VALID_TONES: &[&str] = &["default", "enthusiastic", "friendly", "confident", "diplomatic"];

/// Sélectionne le provider et le slot en fonction du choix utilisateur.
///
/// Mêmes valeurs que `/v1/translate` :
///   - `"ra_rapide"` (défaut)  → slot local Standard (rapide)
///   - `"ra_equilibre"`            → slot local Standard (web-optimisé)
///   - `"rootaccess-fast"`      → Cerebras (Pro tier)
///
/// **BYOK non exposé sur cette API** (préfixes `openai/`, etc. rejetés en 400).
/// Pour BYOK utiliser `/v1/answer`.
///
/// **Fallback Cerebras** : si l'user demande `allax_*` mais aucun slot local
/// n'est configuré ET que la clé Cerebras admin est dispo, bascule automatique
/// sur `rootaccess-fast`.
pub(super) fn resolve_backend(
    model_choice: &str,
    state: &Arc<AppState>,
) -> Result<(Provider, String, String), ApiError> {
    let raw = model_choice.trim();

    if crate::llm_slots::BYOK_PREFIXES.iter().any(|p| raw.starts_with(p)) {
        return Err(ApiError::Validation(format!(
            "BYOK non supporté sur /v1/rephrase. Modèles valides : {} (Standard) · {} (Pro).",
            crate::llm_slots::SLOT_NAMES.join(", "),
            crate::llm_slots::REMOTE_PUBLIC_MODELS.join(", "),
        )));
    }

    let chosen = if raw.is_empty() {
        crate::llm_slots::SLOT_NAMES.first().copied().unwrap_or("ra_rapide")
    } else {
        raw
    };

    match chosen {
        "rootaccess-fast" => {
            if !crate::llm_slots::cerebras_admin_key_available() {
                return Err(ApiError::Inference(
                    "Modèle 'rootaccess-fast' indisponible (clé Cerebras admin non configurée)".to_string(),
                ));
            }
            Ok((Provider::Cerebras, "gpt-oss-120b".to_string(), "rootaccess-fast".to_string()))
        }
        slot if crate::llm_slots::is_valid_slot_name(slot) => {
            match state.acquire_engine_for(Some(slot)) {
                Ok(Some((picked, _scheduler))) => Ok((Provider::Local, picked.clone(), picked)),
                Ok(None) => {
                    if crate::llm_slots::cerebras_admin_key_available() {
                        Ok((
                            Provider::Cerebras,
                            "gpt-oss-120b".to_string(),
                            "rootaccess-fast".to_string(),
                        ))
                    } else {
                        Err(ApiError::Inference(
                            "Aucun modèle disponible. L'admin doit configurer un slot local \
                             (ra_rapide / ra_equilibre / ra_profonde / ra_max) ou activer la clé Cerebras."
                                .to_string(),
                        ))
                    }
                }
                Err(unknown) => Err(ApiError::Validation(format!(
                    "Slot '{}' inconnu. {}",
                    unknown,
                    crate::llm_slots::public_models_help()
                ))),
            }
        }
        other => Err(ApiError::Validation(format!(
            "model invalide '{}'. {}",
            other,
            crate::llm_slots::public_models_help()
        ))),
    }
}

/// Normalise un choix parmi une liste de valeurs valides. Retourne `default`
/// si la valeur fournie n'est pas dans `valid`.
pub(super) fn normalize_choice(value: &str, valid: &[&str], default: &str) -> String {
    let v = value.trim().to_lowercase();
    if valid.contains(&v.as_str()) {
        v
    } else {
        default.to_string()
    }
}

/// Construit la clé de cache normalisée pour le rephrase.
pub(super) fn build_cache_key(
    items: &[String],
    target_lang: &str,
    style: &str,
    tone: &str,
    model: &str,
    context: Option<&str>,
) -> String {
    let joined = items.join("\u{001E}");
    let ctx = context.unwrap_or("");
    let raw = format!(
        "{}|{}|{}|{}|{}|{}",
        joined, target_lang.to_lowercase(), style, tone, model, ctx
    );
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    raw.hash(&mut h);
    format!("rp:{:016x}:{}", h.finish(), raw.len())
}

/// Construit le system prompt qui pilote la réécriture.
pub(super) fn build_system_prompt(target_lang: &str, style: &str, tone: &str, context: Option<&str>) -> String {
    let mut s = String::with_capacity(512);
    s.push_str("You are a professional copy editor. Rewrite the user's text to improve clarity, grammar, and fluency. ");

    if target_lang.eq_ignore_ascii_case("auto") || target_lang.is_empty() {
        s.push_str("Keep the original language exactly. ");
    } else {
        s.push_str(&format!(
            "If the input is not already in {}, translate it. Output MUST be in {}. ",
            target_lang, target_lang
        ));
    }

    let style_instruction = match style {
        "academic" => "Use an academic register: precise terminology, hedged claims, full sentences. Avoid contractions and idioms.",
        "business" => "Use a professional business register: direct, courteous, action-oriented. Prefer active voice.",
        "casual" => "Use an informal conversational register: contractions are fine, friendly phrasing, accessible vocabulary.",
        "simple" => "Simplify aggressively: short sentences, B1-B2 vocabulary, no jargon. The rewrite should be understandable by a non-expert.",
        "concise" => "Shorten the text by at least 30% while preserving all key information. Cut redundancies, hedging, and filler.",
        _ => "Keep the existing register but fix grammar, punctuation, and awkward phrasing.",
    };
    s.push_str(style_instruction);
    s.push(' ');

    let tone_instruction = match tone {
        "enthusiastic" => "Tone: enthusiastic and energetic. Use strong positive verbs and exclamation where appropriate.",
        "friendly" => "Tone: warm and approachable. Address the reader directly when natural.",
        "confident" => "Tone: confident and assertive. State things directly, avoid hedging language.",
        "diplomatic" => "Tone: diplomatic and balanced. Soften strong claims, acknowledge nuance.",
        _ => "",
    };
    if !tone_instruction.is_empty() {
        s.push_str(tone_instruction);
        s.push(' ');
    }

    if let Some(ctx) = context {
        if !ctx.trim().is_empty() {
            s.push_str("\n\nAdditional context (do NOT rewrite, use only for framing):\n");
            s.push_str(ctx.trim());
        }
    }

    s.push_str(
        "\n\nOutput ONLY the rewritten text. No preface, no quotes around the output, \
         no \"Rewritten version:\" prefix, no explanations of what you changed, \
         no markdown wrapping. Preserve the original paragraph breaks and any inline \
         formatting (HTML tags, markdown emphasis, code fences).",
    );
    s
}

/// Retire d'éventuels guillemets ou préfixes que le LLM aurait ajoutés malgré
/// les consignes du system prompt. Best-effort, idempotent.
pub(super) fn strip_quotes_and_preface(s: String) -> String {
    let trimmed = s.trim();
    let trimmed = trimmed
        .trim_start_matches("Rewritten version:")
        .trim_start_matches("Rewritten:")
        .trim_start_matches("Version réécrite :")
        .trim_start_matches("Version réécrite:")
        .trim();
    let stripped = if (trimmed.starts_with('"') && trimmed.ends_with('"') && trimmed.len() >= 2)
        || (trimmed.starts_with('«') && trimmed.ends_with('»'))
    {
        // Utiliser la longueur UTF-8 du premier/dernier char pour éviter
        // un panic sur les guillemets multi-octets « » (2 octets chacun).
        let first_len = trimmed.chars().next().map_or(0, |c| c.len_utf8());
        let last_len = trimmed.chars().next_back().map_or(0, |c| c.len_utf8());
        let inner = &trimmed[first_len..trimmed.len() - last_len];
        inner.trim().to_string()
    } else {
        trimmed.to_string()
    };
    stripped
}

/// Estime un cap raisonnable de tokens de sortie : ~ratio 1.6× la longueur
/// source (réécriture peut être légèrement plus longue) plus un buffer.
pub(super) fn estimate_max_tokens(text: &str) -> usize {
    let approx = (text.chars().count() / 3).max(50);
    ((approx as f64 * 1.6) as usize + 100).min(8192)
}

/// Réécrit un seul item. Pour Provider::Local, utilise `Engine::generate` ;
/// pour les providers distants, utilise `stream_chat_completion`.
/// Renommé `rephrase_one_blocking` pour distinguer de la future variante
/// streaming `rephrase_one_stream` (cf. `stream.rs`, task suivante).
#[allow(clippy::too_many_arguments)]
pub(super) async fn rephrase_one_blocking(
    provider: Provider,
    config: &ProviderConfig,
    model_id: &str,
    text: &str,
    target_lang: &str,
    style: &str,
    tone: &str,
    context: Option<&str>,
    state: Arc<AppState>,
) -> Result<String, String> {
    let system_prompt = build_system_prompt(target_lang, style, tone, context);
    let user_prompt = text.to_string();

    match provider {
        Provider::Local => rephrase_local(&state, &system_prompt, &user_prompt, model_id).await,
        _ => {
            let messages = vec![
                ("system".to_string(), system_prompt),
                ("user".to_string(), user_prompt),
            ];
            let buf = Arc::new(std::sync::Mutex::new(String::with_capacity(text.len() * 2)));
            let buf_clone = buf.clone();
            let max_tokens = estimate_max_tokens(text);
            crate::providers::stream_chat_completion(
                provider,
                config,
                model_id,
                &messages,
                max_tokens,
                0.3, // un peu plus haute que translate, on autorise la créativité
                move |chunk| {
                    if let Ok(mut g) = buf_clone.lock() {
                        g.push_str(chunk);
                    }
                    true
                },
            )
            .await?;
            let out = {
                let g = buf.lock().map_err(|e| format!("buffer poisoned: {}", e))?;
                g.clone()
            };
            Ok(strip_quotes_and_preface(out))
        }
    }
}

/// Réécrit via le moteur local FFI.
pub(super) async fn rephrase_local(state: &Arc<AppState>, system_prompt: &str, user_prompt: &str, model_id: &str) -> Result<String, String> {
    use crate::engine::SamplingParams;

    let model_opt = if model_id.is_empty() { None } else { Some(model_id) };
    let engine = match state.acquire_engine_for(model_opt) {
        Ok(Some((_, engine))) => engine,
        Ok(None) => return Err("aucun moteur LLM local chargé".to_string()),
        Err(unknown) => return Err(format!(
            "modèle local '{}' inconnu — disponibles : [{}]",
            unknown,
            state.available_models_snapshot().join(", ")
        )),
    };

    let messages: Vec<(String, String)> = vec![
        ("system".to_string(), system_prompt.to_string()),
        ("user".to_string(), user_prompt.to_string()),
    ];

    let prompt_text = crate::engine::apply_chat_template_for(&messages, true, model_id);

    let params = SamplingParams {
        temperature: 0.3,
        top_p: 0.95,
        top_k: 40,
        ..SamplingParams::default()
    };

    let max_new = estimate_max_tokens(user_prompt);
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let out = crate::engine::generate_text_blocking_auto(&engine, &prompt_text, max_new, params, cancel)
        .await
        .map_err(|e| format!("local generate: {}", e))?;
    Ok(strip_quotes_and_preface(out.text))
}

/// Variante streaming de `rephrase_one_blocking`. Pousse les chunks LLM bruts
/// dans `tx` via `SseEvent::AnswerChunk { index: Some(item_index), chunk }`.
/// Retourne le texte final post-stripped en cas de succès. Sur erreur,
/// retourne `Err(message)` sans émettre `ItemError` (le caller décide).
///
/// `cancel_flag` est un drapeau d'annulation partagé : si le superviseur ou
/// le client le passe à `true`, on arrête net (1) la boucle locale qui consomme
/// le scheduler FFI, et (2) la closure remote qui appelle `stream_chat_completion`
/// — évite de payer pour des tokens que le client ne recevra jamais.
#[allow(clippy::too_many_arguments)]
pub(super) async fn rephrase_one_stream(
    provider: Provider,
    config: &ProviderConfig,
    model_id: &str,
    text: &str,
    target_lang: &str,
    style: &str,
    tone: &str,
    context: Option<&str>,
    state: Arc<AppState>,
    tx: mpsc::Sender<SseEvent>,
    item_index: usize,
    cancel_flag: Arc<std::sync::atomic::AtomicBool>,
) -> Result<String, String> {
    let system_prompt = build_system_prompt(target_lang, style, tone, context);
    let user_prompt = text.to_string();
    let max_new = estimate_max_tokens(&user_prompt);

    match provider {
        Provider::Local => {
            rephrase_one_stream_local(
                &state,
                &system_prompt,
                &user_prompt,
                model_id,
                &tx,
                item_index,
                max_new,
                cancel_flag,
            )
            .await
        }
        _ => {
            rephrase_one_stream_remote(
                provider,
                config,
                model_id,
                &system_prompt,
                &user_prompt,
                max_new,
                &tx,
                item_index,
                cancel_flag,
            )
            .await
        }
    }
}

#[allow(clippy::too_many_arguments)]
async fn rephrase_one_stream_local(
    state: &Arc<AppState>,
    system_prompt: &str,
    user_prompt: &str,
    model_id: &str,
    tx: &mpsc::Sender<SseEvent>,
    item_index: usize,
    max_new: usize,
    cancel_flag: Arc<std::sync::atomic::AtomicBool>,
) -> Result<String, String> {
    use crate::engine::SamplingParams;
    use std::sync::atomic::Ordering;

    let model_opt = if model_id.is_empty() { None } else { Some(model_id) };
    let engine = match state.acquire_engine_for(model_opt) {
        Ok(Some((_, e))) => e,
        Ok(None) => return Err("aucun moteur LLM local chargé".to_string()),
        Err(unknown) => {
            return Err(format!(
                "modèle local '{}' inconnu — disponibles : [{}]",
                unknown,
                state.available_models_snapshot().join(", ")
            ))
        }
    };

    let messages: Vec<(String, String)> = vec![
        ("system".to_string(), system_prompt.to_string()),
        ("user".to_string(), user_prompt.to_string()),
    ];
    let prompt_text = crate::engine::apply_chat_template_for(&messages, true, model_id);

    let params = SamplingParams {
        temperature: 0.3,
        top_p: 0.95,
        top_k: 40,
        ..SamplingParams::default()
    };

    // Le scheduler FFI accepte le même AtomicBool — quand le superviseur le
    // flippe (client gone), generate_text_stream_auto stoppe au prochain check.
    let mut rx = crate::engine::generate_text_stream_auto(
        &engine,
        &prompt_text,
        max_new,
        params,
        cancel_flag.clone(),
    )
    .map_err(|e| format!("local stream: {}", e))?;

    let mut full = String::with_capacity(user_prompt.len() * 2);

    while let Some(evt) = rx.recv().await {
        if cancel_flag.load(Ordering::Relaxed) {
            return Err("client disconnected".to_string());
        }
        match evt {
            crate::engine::ChunkResult::Token(piece) => {
                full.push_str(&piece);
                if tx
                    .send(SseEvent::AnswerChunk {
                        index: Some(item_index),
                        chunk: piece,
                    })
                    .await
                    .is_err()
                {
                    // Client gone — signale aux autres items du batch.
                    cancel_flag.store(true, Ordering::Relaxed);
                    return Err("client disconnected".to_string());
                }
            }
            crate::engine::ChunkResult::Done(_) => break,
            crate::engine::ChunkResult::Error(msg) => return Err(msg),
        }
    }
    Ok(strip_quotes_and_preface(full))
}

#[allow(clippy::too_many_arguments)]
async fn rephrase_one_stream_remote(
    provider: Provider,
    config: &ProviderConfig,
    model_id: &str,
    system_prompt: &str,
    user_prompt: &str,
    max_new: usize,
    tx: &mpsc::Sender<SseEvent>,
    item_index: usize,
    cancel_flag: Arc<std::sync::atomic::AtomicBool>,
) -> Result<String, String> {
    use std::sync::Mutex as StdMutex;
    use std::sync::atomic::Ordering;
    use tokio::sync::mpsc::error::TrySendError;

    let messages: Vec<(String, String)> = vec![
        ("system".to_string(), system_prompt.to_string()),
        ("user".to_string(), user_prompt.to_string()),
    ];

    let full = Arc::new(StdMutex::new(String::with_capacity(user_prompt.len() * 2)));
    let full_for_closure = full.clone();
    let tx_for_closure = tx.clone();
    let cancel_for_closure = cancel_flag.clone();

    let result = crate::providers::stream_chat_completion(
        provider,
        config,
        model_id,
        &messages,
        max_new,
        0.3, // temperature : un peu plus haute que translate, créativité autorisée
        move |piece: &str| -> bool {
            // Si le superviseur a flippé l'annulation, on stoppe net :
            // évite de payer pour des tokens que le client ne recevra pas.
            if cancel_for_closure.load(Ordering::Relaxed) {
                return false;
            }
            // Accumule le texte complet — Mutex tenu brièvement.
            if let Ok(mut buf) = full_for_closure.lock() {
                buf.push_str(piece);
            }
            // Live UX update : best-effort try_send. Channel `Full` ⇒ on
            // drop ce chunk live (ItemEnd transporte quand même le texte
            // final) ; channel `Closed` ⇒ client gone, on signale aux autres
            // items et on stoppe le stream provider.
            match tx_for_closure.try_send(SseEvent::AnswerChunk {
                index: Some(item_index),
                chunk: piece.to_string(),
            }) {
                Err(TrySendError::Closed(_)) => {
                    cancel_for_closure.store(true, Ordering::Relaxed);
                    false
                }
                _ => true,
            }
        },
    )
    .await;

    match result {
        Ok(_) => {
            let final_text = Arc::try_unwrap(full)
                .map(|m| m.into_inner().unwrap_or_default())
                .unwrap_or_else(|arc| arc.lock().map(|g| g.clone()).unwrap_or_default());
            Ok(strip_quotes_and_preface(final_text))
        }
        Err(e) => Err(format!("remote stream: {}", e)),
    }
}

#[cfg(test)]
mod stream_tests {
    use super::*;
    use crate::handlers::neuro_web::SseEvent;
    use tokio::sync::mpsc;

    // ── strip_quotes_and_preface ─────────────────────────────────────────────
    // L'implémentation (ligne 144-161) :
    //   1. trim()
    //   2. trim_start_matches("Rewritten version:") → trim_start_matches("Rewritten:") →
    //      trim_start_matches("Version réécrite :") → trim_start_matches("Version réécrite:") →
    //      trim()
    //   3. si le résultat est entièrement enveloppé dans "..." ou «...» → retire.

    #[test]
    fn strip_quotes_and_preface_handles_rewritten_version_prefix() {
        // "Rewritten version:" suivi d'un espace et du texte → espace retiré par trim final.
        let stripped = strip_quotes_and_preface("Rewritten version: Hello world".to_string());
        assert_eq!(stripped, "Hello world");
    }

    #[test]
    fn strip_quotes_and_preface_handles_rewritten_prefix() {
        // "Rewritten:" variante courte.
        let stripped = strip_quotes_and_preface("Rewritten: Hello world".to_string());
        assert_eq!(stripped, "Hello world");
    }

    #[test]
    fn strip_quotes_and_preface_handles_version_reecrite_space_prefix() {
        // "Version réécrite :" (espace avant le deux-points) — variante française.
        let stripped = strip_quotes_and_preface("Version réécrite : Bonjour".to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_handles_version_reecrite_nospace_prefix() {
        // "Version réécrite:" (sans espace avant le deux-points).
        let stripped = strip_quotes_and_preface("Version réécrite: Bonjour".to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_handles_ascii_quotes() {
        // Guillemets ASCII droits enveloppant tout le texte.
        let stripped = strip_quotes_and_preface(r#""Hello""#.to_string());
        assert_eq!(stripped, "Hello");
    }

    #[test]
    fn strip_quotes_and_preface_handles_french_quotes() {
        // Guillemets français « » enveloppant tout le texte.
        let stripped = strip_quotes_and_preface("«Bonjour»".to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_is_idempotent_on_clean_text() {
        // Texte propre sans préfixe ni guillemets — doit passer inchangé.
        let stripped = strip_quotes_and_preface("Already clean text.".to_string());
        assert_eq!(stripped, "Already clean text.");
    }

    #[test]
    fn strip_quotes_and_preface_trims_surrounding_whitespace() {
        // L'étape trim() initiale retire les espaces en début/fin.
        let stripped = strip_quotes_and_preface("   Hello world   ".to_string());
        assert_eq!(stripped, "Hello world");
    }

    // ── Propagation AnswerChunk { index } à travers mpsc ────────────────────

    #[tokio::test]
    async fn answer_chunks_carry_item_index() {
        // Valide que des AnswerChunk envoyés avec `index: Some(i)` conservent
        // leur discriminant après passage par le channel — sans LLM réel.
        let (tx, mut rx) = mpsc::channel::<SseEvent>(16);

        tokio::spawn(async move {
            for i in 0..2usize {
                tx.send(SseEvent::AnswerChunk { index: Some(i), chunk: format!("piece-{}", i) }).await.unwrap();
            }
        });

        let mut chunks = Vec::new();
        while let Some(ev) = rx.recv().await {
            if let SseEvent::AnswerChunk { index, chunk } = ev {
                chunks.push((index, chunk));
            }
            if chunks.len() == 2 {
                break;
            }
        }
        assert_eq!(chunks, vec![(Some(0), "piece-0".to_string()), (Some(1), "piece-1".to_string())]);
    }
}
