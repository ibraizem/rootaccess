//! DTOs + parsing tolérant du JSON LLM.

use anyhow::{anyhow, Result};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// ICP optionnel fourni par l'org caller. Plus le contexte est riche,
/// meilleur le scoring `industry_fit_score` et `size_fit_score`.
///
/// Si tous les champs sont `None`, le LLM ne note que `intent_score` et
/// laisse les 2 autres à 0.5.
#[derive(Debug, Clone, Default, Serialize, Deserialize, ToSchema)]
pub struct ScoreContext {
    /// Description libre de l'industrie cible. Ex: "fintech B2B",
    /// "SaaS RH PME", "agences marketing digital 10-50 employés"
    pub target_industry: Option<String>,
    /// Taille cible. Ex: "1-10", "10-50", "50-200", "200+", "enterprise"
    pub target_size: Option<String>,
    /// Description libre de ce que l'org vend. Ex: "API de scraping web pour
    /// data teams". Aide le LLM à juger si le lead pourrait acheter.
    pub seller_pitch: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum IntentSignal {
    /// Recherche active de talents (correlate B2B sales : embauche = budget)
    #[serde(rename = "hiring")]
    Hiring,
    /// Levée de fonds récente (indicator d'expansion + budget)
    #[serde(rename = "funding")]
    Funding,
    /// Expansion géographique/produit
    #[serde(rename = "expanding")]
    Expanding,
    /// Annonce de re-platforming / migration tech
    #[serde(rename = "replatforming")]
    Replatforming,
    /// Recherche active de partenaires
    #[serde(rename = "partnership")]
    Partnership,
    /// Article de presse ou keynote récent
    #[serde(rename = "media_buzz")]
    MediaBuzz,
    /// Acquisition récente (in/out)
    #[serde(rename = "acquisition")]
    Acquisition,
    /// Autre signal détecté hors taxonomie
    #[serde(rename = "other")]
    Other,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceSnippet {
    pub signal: IntentSignal,
    /// Court extrait du contenu source qui justifie la détection (max 200 chars).
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionMaker {
    pub name: String,
    pub role: String,
    pub linkedin_url: Option<String>,
    pub email_guess: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LeadScore {
    /// 0..1 — qualité globale du lead pour vente B2B (mix des autres scores).
    pub intent_score: f32,
    /// 0..1 — match industrie vs ScoreContext.target_industry. 0.5 si pas d'ICP.
    pub industry_fit_score: f32,
    /// 0..1 — match taille vs ScoreContext.target_size. 0.5 si pas d'ICP.
    pub size_fit_score: f32,
    /// Signal binaire de recherche active de talents.
    pub is_hiring: bool,
    /// Tags structurés (déduits du contenu, peuvent inclure `Hiring`).
    pub intent_signals: Vec<IntentSignal>,
    /// Extraits texte justifiant chaque tag (1 par signal). Permet
    /// au user de vérifier la décision du LLM.
    pub signals_evidence: Vec<EvidenceSnippet>,
    /// Proposition de valeur courte de l'entreprise (1 phrase claire).
    #[serde(default)]
    pub value_proposition: Option<String>,
    /// Liste des décideurs (C-Level, Management) extraits de la page Equipe.
    #[serde(default)]
    pub key_decision_makers: Vec<DecisionMaker>,
}

impl LeadScore {
    /// Score neutre — utilisé en fallback si le LLM échoue 2x.
    /// Tous les scores à 0.5, pas de signals, pas hiring.
    pub fn neutral() -> Self {
        Self {
            intent_score: 0.5,
            industry_fit_score: 0.5,
            size_fit_score: 0.5,
            is_hiring: false,
            intent_signals: Vec::new(),
            signals_evidence: Vec::new(),
            value_proposition: None,
            key_decision_makers: Vec::new(),
        }
    }
}

/// Parse défensif du JSON LLM.
///
/// Le LLM peut wrapper le JSON dans des ```json ... ``` ou ajouter du texte
/// préambule. On extrait le premier bloc `{...}` valide via scan brace-balanced.
/// Si la struct résultante a des champs hors range, on clamp à [0, 1].
pub fn parse_score_response(raw: &str) -> Result<LeadScore> {
    let json_str = extract_json_block(raw)
        .ok_or_else(|| anyhow!("No JSON block found in LLM output"))?;

    let mut score: LeadScore = serde_json::from_str(&json_str)
        .map_err(|e| anyhow!("JSON deserialization failed: {} / raw: {}", e, json_str))?;

    score.intent_score = score.intent_score.clamp(0.0, 1.0);
    score.industry_fit_score = score.industry_fit_score.clamp(0.0, 1.0);
    score.size_fit_score = score.size_fit_score.clamp(0.0, 1.0);

    // Caps anti-spam : max 8 signals (LLM peut s'emballer).
    if score.intent_signals.len() > 8 {
        score.intent_signals.truncate(8);
    }
    if score.signals_evidence.len() > 8 {
        score.signals_evidence.truncate(8);
    }

    Ok(score)
}

/// Extrait le premier objet JSON `{...}` brace-balanced du texte.
fn extract_json_block(raw: &str) -> Option<String> {
    let start = raw.find('{')?;
    let bytes = raw.as_bytes();
    let mut depth = 0i32;
    let mut in_string = false;
    let mut escape = false;

    for (i, &b) in bytes.iter().enumerate().skip(start) {
        if escape {
            escape = false;
            continue;
        }
        match b {
            b'\\' if in_string => escape = true,
            b'"' => in_string = !in_string,
            b'{' if !in_string => depth += 1,
            b'}' if !in_string => {
                depth -= 1;
                if depth == 0 {
                    return Some(raw[start..=i].to_string());
                }
            }
            _ => {}
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_clean_json() {
        let raw = r#"{
            "intent_score": 0.87,
            "industry_fit_score": 0.62,
            "size_fit_score": 0.91,
            "is_hiring": true,
            "intent_signals": ["hiring", "funding"],
            "signals_evidence": [
                {"signal": "hiring", "snippet": "We're hiring 5 senior engineers"},
                {"signal": "funding", "snippet": "Series B closed Sept 2025"}
            ]
        }"#;
        let s = parse_score_response(raw).unwrap();
        assert!((s.intent_score - 0.87).abs() < 1e-3);
        assert!(s.is_hiring);
        assert_eq!(s.intent_signals.len(), 2);
        assert_eq!(s.signals_evidence.len(), 2);
    }

    #[test]
    fn extracts_json_from_markdown_wrapper() {
        let raw = "```json\n{\"intent_score\": 0.5, \"industry_fit_score\": 0.5, \"size_fit_score\": 0.5, \"is_hiring\": false, \"intent_signals\": [], \"signals_evidence\": []}\n```";
        let s = parse_score_response(raw).unwrap();
        assert_eq!(s.intent_score, 0.5);
    }

    #[test]
    fn clamps_out_of_range_scores() {
        let raw = r#"{"intent_score": 1.5, "industry_fit_score": -0.3, "size_fit_score": 0.5, "is_hiring": false, "intent_signals": [], "signals_evidence": []}"#;
        let s = parse_score_response(raw).unwrap();
        assert_eq!(s.intent_score, 1.0);
        assert_eq!(s.industry_fit_score, 0.0);
    }

    #[test]
    fn rejects_malformed_json() {
        let raw = "this is not json at all";
        assert!(parse_score_response(raw).is_err());
    }
}
