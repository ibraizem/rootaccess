export const sdkGoContent = `
# Go SDK

Official RootAccess SDK for Go 1.21+. Covers all **19 endpoints** with idiomatic functional options and channel-based SSE streaming.

\`\`\`bash
go get github.com/rootaccess/sdk-go
\`\`\`

Source : [github.com/rootaccess/sdk-go](https://github.com/rootaccess) — MIT.

## Quick start

\`\`\`go
package main

import (
    "context"
    "fmt"
    "log"

    rootaccess "github.com/rootaccess/sdk-go"
)

func main() {
    client := rootaccess.New("sk-ra-...")
    // JWTs also work: rootaccess.New("eyJhbGciOi...")

    body, err := client.Search(context.Background(), map[string]any{
        "query": "best restaurants paris 11e",
        "limit": 10,
    })
    if err != nil {
        log.Fatal(err)
    }
    fmt.Println(string(body))
}
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

\`CrawlStream\` and \`AnswerStream\` return two channels: events and errors. Range over the events channel and check the errors channel after:

\`\`\`go
ctx, cancel := context.WithCancel(context.Background())
defer cancel()

events, errs := client.CrawlStream(ctx, map[string]any{
    "url":   "https://example.com",
    "limit": 50,
})

for ev := range events {
    if ev.Event == "page" {
        fmt.Println("scraped:", ev.Data["url"])
    }
}

if err := <-errs; err != nil {
    log.Println("stream error:", err)
}
\`\`\`

Cancel the \`ctx\` to abort the stream cleanly.

## All 19 endpoints

Every method takes \`ctx\` and a body \`map[string]any\` (or a typed struct), returns \`json.RawMessage\` for max flexibility:

\`\`\`go
client.Search(ctx, body)
client.Scrape(ctx, body)
client.Map(ctx, body)
client.Crawl(ctx, body)
client.Answer(ctx, body)
client.Transcript(ctx, body)
client.Documents(ctx, body)
client.MapsSearch(ctx, body)
client.MapsReviews(ctx, body)
client.MapsJob(ctx, body)
client.MapsJobStatus(ctx, jobID)
client.Embed(ctx, body)
client.Route(ctx, body)
client.Brand(ctx, body)
client.Diff(ctx, body)
client.Batch(ctx, body)
client.Translate(ctx, body)
client.Rephrase(ctx, body)
client.MonitorCreate(ctx, body)
client.MonitorList(ctx)
client.MonitorGet(ctx, id)
client.MonitorDelete(ctx, id)
client.ListModels(ctx)
\`\`\`

## Error handling

\`\`\`go
body, err := client.Scrape(ctx, map[string]any{"url": "..."})
if err != nil {
    var apiErr *rootaccess.APIError
    if errors.As(err, &apiErr) {
        log.Printf("API %d: %s", apiErr.Status, apiErr.Body)
    } else {
        log.Print("transport error:", err)
    }
}
\`\`\`

## Configuration

\`\`\`go
client := rootaccess.New(
    "sk-ra-...",
    rootaccess.WithBaseURL("https://rootaccess.io"),  // default
    rootaccess.WithTimeout(60 * time.Second),
    rootaccess.WithHTTPClient(customClient),
)
\`\`\`

## Goroutine safety

\`Client\` is safe to share across goroutines. Each request uses \`net/http\`'s shared connection pool. No internal state mutation beyond the underlying \`*http.Client\`.
`;
