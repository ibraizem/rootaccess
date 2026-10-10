# RootAccess — Official SDKs

Mono-repo des SDKs officiels [RootAccess](https://rootaccess.io). Tous suivent
le même pattern : 1 client, méthodes par endpoint, support POST/JSON + streaming
SSE pour `crawl_stream` et `answer_stream`.

| SDK | Statut | Couverture endpoints | Streaming SSE | Package manager |
|---|---|---|---|---|
| **[typescript/](./typescript/)** | ✅ Stable | 19 / 19 | ✅ AsyncGenerator | `npm install @rootaccess/sdk` |
| **[python/](./python/)** | ✅ Stable | 19 / 19 | ✅ sync + async iterators | `pip install rootaccess` |
| **[rust/](./rust/)** | ✅ Stable | 19 / 19 | ✅ futures::Stream | `cargo add rootaccess` |
| **[go/](./go/)** | ✅ Stable | 19 / 19 | ✅ channel `<-chan SseEvent` | `go get github.com/rootaccess/sdk-go` |
| **[java/](./java/)** | 🟡 WIP | 5 / 19 | ❌ | Maven Central `io.rootaccess:rootaccess` |
| **[dotnet/](./dotnet/)** | 🟡 WIP | 5 / 19 | ❌ | NuGet `RootAccess.SDK` |
| **[php/](./php/)** | 🟡 WIP | 5 / 19 | ❌ | `composer require rootaccess/sdk` |
| **[ruby/](./ruby/)** | 🟡 WIP | 5 / 19 | ❌ | `gem install rootaccess` |
| **[elixir/](./elixir/)** | 🟡 WIP | 5 / 19 | ❌ | `{:rootaccess, "~> 0.1"}` |

## 19 endpoints couverts (SDKs stable)

| # | Endpoint | Méthode SDK (camelCase) |
|---|---|---|
| 1 | `POST /v1/search` | `search` |
| 2 | `POST /v1/scrape` | `scrape` |
| 3-4 | `POST /v1/crawl[/stream]` | `crawl` / `crawlStream` |
| 5 | `POST /v1/map` | `map` |
| 6-7 | `POST /v1/answer` (sync + SSE) | `answer` / `answerStream` |
| 8 | `POST /v1/transcript` | `transcript` |
| 9 | `POST /v1/documents/parse` | `documents` |
| 10-12 | `POST /v1/maps/{search,reviews,jobs}` | `mapsSearch` / `mapsReviews` / `mapsJob` |
| 13 | `POST /v1/embed` | `embed` |
| 14 | `POST /v1/route/classify` | `route` |
| 15 | `POST /v1/brand` | `brand` |
| 16 | `POST /v1/diff` | `diff` |
| 17 | `POST /v1/batch` | `batch` |
| 18 | `POST /v1/translate` | `translate` |
| 19 | `POST /v1/rephrase` | `rephrase` |
| — | `POST/GET/DELETE /v1/monitor[/:id]` | `monitorCreate` / `monitorList` / `monitorGet` / `monitorDelete` |
| — | `GET /v1/models` | `listModels` |

## Convention d'authentification (identique sur tous les SDKs)

```
Client(apiKey="sk-ra-...")    → header: X-API-Key
Client(apiKey="eyJhbGciOi...") → header: Authorization: Bearer
```

Détection automatique du préfixe.

## Convention HTTP (Spider Cloud aligned)

Tous les endpoints sont **POST + JSON body**. Streaming via SSE `Content-Type: text/event-stream`.

## Publication (CI)

Chaque SDK doit être publié manuellement sur son registre depuis son dossier.
Les workflows CI (à venir) automatiseront le release sur push de tag `vX.Y.Z`.

## License

Tous les SDKs : MIT.
