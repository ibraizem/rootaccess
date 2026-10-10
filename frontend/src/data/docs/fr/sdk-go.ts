export const sdkGoContent = `
# SDK Go

SDK officiel RootAccess pour Go 1.21+. Couvre les **19 endpoints** avec options fonctionnelles idiomatiques et streaming SSE par channels.

\`\`\`bash
go get github.com/rootaccess/sdk-go
\`\`\`

Source : [github.com/rootaccess/sdk-go](https://github.com/rootaccess) — MIT.

## Démarrage rapide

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
    // Les JWT marchent aussi : rootaccess.New("eyJhbGciOi...")

    body, err := client.Search(context.Background(), map[string]any{
        "query": "meilleurs restaurants Paris 11e",
        "limit": 10,
    })
    if err != nil {
        log.Fatal(err)
    }
    fmt.Println(string(body))
}
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

\`CrawlStream\` et \`AnswerStream\` renvoient deux channels : events et errors. Itérer sur events puis vérifier errors après :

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

Annuler le \`ctx\` arrête le stream proprement.

## Les 19 endpoints

Chaque méthode prend \`ctx\` et un body \`map[string]any\` (ou un struct typé), renvoie \`json.RawMessage\` pour flexibilité maximale :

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

## Gestion d'erreurs

\`\`\`go
body, err := client.Scrape(ctx, map[string]any{"url": "..."})
if err != nil {
    var apiErr *rootaccess.APIError
    if errors.As(err, &apiErr) {
        log.Printf("API %d : %s", apiErr.Status, apiErr.Body)
    } else {
        log.Print("transport error :", err)
    }
}
\`\`\`

## Configuration

\`\`\`go
client := rootaccess.New(
    "sk-ra-...",
    rootaccess.WithBaseURL("https://rootaccess.io"),  // défaut
    rootaccess.WithTimeout(60 * time.Second),
    rootaccess.WithHTTPClient(customClient),
)
\`\`\`

## Sûreté goroutines

\`Client\` est safe à partager entre goroutines. Chaque requête utilise le connection pool partagé de \`net/http\`. Pas de mutation d'état interne au-delà du \`*http.Client\` sous-jacent.
`;
