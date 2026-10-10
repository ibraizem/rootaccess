//! Templates LLM pour le scoring de leads.

use crate::scoring::schema::ScoreContext;

/// Construit le prompt principal de scoring.
///
/// Le LLM doit produire UN seul objet JSON conforme à `LeadScore`. Si
/// l'org caller a fourni un `ScoreContext`, on l'injecte ; sinon on
/// signale au LLM que `industry_fit_score` et `size_fit_score` doivent
/// rester à 0.5 (neutre).
pub fn build_scoring_prompt(
    lead_summary: &str,
    content: &str,
    context: Option<&ScoreContext>,
) -> String {
    let context_block = match context {
        Some(ctx) => format!(
            "ICP du vendeur (utilisez pour scorer industry_fit et size_fit) :\n\
             - Industrie cible : {}\n\
             - Taille cible : {}\n\
             - Pitch du vendeur : {}\n",
            ctx.target_industry.as_deref().unwrap_or("(non spécifié — laissez industry_fit_score à 0.5)"),
            ctx.target_size.as_deref().unwrap_or("(non spécifié — laissez size_fit_score à 0.5)"),
            ctx.seller_pitch.as_deref().unwrap_or("(non spécifié)"),
        ),
        None => "Pas d'ICP fourni — laissez industry_fit_score et size_fit_score à 0.5.\n".to_string(),
    };

    format!(
        r#"Tu es un expert en qualification de leads B2B. Analyse ce prospect et produis un JSON STRICT conforme au schéma ci-dessous.

{context_block}

=== Lead (extrait JSON) ===
{lead_summary}

=== Contenu source (extrait du site corporate, markdown) ===
{content}

=== Schéma de sortie OBLIGATOIRE (JSON, rien d'autre, pas de markdown) ===
{{
  "intent_score": <float 0..1, qualité globale du lead>,
  "industry_fit_score": <float 0..1, match avec target_industry, 0.5 si non spécifié>,
  "size_fit_score": <float 0..1, match avec target_size, 0.5 si non spécifié>,
  "is_hiring": <bool, true si le contenu montre un recrutement actif>,
  "intent_signals": [<liste de tags parmi : "hiring", "funding", "expanding", "replatforming", "partnership", "media_buzz", "acquisition", "other">],
  "signals_evidence": [
    {{"signal": "<un_des_tags>", "snippet": "<extrait court 200 chars max du contenu source qui justifie>"}}
  ],
  "value_proposition": "<string, Proposition de valeur claire de l'entreprise en 1 phrase courte. Extrait de la page d'accueil ou de la page A propos.>",
  "key_decision_makers": [
    {{"name": "<nom>", "role": "<rôle exact, ex: CEO, CFO, DRH>", "linkedin_url": "<url si trouvée, ou null>", "email_guess": "<email si trouvé, ou null>"}}
  ]
}}

Règles :
- Réponds avec UN SEUL OBJET JSON, rien avant ni après, pas de ```json.
- Si tu n'as pas d'évidence pour un signal, NE PAS l'inclure dans intent_signals.
- snippet = court extrait (≤ 200 chars), pas une paraphrase.
- Cherche activement les membres de l'équipe de direction (CEO, fondateurs, C-level) dans le texte pour remplir key_decision_makers.
- Sois conservateur : préfère intent_score=0.4 (incertain) à 0.85 (surclaiming).
"#
    )
}

/// Prompt de classification de snippets de recherche en signaux d'intention datés.
pub fn timed_signals_prompt(company: &str, snippets: &str) -> String {
    format!(
        "Tu analyses des résultats de recherche web sur l'entreprise \"{company}\".\n\
         Identifie UNIQUEMENT les signaux d'intention commerciale réels et récents.\n\
         Catégories autorisées: funding, acquisition, hiring, expanding, replatforming, partnership, media_buzz, other.\n\
         Pour chaque signal pertinent, renvoie un objet JSON: \
         {{\"signal\": <catégorie>, \"snippet\": <extrait <=200 char>, \"source_url\": <url>, \"date\": <YYYY-MM-DD ou null>}}.\n\
         Ignore les résultats hors sujet (autre entreprise homonyme).\n\
         Réponds STRICTEMENT par un tableau JSON (vide si aucun signal).\n\n\
         Résultats:\n{snippets}\n\nJSON:"
    )
}

/// Prompt d'extraction de personnes par rôle depuis des snippets de recherche.
pub fn people_by_role_prompt(company: &str, role: &str, snippets: &str) -> String {
    format!(
        "Tu analyses des résultats de recherche web concernant l'entreprise \"{company}\".\n\
         Objectif : identifier les personnes dont la FONCTION correspond à \"{role}\" CHEZ cette entreprise.\n\
         Pour chaque personne pertinente, renvoie un objet JSON: {{\"name\": <prénom nom>, \"title\": <intitulé de poste>}}.\n\
         N'inclus QUE des personnes clairement rattachées à \"{company}\" et au rôle visé. Ignore les homonymes et autres entreprises.\n\
         Réponds STRICTEMENT par un tableau JSON (vide si personne).\n\n\
         Résultats:\n{snippets}\n\nJSON:"
    )
}

/// Prompt de récupération si le 1er essai a produit du JSON malformé.
pub fn build_recovery_prompt(prev_output: &str) -> String {
    format!(
        r#"Tu as produit la sortie suivante qui n'est pas un JSON valide :

{prev_output}

Reproduis UNIQUEMENT le JSON conforme au schéma demandé, sans aucun texte autour, sans ```json, sans commentaire.
Schéma rappelé :
{{
  "intent_score": <float>,
  "industry_fit_score": <float>,
  "size_fit_score": <float>,
  "is_hiring": <bool>,
  "intent_signals": [<string array>],
  "signals_evidence": [{{"signal": <string>, "snippet": <string>}}],
  "value_proposition": <string ou null>,
  "key_decision_makers": [{{"name": <string>, "role": <string>, "linkedin_url": <string ou null>, "email_guess": <string ou null>}}]
}}
"#
    )
}
