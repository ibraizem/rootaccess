//! Spider BFS discovery — découvre N pages internes depuis une URL racine.
//!
//! Cas d'usage principal côté `neuro-worker` (bulk lead extraction) : pour
//! chaque domaine corporate trouvé par search, on veut élargir au-delà de la
//! homepage et trouver les pages `/contact`, `/about`, `/team`, `/mentions-legales`
//! où sont stockés les emails / téléphones / SIRET.
//!
//! Wrappe `spider::Website::subscribe().crawl()` avec :
//! - Cap dur sur le nombre de pages retournées
//! - Filtre regex sur l'URL pour ne garder que les pages "contact-likely"
//! - Configuration UA browser profile (cf. `BrowserProfile`)
//! - Respect robots.txt par défaut + politesse 250ms entre pages
//!
//! Cf. CLAUDE.md "Refactor planifié — ScrapePipeline unifié", PR 4.

use std::time::Duration;

use spider::compact_str::CompactString;
use tracing::{info, warn};

use super::browser_profile::BrowserProfile;

/// Une page découverte par le BFS. Strict minimum nécessaire au pipeline
/// d'extraction lead (jobs.rs) — pas de field stocké pour rien.
pub struct DiscoveredPage {
    /// URL canonique (peut différer de l'input start_url pour les liens internes).
    pub url: String,
    /// HTML brut récupéré par spider.
    pub html: String,
}

/// Configuration d'un BFS depuis une URL racine.
#[derive(Debug, Clone)]
pub struct BfsOptions {
    /// Profondeur max (0 = racine seule, 1 = liens directs de la racine, etc.).
    pub max_depth: usize,
    /// Nb max de pages à retourner. Cap dur, spider continuera à crawler mais
    /// on jettera les pages au-delà.
    pub max_pages: usize,
    /// Respect robots.txt (défaut true).
    pub respect_robots: bool,
    /// Délai entre requêtes en ms (défaut 250 — anti rate-limit serveur cible).
    pub delay_ms: u64,
    /// Si `Some`, ne garde que les URLs dont le path matche un de ces motifs
    /// (substring case-insensitive). Permet de cibler les pages contact-likely
    /// (`["/contact", "/about", "/team", "/equipe", "/mentions-legales"]`).
    /// Si `None`, retourne toutes les pages crawlées.
    pub include_url_substrings: Option<Vec<String>>,
}

impl Default for BfsOptions {
    fn default() -> Self {
        Self {
            max_depth: 1,
            max_pages: 10,
            respect_robots: true,
            delay_ms: 250,
            include_url_substrings: None,
        }
    }
}

impl BfsOptions {
    /// Preset "contact discovery" — utilisé par `neuro-worker` pour découvrir
    /// les pages contact-likely après avoir trouvé la homepage corporate.
    /// Cible spécifiquement les URLs FR + EN les plus communes.
    pub fn contact_discovery() -> Self {
        Self {
            max_depth: 1,
            max_pages: 6, // homepage + ~5 pages contact-likely max
            respect_robots: true,
            delay_ms: 250,
            include_url_substrings: Some(vec![
                "/contact".into(),
                "/about".into(),
                "/team".into(),
                "/equipe".into(),
                "/equipe-".into(),
                "/qui-sommes-nous".into(),
                "/qui-nous-sommes".into(),
                "/notre-equipe".into(),
                "/mentions-legales".into(),
                "/legal".into(),
                "/impressum".into(),
                "/a-propos".into(),
                "/nous-contacter".into(),
            ]),
        }
    }
}

/// Lance un BFS spider depuis `start_url` et retourne les pages collectées
/// (cap max_pages). Bloque jusqu'à la fin du crawl ou jusqu'à atteindre
/// la cap.
///
/// Erreurs : retourne un `Vec` vide si le start_url est invalide ou si spider
/// rate son init. Les erreurs par page sont silencieuses (warn log) — c'est
/// du best-effort : on prend ce qui revient, le caller décide quoi en faire.
pub async fn discover(start_url: &str, opts: BfsOptions) -> Vec<DiscoveredPage> {
    info!(
        "🕷️ BFS spider : start={} depth={} max_pages={} robots={}",
        start_url, opts.max_depth, opts.max_pages, opts.respect_robots
    );

    let ua = BrowserProfile::from_env().user_agent().to_string();
    let mut website = spider::website::Website::new(start_url);
    website
        .with_limit(opts.max_pages as u32)
        .with_depth(opts.max_depth)
        .with_respect_robots_txt(opts.respect_robots)
        .with_delay(opts.delay_ms)
        .with_caching(true)
        .with_user_agent(Some(ua.as_str()));

    // Filtre serveur-side via whitelist (allège la charge spider — il ne
    // fetche que les URLs qui matchent). On garde aussi un filtre client-side
    // en post-receive car spider peut quand même retourner la racine.
    if let Some(substrings) = &opts.include_url_substrings {
        let owned: Vec<CompactString> = substrings
            .iter()
            .map(|s| CompactString::from(s.as_str()))
            .collect();
        website.with_whitelist_url(Some(owned));
    }

    // Subscribe AVANT crawl() pour ne rater aucune page.
    let mut page_rx = website.subscribe(32);

    // Spawn le crawl en background. Wrap dans tokio::time::timeout pour
    // garantir qu'on n'attend pas plus de 60s par BFS (cap dur runtime).
    let crawl_handle = tokio::spawn(async move {
        website.crawl().await;
    });

    let mut out: Vec<DiscoveredPage> = Vec::with_capacity(opts.max_pages);
    let receive_timeout = Duration::from_secs(60);

    let receive_loop = async {
        while let Ok(page) = page_rx.recv().await {
            if out.len() >= opts.max_pages {
                break;
            }
            let url = page.get_url().to_string();
            // Filter client-side : malgré la whitelist, spider peut renvoyer
            // la racine en première page (souvent voulu — la racine sert de
            // point de découverte). Pour `contact_discovery`, on l'accepte
            // aussi car les emails fréquents y sont (footer mentions légales).
            if let Some(substrings) = &opts.include_url_substrings {
                let url_lower = url.to_lowercase();
                let is_start = url == start_url || url.trim_end_matches('/') == start_url.trim_end_matches('/');
                if !is_start
                    && !substrings
                        .iter()
                        .any(|s| url_lower.contains(&s.to_lowercase()))
                {
                    continue;
                }
            }
            let html = page.get_html();
            if html.trim().is_empty() {
                warn!("BFS page vide skip: {}", url);
                continue;
            }
            out.push(DiscoveredPage { url, html });
        }
    };

    let _ = tokio::time::timeout(receive_timeout, receive_loop).await;
    crawl_handle.abort();

    info!(
        "🕷️ BFS spider OK : {} pages collectées depuis {}",
        out.len(),
        start_url
    );
    out
}
