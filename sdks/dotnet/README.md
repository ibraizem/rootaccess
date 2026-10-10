# RootAccess.SDK — .NET / C# SDK (WIP)

Official .NET SDK for [RootAccess](https://rootaccess.io). **Status : v0.1, 5 endpoints (PRs welcome).**

`.NET 8+`. NuGet : `RootAccess.SDK 0.1.0`.

## Quick start

```csharp
using RootAccess;

var client = new RootAccessClient("sk-ra-...");
var result = await client.SearchAsync(new { query = "restaurants paris 11", limit = 10 });
Console.WriteLine(result);
```

## Endpoints

5 implémentés : `SearchAsync` `ScrapeAsync` `CrawlAsync` `AnswerAsync` `EmbedAsync`. Reste 14 — voir SDKs TS/Python/Rust/Go pour le pattern.

## License

MIT.
