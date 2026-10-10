export const sdksContent = `
# SDKs officiels

RootAccess publie **9 SDKs officiels** sous une même ombrelle. Chacun encapsule les 19 endpoints avec types et primitives streaming idiomatiques pour son langage.

| SDK | Statut | Couverture | Streaming SSE | Installation |
| :--- | :--- | :--- | :--- | :--- |
| [TypeScript](/docs/sdks/typescript) | ✅ Stable | 19 / 19 | \`AsyncGenerator\` | \`npm install @rootaccess/sdk\` |
| [Python](/docs/sdks/python) | ✅ Stable | 19 / 19 | iterators sync + async | \`pip install rootaccess\` |
| [Rust](/docs/sdks/rust) | ✅ Stable | 19 / 19 | \`futures::Stream\` | \`cargo add rootaccess\` |
| [Go](/docs/sdks/go) | ✅ Stable | 19 / 19 | \`<-chan SseEvent\` | \`go get github.com/rootaccess/sdk-go\` |
| [Java](/docs/sdks/java) | 🟡 WIP | 5 / 19 | — | Maven \`io.rootaccess:rootaccess\` |
| [.NET / C#](/docs/sdks/dotnet) | 🟡 WIP | 5 / 19 | — | NuGet \`RootAccess.SDK\` |
| [PHP](/docs/sdks/php) | 🟡 WIP | 5 / 19 | — | \`composer require rootaccess/sdk\` |
| [Ruby](/docs/sdks/ruby) | 🟡 WIP | 5 / 19 | — | \`gem install rootaccess\` |
| [Elixir](/docs/sdks/elixir) | 🟡 WIP | 5 / 19 | — | \`{:rootaccess, "~> 0.1"}\` |

## Conventions communes

Les 9 SDKs partagent les mêmes conventions — connaître l'un revient à connaître tous les autres.

### Authentification

\`\`\`
client = new RootAccess("sk-ra-...")    → header : X-API-Key
client = new RootAccess("eyJhbGciOi...") → header : Authorization: Bearer
\`\`\`

Le SDK détecte automatiquement le format. Passez une clé API serveur (\`sk-ra-...\`) ou un JWT (\`eyJ...\`) — même constructeur.

### Convention HTTP

Chaque endpoint primitif est **POST + JSON body** (aligné Spider Cloud). Les SDKs sérialisent leurs requêtes typées automatiquement ; jamais d'URL ni de query string à construire.

### Streaming

\`/v1/crawl/stream\` et \`/v1/answer\` (avec \`stream: true\`) émettent des événements SSE. Les SDKs les exposent via la primitive la plus idiomatique de chaque langage :

| Langage | Primitive |
| :--- | :--- |
| TypeScript | \`for await (const ev of client.crawlStream({...}))\` |
| Python (async) | \`async for ev in client.crawl_stream(...)\` |
| Python (sync) | \`for ev in client.crawl_stream(...)\` |
| Rust | \`while let Some(ev) = stream.next().await\` |
| Go | \`for ev := range eventsCh { ... }\` |

### Gestion d'erreurs

Chaque SDK expose une classe d'erreur typée (\`RootAccessError\` en TS/.NET, \`RootAccessException\` en Java/PHP, enum \`Error\` en Rust/Go). Elles portent le status HTTP, le body brut, et (si présent) le code d'erreur structuré renvoyé par l'API.

## Couverture endpoints (SDKs Stable)

| # | Endpoint | Nom méthode |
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

## Licence

Les 9 SDKs sont sous licence MIT. Le code source vit sous [github.com/rootaccess](https://github.com/rootaccess).

## Votre langage n'est pas listé ?

La spec OpenAPI est publiée sur [\`https://rootaccess.io/v1/openapi.json\`](https://rootaccess.io/v1/openapi.json). Vous pouvez générer un client pour **n'importe quelle** toolchain compatible OpenAPI (openapi-generator, swagger-codegen, oapi-codegen, kiota, …) en attendant un SDK officiel.
`;
