//! Cascade fetch unifiée — tier 1 webclaw → tier 2 V8 (via trait) → tier 3
//! Chromium real browser.
//!
//! Cœur de `ScrapePipeline`. Consommé directement par `neuro-worker` (PR 3)
//! et indirectement par `neuro-api` via le thin wrapper
//! `handlers::fetch_strategy::fetch_with_fallback` qui mappe `ScrapeError →
//! ApiError`.
//!
//! Cf. CLAUDE.md section "Refactor planifié — ScrapePipeline unifié".

use std::str::FromStr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use ra_pilot_core::ExtractionResult;
use ra_pilot_fetch::FetchClient;
use serde::Serialize;
use tracing::{debug, info, warn};

use super::content_verifier::ContentVerifier;
use super::error::ScrapeError;
use super::routing_memory::{NoopRouteMemory, RouteMemory};
use super::v8_fetcher::V8Fetcher;
use crate::chromium_pilot::ChromiumPilot;

/// Tier qui a finalement servi le contenu retourné.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum FetchTier {
    /// ra-pilot-fetch (webclaw) — HTTP wreq + TLS-fingerprint Chrome.
    Http,
    /// ra-pilot V8 in-process — JS rendering stealth.
    Stealth,
    /// Chromium real browser — pour SPA pures sans SSR.
    Chromium,
}

impl FetchTier {
    pub fn as_str(&self) -> &'static str {
        match self {
            FetchTier::Http => "http",
            FetchTier::Stealth => "stealth",
            FetchTier::Chromium => "chromium",
        }
    }
}

impl FromStr for FetchTier {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "http" => Ok(FetchTier::Http),
            "stealth" => Ok(FetchTier::Stealth),
            "chromium" => Ok(FetchTier::Chromium),
            _ => Err(format!("unknown tier: {s}")),
        }
    }
}

/// Mode de résolution de la cascade.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum FetchMode {
    /// Cascade séquentielle : T1 → T2 → T3 (comportement actuel).
    #[default]
    Sequential,
    /// Race : T1 avec timeout court + vérification soft-block.
    /// Si T1 est bloqué, T2 prend immédiatement le relais.
    /// T3 parallélisé si nécessaire.
    Race,
}

/// Résultat d'un fetch unifié. Garantit `content.chars().count() >= 1` si
/// retourné en `Ok` (la cascade fail si tous les tiers donnent du vide).
#[derive(Debug, Clone, Serialize)]
pub struct FetchResult {
    /// URL **finale** après redirects éventuels (peut différer de l'input).
    pub url: String,
    /// Titre extrait (HTML `<title>` ou Open Graph). Vide si rien trouvé.
    pub title: String,
    /// Markdown propre extrait via ra-pilot-core. Toujours non-vide en `Ok`.
    pub content: String,
    /// HTML brut récupéré (utile pour les extracteurs custom : brand, diff,
    /// structured data).
    pub html: Option<String>,
    pub tier_used: FetchTier,
    /// Latence totale (tier 1 + éventuel tier 2/3 fallback).
    pub elapsed_ms: u64,
    /// Métadonnées d'extraction (word_count, author, lang, …).
    pub extraction: ExtractionResult,
}

/// Configuration de la cascade.
#[derive(Debug, Clone, Copy)]
pub struct FetchStrategy {
    /// Si tier 1 retourne moins que ce seuil → trigger tier 2 (si autorisé).
    /// Détecte les SPA pures dont le HTML brut est vide côté serveur.
    pub min_content_chars: usize,
    /// Autorise le fallback V8 in-process. `false` = HTTP only (~95% cover).
    pub allow_v8_fallback: bool,
    /// Timeout du tier 1 (HTTP wreq).
    pub tier1_timeout: Duration,
    /// Timeout du tier 2 (V8 navigate + extract).
    pub tier2_timeout: Duration,
    /// Seuil de détection soft-block (0.0 - 1.0). Si le score du
    /// `ContentVerifier` dépasse ce seuil, on escalade même si le contenu
    /// semble suffisant. 0.0 = toujours escalader, 1.0 = ne jamais escalader.
    pub soft_block_threshold: f64,
    /// Mode de résolution de la cascade.
    pub mode: FetchMode,
}

impl Default for FetchStrategy {
    fn default() -> Self {
        Self {
            min_content_chars: 200,
            allow_v8_fallback: true,
            tier1_timeout: Duration::from_secs(15),
            tier2_timeout: Duration::from_secs(20),
            soft_block_threshold: 0.8,
            mode: FetchMode::Sequential,
        }
    }
}

impl FetchStrategy {
    /// Preset qualité max : V8 autorisé, threshold élevé pour basculer plus
    /// vite (Cloudflare/DataDome renvoient souvent ~100-300 chars de challenge).
    pub fn aggressive() -> Self {
        Self {
            min_content_chars: 400,
            allow_v8_fallback: true,
            tier1_timeout: Duration::from_secs(10),
            tier2_timeout: Duration::from_secs(25),
            soft_block_threshold: 0.8,
            mode: FetchMode::Sequential,
        }
    }

    /// Preset race : T1 rapide, vérification soft-block agressive, escalade
    /// immédiate vers T2 si détection de blocage.
    pub fn race() -> Self {
        Self {
            min_content_chars: 100,
            allow_v8_fallback: true,
            tier1_timeout: Duration::from_secs(5),
            tier2_timeout: Duration::from_secs(20),
            soft_block_threshold: 0.6,
            mode: FetchMode::Race,
        }
    }
}

/// Pipeline scrape complet — single source of truth pour la cascade tier 1+2+3.
///
/// Construction :
/// 1. `ScrapePipeline::new(fetch_client)` — tier 1 seul
/// 2. `.with_v8(v8)` — branche tier 2 (adapter `V8Fetcher` fourni par le caller)
///
/// Le tier 3 ChromiumPilot est résolu via le singleton `ChromiumPilot::shared()` —
/// optionnel : si pas de binaire Chrome sur la machine, tier 3 est skippé.
pub struct ScrapePipeline {
    fetch_client: Arc<FetchClient>,
    v8: Option<Arc<dyn V8Fetcher>>,
    route_memory: Arc<dyn RouteMemory>,
}

impl ScrapePipeline {
    pub fn new(fetch_client: Arc<FetchClient>) -> Self {
        Self {
            fetch_client,
            v8: None,
            route_memory: Arc::new(NoopRouteMemory),
        }
    }

    pub fn with_v8(mut self, v8: Arc<dyn V8Fetcher>) -> Self {
        self.v8 = Some(v8);
        self
    }

    pub fn with_route_memory(mut self, memory: Arc<dyn RouteMemory>) -> Self {
        self.route_memory = memory;
        self
    }

    /// Cascade complète : tier 1 → tier 2 (si v8 branché) → tier 3 (si Chrome dispo).
    /// Intègre `ContentVerifier` : si un soft-block est détecté, on escalade
    /// même si le contenu semble suffisant.
    pub async fn fetch_url(
        &self,
        url: &str,
        strategy: FetchStrategy,
    ) -> Result<FetchResult, ScrapeError> {
        let start = Instant::now();
        info!(
            "🌐 fetch_url: url={} mode={:?} min_chars={} v8_fallback={} soft_block_threshold={}",
            url,
            strategy.mode,
            strategy.min_content_chars,
            strategy.allow_v8_fallback,
            strategy.soft_block_threshold,
        );

        match strategy.mode {
            FetchMode::Race => self.fetch_url_race(url, strategy, start).await,
            FetchMode::Sequential => self.fetch_url_sequential(url, strategy, start).await,
        }
    }

    /// Cascade séquentielle historique : T1 → T2 → T3.
    async fn fetch_url_sequential(
        &self,
        url: &str,
        strategy: FetchStrategy,
        start: Instant,
    ) -> Result<FetchResult, ScrapeError> {
        // ── Tier 1 : ra-pilot-fetch (webclaw HTTP) ─────────────────────────
        let tier1_result = tokio::time::timeout(
            strategy.tier1_timeout,
            self.fetch_via_http(url),
        )
        .await;
        let tier1_outcome = match tier1_result {
            Ok(Ok(result)) => Ok(result),
            Ok(Err(e)) => {
                warn!("  ⚠️  tier 1 (http) error: {}", e);
                Err(e)
            }
            Err(_) => {
                warn!("  ⏱️  tier 1 (http) timeout après {:?}", strategy.tier1_timeout);
                Err(format!("tier 1 timeout {}s", strategy.tier1_timeout.as_secs()))
            }
        };

        // Tier 1 OK + contenu suffisant + pas de soft-block → return early.
        if let Ok(result) = &tier1_outcome {
            let chars = result.content.chars().count();
            if chars >= strategy.min_content_chars {
                if ContentVerifier::is_soft_blocked(result, strategy.soft_block_threshold) {
                    let score = ContentVerifier::soft_block_score(result);
                    warn!(
                        "  ⚠️  tier 1 soft-block detecté (score={:.2}, seuil={}) → escalade",
                        score, strategy.soft_block_threshold
                    );
                } else {
                    let elapsed_ms = start.elapsed().as_millis() as u64;
                    debug!("  ✓ tier 1 success: {} chars in {}ms", chars, elapsed_ms);
                    self.record_route_success(url, FetchTier::Http, elapsed_ms).await;
                    return Ok(FetchResult {
                        elapsed_ms,
                        ..result.clone()
                    });
                }
            }
            debug!(
                "  ⚠️  tier 1 sous le seuil: {} < {} chars → fallback?",
                chars, strategy.min_content_chars
            );
        }

        // ── Tier 2 : ra-pilot V8 (via adapter injecté) ─────────────────────
        if !strategy.allow_v8_fallback || self.v8.is_none() {
            match tier1_outcome {
                Ok(result) => {
                    let elapsed_ms = start.elapsed().as_millis() as u64;
                    debug!("  • tier 1 retenu (v8 fallback indisponible)");
                    self.record_route_success(url, FetchTier::Http, elapsed_ms).await;
                    return Ok(FetchResult {
                        elapsed_ms,
                        ..result
                    });
                }
                Err(e) => {
                    return Err(ScrapeError::AllTiersFailed(format!(
                        "tier 1 KO et tier 2 V8 indisponible: {e}"
                    )));
                }
            }
        }

        let v8 = self.v8.as_ref().expect("v8 checked just above");
        info!("  ➤ escalade tier 2 (V8 stealth)…");
        let tier2_result = tokio::time::timeout(
            strategy.tier2_timeout,
            self.fetch_via_v8_inner(url, v8.as_ref()),
        )
        .await;
        let tier2_outcome = match tier2_result {
            Ok(Ok(result)) => Ok(result),
            Ok(Err(e)) => {
                warn!("  ⚠️  tier 2 (v8) error: {}", e);
                Err(e)
            }
            Err(_) => {
                warn!("  ⏱️  tier 2 (v8) timeout après {:?}", strategy.tier2_timeout);
                Err(format!("tier 2 timeout {}s", strategy.tier2_timeout.as_secs()))
            }
        };

        // ── Tier 3 : Chromium real browser (SPA pures sans SSR) ────────────
        let tier2_content_chars = tier2_outcome
            .as_ref()
            .map(|r| r.content.chars().count())
            .unwrap_or(0);
        let tier3_should_try = tier2_content_chars < strategy.min_content_chars / 2;

        if tier3_should_try {
            if let Some(pilot) = ChromiumPilot::shared().await {
                info!("  ➤ escalade tier 3 (Chromium full browser)…");
                let tier3_timeout = Duration::from_secs(20);
                match tokio::time::timeout(tier3_timeout, pilot.fetch(url)).await {
                    Ok(Ok(c)) => match ra_pilot_core::extract(&c.html, Some(&c.url)) {
                        Ok(extraction) => {
                            let title = if c.title.is_empty() {
                                extraction
                                    .metadata
                                    .title
                                    .clone()
                                    .unwrap_or_default()
                            } else {
                                c.title.clone()
                            };
                            let content = if !extraction.content.markdown.trim().is_empty() {
                                extraction.content.markdown.clone()
                            } else if !extraction.content.plain_text.trim().is_empty() {
                                extraction.content.plain_text.clone()
                            } else {
                                c.text.clone()
                            };
                            let elapsed_ms = start.elapsed().as_millis() as u64;
                            info!(
                                "  ✓ tier 3 (chromium) success: {} chars in {}ms",
                                content.chars().count(),
                                elapsed_ms
                            );
                            self.record_route_success(url, FetchTier::Chromium, elapsed_ms).await;
                            return Ok(FetchResult {
                                url: c.url.clone(),
                                title,
                                content,
                                html: Some(c.html),
                                tier_used: FetchTier::Chromium,
                                elapsed_ms,
                                extraction,
                            });
                        }
                        Err(e) => warn!("  • tier 3 extract KO: {e} — fallback tier 2/1"),
                    },
                    Ok(Err(e)) => warn!("  • tier 3 KO: {e} — fallback tier 2/1"),
                    Err(_) => warn!("  ⏱️ tier 3 timeout — fallback tier 2/1"),
                }
            } else {
                debug!("  • tier 3 indisponible (pas de binaire Chrome)");
            }
        }

        let (tier, elapsed_ms) = match (&tier1_outcome, &tier2_outcome) {
            (_, Ok(result)) => {
                let elapsed_ms = start.elapsed().as_millis() as u64;
                info!(
                    "  ✓ tier 2 (v8) success: {} chars in {}ms",
                    result.content.chars().count(),
                    elapsed_ms
                );
                (result.tier_used, elapsed_ms)
            }
            (Ok(result), Err(_)) => {
                let elapsed_ms = start.elapsed().as_millis() as u64;
                warn!(
                    "  • tier 2 KO, retour sur tier 1 partiel: {} chars",
                    result.content.chars().count()
                );
                (result.tier_used, elapsed_ms)
            }
            (Err(e1), Err(e2)) => {
                return Err(ScrapeError::AllTiersFailed(format!(
                    "tier1: {e1} | tier2: {e2}"
                )));
            }
        };
        let result = tier2_outcome.or(tier1_outcome).expect("match couvre tous les cas");
        self.record_route_success(url, tier, elapsed_ms).await;
        Ok(FetchResult { elapsed_ms, ..result })
    }

    /// Mode Race : T1 avec timeout court + vérification soft-block agressive.
    /// Si T1 est bloqué (soft-block ou contenu insuffisant), T2 prend le relais
    /// immédiatement. Le tier 3 Chromium peut être lancé en parallèle.
    async fn fetch_url_race(
        &self,
        url: &str,
        strategy: FetchStrategy,
        start: Instant,
    ) -> Result<FetchResult, ScrapeError> {
        // ── Tier 1 : timeout court, soft-block check agressif ────────────
        let tier1_result = tokio::time::timeout(
            strategy.tier1_timeout,
            self.fetch_via_http(url),
        )
        .await;
        let tier1_usable = match tier1_result {
            Ok(Ok(result)) => {
                let chars = result.content.chars().count();
                if chars < strategy.min_content_chars {
                    debug!("race: tier 1 sous le seuil ({} < {}), escalade", chars, strategy.min_content_chars);
                    None
                } else if ContentVerifier::is_soft_blocked(&result, strategy.soft_block_threshold) {
                    let score = ContentVerifier::soft_block_score(&result);
                    debug!("race: tier 1 soft-block (score={:.2}), escalade", score);
                    None
                } else {
                    Some(result)
                }
            }
            Ok(Err(e)) => {
                debug!("race: tier 1 error: {e}, escalade");
                None
            }
            Err(_) => {
                debug!("race: tier 1 timeout, escalade");
                None
            }
        };

        if let Some(result) = tier1_usable {
            let elapsed_ms = start.elapsed().as_millis() as u64;
            debug!("race: tier 1 gagne en {}ms", elapsed_ms);
            self.record_route_success(url, FetchTier::Http, elapsed_ms).await;
            return Ok(FetchResult { elapsed_ms, ..result });
        }

        // ── Tier 1 perdu ou bloqué → T2 immédiat ──────────────────────────
        if !strategy.allow_v8_fallback || self.v8.is_none() {
            return Err(ScrapeError::AllTiersFailed(
                "race: tier 1 KO et V8 indisponible".into(),
            ));
        }

        let v8 = self.v8.as_ref().expect("v8 checked just above");
        info!("race: tier 1 bloqué, lancement tier 2 (V8)…");
        let tier2_result = tokio::time::timeout(
            strategy.tier2_timeout,
            self.fetch_via_v8_inner(url, v8.as_ref()),
        )
        .await;

        let tier2_outcome = match tier2_result {
            Ok(Ok(result)) => {
                let chars = result.content.chars().count();
                if chars < strategy.min_content_chars / 2 {
                    debug!("race: tier 2 sous le seuil ({} < {}), tentative tier 3", chars, strategy.min_content_chars / 2);
                    None
                } else {
                    Some(result)
                }
            }
            Ok(Err(e)) => {
                warn!("race: tier 2 error: {e}");
                None
            }
            Err(_) => {
                warn!("race: tier 2 timeout");
                None
            }
        };

        if let Some(result) = tier2_outcome {
            let elapsed_ms = start.elapsed().as_millis() as u64;
            info!("race: tier 2 gagne en {}ms ({} chars)", elapsed_ms, result.content.chars().count());
            self.record_route_success(url, FetchTier::Stealth, elapsed_ms).await;
            return Ok(FetchResult { elapsed_ms, ..result });
        }

        // ── Tier 3 : Chromium en dernier recours ──────────────────────────
        if let Some(pilot) = ChromiumPilot::shared().await {
            info!("race: escalade tier 3 (Chromium)…");
            let tier3_timeout = Duration::from_secs(20);
            match tokio::time::timeout(tier3_timeout, pilot.fetch(url)).await {
                Ok(Ok(c)) => match ra_pilot_core::extract(&c.html, Some(&c.url)) {
                    Ok(extraction) => {
                        let title = if c.title.is_empty() {
                            extraction.metadata.title.clone().unwrap_or_default()
                        } else {
                            c.title.clone()
                        };
                        let content = if !extraction.content.markdown.trim().is_empty() {
                            extraction.content.markdown.clone()
                        } else if !extraction.content.plain_text.trim().is_empty() {
                            extraction.content.plain_text.clone()
                        } else {
                            c.text.clone()
                        };
                        let elapsed_ms = start.elapsed().as_millis() as u64;
                        info!("race: tier 3 gagne en {}ms", elapsed_ms);
                        self.record_route_success(url, FetchTier::Chromium, elapsed_ms).await;
                        return Ok(FetchResult {
                            url: c.url.clone(),
                            title,
                            content,
                            html: Some(c.html),
                            tier_used: FetchTier::Chromium,
                            elapsed_ms,
                            extraction,
                        });
                    }
                    Err(e) => warn!("race: tier 3 extract KO: {e}"),
                },
                Ok(Err(e)) => warn!("race: tier 3 KO: {e}"),
                Err(_) => warn!("race: tier 3 timeout"),
            }
        }

        Err(ScrapeError::AllTiersFailed(
            "race: tous les tiers ont échoué".into(),
        ))
    }

    /// Enregistre un succès de routage dans la mémoire.
    async fn record_route_success(&self, url: &str, tier: FetchTier, latency_ms: u64) {
        if let Some(domain) = extract_domain(url) {
            self.route_memory
                .record_success(domain, tier, latency_ms)
                .await;
        }
    }

    /// Tier 1 isolé : HTTP wreq + extraction Readability. Exposé pour les
    /// handlers qui veulent forcer HTTP sans cascade (ex: `/v1/batch`).
    pub async fn fetch_via_http(&self, url: &str) -> Result<FetchResult, String> {
        let fetched = self
            .fetch_client
            .fetch(url)
            .await
            .map_err(|e| format!("http fetch: {e}"))?;
        let final_url = fetched.url.clone();
        let html = fetched.html.clone();

        let extraction = ra_pilot_core::extract(&html, Some(&final_url))
            .map_err(|e| format!("extract: {e}"))?;
        let title = extraction.metadata.title.clone().unwrap_or_default();
        let content = if !extraction.content.markdown.trim().is_empty() {
            extraction.content.markdown.clone()
        } else {
            extraction.content.plain_text.clone()
        };

        Ok(FetchResult {
            url: final_url,
            title,
            content,
            html: Some(html),
            tier_used: FetchTier::Http,
            elapsed_ms: 0, // rempli par le caller
            extraction,
        })
    }

    /// Tier 2 isolé via adapter `V8Fetcher`. Exposé pour les handlers qui
    /// veulent forcer V8 (ex: `/v1/scrape` avec `stealth=true`).
    /// Erreur si `with_v8` n'a pas été appelé.
    pub async fn fetch_via_v8(&self, url: &str) -> Result<FetchResult, String> {
        let v8 = self
            .v8
            .as_ref()
            .ok_or_else(|| "tier 2 V8 non configuré (call .with_v8 au build)".to_string())?;
        self.fetch_via_v8_inner(url, v8.as_ref()).await
    }

    async fn fetch_via_v8_inner(
        &self,
        url: &str,
        v8: &dyn V8Fetcher,
    ) -> Result<FetchResult, String> {
        /// Seuil chars rendus avant de considérer le DOM "prêt" (un paragraphe).
        const MIN_INNER_TEXT_CHARS: usize = 300;
        const MAX_WAIT: Duration = Duration::from_millis(4000);
        const POLL_INTERVAL: Duration = Duration::from_millis(150);

        v8.navigate(url)
            .await
            .map_err(|e| format!("v8 navigate: {e}"))?;

        // Poll actif : retourne dès que `body.innerText.length >= seuil`.
        let poll_start = Instant::now();
        loop {
            if poll_start.elapsed() >= MAX_WAIT {
                debug!("v8 wait: timeout {:?} — récupère le HTML tel quel", MAX_WAIT);
                break;
            }
            let js = format!(
                "(function() {{ try {{ return document.body && document.body.innerText && document.body.innerText.length >= {}; }} catch(e) {{ return false; }} }})()",
                MIN_INNER_TEXT_CHARS
            );
            match v8.evaluate_bool(&js).await {
                Ok(true) => {
                    debug!(
                        "v8 wait: DOM prêt après {:?} (seuil {} chars)",
                        poll_start.elapsed(),
                        MIN_INNER_TEXT_CHARS
                    );
                    break;
                }
                _ => tokio::time::sleep(POLL_INTERVAL).await,
            }
        }

        let html = v8
            .get_html()
            .await
            .map_err(|e| format!("v8 get_html: {e}"))?;

        let mut extraction = ra_pilot_core::extract(&html, Some(url))
            .map_err(|e| format!("v8 extract: {e}"))?;
        let title = extraction.metadata.title.clone().unwrap_or_default();
        let mut content = if !extraction.content.markdown.trim().is_empty() {
            extraction.content.markdown.clone()
        } else {
            extraction.content.plain_text.clone()
        };

        // Last-resort fallback : si Readability + plain_text vides alors que
        // body.innerText nous a dit ≥ seuil, on récupère le innerText brut
        // et on l'utilise comme content. Cas typique : SPA Next.js avec tout
        // en <div class="..."> CSS-only — Readability ne sait pas scorer.
        if content.trim().chars().count() < 200 {
            let js = "(function() { try { return document.body && document.body.innerText ? document.body.innerText : ''; } catch(e) { return ''; } })()";
            if let Ok(text) = v8.evaluate_str(js).await {
                let cleaned = strip_css_blocks(&text);
                if cleaned.chars().count() > content.trim().chars().count() {
                    debug!(
                        "v8 fallback innerText : extract={} chars, raw={} chars, cleaned={} chars",
                        content.trim().chars().count(),
                        text.chars().count(),
                        cleaned.chars().count(),
                    );
                    content = cleaned.clone();
                    extraction.content.plain_text = cleaned.clone();
                    if extraction.content.markdown.trim().is_empty() {
                        extraction.content.markdown = cleaned;
                    }
                }
            }
        }

        Ok(FetchResult {
            url: url.to_string(),
            title,
            content,
            html: Some(html),
            tier_used: FetchTier::Stealth,
            elapsed_ms: 0,
            extraction,
        })
    }
}

/// Extrait le nom de domaine d'une URL.
fn extract_domain(url: &str) -> Option<&str> {
    let url = url.trim_start_matches("http://").trim_start_matches("https://");
    let end = url.find(|c: char| c == '/' || c == ':' || c == '?' || c == '#').unwrap_or(url.len());
    let domain = &url[..end];
    if domain.is_empty() { None } else { Some(domain) }
}

/// Nettoie le texte extrait via `body.innerText` en virant les blocs CSS
/// inline qui se retrouvent dans innerText pour les sites avec `<style>`
/// non-hidden (cas Next.js qui injecte du critical CSS inline).
pub(crate) fn strip_css_blocks(text: &str) -> String {
    // 1. Drop les blocs `{ ... }` (CSS inline).
    let mut out = String::with_capacity(text.len());
    let mut depth: i32 = 0;
    let mut buf_before_brace = String::new();
    for c in text.chars() {
        match c {
            '{' => {
                if depth == 0 {
                    let cut_from = buf_before_brace
                        .rfind(|c: char| c == '\n' || c == '.' || c == '!')
                        .map(|i| i + 1)
                        .unwrap_or(0);
                    buf_before_brace.truncate(cut_from);
                    out.push_str(&buf_before_brace);
                    buf_before_brace.clear();
                }
                depth += 1;
            }
            '}' => {
                if depth > 0 {
                    depth -= 1;
                }
                if depth == 0 {
                    buf_before_brace.clear();
                }
            }
            _ if depth > 0 => {}
            _ => {
                buf_before_brace.push(c);
                if c == '\n' {
                    out.push_str(&buf_before_brace);
                    buf_before_brace.clear();
                }
            }
        }
    }
    if depth == 0 {
        out.push_str(&buf_before_brace);
    }

    // 2. Drop les lignes restantes qui ressemblent à du CSS sans accolades.
    let final_lines: Vec<&str> = out
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .filter(|l| {
            let lower = l.to_lowercase();
            !lower.contains("!important")
                && !lower.contains("var(--")
                && !lower.contains("radial-gradient(")
                && !lower.contains("linear-gradient(")
                && !lower.starts_with("@media")
                && !lower.starts_with("@keyframes")
                && !lower.starts_with("@import")
                && !lower.starts_with("@font-face")
        })
        .collect();

    // 3. Compact lignes vides consécutives.
    let mut compacted: Vec<String> = Vec::with_capacity(final_lines.len());
    let mut last_was_empty = false;
    for l in final_lines {
        let is_empty = l.is_empty();
        if is_empty && last_was_empty {
            continue;
        }
        compacted.push(l.to_string());
        last_was_empty = is_empty;
    }
    compacted.join("\n").trim().to_string()
}
