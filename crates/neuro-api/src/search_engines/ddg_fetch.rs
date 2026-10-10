//! DDG HTML search via ra-pilot-fetch (Chrome TLS fingerprint).
//!
//! Remplace l'ancien `DdgHtmlClient` (reqwest+rustls, easily blocked)
//! avec le `FetchClient` de ra-pilot-fetch qui utilise wreq/BoringSSL
//! pour impersonate Chrome 133 TLS fingerprint.
//!
//! Même parser HTML, même format de réponse — juste un better HTTP client.

use neuro_lib::web_search::SearchResult;
use std::time::Duration;
use tracing::{info, warn};

/// Client DDG HTML utilisant ra-pilot-fetch (Chrome TLS fingerprint).
#[derive(Debug, Clone)]
pub struct DdgFetchClient {
    timeout: Duration,
}

impl DdgFetchClient {
    pub fn new() -> Self {
        Self {
            timeout: Duration::from_secs(5),
        }
    }

    /// Recherche DDG HTML avec Chrome TLS fingerprint.
    pub async fn search(&self, query: &str, max: usize) -> Result<Vec<SearchResult>, String> {
        let fetch = crate::handlers::crawl::shared_fetch_client_arc();

        let url = "https://html.duckduckgo.com/html/";
        let headers = [
            ("Accept-Language", "en-US,en;q=0.9,fr;q=0.8"),
            ("Referer", "https://html.duckduckgo.com/"),
            ("Origin", "https://html.duckduckgo.com"),
        ];
        let form = [
            ("q", query),
            ("kl", "wt-wt"),
            ("df", ""),
        ];

        info!(
            "🔎 ddg-fetch: searching '{}' (max={})",
            &query[..query.len().min(60)],
            max
        );

        let result = tokio::time::timeout(
            self.timeout,
            fetch.fetch_post_form(url, &headers, &form),
        )
        .await
        .map_err(|_| format!("ddg-fetch timeout ({:?})", self.timeout))?
        .map_err(|e| format!("ddg-fetch request: {e}"))?;

        if result.status != 200 {
            return Err(format!("ddg-fetch status {}", result.status));
        }

        let out = parse_ddg_html(&result.html, max);
        if out.is_empty() {
            let hint = if result.html.contains("anomaly") || result.html.contains("Anomaly Detected")
            {
                "anti-bot block"
            } else if result.html.contains("captcha") || result.html.contains("CAPTCHA") {
                "captcha challenge"
            } else if result.html.len() < 500 {
                "body < 500 bytes (likely soft-block)"
            } else {
                "parser miss (DDG structure changed?)"
            };
            warn!(
                "DDG-fetch 0 results · {} · body_len={}",
                hint,
                result.html.len()
            );
        }
        Ok(out)
    }
}

// ---------------------------------------------------------------------------
// DDG HTML parser — porté depuis neuro-lib/web_search.rs
// ---------------------------------------------------------------------------

/// Parse minimaliste — string split sur marqueurs DDG HTML stables.
fn parse_ddg_html(html: &str, max: usize) -> Vec<SearchResult> {
    let mut out: Vec<SearchResult> = Vec::new();
    let mut cursor = 0usize;
    while out.len() < max {
        let Some(class_rel) = html[cursor..].find("class=\"result__a\"") else {
            break;
        };
        let class_abs = cursor + class_rel;
        let Some(tag_open) = html[..class_abs].rfind('<') else {
            cursor = class_abs + 1;
            continue;
        };
        let Some(tag_close_rel) = html[class_abs..].find('>') else {
            break;
        };
        let tag_close = class_abs + tag_close_rel;
        let tag_slice = &html[tag_open..tag_close];

        let raw_url = match tag_slice.find("href=\"") {
            Some(h) => {
                let s = h + 6;
                match tag_slice[s..].find('"') {
                    Some(e) => &tag_slice[s..s + e],
                    None => "",
                }
            }
            None => "",
        };
        if raw_url.is_empty() {
            cursor = tag_close + 1;
            continue;
        }
        let raw_decoded = raw_url.replace("&amp;", "&");
        let real_url = unwrap_ddg_redirect(&raw_decoded);
        if !(real_url.starts_with("http://") || real_url.starts_with("https://")) {
            cursor = tag_close + 1;
            continue;
        }

        let t_start = tag_close + 1;
        let Some(t_end_rel) = html[t_start..].find("</a>") else {
            break;
        };
        let title = strip_html(&html[t_start..t_start + t_end_rel])
            .trim()
            .to_string();
        if title.is_empty() {
            cursor = t_start + t_end_rel;
            continue;
        }

        let mut snippet = String::new();
        if let Some(s_rel) = html[t_start..].find("class=\"result__snippet\"") {
            let s_class_abs = t_start + s_rel;
            if let Some(g) = html[s_class_abs..].find('>') {
                let s_start = s_class_abs + g + 1;
                if let Some(s_end_rel) = html[s_start..].find("</a>") {
                    snippet = strip_html(&html[s_start..s_start + s_end_rel])
                        .trim()
                        .to_string();
                }
            }
        }
        out.push(SearchResult {
            title,
            url: real_url,
            description: snippet,
        });
        cursor = t_start + t_end_rel;
    }
    out
}

fn unwrap_ddg_redirect(raw: &str) -> String {
    let with_scheme = if raw.starts_with("//") {
        format!("https:{}", raw)
    } else {
        raw.to_string()
    };
    if let Ok(parsed) = url::Url::parse(&with_scheme) {
        for (k, v) in parsed.query_pairs() {
            if k == "uddg" {
                return v.into_owned();
            }
        }
        return parsed.to_string();
    }
    with_scheme
}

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
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ")
}
