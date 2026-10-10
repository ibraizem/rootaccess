export const sdksContent = `
# Official SDKs

RootAccess ships **9 official SDKs** under one umbrella. Each one wraps the same 19 endpoints with idiomatic types and streaming primitives for its language.

| SDK | Status | Coverage | Streaming SSE | Install |
| :--- | :--- | :--- | :--- | :--- |
| [TypeScript](/docs/sdks/typescript) | ✅ Stable | 19 / 19 | \`AsyncGenerator\` | \`npm install @rootaccess/sdk\` |
| [Python](/docs/sdks/python) | ✅ Stable | 19 / 19 | sync + async iterators | \`pip install rootaccess\` |
| [Rust](/docs/sdks/rust) | ✅ Stable | 19 / 19 | \`futures::Stream\` | \`cargo add rootaccess\` |
| [Go](/docs/sdks/go) | ✅ Stable | 19 / 19 | \`<-chan SseEvent\` | \`go get github.com/rootaccess/sdk-go\` |
| [Java](/docs/sdks/java) | 🟡 WIP | 5 / 19 | — | Maven \`io.rootaccess:rootaccess\` |
| [.NET / C#](/docs/sdks/dotnet) | 🟡 WIP | 5 / 19 | — | NuGet \`RootAccess.SDK\` |
| [PHP](/docs/sdks/php) | 🟡 WIP | 5 / 19 | — | \`composer require rootaccess/sdk\` |
| [Ruby](/docs/sdks/ruby) | 🟡 WIP | 5 / 19 | — | \`gem install rootaccess\` |
| [Elixir](/docs/sdks/elixir) | 🟡 WIP | 5 / 19 | — | \`{:rootaccess, "~> 0.1"}\` |

## Common conventions

All 9 SDKs share the same conventions — once you know one, you know them all.

### Authentication

\`\`\`
client = new RootAccess("sk-ra-...")    → header: X-API-Key
client = new RootAccess("eyJhbGciOi...") → header: Authorization: Bearer
\`\`\`

The SDK detects the key format automatically. Pass a server-issued API key (\`sk-ra-...\`) or a JWT (\`eyJ...\`) — same constructor.

### HTTP convention

Every primitive endpoint is **POST + JSON body** (Spider Cloud aligned). The SDKs serialise their typed requests automatically; you never build URLs or query strings.

### Streaming

\`/v1/crawl/stream\` and \`/v1/answer\` (with \`stream: true\`) emit SSE events. The SDKs expose them via the most idiomatic primitive in each language:

| Language | Primitive |
| :--- | :--- |
| TypeScript | \`for await (const ev of client.crawlStream({...}))\` |
| Python (async) | \`async for ev in client.crawl_stream(...)\` |
| Python (sync) | \`for ev in client.crawl_stream(...)\` |
| Rust | \`while let Some(ev) = stream.next().await\` |
| Go | \`for ev := range eventsCh { ... }\` |

### Error handling

Every SDK exposes a typed error class (\`RootAccessError\` in TS/.NET, \`RootAccessException\` in Java/PHP, \`Error\` enum in Rust/Go). Errors carry the HTTP status, the raw response body, and (where present) the structured error code from the API.

## Endpoint coverage (Stable SDKs)

| # | Endpoint | Method name |
| :---: | :--- | :--- |
| 1 | \`POST /v1/search\` | \`search\` |
| 2 | \`POST /v1/scrape\` | \`scrape\` |
| 3 | \`POST /v1/crawl\` | \`crawl\` |
| 4 | \`POST /v1/crawl/stream\` | \`crawlStream\` |
| 5 | \`POST /v1/map\` | \`map\` |
| 6 | \`POST /v1/answer\` | \`answer\` |
| 7 | \`POST /v1/answer\` (stream) | \`answerStream\` |
| 8 | \`POST /v1/transcript\` | \`transcript\` |
| 9 | \`POST /v1/documents/parse\` | \`documents\` |
| 10 | \`POST /v1/maps/search\` | \`mapsSearch\` |
| 11 | \`POST /v1/maps/reviews\` | \`mapsReviews\` |
| 12 | \`POST /v1/maps/jobs\` | \`mapsJob\` |
| 13 | \`POST /v1/embed\` | \`embed\` |
| 14 | \`POST /v1/route/classify\` | \`route\` |
| 15 | \`POST /v1/brand\` | \`brand\` |
| 16 | \`POST /v1/diff\` | \`diff\` |
| 17 | \`POST /v1/batch\` | \`batch\` |
| 18 | \`POST /v1/translate\` | \`translate\` |
| 19 | \`POST /v1/rephrase\` | \`rephrase\` |
| — | \`POST/GET/DELETE /v1/monitor[/:id]\` | \`monitorCreate\` / \`monitorList\` / \`monitorGet\` / \`monitorDelete\` |
| — | \`GET /v1/models\` | \`listModels\` |

## License

All 9 SDKs are MIT-licensed. The source lives under [github.com/rootaccess](https://github.com/rootaccess).

## Don't see your language?

The OpenAPI spec is published at [\`https://rootaccess.io/v1/openapi.json\`](https://rootaccess.io/v1/openapi.json). You can generate a client for **any** OpenAPI-supporting toolchain (openapi-generator, swagger-codegen, oapi-codegen, kiota, …) until an official SDK lands.
`;
