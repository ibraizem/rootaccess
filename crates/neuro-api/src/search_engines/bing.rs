//! Bing search engine — scraping HTML via reqwest.
//!
//! Bing serves a reasonably stable HTML structure that can be scraped
//! without JS rendering. Used as a secondary free engine alongside DDG.

use neuro_lib::web_search::SearchResult;
use std::time::Duration;
use tracing::{info, warn};

/// Client de recherche Bing (HTML scraping, gratuit).
#[derive(Debug, Clone)]
pub struct BingSearchClient {
    timeout: Duration,
}

impl BingSearchClient {
    pub fn new() -> Self {
        Self {
            timeout: Duration::from_secs(8),
        }
    }

    /// Recherche Bing. Retourne les résultats extraits du HTML.
    pub async fn search(&self, query: &str, max_results: usize) -> Result<Vec<SearchResult>, String> {
        let url = format!(
            "https://www.bing.com/search?q={}&count={}",
            urlencoding::encode(query),
            max_results.min(20)
        );

        info!("🔵 bing: fetching '{}'", &query[..query.len().min(60)]);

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
                .send()
                .await
        })
        .await
        .map_err(|_| "bing timeout".to_string())?
        .map_err(|e| format!("bing request: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("bing status {}", resp.status()));
        }

        let html = resp.text().await.map_err(|e| format!("bing body: {e}"))?;
        let results = parse_bing_html(&html, max_results);

        if results.is_empty() {
            let hint = if html.contains("captcha") || html.contains("blocked") {
                "captcha/block"
            } else if html.len() < 500 {
                "body too small"
            } else {
                "parser miss"
            };
            warn!("bing 0 results · {} · html_len={}", hint, html.len());
        } else {
            info!("✅ bing: {} résultats", results.len());
        }

        Ok(results)
    }
}

/// Parse Bing HTML search results.
/// Bing uses <li class="b_algo"> with <h2><a href="URL">TITLE</a></h2>
/// and <p> for snippets.
fn parse_bing_html(html: &str, max: usize) -> Vec<SearchResult> {
    let mut out = Vec::new();
    let mut cursor = 0;

    while out.len() < max {
        // Find next <li class="b_algo">
        let Some(pos) = html[cursor..].find("class=\"b_algo\"") else {
            break;
        };
        let block_start = cursor + pos;

        // Extract URL from <a href="...">
        let Some(a_tag) = html[block_start..].find("<a ") else {
            cursor = block_start + 1;
            continue;
        };
        let a_abs = block_start + a_tag;
        let Some(href_start) = html[a_abs..].find("href=\"") else {
            cursor = a_abs + 1;
            continue;
        };
        let href_abs = a_abs + href_start + 6;
        let Some(href_end) = html[href_abs..].find('"') else {
            cursor = href_abs + 1;
            continue;
        };
        let raw_url = &html[href_abs..href_abs + href_end];

        if !raw_url.starts_with("http") {
            cursor = href_abs + href_end;
            continue;
        }

        // Extract title from <h2><a ...>TITLE</a></h2>
        let h2_start = html[block_start..].find("<h2>").map(|p| block_start + p);
        let title = if let Some(h2s) = h2_start {
            let h2_content = &html[h2s..h2s + 1000.min(html.len() - h2s)];
            extract_between_tags(h2_content, "a")
        } else {
            String::new()
        };

        // Extract snippet from <p> tag near the result
        let snippet = if let Some(p_tag) = html[block_start..block_start + 3000.min(html.len() - block_start)].find("<p>") {
            let p_abs = block_start + p_tag;
            extract_between_tags(&html[p_abs..p_abs + 1000.min(html.len() - p_abs)], "p")
        } else {
            String::new()
        };

        if !title.is_empty() {
            out.push(SearchResult {
                title: strip_html(&title),
                url: raw_url.to_string(),
                description: strip_html(&snippet),
            });
        }

        cursor = block_start + 10;
    }

    out
}

/// Extract text between opening and closing tags.
fn extract_between_tags(html: &str, tag: &str) -> String {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);

    let Some(start) = html.find(&open) else {
        return String::new();
    };
    let content_start = start + open.len();
    let Some(end) = html[content_start..].find(&close) else {
        return String::new();
    };

    html[content_start..content_start + end].to_string()
}

/// Strip HTML tags.
fn strip_html(s: &str) -> String {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_strip_html() {
        assert_eq!(strip_html("<b>hello</b>"), "hello");
        assert_eq!(strip_html("a &amp; b"), "a & b");
    }
}
