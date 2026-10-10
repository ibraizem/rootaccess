export const sdkJavaContent = `
# SDK Java (WIP)

SDK officiel RootAccess pour Java 11+. Actuellement **5 / 19 endpoints** — couverture complète en cours.

\`\`\`xml
<dependency>
  <groupId>io.rootaccess</groupId>
  <artifactId>rootaccess</artifactId>
  <version>0.1.0</version>
</dependency>
\`\`\`

Source : [github.com/rootaccess/sdk-java](https://github.com/rootaccess) — MIT — utilise \`java.net.http.HttpClient\` (zéro dépendance externe).

## Démarrage rapide

\`\`\`java
import io.rootaccess.RootAccess;
import java.util.Map;

RootAccess client = new RootAccess("sk-ra-...");
// Les JWT marchent aussi : new RootAccess("eyJhbGciOi...")

String result = client.search(Map.of(
    "query", "meilleurs restaurants Paris 11e",
    "limit", 10
));
System.out.println(result);
\`\`\`

## Détection auth

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Endpoints implémentés

\`\`\`java
client.search(body);
client.scrape(body);
client.crawl(body);
client.answer(body);
client.embed(body);
\`\`\`

Toutes renvoient \`String\` (JSON brut). Utilisez Jackson ou Gson côté client pour désérialiser en records typés.

## Gestion d'erreurs

\`\`\`java
try {
    client.scrape(Map.of("url", "https://broken.example"));
} catch (RootAccessException e) {
    System.err.println("HTTP " + e.getStatus() + " : " + e.getBody());
}
\`\`\`

## Roadmap vers 19 / 19

Les 14 méthodes restantes (\`map\`, \`transcript\`, \`documents\`, \`mapsSearch\`, \`mapsReviews\`, \`mapsJob\`, \`route\`, \`brand\`, \`diff\`, \`batch\`, \`translate\`, \`rephrase\`, \`monitor*\`, \`listModels\`) arrivent. PRs bienvenues.

En attendant, voir les SDKs [TypeScript](/docs/sdks/typescript), [Python](/docs/sdks/python), [Rust](/docs/sdks/rust) ou [Go](/docs/sdks/go) pour le pattern complet, ou taper directement sur l'API HTTP brute.
`;
