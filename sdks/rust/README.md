# rootaccess — Rust SDK

Official Rust SDK for [RootAccess](https://rootaccess.io).

```toml
[dependencies]
rootaccess = "0.1"
tokio = { version = "1", features = ["full"] }
```

## Quick start

```rust
use rootaccess::{Client, SearchRequest, AnswerRequest};
use futures_util::StreamExt;

#[tokio::main]
async fn main() -> Result<(), rootaccess::Error> {
    let ra = Client::new("sk-ra-...");

    // Sync search
    let results = ra.search(&SearchRequest {
        query: "restaurants paris 11".into(),
        limit: Some(10),
        ..Default::default()
    }).await?;
    println!("{}", serde_json::to_string_pretty(&results)?);

    // Streaming answer
    let mut stream = ra.answer_stream(&AnswerRequest {
        query: "How does Stripe handle subs?".into(),
        model: Some("rootaccess-fast".into()),
        ..Default::default()
    }).await?;
    while let Some(event) = stream.next().await {
        let event = event?;
        println!("[{}] {:?}", event.event, event.data);
    }
    Ok(())
}
```

## Auth

`Client::new("sk-ra-...")` → `X-API-Key`. JWT (`eyJ...`) → `Authorization: Bearer`. Détecté automatiquement.

## 19 endpoints

`search` · `scrape` · `crawl` / `crawl_stream` · `map` · `answer` / `answer_stream` · `transcript` · `documents` · `maps_search` / `maps_reviews` · `embed` · `route` · `brand` · `diff` · `batch` · `translate` · `rephrase` · `monitor_create` / `monitor_list` / `monitor_get` / `monitor_delete` · `list_models`

## License

MIT.
