export const sdkRustContent = `
# SDK Rust

SDK officiel RootAccess pour Rust. Couvre les **19 endpoints** avec structs de requête fortement typés et un \`Stream<Item = Result<SseEvent, Error>>\` boxé pour le streaming.

\`\`\`bash
cargo add rootaccess
\`\`\`

Ou dans \`Cargo.toml\` :

\`\`\`toml
[dependencies]
rootaccess = "0.1"
tokio = { version = "1", features = ["full"] }
futures-util = "0.3"
\`\`\`

Source : [github.com/rootaccess/sdk-rust](https://github.com/rootaccess) — MIT — \`rust-version = "1.75"\`.

## Démarrage rapide

\`\`\`rust
use rootaccess::Client;

#[tokio::main]
async fn main() -> Result<(), rootaccess::Error> {
    let client = Client::new("sk-ra-...");
    // Les JWT marchent aussi : Client::new("eyJhbGciOi...")

    let result = client
        .search(rootaccess::SearchRequest {
            query: "meilleurs restaurants Paris 11e".into(),
            limit: Some(10),
            ..Default::default()
        })
        .await?;

    println!("{:#?}", result);
    Ok(())
}
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

\`crawl_stream\` et \`answer_stream\` renvoient un \`Pin<Box<dyn Stream<Item = Result<SseEvent, Error>> + Send>>\`. Itérer via \`futures::StreamExt\` :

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

## Les 19 endpoints

Chaque méthode prend un struct de requête typé et renvoie un \`Result<serde_json::Value, Error>\` (ou une réponse typée quand stabilisée) :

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

## Gestion d'erreurs

\`\`\`rust
match client.scrape(req).await {
    Ok(resp) => println!("{:?}", resp),
    Err(rootaccess::Error::Api { status, body }) => {
        eprintln!("API error {} : {}", status, body);
    }
    Err(rootaccess::Error::Http(e)) => eprintln!("HTTP transport : {}", e),
    Err(rootaccess::Error::Json(e)) => eprintln!("JSON decode : {}", e),
    Err(rootaccess::Error::Sse(msg)) => eprintln!("SSE parse : {}", msg),
}
\`\`\`

## Configuration

\`\`\`rust
let client = Client::new("sk-ra-...")
    .with_base_url("https://rootaccess.io")  // défaut
    .with_timeout(Duration::from_secs(60));
\`\`\`

## TLS

Le SDK utilise \`reqwest\` avec la feature \`rustls-tls\` — pas de dépendance OpenSSL. Fonctionne dans des images Docker slim et Alpine sans paquets supplémentaires.
`;
