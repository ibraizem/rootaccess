export const sdkTypescriptContent = `
# SDK TypeScript

SDK officiel RootAccess pour Node.js, Bun, Deno et bundlers modernes. Couvre les **19 endpoints** avec types TypeScript complets et streaming \`AsyncGenerator\`.

\`\`\`bash
npm install @rootaccess/sdk
# ou
bun add @rootaccess/sdk
\`\`\`

Source : [github.com/rootaccess/sdk-typescript](https://github.com/rootaccess) — MIT — Node 18+.

## Démarrage rapide

\`\`\`typescript
import { RootAccess } from "@rootaccess/sdk";

const client = new RootAccess("sk-ra-...");
// Les JWT marchent aussi : new RootAccess("eyJhbGciOi...")

const result = await client.search({
  query: "meilleurs restaurants Paris 11e",
  limit: 10,
});
console.log(result.sources);
\`\`\`

## Détection auth

Le constructeur choisit le bon header automatiquement :

| Préfixe clé | Header posé |
| :--- | :--- |
| \`sk-ra-...\` (clé API) | \`X-API-Key: <clé>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

\`crawlStream\` et \`answerStream\` renvoient un \`AsyncGenerator<SseEvent>\` itérable via \`for await\` :

\`\`\`typescript
for await (const event of client.crawlStream({
  url: "https://example.com",
  limit: 50,
})) {
  if (event.event === "page") {
    console.log("scraped:", event.data.url);
  }
  if (event.event === "done") {
    console.log("total:", event.data.count);
  }
}
\`\`\`

\`\`\`typescript
let answer = "";
for await (const ev of client.answerStream({ query: "Qu'est-ce que RootAccess ?" })) {
  if (ev.event === "chunk") {
    answer += ev.data.text;
    process.stdout.write(ev.data.text);
  }
  if (ev.event === "sources") console.log("sources:", ev.data);
}
\`\`\`

## Les 19 endpoints

\`\`\`typescript
// Search / Scrape / Map / Crawl
await client.search({ query, limit });
await client.scrape({ url });
await client.map({ url });
await client.crawl({ url, limit });

// Answer + Deep Research
await client.answer({ query, deep: true, search_context_size: "large" });

// Vidéo / Documents / Maps
await client.transcript({ video_url });
await client.documents({ url });
await client.mapsSearch({ query, location: "Paris, France" });
await client.mapsReviews({ place_id: "..." });
const job = await client.mapsJob({ query, location, max_pois: 200 });
await client.mapsJobStatus(job.job_id);

// Embeddings + classification
await client.embed({ input: ["hello", "world"] });
await client.route({ query: "transcribe this video" });

// Brand / Diff / Batch
await client.brand({ url });
await client.diff({ url, baseline_html });
await client.batch({ urls: ["...", "..."] });

// Translate / Rephrase
await client.translate({ text, target_lang: "es" });
await client.rephrase({ text, style: "formal" });

// Monitor CRUD
await client.monitorCreate({ url, frequency: "daily" });
await client.monitorList();
await client.monitorGet(id);
await client.monitorDelete(id);

// Découverte des modèles
await client.listModels();
\`\`\`

## Gestion d'erreurs

\`\`\`typescript
import { RootAccess, RootAccessError } from "@rootaccess/sdk";

try {
  await client.scrape({ url: "https://broken.example" });
} catch (err) {
  if (err instanceof RootAccessError) {
    console.error(err.status, err.body);
  } else {
    throw err;
  }
}
\`\`\`

## Configuration

\`\`\`typescript
const client = new RootAccess("sk-ra-...", {
  baseUrl: "https://rootaccess.io",   // défaut
  timeout: 60_000,                     // ms
  fetch: customFetchImpl,              // pour tests / SSR
});
\`\`\`
`;
