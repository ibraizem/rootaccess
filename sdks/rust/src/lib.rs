//! # rootaccess — Official Rust SDK
//!
//! ```no_run
//! use rootaccess::{Client, SearchRequest};
//!
//! # async fn run() -> Result<(), rootaccess::Error> {
//! let client = Client::new("sk-ra-...");
//! let results = client.search(&SearchRequest {
//!     query: "restaurants paris 11".into(),
//!     ..Default::default()
//! }).await?;
//! # Ok(())
//! # }
//! ```

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub use reqwest::StatusCode;

const DEFAULT_BASE_URL: &str = "https://api.rootaccess.io";
const USER_AGENT: &str = concat!("rootaccess-rust/", env!("CARGO_PKG_VERSION"));

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("API error [{status}] {code}: {message}")]
    Api {
        status: u16,
        code: String,
        message: String,
        details: Option<serde_json::Value>,
    },
    #[error("HTTP error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("SSE stream error: {0}")]
    Sse(String),
}

#[derive(Debug, Clone)]
pub struct Client {
    http: reqwest::Client,
    base_url: String,
}

impl Client {
    /// Crée un client avec une clé API (`sk-ra-...`) ou JWT (`eyJ...`).
    pub fn new(api_key: impl Into<String>) -> Self {
        Self::with_base_url(api_key, DEFAULT_BASE_URL)
    }

    pub fn with_base_url(api_key: impl Into<String>, base_url: impl Into<String>) -> Self {
        let api_key = api_key.into();
        let mut headers = reqwest::header::HeaderMap::new();
        headers.insert(
            reqwest::header::CONTENT_TYPE,
            reqwest::header::HeaderValue::from_static("application/json"),
        );
        headers.insert(
            reqwest::header::USER_AGENT,
            reqwest::header::HeaderValue::from_static(USER_AGENT),
        );
        // JWT (eyJ...) → Bearer ; sinon API key → X-API-Key
        let (hk, hv) = if api_key.starts_with("eyJ") {
            (
                reqwest::header::AUTHORIZATION,
                reqwest::header::HeaderValue::from_str(&format!("Bearer {api_key}"))
                    .expect("api_key contains invalid header chars"),
            )
        } else {
            (
                reqwest::header::HeaderName::from_static("x-api-key"),
                reqwest::header::HeaderValue::from_str(&api_key)
                    .expect("api_key contains invalid header chars"),
            )
        };
        headers.insert(hk, hv);

        let http = reqwest::Client::builder()
            .default_headers(headers)
            .timeout(Duration::from_secs(60))
            .build()
            .expect("reqwest client build");

        Self {
            http,
            base_url: base_url.into().trim_end_matches('/').to_string(),
        }
    }

    async fn post<B: Serialize, R: for<'de> Deserialize<'de>>(
        &self,
        path: &str,
        body: &B,
    ) -> Result<R, Error> {
        let resp = self
            .http
            .post(format!("{}{}", self.base_url, path))
            .json(body)
            .send()
            .await?;
        Self::handle(resp).await
    }

    async fn get<R: for<'de> Deserialize<'de>>(&self, path: &str) -> Result<R, Error> {
        let resp = self
            .http
            .get(format!("{}{}", self.base_url, path))
            .send()
            .await?;
        Self::handle(resp).await
    }

    async fn delete(&self, path: &str) -> Result<(), Error> {
        let resp = self
            .http
            .delete(format!("{}{}", self.base_url, path))
            .send()
            .await?;
        if !resp.status().is_success() {
            return Err(Self::api_error(resp).await);
        }
        Ok(())
    }

    async fn handle<R: for<'de> Deserialize<'de>>(resp: reqwest::Response) -> Result<R, Error> {
        if !resp.status().is_success() {
            return Err(Self::api_error(resp).await);
        }
        let body = resp.json::<R>().await?;
        Ok(body)
    }

    async fn api_error(resp: reqwest::Response) -> Error {
        let status = resp.status().as_u16();
        let body_text = resp.text().await.unwrap_or_default();
        let parsed: Option<serde_json::Value> = serde_json::from_str(&body_text).ok();
        let (code, message) = if let Some(v) = parsed.as_ref().and_then(|v| v.as_object()) {
            (
                v.get("error")
                    .and_then(|x| x.as_str())
                    .unwrap_or(&status.to_string())
                    .to_string(),
                v.get("message")
                    .and_then(|x| x.as_str())
                    .unwrap_or(&body_text)
                    .to_string(),
            )
        } else {
            (status.to_string(), body_text)
        };
        Error::Api { status, code, message, details: parsed }
    }

    /// Streaming SSE — yields each parsed `SseEvent`.
    pub async fn post_sse<B: Serialize>(
        &self,
        path: &str,
        body: &B,
    ) -> Result<std::pin::Pin<Box<dyn futures_util::Stream<Item = Result<SseEvent, Error>> + Send>>, Error> {
        let resp = self
            .http
            .post(format!("{}{}", self.base_url, path))
            .header(reqwest::header::ACCEPT, "text/event-stream")
            .json(body)
            .send()
            .await?;
        if !resp.status().is_success() {
            return Err(Self::api_error(resp).await);
        }
        let stream = resp.bytes_stream();
        Ok(Box::pin(parse_sse_stream(stream)))
    }

    // ─── 19 endpoints ──────────────────────────────────────────────────

    pub async fn search(&self, req: &SearchRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/search", req).await
    }
    pub async fn scrape(&self, req: &ScrapeRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/scrape", req).await
    }
    pub async fn crawl(&self, req: &CrawlRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/crawl", req).await
    }
    pub async fn crawl_stream(
        &self,
        req: &CrawlRequest,
    ) -> Result<std::pin::Pin<Box<dyn futures_util::Stream<Item = Result<SseEvent, Error>> + Send>>, Error> {
        self.post_sse("/v1/crawl/stream", req).await
    }
    pub async fn map(&self, req: &MapRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/map", req).await
    }
    pub async fn answer(&self, req: &AnswerRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/answer", req).await
    }
    pub async fn answer_stream(
        &self,
        req: &AnswerRequest,
    ) -> Result<std::pin::Pin<Box<dyn futures_util::Stream<Item = Result<SseEvent, Error>> + Send>>, Error> {
        let mut r = req.clone();
        r.stream = Some(true);
        self.post_sse("/v1/answer", &r).await
    }
    pub async fn transcript(&self, req: &TranscriptRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/transcript", req).await
    }
    pub async fn documents(&self, req: &DocumentsRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/documents/parse", req).await
    }
    pub async fn maps_search(&self, req: &MapsSearchRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/maps/search", req).await
    }
    pub async fn maps_reviews(&self, req: &MapsReviewsRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/maps/reviews", req).await
    }
    pub async fn embed(&self, req: &EmbedRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/embed", req).await
    }
    pub async fn route(&self, req: &RouteRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/route/classify", req).await
    }
    pub async fn brand(&self, req: &BrandRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/brand", req).await
    }
    pub async fn diff(&self, req: &DiffRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/diff", req).await
    }
    pub async fn batch(&self, req: &BatchRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/batch", req).await
    }
    pub async fn translate(&self, req: &TranslateRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/translate", req).await
    }
    pub async fn rephrase(&self, req: &RephraseRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/rephrase", req).await
    }
    pub async fn monitor_create(&self, req: &MonitorCreateRequest) -> Result<serde_json::Value, Error> {
        self.post("/v1/monitor", req).await
    }
    pub async fn monitor_list(&self) -> Result<serde_json::Value, Error> {
        self.get("/v1/monitor").await
    }
    pub async fn monitor_get(&self, id: &str) -> Result<serde_json::Value, Error> {
        self.get(&format!("/v1/monitor/{id}")).await
    }
    pub async fn monitor_delete(&self, id: &str) -> Result<(), Error> {
        self.delete(&format!("/v1/monitor/{id}")).await
    }
    pub async fn list_models(&self) -> Result<serde_json::Value, Error> {
        self.get("/v1/models").await
    }
}

// ─── SSE parser ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SseEvent {
    pub event: String,
    pub data: serde_json::Value,
}

fn parse_sse_stream(
    stream: impl futures_util::Stream<Item = Result<bytes::Bytes, reqwest::Error>>,
) -> impl futures_util::Stream<Item = Result<SseEvent, Error>> {
    async_stream::stream! {
        let mut stream = std::pin::pin!(stream);
        let mut buf = String::new();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(Error::Http)?;
            buf.push_str(&String::from_utf8_lossy(&chunk));
            while let Some(idx) = buf.find("\n\n") {
                let raw: String = buf.drain(..idx + 2).collect();
                if let Some(evt) = parse_sse_block(&raw) {
                    yield Ok(evt);
                }
            }
        }
    }
}

fn parse_sse_block(raw: &str) -> Option<SseEvent> {
    let mut event_name: Option<String> = None;
    let mut data_payload: Option<String> = None;
    for line in raw.lines() {
        if let Some(rest) = line.strip_prefix("event:") {
            event_name = Some(rest.trim().to_string());
        } else if let Some(rest) = line.strip_prefix("data:") {
            let part = rest.trim_start();
            data_payload = Some(match data_payload {
                Some(prev) => prev + part,
                None => part.to_string(),
            });
        }
    }
    let data_payload = data_payload?;
    let data: serde_json::Value =
        serde_json::from_str(&data_payload).unwrap_or_else(|_| serde_json::Value::String(data_payload));
    let event = event_name
        .or_else(|| {
            data.as_object()
                .and_then(|m| m.get("event"))
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| "message".to_string());
    Some(SseEvent { event, data })
}

// ─── Request types ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SearchRequest {
    pub query: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub search_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub country: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub freshness: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub lang: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub domains: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub page: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub limit: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub denoise: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub expand: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub cluster: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub rerank: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ScrapeRequest {
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub format: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub main_content_only: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub include_images: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub include_links: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub stealth: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub proxy_country: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CrawlRequest {
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub max_depth: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub max_pages: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub format: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub stealth: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub use_sitemap: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub include_patterns: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")] pub exclude_patterns: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")] pub browser_profile: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AnswerRequest {
    pub query: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub stream: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub temperature: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub max_tokens: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub return_sources: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub return_images: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EmbedRequest {
    pub input: serde_json::Value, // string or [string]
    #[serde(skip_serializing_if = "Option::is_none")] pub model: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BrandRequest { pub url: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct DiffRequest {
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub previous_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub previous_content: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BatchRequest {
    pub urls: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub format: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MapRequest {
    pub domain_url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub url_limit: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub timeout: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub max_depth: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub include_subdomains: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")] pub ignore_sitemap: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MapsSearchRequest {
    pub query: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub limit: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")] pub language: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MapsReviewsRequest {
    pub google_url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub limit: Option<u32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TranscriptRequest {
    pub video_url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub lang: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct DocumentsRequest {
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub format: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TranslateRequest {
    pub text: serde_json::Value, // string or [string]
    pub target_lang: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub source_lang: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub formality: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub model: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct RephraseRequest {
    pub text: serde_json::Value,
    pub target_lang: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub style: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub tone: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub model: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct RouteRequest {
    pub query: String,
    pub targets: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub threshold: Option<f32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MonitorCreateRequest {
    pub kind: String,
    pub query: String,
    pub webhook_url: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub webhook_secret: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub frequency_seconds: Option<u32>,
}
