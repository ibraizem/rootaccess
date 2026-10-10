# @rootaccess/sdk — TypeScript SDK

Official TypeScript / JavaScript SDK for [RootAccess](https://rootaccess.io) — Web search, scrape, crawl, answer (RAG), embeddings, brand identity, diff, batch, monitoring, and more — all behind a single OpenAPI-compat HTTP layer.

```bash
npm install @rootaccess/sdk
# or
bun add @rootaccess/sdk
pnpm add @rootaccess/sdk
```

## Quick start

```ts
import { RootAccess } from '@rootaccess/sdk';

const ra = new RootAccess({ apiKey: process.env.ROOTACCESS_API_KEY! });

// 1. Web search (multi-engine, dedup, rerank cosine BGE-m3 in pro mode)
const results = await ra.search({ query: 'restaurants paris 11', limit: 10 });

// 2. Scrape any URL → clean markdown (webclaw → obscura fallback for SPA)
const scraped = await ra.scrape({ url: 'https://stripe.com/pricing', format: 'markdown' });

// 3. Multi-page crawl with SSE streaming
for await (const event of ra.crawlStream({ url: 'https://example.com', max_pages: 50 })) {
  console.log(event.event, event.data);
}

// 4. RAG answer with sources (streaming)
for await (const event of ra.answerStream({
  query: 'How does Stripe handle subscriptions?',
  model: 'rootaccess-fast',
})) {
  if (event.event === 'sources') console.log('Sources:', event.data);
  if (event.event === 'chunk') process.stdout.write(event.data.text);
}

// 5. Embeddings (BGE-m3 multilingue, 1024-dim, compat OpenAI)
const { data } = await ra.embed({ input: ['hello world', 'bonjour le monde'] });
console.log(data[0].embedding); // float[]

// 6. Brand identity (logo / colors / fonts / OG)
const brand = await ra.brand({ url: 'https://stripe.com' });
console.log(brand.colors, brand.fonts);

// 7. Diff (snapshot vs URL/text)
const diff = await ra.diff({
  url: 'https://stripe.com/pricing',
  previous_url: 'https://web.archive.org/web/20250101/https://stripe.com/pricing',
});

// 8. Batch (1 call → up to 50 URLs in parallel)
const batch = await ra.batch({ urls: ['url1', 'url2', 'url3'] });

// 9. Monitor (CRUD)
const monitor = await ra.monitorCreate({
  kind: 'scrape',
  query: 'https://competitor.com/pricing',
  webhook_url: 'https://hooks.slack.com/services/...',
  frequency_seconds: 3600,
});
```

## All 19 endpoints

| Method | Endpoint | Use |
|---|---|---|
| `search` | POST /v1/search | Multi-engine web search + dedup + rerank |
| `scrape` | POST /v1/scrape | Any URL → clean markdown / text / HTML |
| `crawl` / `crawlStream` | POST /v1/crawl[/stream] | BFS multi-pages (spider) |
| `map` | POST /v1/map | Sitemap discovery (URL list only) |
| `answer` / `answerStream` | POST /v1/answer | RAG search + LLM synthèse |
| `transcript` | POST /v1/transcript | YouTube/video transcript |
| `documents` | POST /v1/documents/parse | PDF / Office / HTML → markdown |
| `mapsSearch` / `mapsReviews` / `mapsJob` | POST /v1/maps/* | Google Maps POIs + reviews |
| `embed` | POST /v1/embed | BGE-m3 multilingue (1024-dim) |
| `route` | POST /v1/route/classify | Zero-shot classification cosine |
| `brand` | POST /v1/brand | Logo + colors + fonts + OG + social |
| `diff` | POST /v1/diff | Compare 2 snapshots (URL vs URL / text) |
| `batch` | POST /v1/batch | Up to 50 URLs parallel |
| `translate` | POST /v1/translate | 30+ langs, local + remote |
| `rephrase` | POST /v1/rephrase | 6 styles × 5 tones |
| `monitor*` | POST/GET/DELETE /v1/monitor | URL/query monitoring + webhook |
| `listModels` | GET /v1/models | Available local + remote models |

## Authentication

Pass an API key (`sk-ra-...`) or a JWT (`eyJ...`) — the SDK picks the right header automatically (`X-API-Key` vs `Authorization: Bearer`).

```ts
new RootAccess({ apiKey: 'sk-ra-...' });        // → X-API-Key
new RootAccess({ apiKey: 'eyJhbGciOi...' });    // → Authorization: Bearer
```

## Error handling

```ts
import { RootAccess, RootAccessError } from '@rootaccess/sdk';

try {
  await ra.scrape({ url: 'https://example.com' });
} catch (err) {
  if (err instanceof RootAccessError) {
    console.error(`[${err.status}] ${err.code}: ${err.message}`);
    if (err.status === 402) {
      // Insufficient credits — top up via Dashboard
    } else if (err.status === 429) {
      // Rate limited — retry with backoff
    }
  }
}
```

## License

MIT. Built by the RootAccess team. Issues: https://github.com/rootaccess/api/issues
