//! Google Lite search engine — scraping HTML via ra-pilot-fetch.
//!
//! Google serves a lightweight HTML version (similar to `google.com/search?q=...&gbv=1`)
//! that can be scraped with a browser TLS fingerprint without JS rendering.
//! ra-pilot-fetch handles TLS fingerprinting, retry, and content extraction.

use neuro_lib::web_search::SearchResult;
use std::time::Duration;
use tracing::{info, warn};

/// Client de recherche Google Lite (HTML scraping, gratuit).
#[derive(Debug, Clone)]
pub struct GoogleSearchClient {
    timeout: Duration,
}

impl GoogleSearchClient {
    pub fn new() -> Self {
        Self {
            timeout: Duration::from_secs(8),
        }
    }

    /// Recherche Google Lite. Retourne les résultats extraits du HTML.
    pub async fn search(&self, query: &str, max_results: usize) -> Result<Vec<SearchResult>, String> {
        let url = format!(
            "https://www.google.com/search?q={}&num={}&hl=en&gl=us&gbv=1",
            urlencoding::encode(query),
            max_results.min(20)
        );

        info!("🌐 google-lite: fetching '{}'", &query[..query.len().min(60)]);

        // Use reqwest with browser-like headers (no ra-pilot-fetch dep from API crate)
        let client = reqwest::Client::builder()
            .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
            .timeout(self.timeout)
            .build()
            .map_err(|e| format!("http client: {e}"))?;

        let resp = tokio::time::timeout(self.timeout, async {
            client
                .get(&url)
                .header("Accept", "text/html,application/xhtml+xml")
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("Accept-Encoding", "gzip, deflate")
                .send()
                .await
        })
        .await
        .map_err(|_| "google-lite timeout".to_string())?
        .map_err(|e| format!("google-lite request: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("google-lite status {}", resp.status()));
        }

        let html = resp.text().await.map_err(|e| format!("google-lite body: {e}"))?;
        let results = parse_google_html(&html, max_results);

        if results.is_empty() {
            let hint = if html.contains("captcha") || html.contains("unusual traffic") {
                "captcha/block"
            } else if html.len() < 500 {
                "body too small"
            } else {
                "parser miss"
            };
            warn!("google-lite 0 results · {} · html_len={}", hint, html.len());
        } else {
            info!("✅ google-lite: {} résultats", results.len());
        }

        Ok(results)
    }
}

/// Parse Google HTML search results — extracts title, url, snippet from
/// the lightweight HTML version (gbv=1).
fn parse_google_html(html: &str, max: usize) -> Vec<SearchResult> {
    let mut out = Vec::new();

    // Google HTML results use <div class="g"> or <div data-hveid="...">
    // with <a href="/url?q=REAL_URL&sa=U"> inside.
    // Strategy: find all <a href="/url?q=..." links and extract surrounding text.

    let mut cursor = 0;
    while out.len() < max {
        // Find next result link pattern
        let Some(pos) = html[cursor..].find("/url?q=") else {
            break;
        };
        let abs = cursor + pos;

        // Extract the real URL from /url?q=REAL_URL&...
        let url_start = abs + 8; // len("/url?q=")
        let Some(url_end) = html[url_start..].find('&') else {
            cursor = url_start + 1;
            continue;
        };
        let raw_url = &html[url_start..url_start + url_end];
        let real_url = urldecode(raw_url);

        if !real_url.starts_with("http") {
            cursor = url_start + url_end;
            continue;
        }

        // Skip Google's own URLs
        if real_url.contains("google.com/search") || real_url.contains("google.com/imgres") {
            cursor = url_start + url_end;
            continue;
        }

        // Extract title: look for <h3 ...>TITLE</h3> near this position
        let search_window_start = abs.saturating_sub(500);
        let search_window_end = (url_start + url_end + 2000).min(html.len());
        let window = &html[search_window_start..search_window_end];

        let title = extract_tag_text(window, "h3");

        // Extract snippet: look for <span class="..."> near the h3
        let snippet = extract_snippet_near(window);

        if !title.is_empty() {
            out.push(SearchResult {
                title: strip_html_tags(&title),
                url: real_url,
                description: strip_html_tags(&snippet),
            });
        }

        cursor = url_start + url_end;
    }

    out
}

/// Extract text content of a specific HTML tag (first occurrence).
fn extract_tag_text(html: &str, tag: &str) -> String {
    let open = format!("<{}", tag);
    let close = format!("</{}>", tag);

    let Some(start) = html.find(&open) else {
        return String::new();
    };
    let tag_end = html[start..].find('>').unwrap_or(0) + start;
    let content_start = tag_end + 1;

    let Some(end) = html[content_start..].find(&close) else {
        return String::new();
    };

    html[content_start..content_start + end].to_string()
}

/// Extract snippet text near the current result.
fn extract_snippet_near(html: &str) -> String {
    // Google uses <span class="st"> or <div class="VwiC3b"> for snippets
    for class in &["st", "VwiC3b", "IsZvec"] {
        let pattern = format!("class=\"{}\"", class);
        if let Some(pos) = html.find(&pattern) {
            let snippet_start = pos + pattern.len();
            if let Some(end) = html[snippet_start..].find("</span>")
                .or_else(|| html[snippet_start..].find("</div>"))
            {
                return html[snippet_start..snippet_start + end].to_string();
            }
        }
    }
    String::new()
}

/// Strip HTML tags from a string.
fn strip_html_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for c in s.chars() {
        match c {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    out.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .trim()
        .to_string()
}

/// Decode URL-encoded string.
fn urldecode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        match c {
            '%' => {
                let hex: String = chars.by_ref().take(2).collect();
                if let Ok(byte) = u8::from_str_radix(&hex, 16) {
                    out.push(byte as char);
                } else {
                    out.push('%');
                    out.push_str(&hex);
                }
            }
            '+' => out.push(' '),
            _ => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_urldecode() {
        assert_eq!(urldecode("hello%20world"), "hello world");
        assert_eq!(urldecode("hello+world"), "hello world");
        assert_eq!(urldecode("100%25"), "100%");
    }

    #[test]
    fn test_strip_html_tags() {
        assert_eq!(strip_html_tags("<b>hello</b>"), "hello");
        assert_eq!(strip_html_tags("no tags"), "no tags");
        assert_eq!(strip_html_tags("a &amp; b"), "a & b");
    }
}
