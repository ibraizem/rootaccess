# rootaccess-java — Java SDK (WIP)

Official Java SDK for [RootAccess](https://rootaccess.io). **Status : v0.1, 5 endpoints couverts (search/scrape/crawl/answer/embed). Reste 14 endpoints à implémenter (PRs welcome).**

Java 17+. Maven Central : `io.rootaccess:rootaccess:0.1.0`.

## Quick start

```java
import io.rootaccess.RootAccess;
import io.rootaccess.types.SearchRequest;

var client = new RootAccess("sk-ra-...");
var result = client.search(SearchRequest.builder().query("restaurants paris 11").limit(10).build());
System.out.println(result);
```

## Endpoints à implémenter

Encore à ajouter sur le pattern existant (`SearchRequest` → `search()`) :
`scrape` `crawl` `map` `answer` (`/stream`) `transcript` `documents` `mapsSearch` `mapsReviews` `embed` `route` `brand` `diff` `batch` `translate` `rephrase` `monitor*` `listModels`

Voir SDK TypeScript / Python / Rust / Go pour le pattern complet.

## License

MIT.
