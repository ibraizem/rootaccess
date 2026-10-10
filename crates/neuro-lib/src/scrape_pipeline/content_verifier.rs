//! ContentVerifier — détection des soft-blocks (CAPTCHA, Cloudflare, login wall…)
//! après fetch, avant de retourner le résultat au client.
//!
//! Score 0.0 (clean) → 1.0 (certain d'être une page de blocage).
//! Intégré dans `ScrapePipeline::fetch_url()` : si le score dépasse le seuil
//! configuré dans `FetchStrategy`, on escalade au tier suivant au lieu de
//! retourner une page polluée au client.

use super::fetch_url::FetchResult;

/// Heuristiques composites de détection de blocage.
pub struct ContentVerifier;

impl ContentVerifier {
    /// Score cumulatif : chaque heuristique ajoute 0.0 - 1.0 au score final.
    /// Le résultat est clampé entre 0.0 et 1.0.
    pub fn soft_block_score(result: &FetchResult) -> f64 {
        let mut score = 0.0_f64;

        let html = result.html.as_deref().unwrap_or("");
        let lower_html = html.to_lowercase();
        let content = &result.content;
        let title = result.title.to_lowercase();

        // ── Cloudflare / challenge JS ──
        if lower_html.contains("cf-browser-verify")
            || lower_html.contains("/cdn-cgi/challenge-platform")
            || lower_html.contains("cf-challenge")
            || lower_html.contains("challenge-platform")
            || lower_html.contains("turnstile")
        {
            score += 0.9;
        }

        // ── CAPTCHA explicite ──
        if lower_html.contains("recaptcha/api")
            || lower_html.contains("hcaptcha.com")
            || lower_html.contains("g-recaptcha")
            || lower_html.contains("data-sitekey")
            || lower_html.contains("recaptcha/enterprise")
        {
            score += 0.85;
        }

        // ── Login wall / paywall ──
        let login_keywords = [
            "login to continue",
            "sign in to view",
            "please log in",
            "please sign in",
            "subscribe to read",
            "cet article est réservé aux abonnés",
            "vue de la page réservée aux abonnés",
            "you have reached your free limit",
            "continue reading with a subscription",
        ];
        for kw in &login_keywords {
            if lower_html.contains(kw) {
                score += 0.7;
                break;
            }
        }

        // ── Titre évocateur de blocage ──
        let suspicious_titles = [
            "please wait",
            "please stand by",
            "verify",
            "attention",
            "robot",
            "automated access",
            "just a moment",
            "checking your browser",
            "security check",
            "access denied",
            "attention required",
            "sorry",
            "blocked",
        ];
        for t in &suspicious_titles {
            if title.contains(t) {
                score += 0.5;
                break;
            }
        }

        // ── DataDome ──
        if lower_html.contains("datadome")
            || lower_html.contains("dd.uuid")
            || lower_html.contains("dd.retry")
            || lower_html.contains("dd.cookies")
        {
            score += 0.85;
        }

        // ── Contenu trop court pour être une page réelle ──
        let chars = content.chars().count();
        if chars == 0 {
            score += 1.0;
        } else if chars < 50 {
            score += 0.7;
        } else if chars < 200 {
            score += 0.4;
        }

        // ── Ratio contenu utile / HTML brut < 0.5% → page coquille vide
        //     (challenge page, redirection JS, overlay anti-bot)
        let html_len = html.len().max(1);
        let content_ratio = (chars as f64) / (html_len as f64);
        if content_ratio < 0.005 {
            score += 0.6;
        } else if content_ratio < 0.001 {
            score += 0.8;
        }

        // ── Absence de balises sémantiques de base → page non-contenu ──
        if chars < 100 && !lower_html.contains("<article") && !lower_html.contains("<main") {
            score += 0.3;
        }

        score.clamp(0.0, 1.0)
    }

    /// Retourne `true` si le résultat est probablement une page de blocage.
    pub fn is_soft_blocked(result: &FetchResult, threshold: f64) -> bool {
        Self::soft_block_score(result) >= threshold
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scrape_pipeline::fetch_url::{FetchResult, FetchTier};

    fn make_result(content: &str, html: &str, title: &str) -> FetchResult {
        FetchResult {
            url: "https://example.com".into(),
            title: title.into(),
            content: content.into(),
            html: Some(html.into()),
            tier_used: FetchTier::Http,
            elapsed_ms: 100,
            extraction: Default::default(),
        }
    }

    #[test]
    fn clean_page_scores_low() {
        let r = make_result(
            "This is a real article with substantial content that would be useful for scraping.",
            "<html><body><article><h1>Real Article</h1><p>Lots of content here.</p></article></body></html>",
            "Real Article",
        );
        let score = ContentVerifier::soft_block_score(&r);
        assert!(score < 0.5, "clean page should score low, got {score}");
    }

    #[test]
    fn cloudflare_challenge_detected() {
        let r = make_result(
            "Checking your browser before accessing...",
            "<html><body><div id=\"cf-challenge\">Please complete the security check.</div><script src=\"/cdn-cgi/challenge-platform/scripts/\"</body></html>",
            "Please wait...",
        );
        let score = ContentVerifier::soft_block_score(&r);
        assert!(score >= 0.9, "cloudflare should score high, got {score}");
        assert!(ContentVerifier::is_soft_blocked(&r, 0.8));
    }

    #[test]
    fn recaptcha_detected() {
        let r = make_result(
            "Verify you are human",
            "<html><head><script src=\"https://www.google.com/recaptcha/api.js\"></script></head><body><div class=\"g-recaptcha\" data-sitekey=\"xxx\"></div></body></html>",
            "Security Check",
        );
        assert!(ContentVerifier::soft_block_score(&r) >= 0.85);
    }

    #[test]
    fn empty_content_max_score() {
        let r = make_result("", "<html></html>", "");
        assert!((ContentVerifier::soft_block_score(&r) - 1.0).abs() < f64::EPSILON);
    }
}
