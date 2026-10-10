//! Lead scoring + détection NLP de signaux d'intent.
//!
//! Module orthogonal au pipeline `LeadExtractor` (qui fait l'extraction
//! regex/heuristique des champs name/email/phone/SIRET). Ici on enrichit
//! les leads avec :
//!   - `intent_score` : 0..1, qualité globale du lead pour vente B2B
//!   - `industry_fit_score` : 0..1, match avec un ICP optionnel
//!   - `size_fit_score` : 0..1, match avec une cible de taille d'entreprise
//!   - `is_hiring` : signal binaire NLP (plus fiable que regex `"we're hiring"`)
//!   - `intent_signals` : tags structurés (hiring, funding, expanding, replatform...)
//!   - `signals_evidence` : extraits texte qui justifient chaque tag
//!
//! Le scoring tourne via le LLM local (oul-c) ou Cerebras Pro selon
//! le `EnginePool` disponible. Coût marginal : ~50 tokens out par lead.
//! Le caller (worker leads ou handler sync `/v1/leads/extract`) appelle
//! [`score_lead`] et merge le résultat dans `LeadData`.
//!
//! ## Robustesse
//!
//! Le LLM peut produire du JSON mal formé. On parse défensivement :
//!   - retry interne 1x avec un prompt de récupération
//!   - en cas d'échec final, retourne un `LeadScore::neutral()` (tous 0.5)
//!     plutôt que de bloquer l'extraction
//!
//! ## Pas de leak business
//!
//! Le prompt ne contient JAMAIS d'ICP/cible d'autres orgs — uniquement
//! ce que l'org caller fournit dans `ScoreContext`.

mod prompts;
mod schema;

pub use schema::{DecisionMaker, IntentSignal, LeadScore, ScoreContext};

use crate::engine::CbScheduler;
use crate::llm_slots::{BackendResolutionError, LlmBackend};
use crate::models::AppState;
use crate::providers::{stream_chat_completion, Provider, ProviderConfig};
use anyhow::Result;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

/// Score un lead via le backend texte résolu sur l'AppState (slot local ou
/// fallback Cerebras transparent).
///
/// **Cette fonction est le point d'entrée recommandé** — elle garantit que
/// V1 + V2 (handlers sync, sweeper async) restent alignés sur le même
/// pipeline : si un slot local est chargé on l'utilise, sinon on bascule
/// sur Cerebras `gpt-oss-120b`, et seulement si AUCUN backend n'est dispo
/// on remonte une erreur que le caller traduit en `LeadScore::neutral()`.
///
/// Cf. invariant prod-ready #6 (sync == async) + #4 (V2 €0.15 = scoring full
/// obligatoire, pas de skip silencieux).
pub async fn score_lead_with_backend(
    state: &Arc<AppState>,
    lead_summary: &str,
    content: &str,
    context: Option<&ScoreContext>,
) -> Result<LeadScore> {
    let backend = match crate::llm_slots::resolve_local_or_cerebras(state, None) {
        Ok(b) => b,
        Err(BackendResolutionError::Unavailable) => {
            anyhow::bail!("lead scoring : aucun backend LLM disponible")
        }
        Err(BackendResolutionError::UnknownModel(_)) => {
            // Impossible avec `model=None` (le résolveur ne renvoie jamais
            // UnknownModel pour un input None).
            unreachable!("resolve_local_or_cerebras(None) ne peut pas renvoyer UnknownModel")
        }
    };
    score_lead_inner(&backend, lead_summary, content, context).await
}

/// Score un lead via un slot local explicite (rétro-compat — utilisé quand
/// le caller veut imposer un slot précis sans passer par la résolution
/// AppState). Nouveau code → préfère `score_lead_with_backend`.
pub async fn score_lead(
    scheduler: Arc<CbScheduler>,
    lead_summary: &str,
    content: &str,
    context: Option<&ScoreContext>,
) -> Result<LeadScore> {
    let backend = LlmBackend::Local {
        scheduler,
        picked_name: String::new(),
    };
    score_lead_inner(&backend, lead_summary, content, context).await
}

async fn score_lead_inner(
    backend: &LlmBackend,
    lead_summary: &str,
    content: &str,
    context: Option<&ScoreContext>,
) -> Result<LeadScore> {
    const MAX_CONTENT_CHARS: usize = 6_000;
    let trimmed = if content.chars().count() > MAX_CONTENT_CHARS {
        let truncated: String = content.chars().take(MAX_CONTENT_CHARS).collect();
        format!("{}\n[...contenu tronqué...]", truncated)
    } else {
        content.to_string()
    };

    let prompt = prompts::build_scoring_prompt(lead_summary, &trimmed, context);

    let raw = generate_via_backend(backend, &prompt, 512).await?;

    match schema::parse_score_response(&raw) {
        Ok(score) => Ok(score),
        Err(first_err) => {
            tracing::warn!("lead scoring : parse failed, retry once : {first_err}");
            // Retry avec un prompt de récupération qui rappelle le schema strict.
            let recovery = prompts::build_recovery_prompt(&raw);
            let raw2 = generate_via_backend(backend, &recovery, 512).await?;
            match schema::parse_score_response(&raw2) {
                Ok(score) => Ok(score),
                Err(e) => {
                    tracing::warn!("lead scoring : final parse failed, neutral fallback : {e}");
                    Ok(LeadScore::neutral())
                }
            }
        }
    }
}

/// Signal classé par le LLM depuis des snippets de recherche.
#[derive(Debug, Clone, serde::Deserialize)]
pub struct ClassifiedSignal {
    pub signal: String,
    pub snippet: String,
    #[serde(default)]
    pub source_url: String,
    #[serde(default)]
    pub date: Option<String>,
}

/// Classe des snippets de recherche en signaux d'intention. Renvoie `[]` si
/// backend indisponible ou parse KO (best-effort, jamais d'erreur fatale).
pub async fn classify_timed_signals(
    state: &Arc<AppState>,
    company: &str,
    snippets: &str,
) -> Vec<ClassifiedSignal> {
    let backend = match crate::llm_slots::resolve_local_or_cerebras(state, None) {
        Ok(b) => b,
        Err(_) => return Vec::new(),
    };
    let prompt = crate::scoring::prompts::timed_signals_prompt(company, snippets);
    let raw = match generate_via_backend(&backend, &prompt, 512).await {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    let parsed = raw
        .find('[')
        .and_then(|start| raw.rfind(']').map(|end| &raw[start..=end]))
        .and_then(|j| serde_json::from_str::<Vec<ClassifiedSignal>>(j).ok());
    parsed.unwrap_or_default()
}

/// Personne extraite par le LLM depuis des snippets de recherche.
#[derive(Debug, Clone, serde::Deserialize)]
pub struct PersonHit {
    pub name: String,
    #[serde(default)]
    pub title: String,
}

/// Extrait les personnes d'un rôle donné depuis des snippets. `[]` si backend KO/parse KO.
pub async fn classify_people_snippets(
    state: &Arc<AppState>,
    company: &str,
    role: &str,
    snippets: &str,
) -> Vec<PersonHit> {
    let backend = match crate::llm_slots::resolve_local_or_cerebras(state, None) {
        Ok(b) => b,
        Err(_) => return Vec::new(),
    };
    let prompt = crate::scoring::prompts::people_by_role_prompt(company, role, snippets);
    let raw = match generate_via_backend(&backend, &prompt, 512).await {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    raw.find('[')
        .and_then(|s| raw.rfind(']').map(|e| &raw[s..=e]))
        .and_then(|j| serde_json::from_str::<Vec<PersonHit>>(j).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|p| !p.name.trim().is_empty())
        .collect()
}

async fn generate_via_backend(
    backend: &LlmBackend,
    prompt: &str,
    max_tokens: usize,
) -> Result<String> {
    match backend {
        LlmBackend::Local { scheduler, .. } => generate_blocking(scheduler, prompt, max_tokens).await,
        LlmBackend::Cerebras => generate_via_cerebras(prompt, max_tokens).await,
    }
}

async fn generate_blocking(
    scheduler: &CbScheduler,
    prompt: &str,
    max_tokens: usize,
) -> Result<String> {
    use crate::engine::{generate_text_blocking_auto, SamplingParams};
    let params = SamplingParams {
        temperature: 0.1, // structuré → low temp
        top_p: 0.9,
        top_k: 40,
        repetition_penalty: 1.05,
        ..Default::default()
    };
    let cancel = Arc::new(AtomicBool::new(false));
    let out = generate_text_blocking_auto(scheduler, prompt, max_tokens, params, cancel)
        .await
        .map_err(|e| anyhow::anyhow!("LLM generate KO: {e}"))?;
    Ok(out.text)
}

/// Accumule la réponse Cerebras en un `String` via le callback streaming.
/// Le scoring exige une réponse complète parsable, pas de SSE incremental.
async fn generate_via_cerebras(prompt: &str, max_tokens: usize) -> Result<String> {
    let cfg = ProviderConfig::from_env();
    let messages: Vec<(String, String)> = vec![("user".to_string(), prompt.to_string())];
    let buf = Arc::new(std::sync::Mutex::new(String::with_capacity(2048)));
    let buf_cb = buf.clone();
    let result = stream_chat_completion(
        Provider::Cerebras,
        &cfg,
        "gpt-oss-120b",
        &messages,
        max_tokens,
        0.1,
        move |chunk| {
            if let Ok(mut g) = buf_cb.lock() {
                g.push_str(chunk);
            }
            true
        },
    )
    .await;
    result.map_err(|e| anyhow::anyhow!("Cerebras scoring KO: {e}"))?;
    let text = buf
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    // Strip `<think>...</think>` éventuel (gpt-oss reasoning).
    Ok(crate::utils::strip_think_tags(&text))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neutral_fallback_has_balanced_scores() {
        let s = LeadScore::neutral();
        assert_eq!(s.intent_score, 0.5);
        assert_eq!(s.industry_fit_score, 0.5);
        assert_eq!(s.size_fit_score, 0.5);
        assert!(!s.is_hiring);
        assert!(s.intent_signals.is_empty());
    }
}
