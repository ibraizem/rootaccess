export const sdkJavaContent = `
# Java SDK (WIP)

Official RootAccess SDK for Java 11+. Currently **5 / 19 endpoints** — full coverage in progress.

\`\`\`xml
<dependency>
  <groupId>io.rootaccess</groupId>
  <artifactId>rootaccess</artifactId>
  <version>0.1.0</version>
</dependency>
\`\`\`

Source : [github.com/rootaccess/sdk-java](https://github.com/rootaccess) — MIT — uses \`java.net.http.HttpClient\` (no external deps).

## Quick start

\`\`\`java
import io.rootaccess.RootAccess;
import java.util.Map;

RootAccess client = new RootAccess("sk-ra-...");
// JWTs also work: new RootAccess("eyJhbGciOi...")

String result = client.search(Map.of(
    "query", "best restaurants paris 11e",
    "limit", 10
));
System.out.println(result);
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Implemented endpoints

\`\`\`java
client.search(body);
client.scrape(body);
client.crawl(body);
client.answer(body);
client.embed(body);
\`\`\`

All return \`String\` (raw JSON response). Use Jackson or Gson on your side to deserialize into typed records.

## Error handling

\`\`\`java
try {
    client.scrape(Map.of("url", "https://broken.example"));
} catch (RootAccessException e) {
    System.err.println("HTTP " + e.getStatus() + ": " + e.getBody());
}
\`\`\`

## Roadmap to 19 / 19

The remaining 14 methods (\`map\`, \`transcript\`, \`documents\`, \`mapsSearch\`, \`mapsReviews\`, \`mapsJob\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor*\`, \`listModels\`) are coming. PRs welcome.

Until then, see the [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) or [Go](/docs/sdks/go) SDKs for the full pattern, or hit the raw HTTP API directly.
`;
