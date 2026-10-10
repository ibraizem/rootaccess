//! Client de recherche web minimal partagé entre `neuro-api` et `neuro-worker`.
//!
//! # Architecture
//!
//! Ce module héberge **le tier le plus bas niveau** : `DdgHtmlClient`, un
//! scraper DuckDuckGo HTML pur `reqwest` sans dépendance V8/browser. Suffit
//! comme fallback fiable et comme moteur principal côté worker (qui n'a pas
//! d'accès au `PilotClient` ra-pilot in-process).
//!
//! La cascade complète (DDG ra-pilot in-process → DDG-html fallback) vit
//! côté `neuro-api::search_engine::WebSearchClient`, qui wrappe ce client.
//!
//! Cf. CLAUDE.md section "Refactor planifié — ScrapePipeline unifié" : ce
//! module est la première brique du futur `scrape_pipeline/search.rs`.
//!
//! # Historique
//!
//! Remplace l'ancien `neuro_lib::websurfx` (420 LoC, client HTTP vers
//! instance Docker `websurfx:8080`) qui imposait une dep externe maintenable
//! et n'apportait rien de plus que DDG (un meta-search engine qui agrégeait
//! déjà DDG en backend).

use reqwest::Client;
use serde::Deserialize;
use std::time::Duration;
use tracing::warn;

/// Résultat de recherche web normalisé.
///
/// Le nom historique `WebsurfxResult` est conservé en alias pour ne pas
/// casser les call sites pendant la migration progressive vers le nouveau
/// nom `SearchResult`. À supprimer une fois tous les imports rebasculés.
#[derive(Debug, Clone, Deserialize)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    #[serde(alias = "content", alias = "snippet")]
    pub description: String,
}

/// Alias pour rétro-compat avec l'ancien `neuro_lib::web_search::WebsurfxResult`.
/// **Nouveau code : utiliser `SearchResult` directement.**
pub type WebsurfxResult = SearchResult;

/// Paramètres d'une requête de recherche (builder fluide).
pub struct SearchQuery {
    pub query: String,
    pub location: Option<String>,
    pub count: u8,
    pub time_range: Option<String>,
    pub language: Option<String>,
}

impl SearchQuery {
    pub fn new(query: impl Into<String>) -> Self {
        Self {
            query: query.into(),
            location: None,
            count: 10,
            time_range: Some("year".to_string()),
            language: Some("fr".to_string()),
        }
    }

    pub fn no_time_range(mut self) -> Self {
        self.time_range = None;
        self
    }

    pub fn no_language(mut self) -> Self {
        self.language = None;
        self
    }

    pub fn location(mut self, location: impl Into<String>) -> Self {
        self.location = Some(location.into());
        self
    }

    pub fn count(mut self, count: u8) -> Self {
        self.count = count;
        self
    }

    pub fn time_range(mut self, range: impl Into<String>) -> Self {
        self.time_range = Some(range.into());
        self
    }

    pub fn language(mut self, lang: impl Into<String>) -> Self {
        self.language = Some(lang.into());
        self
    }

    /// Construit la chaîne envoyée au moteur (combine terme + localisation).
    pub fn build_query_string(&self) -> String {
        match &self.location {
            Some(loc) => format!("{} {}", self.query, loc),
            None => self.query.clone(),
        }
    }
}

/// Client `html.duckduckgo.com` direct via `reqwest`. Aucune dep V8/browser.
///
/// DDG html sert un HTML "léger" ciblé lynx/links, mais son anti-bot peut
/// soft-block les UA datacenter génériques. Mitigations :
/// - POST form-encoded plutôt que GET query string (plus stable)
/// - `Accept-Language` explicite (sinon DDG renvoie parfois 0 résultat)
/// - `Referer` + `Origin` pour passer un check basique
#[derive(Debug, Clone)]
pub struct DdgHtmlClient {
    http: Client,
    timeout: Duration,
}

impl DdgHtmlClient {
    /// Construit le client. Ne fait pas de probe réseau au boot.
    pub fn new() -> Result<Self, String> {
        let http = Client::builder()
            .user_agent("Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0")
            .timeout(Duration::from_secs(10))
            .build()
            .map_err(|e| format!("http client: {e}"))?;
        Ok(Self {
            http,
            timeout: Duration::from_secs(10),
        })
    }

    /// Recherche DDG HTML. Retourne le premier batch de `count` résultats
    /// (max clamped à 30 pour matcher la pagination DDG).
    pub async fn search(&self, q: &SearchQuery) -> Result<Vec<SearchResult>, String> {
        let query = q.build_query_string();
        let max = (q.count as usize).clamp(1, 30);
        self.search_ddg_html(&query, max).await
    }

    async fn search_ddg_html(
        &self,
        query: &str,
        max: usize,
    ) -> Result<Vec<SearchResult>, String> {
        let url = "https://html.duckduckgo.com/html/";
        let form = [("q", query), ("kl", "wt-wt"), ("df", "")];
        let resp = tokio::time::timeout(
            self.timeout,
            self.http
                .post(url)
                .header("Accept-Language", "en-US,en;q=0.9,fr;q=0.8")
                .header("Referer", "https://html.duckduckgo.com/")
                .header("Origin", "https://html.duckduckgo.com")
                .form(&form)
                .send(),
        )
        .await
        .map_err(|_| format!("ddg timeout ({:?})", self.timeout))?
        .map_err(|e| format!("ddg request: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("ddg status {}", resp.status()));
        }
        let html = resp
            .text()
            .await
            .map_err(|e| format!("ddg body: {e}"))?;
        let out = parse_ddg_html(&html, max);
        if out.is_empty() {
            // Diagnostic : extrait un fingerprint anti-bot probable.
            let hint = if html.contains("anomaly") || html.contains("Anomaly Detected") {
                "anti-bot block"
            } else if html.contains("captcha") || html.contains("CAPTCHA") {
                "captcha challenge"
            } else if html.len() < 500 {
                "body < 500 bytes (likely soft-block)"
            } else {
                "parser miss (DDG structure changed?)"
            };
            warn!("DDG-html 0 results · {} · body_len={}", hint, html.len());
        }
        Ok(out)
    }
}

/// Parse minimaliste — string split sur marqueurs DDG HTML stables.
/// Format actuel DDG : `<a class="result__a" href="//duckduckgo.com/l/?uddg=…">Title</a>`
/// puis snippet dans `<a class="result__snippet">…</a>`. Pas de dépendance HTML parser.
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
    // Décodage minimal des entités HTML les plus courantes.
    out.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ")
}
