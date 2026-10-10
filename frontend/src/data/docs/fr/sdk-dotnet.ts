export const sdkDotnetContent = `
# SDK .NET / C# (WIP)

SDK officiel RootAccess pour .NET 8+. Actuellement **5 / 19 endpoints** — couverture complète en cours.

\`\`\`bash
dotnet add package RootAccess.SDK --version 0.1.0
\`\`\`

Source : [github.com/rootaccess/sdk-dotnet](https://github.com/rootaccess) — MIT — utilise \`HttpClient\` + \`System.Text.Json\`.

## Démarrage rapide

\`\`\`csharp
using RootAccess;

var client = new RootAccessClient("sk-ra-...");
// Les JWT marchent aussi : new RootAccessClient("eyJhbGciOi...")

var result = await client.SearchAsync(new {
    query = "meilleurs restaurants Paris 11e",
    limit = 10
});
Console.WriteLine(result);
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Endpoints implémentés

\`\`\`csharp
await client.SearchAsync(body);
await client.ScrapeAsync(body);
await client.CrawlAsync(body);
await client.AnswerAsync(body);
await client.EmbedAsync(body);
\`\`\`

Toutes renvoient \`JsonElement\`. Utilisez \`System.Text.Json\` pour désérialiser en DTOs propres.

## Gestion d'erreurs

\`\`\`csharp
try {
    await client.ScrapeAsync(new { url = "https://broken.example" });
} catch (RootAccessException ex) {
    Console.Error.WriteLine($"HTTP {ex.Status} : {ex.Body}");
}
\`\`\`

## Roadmap vers 19 / 19

Les 14 méthodes restantes (\`MapAsync\`, \`TranscriptAsync\`, \`DocumentsAsync\`, \`MapsSearchAsync\`, \`MapsReviewsAsync\`, \`MapsJobAsync\`, \`RouteAsync\`, \`BrandAsync\`, \`DiffAsync\`, \`BatchAsync\`, \`TranslateAsync\`, \`RephraseAsync\`, \`Monitor*Async\`, \`ListModelsAsync\`) arrivent. PRs bienvenues.

En attendant, voir les SDKs [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) ou [Go](/docs/sdks/go) pour le pattern complet.

## Injection de dépendances

Enregistrer le client comme singleton dans \`Program.cs\` :

\`\`\`csharp
builder.Services.AddSingleton(_ => new RootAccessClient(builder.Configuration["RootAccess:ApiKey"]));
\`\`\`

Le client est thread-safe — partagez une instance unique pour toute l'application.
`;
