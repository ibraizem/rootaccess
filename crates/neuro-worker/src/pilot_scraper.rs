//! Scraping multi-URLs côté worker bulk — cascade tier 1 → tier 2 V8.
//!
//! # Cascade cible
//!
//! ```text
//! tier 1 — ra-pilot-fetch (webclaw)         ✅ IMPLÉMENTÉ
//!     └─ HTTP wreq + TLS-fingerprint Chrome (~200-500ms, parallèle natif)
//!     └─ couverture ~95% des sites (HTML statique, SSR)
//!
//! tier 2 — ra-pilot-browser (V8 stealth)    ✅ IMPLÉMENTÉ (cf. neuro_lib::scrape_pipeline::V8Manager)
//!     └─ navigate avec JS rendering in-process (~1-3s, séquentiel V8 !Send)
//!     └─ couverture ~+4% (SPA légères : Vue/Svelte avec SSR partiel)
//!     └─ déclenché si tier 1 < `MIN_TIER1_CHARS` caractères de HTML utile
//!     └─ V8 actor partagé avec neuro-api depuis PR 3 du refactor ScrapePipeline
//!
//! tier 3 — spider chrome_stealth            ✅ IMPLÉMENTÉ (cf. neuro_lib::chromium_pilot)
//!     └─ real Chromium headless avec stealth plugins
//!     └─ couverture ~+1% (SPA pures sans SSR, Cloudflare hard, DataDome agressif)
//!     └─ déclenché si tier 2 V8 < `MIN_TIER2_CHARS` chars
//!     └─ no-op silencieux si pas de binaire Chrome sur la machine
//! ```
//!
//! # Comportement
//!
//! Pour chaque URL :
//! 1. Tier 1 lancé en parallèle (N URLs simultanées via wreq HTTP/2)
//! 2. Si HTML >= `MIN_TIER1_CHARS` chars → keep tier 1 result
//! 3. Sinon → escalade tier 2 V8 (sérialisé sur thread `v8-worker`)
//! 4. Si tier 2 HTML >= `MIN_TIER2_CHARS` chars → keep tier 2 result
//! 5. Sinon → escalade tier 3 Chromium (real browser, binaire externe)
//! 6. Si tier 3 KO ou Chrome indispo → drop l'URL (acceptable car ~1% des URLs)

use ra_pilot_fetch::{BrowserProfile, FetchClient, FetchConfig};
use std::sync::Arc;
use std::sync::OnceLock;
use std::time::Duration;
use tracing::{info, warn};

use neuro_lib::scrape_pipeline::V8Manager;

/// Seuil sous lequel on considère le HTML tier 1 trop maigre pour être
/// utilisable (stub anti-bot, SPA pure sans SSR, page d'erreur) → escalade
/// V8. 400 chars ≈ 1 paragraphe de contenu réel — en-dessous on n'extrait
/// rien d'utile.
const MIN_TIER1_CHARS: usize = 400;

/// Seuil sous lequel on considère le tier 2 V8 a échoué à hydrater la page
/// (SPA pure sans bundles fetchable par deno_core, ou anti-bot qui détecte
/// stealth V8). On tente le tier 3 Chromium réel — plus lent mais Chrome
/// charge les bundles externes nativement.
const MIN_TIER2_CHARS: usize = 200;

/// Page scrapée — strict minimum pour le pipeline d'extraction (jobs.rs).
/// Pas de field stocké inutilement (cf. règle projet : zéro dead code).
pub struct PilotScrapedPage {
    /// URL canonique (peut différer de l'input après redirects).
    pub url: String,
    /// HTML brut récupéré.
    pub html: String,
    /// Texte plain extrait du HTML (utilisé par `LeadExtractor::extract`).
    pub text: String,
}

/// Singleton FetchClient. wreq lazy-init la pool TLS qui est lourd
/// (1× par profil browser) — on évite de la recréer par batch d'URLs.
fn shared_fetch_client() -> &'static Arc<FetchClient> {
    static CLIENT: OnceLock<Arc<FetchClient>> = OnceLock::new();
    CLIENT.get_or_init(|| {
        let profile = std::env::var("OBSCURA_BROWSER_PROFILE")
            .ok()
            .and_then(|s| match s.to_ascii_lowercase().as_str() {
                "chrome" => Some(BrowserProfile::Chrome),
                "firefox" => Some(BrowserProfile::Firefox),
                "safari" | "safari-ios" => Some(BrowserProfile::SafariIos),
                _ => None,
            })
            .unwrap_or(BrowserProfile::Chrome);
        let proxy_pool = std::env::var("OBSCURA_PROXY_POOL")
            .ok()
            .map(|s| {
                s.split(',')
                    .map(|x| x.trim().to_string())
                    .filter(|x| !x.is_empty())
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        let config = FetchConfig {
            browser: profile,
            proxy: std::env::var("OBSCURA_PROXY").ok().filter(|s| !s.is_empty()),
            proxy_pool,
            timeout: Duration::from_secs(30),
            follow_redirects: true,
            ..Default::default()
        };
        Arc::new(FetchClient::new(config).expect("FetchClient init failed"))
    })
}

/// Convertit un HTML brut en texte plain en stripant les balises bruyantes
/// (script/style/noscript/iframe/svg/template/link/meta + commentaires)
/// puis en aplatissant les nodes texte. Suffisant pour le pipeline
/// `LeadExtractor` qui cherche emails / téléphones / siret par regex.
fn html_to_plain_text(html: &str) -> String {
    let stripped = strip_html_noise(html);
    // Décode les entités HTML + retire les tags restants.
    let no_tags = regex::Regex::new(r"<[^>]+>")
        .map(|re| re.replace_all(&stripped, " ").into_owned())
        .unwrap_or(stripped);
    // Compacte les whitespaces.
    let normalized = regex::Regex::new(r"\s+")
        .map(|re| re.replace_all(&no_tags, " ").into_owned())
        .unwrap_or(no_tags);
    normalized.trim().to_string()
}

fn strip_html_noise(html: &str) -> String {
    static PATTERNS: OnceLock<Vec<regex::Regex>> = OnceLock::new();
    let patterns = PATTERNS.get_or_init(|| {
        [
            r"(?si)<script\b[^>]*>.*?</script\s*>",
            r"(?si)<style\b[^>]*>.*?</style\s*>",
            r"(?si)<noscript\b[^>]*>.*?</noscript\s*>",
            r"(?si)<iframe\b[^>]*>.*?</iframe\s*>",
            r"(?si)<svg\b[^>]*>.*?</svg\s*>",
            r"(?si)<template\b[^>]*>.*?</template\s*>",
            r"(?si)<link\b[^>]*/?>",
            r"(?si)<meta\b[^>]*/?>",
            r"(?s)<!--.*?-->",
        ]
        .into_iter()
        .filter_map(|p| regex::Regex::new(p).ok())
        .collect()
    });
    let mut out = html.to_string();
    for re in patterns.iter() {
        out = re.replace_all(&out, "").into_owned();
    }
    out
}

/// Résultat intermédiaire de la phase tier 1 — sert à décider quelles URLs
/// doivent escalader vers le tier 2 V8.
struct Tier1Outcome {
    /// URL d'origine demandée (avant redirects).
    requested_url: String,
    /// `Some` si tier 1 a renvoyé un HTML utile (>= seuil), `None` sinon.
    page: Option<PilotScrapedPage>,
}

/// Scrape N URLs avec cascade tier 1 (parallèle wreq) → tier 2 V8 (séquentiel)
/// pour celles qui retournent du HTML trop maigre.
///
/// Le tier 1 wreq tourne en parallèle (pool HTTP/2). Les URLs sous le seuil
/// `MIN_TIER1_CHARS` sont collectées, puis passent UNE PAR UNE dans le tier 2
/// V8 (contrainte `!Send`). Pas de parallélisme tier 2 — pour ~5% des URLs
/// d'un job bulk c'est acceptable côté throughput.
pub async fn scrape_multiple_with_pilot(urls: Vec<String>) -> Vec<PilotScrapedPage> {
    let client = shared_fetch_client().clone();
    let total = urls.len();
    info!("Worker scrape cascade : {} URLs (tier 1 parallèle)", total);

    // ── Phase tier 1 : N URLs en parallèle via wreq ─────────────────────
    let mut handles = Vec::with_capacity(urls.len());
    for url in urls {
        let client = client.clone();
        handles.push(tokio::spawn(async move {
            match client.fetch(&url).await {
                Ok(result) => {
                    let text = html_to_plain_text(&result.html);
                    if text.chars().count() >= MIN_TIER1_CHARS {
                        Tier1Outcome {
                            requested_url: url,
                            page: Some(PilotScrapedPage {
                                url: result.url,
                                html: result.html,
                                text,
                            }),
                        }
                    } else {
                        warn!(
                            "tier 1 maigre pour {} ({} chars < seuil {}), escalade tier 2",
                            url,
                            text.chars().count(),
                            MIN_TIER1_CHARS
                        );
                        Tier1Outcome { requested_url: url, page: None }
                    }
                }
                Err(e) => {
                    warn!("tier 1 KO pour {}: {} — escalade tier 2", url, e);
                    Tier1Outcome { requested_url: url, page: None }
                }
            }
        }));
    }

    // Collecte des résultats tier 1.
    let mut tier1: Vec<Tier1Outcome> = Vec::with_capacity(total);
    for h in handles {
        if let Ok(outcome) = h.await {
            tier1.push(outcome);
        }
    }

    // ── Phase tier 2 V8 : sérialisée pour les URLs sous le seuil ───────
    let tier2_pending: Vec<String> = tier1
        .iter()
        .filter(|o| o.page.is_none())
        .map(|o| o.requested_url.clone())
        .collect();

    // URLs qui échouent même au tier 2 V8 → on les retient pour le tier 3.
    let mut tier3_pending: Vec<String> = Vec::new();

    let tier2_pages = if tier2_pending.is_empty() {
        Vec::new()
    } else {
        info!("Worker tier-2 V8 : {} URLs à escalader", tier2_pending.len());
        // V8Manager partagé avec neuro-api depuis PR 3 du refactor ScrapePipeline.
        // Helper `fetch_one` = session éphémère navigate + get_html + close.
        let v8 = V8Manager::shared();
        let nav_timeout = Duration::from_secs(20);
        let mut out = Vec::with_capacity(tier2_pending.len());
        for url in &tier2_pending {
            match v8.fetch_one(url, nav_timeout).await {
                Ok(html) => {
                    let text = html_to_plain_text(&html);
                    if text.chars().count() < MIN_TIER2_CHARS {
                        // V8 deno_core n'arrive pas à fetcher les bundles
                        // externes des SPA pures → on tente Chrome réel.
                        warn!(
                            "tier 2 V8 maigre pour {} ({} chars < {}), escalade tier 3",
                            url,
                            text.chars().count(),
                            MIN_TIER2_CHARS
                        );
                        tier3_pending.push(url.clone());
                        continue;
                    }
                    out.push(PilotScrapedPage {
                        url: url.clone(),
                        html,
                        text,
                    });
                }
                Err(e) => {
                    warn!("tier 2 V8 KO pour {}: {} — escalade tier 3", url, e);
                    tier3_pending.push(url.clone());
                }
            }
        }
        out
    };

    // ── Phase tier 3 Chromium : SPA pures + Cloudflare hard ────────────
    // `ChromiumPilot::shared()` retourne None si pas de binaire Chrome dispo
    // sur la machine → on log warn et on drop ces URLs. Pas de panique : le
    // tier 3 est un fallback opportuniste, pas obligatoire.
    let tier3_pages = if tier3_pending.is_empty() {
        Vec::new()
    } else {
        match neuro_lib::chromium_pilot::ChromiumPilot::shared().await {
            None => {
                warn!(
                    "tier 3 Chromium indisponible (pas de binaire Chrome détecté) — \
                     {} URLs droppées. Installer google-chrome-stable ou set CHROME_PATH.",
                    tier3_pending.len()
                );
                Vec::new()
            }
            Some(pilot) => {
                info!("Worker tier-3 Chromium : {} URLs à escalader", tier3_pending.len());
                let mut out = Vec::with_capacity(tier3_pending.len());
                for url in &tier3_pending {
                    match pilot.fetch(url).await {
                        Ok(c) => {
                            // Préfère le texte natif Chrome (innerText avec
                            // layout) au html_to_plain_text de tier 1.
                            let text = if !c.text.trim().is_empty() {
                                c.text.clone()
                            } else {
                                html_to_plain_text(&c.html)
                            };
                            if text.chars().count() < MIN_TIER2_CHARS {
                                warn!(
                                    "tier 3 Chromium toujours vide pour {} ({} chars) — drop",
                                    url,
                                    text.chars().count()
                                );
                                continue;
                            }
                            out.push(PilotScrapedPage {
                                url: c.url,
                                html: c.html,
                                text,
                            });
                        }
                        Err(e) => warn!("tier 3 Chromium KO pour {}: {}", url, e),
                    }
                }
                out
            }
        }
    };

    // ── Merge tier 1 + tier 2 + tier 3 ─────────────────────────────────
    let mut results = Vec::with_capacity(total);
    for outcome in tier1 {
        if let Some(page) = outcome.page {
            results.push(page);
        }
    }
    results.extend(tier2_pages);
    results.extend(tier3_pages);

    info!(
        "Worker cascade : {} / {} pages OK (tier 1 + tier 2 V8 + tier 3 Chromium)",
        results.len(),
        total
    );
    results
}
