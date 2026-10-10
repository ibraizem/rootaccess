# rootaccess-go — Go SDK

Official Go SDK for [RootAccess](https://rootaccess.io).

```bash
go get github.com/rootaccess/sdk-go
```

## Quick start

```go
package main

import (
    "context"
    "encoding/json"
    "fmt"
    rootaccess "github.com/rootaccess/sdk-go"
)

func main() {
    ctx := context.Background()
    client := rootaccess.New("sk-ra-...")

    // Sync
    res, err := client.Search(ctx, rootaccess.SearchRequest{Query: "restaurants paris 11", Limit: 10})
    if err != nil { panic(err) }
    fmt.Println(string(res))

    // Streaming
    events, errs := client.AnswerStream(ctx, rootaccess.AnswerRequest{
        Query: "How does Stripe handle subs?",
        Model: "rootaccess-fast",
    })
    for ev := range events {
        var payload map[string]any
        _ = json.Unmarshal(ev.Data, &payload)
        fmt.Printf("[%s] %v\n", ev.Event, payload)
    }
    for err := range errs {
        if err != nil { panic(err) }
    }
}
```

## Authentication

`rootaccess.New("sk-ra-...")` → `X-API-Key`. JWT (`eyJ...`) → `Authorization: Bearer`. Auto-detect.

## 19 endpoints

`Search` · `Scrape` · `Crawl` / `CrawlStream` · `Map` · `Answer` / `AnswerStream` · `Transcript` · `Documents` · `MapsSearch` / `MapsReviews` · `Embed` · `Route` · `Brand` · `Diff` · `Batch` · `Translate` · `Rephrase` · `MonitorCreate` / `MonitorList` / `MonitorGet` / `MonitorDelete` · `ListModels`

## License

MIT.
