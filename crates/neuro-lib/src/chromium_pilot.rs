//! Tier 3 SPA scraping via Chromium (real browser, full layout+JS).
//!
//! Utilise `spider::chromiumoxide` (= `chromey` v2.49, fork spider de
//! chromiumoxide) qui pilote un binaire Chrome système via CDP.
//!
//! # Quand bascule-t-on ici ?
//! Quand tier 2 (ra-pilot V8 deno_core) retourne moins que `MIN_CONTENT_CHARS`
//! sur une SPA pure type Vue/Next.js sans SSR. Cas où le HTML SSR est vide
//! (`<div id="app"></div>`) ET où ra-pilot-js n'arrive pas à hydrater (pas
//! de fetcher de bundles externes).
//!
//! # Prérequis
//! Un binaire Chrome/Chromium accessible :
//!   - `CHROME_PATH` env var → utilisé en priorité
//!   - Sinon `which google-chrome-stable`, `google-chrome`, `chromium`, `chromium-browser`
//!   - Sinon : tier 3 désactivé (log warn au boot, fallback silencieux côté caller)
//!
//! # Lifecycle
//! - Browser singleton process-wide (`OnceCell<Arc<ChromiumPilot>>`)
//! - Lazy : démarré au premier `fetch_via_chromium`
//! - Garde 1 Browser instance + N pages (1 par requête concurrent)
//! - Drop graceful au shutdown (Browser::close())
//!
//! # Coût runtime
//! Chrome subprocess ~200-500 MB RAM lazy-loaded.
//! Navigate + content() = ~2-5s par page (vs ~300ms tier 2 V8).

use std::sync::Arc;
use std::time::Duration;
use tokio::sync::OnceCell;
use tracing::{debug, info, warn};

use spider::chromiumoxide::{Browser, BrowserConfig, Page};
use futures::StreamExt;

static SHARED: OnceCell<Option<Arc<ChromiumPilot>>> = OnceCell::const_new();

/// Résultat d'un fetch Chromium.
///
/// La latence est loggée côté `ChromiumPilot::fetch` (tracing `debug!`) et
/// recalculée par le caller (cascade `fetch_strategy.rs` mesure tier 1+2+3
/// cumulés). Pas de champ `elapsed_ms` dans ce DTO.
#[derive(Debug, Clone)]
pub struct ChromiumFetchResult {
    pub url: String,
    pub title: String,
    pub html: String,
    pub text: String,
}

/// Pilot Chromium partagé. Singleton process-wide via `SHARED`.
pub struct ChromiumPilot {
    browser: Arc<tokio::sync::Mutex<Browser>>,
}

impl ChromiumPilot {
    /// Détecte un binaire Chrome utilisable. Renvoie le path, ou None si rien
    /// trouvé. Ordre : `CHROME_PATH` → `which google-chrome-stable` →
    /// `which google-chrome` → `which chromium` → `which chromium-browser`.
    fn find_chrome_binary() -> Option<String> {
        if let Ok(p) = std::env::var("CHROME_PATH") {
            if !p.trim().is_empty() && std::path::Path::new(&p).exists() {
                return Some(p);
            }
        }
        for candidate in &[
            "/usr/bin/google-chrome-stable",
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/opt/google/chrome/google-chrome",
            "/opt/google/chrome/chrome",
            "/snap/bin/chromium",
        ] {
            if std::path::Path::new(candidate).exists() {
                return Some(candidate.to_string());
            }
        }
        None
    }

    async fn try_new() -> Option<Arc<Self>> {
        let chrome_path = match Self::find_chrome_binary() {
            Some(p) => p,
            None => {
                warn!(
                    "ChromiumPilot: aucun binaire Chrome trouvé (set CHROME_PATH ou installe \
                     google-chrome / chromium). Tier 3 SPA scraping désactivé."
                );
                return None;
            }
        };

        info!("ChromiumPilot: utilise {}", chrome_path);

        // User-data-dir unique par PID — évite le SingletonLock leftover si
        // une instance précédente s'est mal terminée. On vire aussi
        // `/tmp/chromiumoxide-runner` au boot s'il existe (lock orphelin).
        let _ = std::fs::remove_dir_all("/tmp/chromiumoxide-runner");
        let user_data_dir = format!("/tmp/neuro-chrome-{}", std::process::id());
        let _ = std::fs::create_dir_all(&user_data_dir);

        // Config headless + stealth-ish args. `chromiumoxide` (chromey v2.49)
        // gère le launch + lifecycle CDP. On set quelques args pour anti-detect.
        let user_data_arg = format!("--user-data-dir={}", user_data_dir);
        let config_result = BrowserConfig::builder()
            .chrome_executable(&chrome_path)
            .args([
                "--disable-blink-features=AutomationControlled",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-extensions",
                "--disable-gpu",
                "--disable-dev-shm-usage",
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--mute-audio",
                user_data_arg.as_str(),
            ])
            .build();

        let config = match config_result {
            Ok(c) => c,
            Err(e) => {
                warn!("ChromiumPilot: BrowserConfig::build KO: {e}. Tier 3 désactivé.");
                return None;
            }
        };

        let (browser, mut handler) = match Browser::launch(config).await {
            Ok(pair) => pair,
            Err(e) => {
                warn!("ChromiumPilot: Browser::launch KO: {e}. Tier 3 désactivé.");
                return None;
            }
        };

        // Drain handler events en background — sans ça le browser bloque sur
        // les pings CDP. Pattern recommandé chromiumoxide.
        tokio::spawn(async move {
            while let Some(_) = handler.next().await {}
        });

        info!("ChromiumPilot: Browser launched ({})", chrome_path);
        Some(Arc::new(Self {
            browser: Arc::new(tokio::sync::Mutex::new(browser)),
        }))
    }

    /// Retourne le pilot partagé, ou None si Chromium pas dispo sur ce poste.
    /// Lazy init au premier appel.
    pub async fn shared() -> Option<Arc<Self>> {
        SHARED.get_or_init(|| async { Self::try_new().await }).await.clone()
    }

    /// Navigate vers `url`, attend le réseau idle, retourne le HTML rendu + texte.
    pub async fn fetch(&self, url: &str) -> Result<ChromiumFetchResult, String> {
        let start = std::time::Instant::now();

        let page = {
            let browser = self.browser.lock().await;
            browser
                .new_page("about:blank")
                .await
                .map_err(|e| format!("new_page: {e}"))?
        };

        let nav_result = tokio::time::timeout(
            Duration::from_secs(15),
            Self::navigate_and_extract(&page, url),
        )
        .await;

        let (title, html, text) = match nav_result {
            Ok(Ok(triple)) => triple,
            Ok(Err(e)) => {
                let _ = page.close().await;
                return Err(e);
            }
            Err(_) => {
                let _ = page.close().await;
                return Err("chromium navigate timeout 15s".to_string());
            }
        };

        // Close page (libère ressources Chrome). Browser reste actif.
        let _ = page.close().await;

        let elapsed_ms = start.elapsed().as_millis() as u64;
        debug!(
            "chromium fetch: {} → title={:?} html={} chars, text={} chars in {}ms",
            url,
            title,
            html.chars().count(),
            text.chars().count(),
            elapsed_ms,
        );

        Ok(ChromiumFetchResult {
            url: url.to_string(),
            title,
            html,
            text,
        })
    }

    /// Rend un document HTML complet en PDF via Chromium headless.
    ///
    /// Le HTML doit être autonome (DOCTYPE + head/body — typiquement produit
    /// par `allax_research::render::pdf::wrap_print_ready`). Le navigateur :
    /// 1. ouvre une page blanche,
    /// 2. `setContent` du HTML,
    /// 3. attend la navigation (load event),
    /// 4. émet le PDF via CDP `Page.printToPDF` (format A4, marges 20 mm,
    ///    `prefer_css_page_size = true` pour respecter `@page` côté HTML).
    ///
    /// Coût : 1-3 secondes par appel selon la complexité du document.
    /// Caller doit batcher si plusieurs PDFs séquentiels.
    pub async fn html_to_pdf(&self, html: String) -> Result<Vec<u8>, String> {
        let page = {
            let browser = self.browser.lock().await;
            browser
                .new_page("about:blank")
                .await
                .map_err(|e| format!("chromium new_page: {e}"))?
        };

        let result = tokio::time::timeout(
            Duration::from_secs(20),
            Self::render_pdf_inner(&page, html),
        )
        .await;

        let bytes = match result {
            Ok(Ok(b)) => b,
            Ok(Err(e)) => {
                let _ = page.close().await;
                return Err(e);
            }
            Err(_) => {
                let _ = page.close().await;
                return Err("chromium html_to_pdf timeout 20s".to_string());
            }
        };

        let _ = page.close().await;
        Ok(bytes)
    }

    async fn render_pdf_inner(page: &Page, html: String) -> Result<Vec<u8>, String> {
        use spider::chromiumoxide::cdp::browser_protocol::page::PrintToPdfParams;

        page.set_content(&html)
            .await
            .map_err(|e| format!("chromium set_content: {e}"))?;

        page.wait_for_navigation()
            .await
            .map_err(|e| format!("chromium wait_for_nav: {e}"))?;

        // Laisse les polices web (Fraunces, JetBrains Mono) finir le download
        // avant snapshot. Sans ce délai le PDF peut tomber sur les fallbacks
        // (Georgia/Menlo) au lieu de la typo configurée.
        tokio::time::sleep(Duration::from_millis(800)).await;

        let params = PrintToPdfParams {
            print_background: Some(true),
            paper_width: Some(8.27),   // A4 = 210 mm = 8.27 inches
            paper_height: Some(11.69), // A4 = 297 mm = 11.69 inches
            margin_top: Some(0.79),    // 20 mm
            margin_bottom: Some(0.79),
            margin_left: Some(0.79),
            margin_right: Some(0.79),
            prefer_css_page_size: Some(true),
            ..Default::default()
        };

        page.pdf(params)
            .await
            .map_err(|e| format!("chromium printToPDF: {e}"))
    }

    async fn navigate_and_extract(page: &Page, url: &str) -> Result<(String, String, String), String> {
        page.goto(url).await.map_err(|e| format!("goto: {e}"))?;
        // Wait pour rendre — load event + petit délai pour hydration React/Vue.
        page.wait_for_navigation().await.map_err(|e| format!("wait_nav: {e}"))?;
        tokio::time::sleep(Duration::from_millis(1500)).await;

        let title = page.get_title().await
            .ok().flatten().unwrap_or_default();
        let html = page.content().await.map_err(|e| format!("content: {e}"))?;

        // Texte extrait via JS innerText du body (Chrome implémente le layout
        // donc innerText retourne le VRAI texte visible, pas le CSS+JS comme
        // ra-pilot V8 deno_core).
        let text_js = "(function(){return document.body && document.body.innerText ? document.body.innerText : '';})()";
        let text = match page.evaluate(text_js).await {
            Ok(eval) => eval.into_value::<String>().unwrap_or_default(),
            Err(_) => String::new(),
        };

        Ok((title, html, text))
    }
}
