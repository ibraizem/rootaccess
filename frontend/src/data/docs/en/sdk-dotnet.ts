export const sdkDotnetContent = `
# .NET / C# SDK (WIP)

Official RootAccess SDK for .NET 8+. Currently **5 / 19 endpoints** — full coverage in progress.

\`\`\`bash
dotnet add package RootAccess.SDK --version 0.1.0
\`\`\`

Source : [github.com/rootaccess/sdk-dotnet](https://github.com/rootaccess) — MIT — uses \`HttpClient\` + \`System.Text.Json\`.

## Quick start

\`\`\`csharp
using RootAccess;

var client = new RootAccessClient("sk-ra-...");
// JWTs also work: new RootAccessClient("eyJhbGciOi...")

var result = await client.SearchAsync(new {
    query = "best restaurants paris 11e",
    limit = 10
});
Console.WriteLine(result);
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Implemented endpoints

\`\`\`csharp
await client.SearchAsync(body);
await client.ScrapeAsync(body);
await client.CrawlAsync(body);
await client.AnswerAsync(body);
await client.EmbedAsync(body);
\`\`\`

All return \`JsonElement\`. Use \`System.Text.Json\` to deserialize into your own DTOs.

## Error handling

\`\`\`csharp
try {
    await client.ScrapeAsync(new { url = "https://broken.example" });
} catch (RootAccessException ex) {
    Console.Error.WriteLine($"HTTP {ex.Status}: {ex.Body}");
}
\`\`\`

## Roadmap to 19 / 19

The remaining 14 methods (\`MapAsync\`, \`TranscriptAsync\`, \`DocumentsAsync\`, \`MapsSearchAsync\`, \`MapsReviewsAsync\`, \`MapsJobAsync\`, \`RouteAsync\`, \`BrandAsync\`, \`DiffAsync\`, \`BatchAsync\`, \`TranslateAsync\`, \`RephraseAsync\`, \`Monitor*Async\`, \`ListModelsAsync\`) are coming. PRs welcome.

Until then, see the [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) or [Go](/docs/sdks/go) SDKs for the full pattern.

## Dependency injection

Register the client as a singleton in your \`Program.cs\`:

\`\`\`csharp
builder.Services.AddSingleton(_ => new RootAccessClient(builder.Configuration["RootAccess:ApiKey"]));
\`\`\`

The client is thread-safe — share one instance across the whole application.
`;
