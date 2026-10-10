export const sdkTypescriptContent = `
# TypeScript SDK

Official RootAccess SDK for Node.js, Bun, Deno and modern bundlers. Covers all **19 endpoints** with full TypeScript types and \`AsyncGenerator\` streaming.

\`\`\`bash
npm install @rootaccess/sdk
# or
bun add @rootaccess/sdk
\`\`\`

Source : [github.com/rootaccess/sdk-typescript](https://github.com/rootaccess) — MIT — Node 18+.

## Quick start

\`\`\`typescript
import { RootAccess } from "@rootaccess/sdk";

const client = new RootAccess("sk-ra-...");
// JWTs also work: new RootAccess("eyJhbGciOi...")

const result = await client.search({
  query: "best restaurants paris 11e",
  limit: 10,
});
console.log(result.sources);
\`\`\`

## Auth detection

The constructor picks the right header automatically:

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

Both \`crawlStream\` and \`answerStream\` return an \`AsyncGenerator<SseEvent>\` so you can iterate with \`for await\`:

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
for await (const ev of client.answerStream({ query: "What is RootAccess?" })) {
  if (ev.event === "chunk") {
    answer += ev.data.text;
    process.stdout.write(ev.data.text);
  }
  if (ev.event === "sources") console.log("sources:", ev.data);
}
\`\`\`

## All 19 endpoints

\`\`\`typescript
// Search / Scrape / Map / Crawl
await client.search({ query, limit });
await client.scrape({ url });
await client.map({ url });
await client.crawl({ url, limit });

// Answer + Deep Research
await client.answer({ query, deep: true, search_context_size: "large" });

// Video / Documents / Maps API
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

// Model discovery
await client.listModels();
\`\`\`

## Error handling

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
  baseUrl: "https://rootaccess.io",   // default
  timeout: 60_000,                     // ms
  fetch: customFetchImpl,              // for tests / SSR
});
\`\`\`
`;
