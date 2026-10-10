export const sdkRustContent = `
# Rust SDK

Official RootAccess SDK for Rust. Covers all **19 endpoints** with strongly-typed request structs and a boxed \`Stream<Item = Result<SseEvent, Error>>\` for streaming.

\`\`\`bash
cargo add rootaccess
\`\`\`

Or in \`Cargo.toml\`:

\`\`\`toml
[dependencies]
rootaccess = "0.1"
tokio = { version = "1", features = ["full"] }
futures-util = "0.3"
\`\`\`

Source : [github.com/rootaccess/sdk-rust](https://github.com/rootaccess) — MIT — \`rust-version = "1.75"\`.

## Quick start

\`\`\`rust
use rootaccess::Client;

#[tokio::main]
async fn main() -> Result<(), rootaccess::Error> {
    let client = Client::new("sk-ra-...");
    // JWTs also work: Client::new("eyJhbGciOi...")

    let result = client
        .search(rootaccess::SearchRequest {
            query: "best restaurants paris 11e".into(),
            limit: Some(10),
            ..Default::default()
        })
        .await?;

    println!("{:#?}", result);
    Ok(())
}
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

\`crawl_stream\` and \`answer_stream\` return a \`Pin<Box<dyn Stream<Item = Result<SseEvent, Error>> + Send>>\`. Iterate with \`futures::StreamExt\`:

\`\`\`rust
use futures_util::StreamExt;

let mut stream = client.crawl_stream(rootaccess::CrawlRequest {
    url: "https://example.com".into(),
    limit: Some(50),
    ..Default::default()
});

while let Some(event) = stream.next().await {
    let ev = event?;
    if ev.event == "page" {
        println!("scraped: {:?}", ev.data);
    }
}
\`\`\`

## All 19 endpoints

Every method takes a strongly-typed request struct and returns a \`Result<serde_json::Value, Error>\` (or a typed response where stable):

\`\`\`rust
client.search(SearchRequest { query, limit, .. }).await?;
client.scrape(ScrapeRequest { url, .. }).await?;
client.map(MapRequest { url, .. }).await?;
client.crawl(CrawlRequest { url, limit, .. }).await?;
client.answer(AnswerRequest { query, deep: Some(true), .. }).await?;
client.transcript(TranscriptRequest { video_url, .. }).await?;
client.documents(DocumentsRequest { url, .. }).await?;
client.maps_search(MapsSearchRequest { query, location, .. }).await?;
client.maps_reviews(MapsReviewsRequest { place_id, .. }).await?;
client.maps_job(MapsJobRequest { query, location, .. }).await?;
client.maps_job_status(&job_id).await?;
client.embed(EmbedRequest { input, .. }).await?;
client.route(RouteRequest { query, .. }).await?;
client.brand(BrandRequest { url, .. }).await?;
client.diff(DiffRequest { url, baseline_html, .. }).await?;
client.batch(BatchRequest { urls, .. }).await?;
client.translate(TranslateRequest { text, target_lang, .. }).await?;
client.rephrase(RephraseRequest { text, style, .. }).await?;
client.monitor_create(MonitorCreateRequest { url, frequency, .. }).await?;
client.monitor_list().await?;
client.monitor_get(&id).await?;
client.monitor_delete(&id).await?;
client.list_models().await?;
\`\`\`

## Error handling

\`\`\`rust
match client.scrape(req).await {
    Ok(resp) => println!("{:?}", resp),
    Err(rootaccess::Error::Api { status, body }) => {
        eprintln!("API error {}: {}", status, body);
    }
    Err(rootaccess::Error::Http(e)) => eprintln!("HTTP transport: {}", e),
    Err(rootaccess::Error::Json(e)) => eprintln!("JSON decode: {}", e),
    Err(rootaccess::Error::Sse(msg)) => eprintln!("SSE parse: {}", msg),
}
\`\`\`

## Configuration

\`\`\`rust
let client = Client::new("sk-ra-...")
    .with_base_url("https://rootaccess.io")  // default
    .with_timeout(Duration::from_secs(60));
\`\`\`

## TLS

The SDK uses \`reqwest\` with the \`rustls-tls\` feature — no OpenSSL dependency. Works in slim Docker images and Alpine without extra packages.
`;
