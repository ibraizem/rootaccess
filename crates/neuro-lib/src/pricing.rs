//! Source de vérité pour les tarifs facturés par requête — **PARTAGÉE** entre
//! `neuro-api` (handlers HTTP) et `neuro-worker` (jobs async).
//!
//! **Unité : EUR HT.** Tous les `f64` exposés ici représentent un coût en euros
//! hors taxes, débité du wallet `organizations.credits_remaining` par le code
//! de billing (ApiLogger côté neuro-api, ou INSERT direct côté worker).
//!
//! ## Source de vérité
//!
//! Les valeurs ci-dessous doivent matcher 1:1 :
//! - `frontend/src/pages/Pricing.tsx` (grille publique)
//! - `frontend/src/components/landing/ApisPanorama.tsx` (mini-prix landing)
//! - `frontend/src/i18n/locales/{en,fr}.json` (descriptions produits)
//! - `frontend/src/pages/vs/vsData.ts` (comparatifs concurrents)
//!
//! Toute modification ici doit être propagée côté front dans la même PR.

// ─────────────────────────────────────────────────────────────────────────────
// Forfaits par requête
// ─────────────────────────────────────────────────────────────────────────────

pub const SEARCH_EUR: f64 = 0.001;
pub const SCRAPE_EUR: f64 = 0.0005;
pub const MAP_EUR: f64 = 0.001;
pub const TRANSCRIPT_EUR: f64 = 0.0015;
pub const DOCUMENTS_EUR: f64 = 0.002;
pub const BRAND_EUR: f64 = 0.003;
pub const DIFF_EUR: f64 = 0.004;
pub const BATCH_PER_SUCCESS_EUR: f64 = 0.002;
/// `/v1/route/classify` — GRATUIT (passerelle IA en amont des agents).
pub const ROUTE_EUR: f64 = 0.0;

/// `POST /v1/leads/extract` et `/v1/leads/jobs` — coût par contact extrait
/// avec succès. Pipeline composé (sitemap + rank + scrape + extraction + brand)
/// absorbé. `/v1/leads/discover` est gratuit (loss-leader).
pub const LEADS_PER_CONTACT_EUR: f64 = 0.02;
pub const PREMIUM_LEADS_PER_CONTACT_EUR: f64 = 0.25;
pub const PREMIUM_PLUS_LEADS_PER_CONTACT_EUR: f64 = 0.40;

// ─────────────────────────────────────────────────────────────────────────────
// Search API France — agrégation multi-source (INSEE + Pappers + Societe.com +
// Pages Jaunes + Datalegal + site de l'entreprise). Pas de concurrent direct
// sur le marché français pour une API unifiée.
// ─────────────────────────────────────────────────────────────────────────────

/// Basic — SIRET, raison sociale, adresse, NAF, effectif (données brutes).
pub const SEARCH_BASIC_EUR: f64 = 0.003;
/// Standard — + dirigeant, CA, téléphone, site web, réseaux sociaux.
pub const SEARCH_STANDARD_EUR: f64 = 0.008;
/// AI — + résumé IA, scoring ICP, classification secteur, signaux d'achat.
pub const SEARCH_AI_EUR: f64 = 0.025;
/// Batch — SIREN[] → enrichissement en masse (jusqu'à 1000 entrées).
pub const SEARCH_BATCH_EUR: f64 = 0.005;

// ─────────────────────────────────────────────────────────────────────────────
// Allax Research (workspaces)
// ─────────────────────────────────────────────────────────────────────────────
//
// Plan Research = 20 €/mois pour 100 sessions incluses → coût unitaire effectif
// 0,20 €/session. **Tarif uniforme** quelle que soit la `depth` (Fast/Balanced/
// Deep) — la depth change la latence et le fan-out, pas la facturation.
// Ingest = gratuit, inclus dans le plan.

/// `POST /v1/workspaces/:id/search` — coût par session, uniforme.
pub const RESEARCH_SESSION_EUR: f64 = 0.20;

/// `POST /v1/workspaces/:id/ingest` — gratuit : inclus dans le plan Research.
/// Constante conservée à 0.0 pour garder le call-site billing-friendly ;
/// changer la valeur ici suffit si on décide un jour de facturer.
pub const WORKSPACE_INGEST_EUR: f64 = 0.0;

// ─────────────────────────────────────────────────────────────────────────────
// Allax — plans publics (source de vérité partagée frontend ↔ backend).
// Toute modif ici DOIT être propagée dans `allax_lead/src/i18n/locales/{en,fr}.ts`
// section `pricing.plans.*` dans la même PR.
// ─────────────────────────────────────────────────────────────────────────────

/// Suite — abo mensuel forfaitaire (5k contacts Lead + 100 sessions Research).
pub const SUITE_MONTHLY_EUR:              f64 = 99.0;
/// Suite — quota contacts Lead inclus dans le forfait mensuel.
pub const SUITE_LEAD_CONTACTS_INCLUDED:   u32 = 5_000;
/// Suite — quota sessions Research incluses dans le forfait mensuel.
pub const SUITE_RESEARCH_SESSIONS_INCLUDED: u32 = 100;
/// Suite — overage par contact au-delà du quota inclus.
pub const SUITE_LEAD_CONTACT_OVERAGE_EUR: f64 = 0.10;

/// Research standalone — abo mensuel.
pub const RESEARCH_MONTHLY_EUR:           f64 = 20.0;
pub const RESEARCH_SESSIONS_INCLUDED:     u32 = 100;

// ─────────────────────────────────────────────────────────────────────────────
// Tarifs par unité variable
// ─────────────────────────────────────────────────────────────────────────────

pub const CRAWL_PER_PAGE_EUR: f64 = 0.0005;
pub const TRANSLATE_PER_1K_CHARS_EUR: f64 = 0.005;
pub const REPHRASE_PER_1K_CHARS_EUR: f64 = 0.005;
pub const MAPS_PER_POI_EUR: f64 = 0.005;
pub const MAPS_PER_REVIEW_EUR: f64 = 0.001;
/// Tarif `/v1/maps/photos` — galerie multi-photos d'un POI (au-delà du
/// thumbnail unique de `/v1/maps/search`). Même tarif qu'une review : un
/// scrape + parsing simple, pas de LLM.
pub const MAPS_PER_PHOTO_EUR: f64 = 0.001;
pub const EMBED_PER_1K_TOKENS_EUR: f64 = 0.0001;
pub const MONITOR_PER_TICK_EUR: f64 = 0.0005;

// ─────────────────────────────────────────────────────────────────────────────
// /v1/answer — tarifs par slot Liquid AI
// ─────────────────────────────────────────────────────────────────────────────

/// `ra_rapide` — Answer Fast (modèle léger, pipeline simplifié).
pub const ANSWER_RAPIDE_EUR: f64 = 0.002;
/// `ra_equilibre` — Answer Balanced (modèle RAG, pipeline standard).
pub const ANSWER_EQUILIBRE_EUR: f64 = 0.0025;
/// `ra_profonde` — Answer Deep (modèle RAG, pipeline complet + decompose).
pub const ANSWER_PROFONDE_EUR: f64 = 0.003;
/// `ra_max` — Answer Max Quality (MoE 8B, qualité maximale).
pub const ANSWER_MAX_EUR: f64 = 0.005;
/// Routing fee pour BYOK (gratuit — le user paie son propre provider).
pub const ANSWER_BYOK_ROUTING_FEE_EUR: f64 = 0.0;

// ─────────────────────────────────────────────────────────────────────────────
// /v2/extract — tarifs par mode
// ─────────────────────────────────────────────────────────────────────────────

/// `/v2/extract` mode `json` — extraction structurée selon un schema JSON.
pub const EXTRACT_JSON_EUR: f64 = 0.005;
/// `/v2/extract` mode `summary` — résumé de la page.
pub const EXTRACT_SUMMARY_EUR: f64 = 0.005;
/// `/v2/extract` mode `qa` — question/réponse sur le contenu de la page.
pub const EXTRACT_QA_EUR: f64 = 0.005;
/// `/v2/extract` mode `links` — extraction des liens (pas de LLM, parsing).
pub const EXTRACT_LINKS_EUR: f64 = 0.001;
/// `/v2/extract` mode `brand` — kit brand (logos, couleurs, fonts, socials).
pub const EXTRACT_BRAND_EUR: f64 = 0.002;
/// Supplément `advanced_proxy` pour `/v2/extract`.
pub const EXTRACT_ADVANCED_PROXY_EUR: f64 = 0.004;

// ─────────────────────────────────────────────────────────────────────────────
// Autres endpoints LLM — tarifs par slot
// ─────────────────────────────────────────────────────────────────────────────

/// `ra_chat` — Chat public (réponse conversationnelle).
pub const CHAT_EUR: f64 = 0.001;
/// `ra_rephrase` — Réécriture de texte.
pub const REPHRASE_EUR: f64 = 0.002;
/// `ra_translate` — Traduction.
pub const TRANSLATE_EUR: f64 = 0.002;
/// `ra_transcript` — Transcription/résumé audio/vidéo.
pub const TRANSCRIPT_SLOT_EUR: f64 = 0.003;

// Aliases rétro-compat (anciens noms → nouveaux)
#[allow(dead_code)]
pub const ANSWER_STANDARD_FAST_EUR: f64 = ANSWER_RAPIDE_EUR;
#[allow(dead_code)]
pub const ANSWER_STANDARD_WEB_EUR: f64 = ANSWER_EQUILIBRE_EUR;
#[allow(dead_code)]
pub const ANSWER_PRO_EUR: f64 = ANSWER_MAX_EUR;
#[allow(dead_code)]
pub const ANSWER_LOCAL_EUR: f64 = ANSWER_RAPIDE_EUR;
#[allow(dead_code)]
pub const ANSWER_REMOTE_EUR: f64 = ANSWER_MAX_EUR;
