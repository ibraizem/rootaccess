//! Profils browser pour le fingerprinting V8.
//!
//! Chaque profile = User-Agent + headers cohérents. Déplacé depuis
//! `neuro-api/src/pilot/profile.rs` pour être partagé avec `neuro-worker`
//! (cf. CLAUDE.md "Refactor planifié — ScrapePipeline unifié", PR 3).
//!
//! `SafariIos` est la seule variante qui passe DataDome (immobiliare.it,
//! idealista.it, target.com) car elle omet volontairement les leaks Chromium
//! (`sec-fetch-*`, `priority: u=0, i`).

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BrowserProfile {
    Chrome,
    ChromeMacos,
    Firefox,
    Safari,
    SafariIos,
    Edge,
}

impl BrowserProfile {
    /// Lit `OBSCURA_BROWSER_PROFILE` env var. Fallback : `Chrome`.
    pub fn from_env() -> Self {
        std::env::var("OBSCURA_BROWSER_PROFILE")
            .ok()
            .and_then(|s| Self::parse(&s))
            .unwrap_or(Self::Chrome)
    }

    pub fn parse(s: &str) -> Option<Self> {
        let s = s.trim().to_ascii_lowercase();
        match s.as_str() {
            "chrome" | "chrome-windows" | "chrome-win" => Some(Self::Chrome),
            "chrome-macos" | "chrome-mac" | "chrome-osx" => Some(Self::ChromeMacos),
            "firefox" | "ff" => Some(Self::Firefox),
            "safari" | "safari-macos" | "safari-mac" => Some(Self::Safari),
            "safari-ios" | "safariios" | "safari-ios-26" => Some(Self::SafariIos),
            "edge" => Some(Self::Edge),
            _ => None,
        }
    }

    pub fn user_agent(&self) -> &'static str {
        match self {
            Self::Chrome => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
            Self::ChromeMacos => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
            Self::Firefox => "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:135.0) Gecko/20100101 Firefox/135.0",
            Self::Safari => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
            Self::SafariIos => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
            Self::Edge => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 Edg/145.0.0.0",
        }
    }
}

impl std::fmt::Display for BrowserProfile {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", match self {
            Self::Chrome => "chrome",
            Self::ChromeMacos => "chrome-macos",
            Self::Firefox => "firefox",
            Self::Safari => "safari",
            Self::SafariIos => "safari-ios",
            Self::Edge => "edge",
        })
    }
}
