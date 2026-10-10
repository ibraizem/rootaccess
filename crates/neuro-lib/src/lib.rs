//! Bibliothèque Neuro Lib - Utilitaires pour le scraping et l'analyse web
//!
//! Cette crate fournit les composants de base pour l'extraction de données web,
//! incluant le scraping intelligent, la recherche, et les protections contre les pannes.

// scraper + proxy supprimés en 2026-05-17 : remplacés par ra-pilot (browser-in-Rust
// avec V8 JS + TLS fingerprint Chromium) exposé via la crate `ra-pilot-actor`.
// Les structures `CleanedContent` et `ContentMetrics` sont conservées dans
// `content_cleaner` car elles servent de DTO partagé entre neuro-worker
// (pilot_scraper) et neuro-models (entités lead).

/// Client de recherche web partagé (DDG HTML + types `SearchQuery`/`SearchResult`).
///
/// Remplace l'ancien `websurfx` (Docker meta-search) supprimé en 2026-05.
/// Cf. CLAUDE.md section "Refactor planifié — ScrapePipeline unifié".
pub mod web_search;

/// Module de protection contre les pannes (circuit breaker)
///
/// Implémente le pattern circuit breaker pour protéger contre
/// les défaillances des services externes.
pub mod circuit_breaker;

/// Module de nettoyage et conversion HTML vers Markdown
///
/// Fournit un nettoyeur de contenu HTML intelligent qui convertit
/// HTML vers Markdown tout en supprimant le bruit pour optimisation LLM.
pub mod content_cleaner;

/// Extracteur de données de leads (email/téléphone/SIRET/SIREN/adresse/social/tech).
///
/// Utilisé par `neuro-worker` (jobs.rs) et par le handler HTTP `/v1/leads/extract`
/// (crates/neuro-api/src/handlers/leads.rs) — pipeline sync sans round-trip Redis.
pub mod lead_extractor;

/// Vérification de contactabilité des emails (V2 premium).
///
/// Pipeline syntaxe → rôle → jetable → MX → sonde SMTP RCPT TO → catch-all,
/// derrière un trait `SmtpProbe` mockable. Appelé par `neuro-api`.
pub mod email_verify;

/// Tarifs facturés (source de vérité unique partagée API + worker).
///
/// Garantit que neuro-worker facture EXACTEMENT le même prix que les handlers
/// HTTP — pas de hardcode séparé qui dériverait.
pub mod pricing;

/// Deduplication cross-org des domaines scrapés (cache `leads_global`).
///
/// Partagé entre `neuro-api` (sync `/v1/leads/extract`) et `neuro-worker`
/// (async `process_search_job`). Le `check_or_insert()` évite de re-scraper
/// un domaine déjà vu par n'importe quelle org dans la fenêtre `max_age_secs`.
pub mod dedup;

/// Webhook RA → Allax CRM (NestJS) — push automatique des leads extraits
/// vers la table `Lead` Prisma du CRM (upsert via workspaceId + allaxDomain).
/// Partagé entre `neuro-api` (sync `/v*/leads/extract`) et `neuro-worker`
/// (async lead par lead à la sortie de chaque scrape réussi).
pub mod crm_webhook;

/// Tier 3 du pipeline de scraping : Chromium full browser (real headless).
/// Singleton `ChromiumPilot::shared()` partagé entre `neuro-api` (handlers
/// `fetch_strategy` + `workspaces` pour PDF rendering) et `neuro-worker`
/// (cascade `pilot_scraper.rs` tier 3). Nécessite un binaire Chrome
/// installé (`CHROME_PATH` env ou auto-detect dans /usr/bin).
pub mod chromium_pilot;

/// `ScrapePipeline` — cascade fetch unifiée tier 1 webclaw → tier 2 V8 (via
/// trait `V8Fetcher` injectable) → tier 3 Chromium. Single source of truth
/// du scrape côté Rust. Cf. CLAUDE.md "Refactor planifié — ScrapePipeline".
pub mod scrape_pipeline;

/// Solar Intelligence — moteur PVGIS + simulation économique FR (PUR).
/// Cœur de calcul extrait de `neuro-api` pour être partagé avec `neuro-worker`
/// (batch). Expose `analyze_inner`/`resolve_input`/`estimate` + DTOs `ToSchema`.
pub mod solar;

/// Erreurs communes de la bibliothèque
#[derive(Debug, thiserror::Error)]
pub enum LibError {
    /// Erreur HTTP lors des requêtes
    #[error("Erreur HTTP: {0}")]
    Http(#[from] reqwest::Error),
    /// Erreur scraping
    #[error("Erreur scraping: {0}")]
    Scraping(String),

    /// Erreur parsing
    #[error("Erreur parsing: {0}")]
    Parse(String),

    /// Erreur I/O
    #[error("Erreur I/O: {0}")]
    Io(#[from] std::io::Error),

    /// Erreur JSON
    #[error("Erreur JSON: {0}")]
    Json(#[from] serde_json::Error),

    /// Erreur de rate limit
    #[error("Rate limit atteint: {0}")]
    RateLimit(String),

    /// Erreur regex
    #[error("Erreur regex: {0}")]
    Regex(#[from] regex::Error),
}

/// Type de résultat commun pour toutes les opérations
pub type LibResult<T> = Result<T, LibError>;
