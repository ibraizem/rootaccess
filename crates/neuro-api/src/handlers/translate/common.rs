//! Helpers partagés entre les handlers blocking et stream de `/v1/translate`.
//!
//! Tout le calcul "métier" (system prompt, normalisation, cache key, résolution
//! backend, strip post-process) vit ici pour garantir que les deux entrées
//! (POST /v1/translate et POST /v1/translate/stream) produisent exactement la
//! même traduction. Cf. invariant prod-ready #6 (sync == async pipeline) dans
//! CLAUDE.md.

use crate::error::ApiError;
use crate::handlers::neuro_web::SseEvent;
use crate::models::AppState;
use crate::providers::{Provider, ProviderConfig};
use std::sync::Arc;
use tokio::sync::mpsc;

/// Coût par 1000 caractères source (EUR). DeepL Pro = $0.020/1k, on est à 1/4.
pub(super) const COST_PER_1K_CHARS: f64 = crate::pricing::TRANSLATE_PER_1K_CHARS_EUR;

/// Cap absolu sur la longueur d'un texte unique (matching limite DeepL Pro).
pub(super) const MAX_CHARS_PER_TEXT: usize = 128 * 1024;

/// Cap sur la taille du batch.
pub(super) const MAX_BATCH_SIZE: usize = 50;

/// Sélectionne le provider et le slot en fonction du choix utilisateur.
///
/// Accepte les modèles publics V3 :
///   - `"ra_rapide"` (défaut)  → slot local Standard (rapide)
///   - `"ra_equilibre"`            → slot local Standard (web-optimisé)
///   - `"rootaccess-fast"`      → Cerebras (Pro tier)
///
/// **BYOK non exposé sur cette API** : les préfixes `openai/`, `anthropic/`,
/// `gemini/`, `groq/`, `cerebras/` sont rejetés avec un 400. Pour les inférences
/// BYOK utiliser `/v1/answer`.
///
/// **Fallback Cerebras** : si l'user demande `allax_*` mais aucun slot local
/// n'est configuré ET que la clé Cerebras admin est dispo, bascule automatique
/// sur `rootaccess-fast` (la prod reste up pendant les reconfigs admin).
///
/// Retourne `(provider, model_id, public_label)`. `model_id` est l'identifiant
/// passé au provider (slot name pour Local, Cerebras model id pour distant) ;
/// `public_label` est ce qui apparaît dans `TranslateResponse.model`.
pub(super) fn resolve_backend(
    model_choice: &str,
    state: &Arc<AppState>,
) -> Result<(Provider, String, String), ApiError> {
    let raw = model_choice.trim();

    // Reject BYOK prefixes — pas exposés sur /v1/translate.
    if crate::llm_slots::BYOK_PREFIXES.iter().any(|p| raw.starts_with(p)) {
        return Err(ApiError::Validation(format!(
            "BYOK non supporté sur /v1/translate. Modèles valides : {} (Standard) · {} (Pro).",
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
                    // Slots locaux vides → fallback Cerebras si admin key dispo.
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

/// Construit la clé de cache normalisée. Lowercase + trim.
///
/// `preserve_formatting` est inclus parce qu'il change le system prompt
/// (consignes de respect strict du formatage source) — deux requêtes
/// identiques avec ce flag différent doivent produire des sorties différentes.
pub(super) fn build_cache_key(
    items: &[String],
    source: &str,
    target: &str,
    formality: &str,
    model: &str,
    context: Option<&str>,
    preserve_formatting: bool,
) -> String {
    let joined = items.join("\u{001E}"); // record separator
    let ctx = context.unwrap_or("");
    let raw = format!(
        "{}|{}|{}|{}|{}|{}|{}",
        joined,
        source.to_lowercase(),
        target.to_lowercase(),
        formality.to_lowercase(),
        model.to_lowercase(),
        ctx,
        if preserve_formatting { "pf=1" } else { "pf=0" },
    );
    // Hash blake3-équivalent via le hash standard pour rester cheap.
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    raw.hash(&mut h);
    format!("tr:{:016x}:{}", h.finish(), raw.len())
}

/// Normalise un code langue : trim + uppercase. Accepte "fr", "FR", " fr "
/// → "FR". Garde les variants ("en-us" → "EN-US").
pub(super) fn normalize_lang(code: &str) -> String {
    code.trim().to_uppercase()
}

/// Convertit un code langue (ex: "FR", "EN") en nom complet lisible
/// (ex: "French", "English"). Si inconnu, retourne le code tel quel.
/// Utilisé dans le system prompt pour les petits modèles qui comprennent
/// mieux les noms complets que les codes ISO.
fn lang_code_to_name(code: &str) -> &str {
    match code.trim().to_uppercase().as_str() {
        "AF" => "Afrikaans",
        "SQ" => "Albanian",
        "AR" => "Arabic",
        "HY" => "Armenian",
        "AZ" => "Azerbaijani",
        "EU" => "Basque",
        "BE" => "Belarusian",
        "BN" => "Bengali",
        "BS" => "Bosnian",
        "BG" => "Bulgarian",
        "CA" => "Catalan",
        "CEB" => "Cebuano",
        "ZH" | "ZH-CN" | "ZH-HANS" => "Chinese",
        "ZH-TW" | "ZH-HK" | "ZH-HANT" => "Traditional Chinese",
        "HR" => "Croatian",
        "CS" => "Czech",
        "DA" => "Danish",
        "NL" => "Dutch",
        "EN" | "EN-US" | "EN-GB" => "English",
        "EO" => "Esperanto",
        "ET" => "Estonian",
        "FI" => "Finnish",
        "FR" | "FR-FR" | "FR-CA" => "French",
        "GL" => "Galician",
        "KA" => "Georgian",
        "DE" | "DE-DE" | "DE-AT" | "DE-CH" => "German",
        "EL" => "Greek",
        "GU" => "Gujarati",
        "HT" => "Haitian Creole",
        "HA" => "Hausa",
        "HE" | "IW" => "Hebrew",
        "HI" => "Hindi",
        "HU" => "Hungarian",
        "IS" => "Icelandic",
        "IG" => "Igbo",
        "ID" => "Indonesian",
        "GA" => "Irish",
        "IT" => "Italian",
        "JA" => "Japanese",
        "JV" => "Javanese",
        "KN" => "Kannada",
        "KK" => "Kazakh",
        "KM" => "Khmer",
        "RW" => "Kinyarwanda",
        "KO" => "Korean",
        "KU" => "Kurdish",
        "KY" => "Kyrgyz",
        "LO" => "Lao",
        "LV" => "Latvian",
        "LT" => "Lithuanian",
        "LB" => "Luxembourgish",
        "MK" => "Macedonian",
        "MG" => "Malagasy",
        "MS" => "Malay",
        "ML" => "Malayalam",
        "MT" => "Maltese",
        "MI" => "Maori",
        "MR" => "Marathi",
        "MN" => "Mongolian",
        "MY" => "Myanmar (Burmese)",
        "NE" => "Nepali",
        "NO" => "Norwegian",
        "NY" => "Nyanja (Chichewa)",
        "OR" => "Odia (Oriya)",
        "PS" => "Pashto",
        "FA" => "Persian",
        "PL" => "Polish",
        "PT" | "PT-BR" | "PT-PT" => "Portuguese",
        "PA" => "Punjabi",
        "RO" => "Romanian",
        "RU" => "Russian",
        "SM" => "Samoan",
        "GD" => "Scots Gaelic",
        "SR" => "Serbian",
        "ST" => "Sesotho",
        "SN" => "Shona",
        "SD" => "Sindhi",
        "SI" => "Sinhala (Sinhalese)",
        "SK" => "Slovak",
        "SL" => "Slovenian",
        "SO" => "Somali",
        "ES" | "ES-ES" | "ES-MX" => "Spanish",
        "SU" => "Sundanese",
        "SW" => "Swahili",
        "SV" => "Swedish",
        "TL" => "Tagalog (Filipino)",
        "TG" => "Tajik",
        "TA" => "Tamil",
        "TT" => "Tatar",
        "TE" => "Telugu",
        "TH" => "Thai",
        "TR" => "Turkish",
        "TK" => "Turkmen",
        "UK" => "Ukrainian",
        "UR" => "Urdu",
        "UG" => "Uyghur",
        "UZ" => "Uzbek",
        "VI" => "Vietnamese",
        "CY" => "Welsh",
        "XH" => "Xhosa",
        "YI" => "Yiddish",
        "YO" => "Yoruba",
        "ZU" => "Zulu",
        _ => code,
    }
}

pub(super) fn normalize_formality(f: &str) -> String {
    let l = f.trim().to_lowercase();
    match l.as_str() {
        "default" | "" | "neutral" => "default".to_string(),
        "more" | "formal" | "prefer_more" => "more".to_string(),
        "less" | "informal" | "prefer_less" => "less".to_string(),
        _ => "default".to_string(),
    }
}

/// Construit le system prompt qui pilote la traduction.
pub(super) fn build_system_prompt(
    source_lang: &str,
    target_lang: &str,
    formality: &str,
    context: Option<&str>,
    glossary: &std::collections::HashMap<String, String>,
    preserve_formatting: bool,
) -> String {
    let mut s = String::with_capacity(640);
    let target_name = lang_code_to_name(target_lang);
    let source_name = if source_lang.eq_ignore_ascii_case("auto") {
        "the source language"
    } else {
        lang_code_to_name(source_lang)
    };

    s.push_str("You are a professional translator. ");

    if source_lang.eq_ignore_ascii_case("auto") {
        s.push_str(&format!(
            "Detect the source language and translate it to {}.",
            target_name,
        ));
    } else {
        s.push_str(&format!(
            "Translate the following {} text into {}.",
            source_name, target_name,
        ));
    }

    match formality {
        "more" => {
            s.push_str(" Use a formal register (e.g. \"vous\" in French, \"Sie\" in German).");
            if target_lang.eq_ignore_ascii_case("fr") {
                s.push_str(" Use \"vous\" instead of \"tu\".");
            }
        }
        "less" => {
            s.push_str(" Use an informal register (e.g. \"tu\" in French, \"du\" in German).");
            if target_lang.eq_ignore_ascii_case("fr") {
                s.push_str(" Use \"tu\" instead of \"vous\".");
            }
        }
        _ => {}
    }

    if let Some(ctx) = context {
        if !ctx.trim().is_empty() {
            s.push_str("\n\nAdditional context (do NOT translate, use only for disambiguation):\n");
            s.push_str(ctx.trim());
        }
    }

    if !glossary.is_empty() {
        s.push_str("\n\nGlossary (MUST preserve these exact translations):\n");
        for (src, tgt) in glossary.iter() {
            s.push_str(&format!("- \"{}\" → \"{}\"\n", src.replace('"', "\\\""), tgt.replace('"', "\\\"")));
        }
    }

    s.push_str(&format!(
        "\n\nIMPORTANT: Reply ONLY in {}. Every word of your response must be in {}. \
         Do not write in {} under any circumstances. \
         Do not add greetings, explanations, prefaces, or quotes around the text.",
        target_name, target_name, source_name,
    ));

    if preserve_formatting {
        s.push_str(
            " Preserve EXACTLY the original line breaks, whitespace, casing of acronyms, and inline \
             formatting (HTML tags, markdown emphasis, code fences).",
        );
    } else {
        s.push_str(
            " You may adjust whitespace and punctuation for natural target-language style.",
        );
    }

    s.push_str("\n\nBegin:");
    s
}

/// Retire d'éventuels guillemets ou préfixes que le LLM aurait ajoutés malgré
/// les consignes du system prompt. Best-effort, idempotent.
pub(super) fn strip_quotes_and_preface(s: String) -> String {
    let trimmed = s.trim();
    let trimmed = trimmed
        .trim_start_matches("Translation:")
        .trim_start_matches("Traduction :")
        .trim_start_matches("Traduction:")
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

/// Estime un cap raisonnable de tokens de sortie : ~ratio 1.5× la longueur
/// source (les traductions vers langues plus verbeuses, p.ex. FR depuis EN,
/// peuvent gonfler le texte) plus un buffer.
pub(super) fn estimate_max_tokens(text: &str) -> usize {
    let approx_tokens = (text.chars().count() / 3).max(50);
    ((approx_tokens as f64 * 1.5) as usize + 100).min(8192)
}

/// Traduit un seul item. Pour Provider::Local, utilise `Engine::generate` ;
/// pour les providers distants, utilise `stream_chat_completion`.
/// Renommé `translate_one_blocking` pour distinguer de la future variante
/// streaming `translate_one_stream` (cf. `stream.rs`, task suivante).
#[allow(clippy::too_many_arguments)]
pub(super) async fn translate_one_blocking(
    provider: Provider,
    config: &ProviderConfig,
    model_id: &str,
    text: &str,
    source_lang: &str,
    target_lang: &str,
    formality: &str,
    context: Option<&str>,
    glossary: &std::collections::HashMap<String, String>,
    preserve_formatting: bool,
    state: Arc<AppState>,
) -> Result<String, String> {
    let system_prompt = build_system_prompt(source_lang, target_lang, formality, context, glossary, preserve_formatting);
    let user_prompt = text.to_string();

    match provider {
        Provider::Local => translate_local(&state, &system_prompt, &user_prompt, model_id).await,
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
                0.1,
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

/// Traduit via le moteur local FFI. Utilise `apply_chat_template` quand dispo
/// pour respecter le template du modèle chargé, sinon concatène manuellement.
pub(super) async fn translate_local(
    state: &Arc<AppState>,
    system_prompt: &str,
    user_prompt: &str,
    model_id: &str,
) -> Result<String, String> {
    use crate::engine::SamplingParams;

    // Si model_id correspond à un modèle local connu, on l'utilise ; sinon
    // fallback chain via `acquire_engine_for(None)` → default → first → 503.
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

    let template = engine.chat_template();
    let prompt_text = crate::engine::chat_template::apply(template, &messages, true);

    let params = SamplingParams {
        temperature: 0.1,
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

/// Variante streaming de `translate_one_blocking`. Pousse les chunks LLM bruts
/// dans `tx` via `SseEvent::AnswerChunk { index: Some(item_index), chunk }`.
/// Retourne le texte final post-stripped en cas de succès. Sur erreur,
/// retourne `Err(message)` sans émettre `ItemError` (le caller décide).
///
/// `cancel_flag` est un drapeau d'annulation partagé : si le superviseur ou
/// le client le passe à `true`, on arrête net (1) la boucle locale qui consomme
/// le scheduler FFI, et (2) la closure remote qui appelle `stream_chat_completion`
/// — évite de payer pour des tokens que le client ne recevra jamais.
#[allow(clippy::too_many_arguments)]
pub(super) async fn translate_one_stream(
    provider: Provider,
    config: &ProviderConfig,
    model_id: &str,
    text: &str,
    source_lang: &str,
    target_lang: &str,
    formality: &str,
    context: Option<&str>,
    glossary: &std::collections::HashMap<String, String>,
    preserve_formatting: bool,
    state: Arc<AppState>,
    tx: mpsc::Sender<SseEvent>,
    item_index: usize,
    cancel_flag: Arc<std::sync::atomic::AtomicBool>,
) -> Result<String, String> {
    let system_prompt = build_system_prompt(
        source_lang,
        target_lang,
        formality,
        context,
        glossary,
        preserve_formatting,
    );
    let user_prompt = text.to_string();
    let max_new = estimate_max_tokens(&user_prompt);

    match provider {
        Provider::Local => {
            translate_one_stream_local(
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
            translate_one_stream_remote(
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
async fn translate_one_stream_local(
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
    let template = engine.chat_template();
    let prompt_text = crate::engine::chat_template::apply(template, &messages, true);

    let params = SamplingParams {
        temperature: 0.1,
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
async fn translate_one_stream_remote(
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
        0.1, // temperature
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
    // L'implémentation (ligne 174-190) :
    //   1. trim()
    //   2. trim_start_matches("Translation:") → trim_start_matches("Traduction :") →
    //      trim_start_matches("Traduction:") → trim()
    //   3. si le résultat est entièrement enveloppé dans "..." ou «...» → retire.

    #[test]
    fn strip_quotes_and_preface_handles_translation_prefix() {
        // "Translation:" suivi d'un espace et du texte → espace retiré par le trim final.
        let stripped = strip_quotes_and_preface("Translation: Bonjour le monde".to_string());
        assert_eq!(stripped, "Bonjour le monde");
    }

    #[test]
    fn strip_quotes_and_preface_handles_traduction_space_prefix() {
        // "Traduction :" (espace avant le deux-points) — variante française courante.
        let stripped = strip_quotes_and_preface("Traduction : Bonjour le monde".to_string());
        assert_eq!(stripped, "Bonjour le monde");
    }

    #[test]
    fn strip_quotes_and_preface_handles_traduction_nospace_prefix() {
        // "Traduction:" (sans espace avant le deux-points).
        let stripped = strip_quotes_and_preface("Traduction: Bonjour le monde".to_string());
        assert_eq!(stripped, "Bonjour le monde");
    }

    #[test]
    fn strip_quotes_and_preface_handles_ascii_quotes() {
        // Guillemets ASCII droits enveloppant tout le texte.
        let stripped = strip_quotes_and_preface(r#""Bonjour""#.to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_handles_french_quotes() {
        // Guillemets français « » enveloppant tout le texte.
        let stripped = strip_quotes_and_preface("«Bonjour»".to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_is_idempotent_on_clean_text() {
        // Texte sans préfixe ni guillemets — doit passer inchangé (hors trim).
        let stripped = strip_quotes_and_preface("Already clean text.".to_string());
        assert_eq!(stripped, "Already clean text.");
    }

    #[test]
    fn strip_quotes_and_preface_trims_surrounding_whitespace() {
        // L'étape trim() initiale retire les espaces en début/fin.
        let stripped = strip_quotes_and_preface("   Bonjour le monde   ".to_string());
        assert_eq!(stripped, "Bonjour le monde");
    }

    #[test]
    fn strip_quotes_and_preface_partial_quotes_untouched() {
        // Guillemets ouvrants sans guillemets fermants → pas de strip.
        let stripped = strip_quotes_and_preface(r#""Only opening"#.to_string());
        assert_eq!(stripped, r#""Only opening"#);
    }

    // ── Propagation AnswerChunk { index } à travers mpsc ────────────────────

    #[tokio::test]
    async fn answer_chunks_carry_item_index() {
        // Valide que des AnswerChunk envoyés avec `index: Some(i)` conservent
        // leur discriminant après passage par le channel — sans LLM réel.
        let (tx, mut rx) = mpsc::channel::<SseEvent>(16);

        tokio::spawn(async move {
            for i in 0..3usize {
                tx.send(SseEvent::ItemStart { index: i, source_chars: 10 }).await.unwrap();
                tx.send(SseEvent::AnswerChunk { index: Some(i), chunk: format!("hello-{}", i) }).await.unwrap();
                tx.send(SseEvent::ItemEnd { index: i, text: format!("HELLO-{}", i) }).await.unwrap();
            }
        });

        let mut events = Vec::new();
        while let Some(ev) = rx.recv().await {
            events.push(ev);
            if events.len() == 9 {
                break;
            }
        }
        assert_eq!(events.len(), 9);

        let chunks: Vec<(Option<usize>, String)> = events
            .iter()
            .filter_map(|e| match e {
                SseEvent::AnswerChunk { index, chunk } => Some((*index, chunk.clone())),
                _ => None,
            })
            .collect();
        assert_eq!(chunks.len(), 3);
        assert_eq!(chunks[0], (Some(0), "hello-0".to_string()));
        assert_eq!(chunks[1], (Some(1), "hello-1".to_string()));
        assert_eq!(chunks[2], (Some(2), "hello-2".to_string()));
    }
}
