export const batchApiContent = `
# Batch API

The **Batch API** scrapes 1–50 URLs in a single request, in parallel, and returns one response with all results. No per-URL round-trips, no need to manage concurrency client-side.

For BFS exploration of a single site, use [Crawl](/docs/crawl). For independent URLs (e.g., a list of competitor homepages), Batch is the right primitive.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/batch" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "urls": [
      "https://stripe.com",
      "https://anthropic.com",
      "https://vercel.com"
    ],
    "format": "markdown"
  }'
\`\`\`

\`\`\`python
import requests

urls = open("competitors.txt").read().splitlines()  # one URL per line
r = requests.post(
    "https://rootaccess.io/v1/batch",
    headers={"Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json"},
    json={"urls": urls[:50], "format": "markdown"},
)
for result in r.json()["results"]:
    print(result["url"], "→", result["status"])
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`urls\` | string[] | required | List of **1–50 URLs** to scrape. Each must be absolute and resolve to a public IP. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`text\`, or \`html\`. Applies to every URL in the batch. |

## Response

\`\`\`json
{
  "total_requested": 3,
  "successes": 3,
  "failures": 0,
  "results": [
    {
      "url": "https://stripe.com",
      "status": "success",
      "content": "# Stripe\\nFinancial infrastructure for the internet...",
      "metadata": { "title": "Stripe | Payments...", "fetched_at": "2026-05-18T12:34:56Z" }
    },
    {
      "url": "https://anthropic.com",
      "status": "success",
      "content": "...",
      "metadata": { "title": "Anthropic" }
    },
    {
      "url": "https://broken.example",
      "status": "failed",
      "error": "DNS resolution failed"
    }
  ],
  "latency_ms": 4_280,
  "total_cost": 0.006
}
\`\`\`

Each \`results[*]\` has a \`status\` of \`success\` or \`failed\`. Successful entries carry \`content\` + \`metadata\`. Failed entries carry an \`error\` string.

## Concurrency model

The server processes up to **8 URLs in parallel** per batch — enough to saturate target-server tolerance without triggering anti-bot. For a 50-URL batch with a typical 1.5 s scrape, you get the full batch back in ~10 s instead of 75 s sequential.

## Engine cascade

Same 2-tier scraping cascade as [Scraper](/docs/scrape):

1. **Tier 1** — HTTP + Readability (tier 1), fast.
2. **Tier 2** — Chromium-fingerprint V8 in-process fallback for JS-heavy sites.

The cascade runs **independently per URL** — fast sites get fast results, slow ones fall back transparently without blocking the rest of the batch.

## Use cases

- **Competitor monitoring**. Daily batch on N competitors' homepages, diff against yesterday's content (see [Diff](/docs/diff)).
- **Bulk lead enrichment**. List of 50 lead-domains → batch scrape → feed into [Brand](/docs/brand) and [Answer](/docs/answer) for AI-enriched lead cards.
- **News digest pipelines**. Batch scrape your favourite N news outlets' front pages, summarise each via [Answer](/docs/answer).
- **Multi-source RAG ingest**. Bulk-fetch a list of source URLs, then index them via [/v1/embed](/docs/embed).

## When to use Batch vs Crawl vs Map

| Pattern | Tool |
| :--- | :--- |
| 1 URL → markdown | [Scraper](/docs/scrape) |
| N independent URLs → markdown | **Batch** (this page) |
| 1 site → all sub-pages (BFS) | [Crawl](/docs/crawl) |
| 1 site → all URLs (no content) | [Map](/docs/map) |

## Pricing

**€0.002 per URL successfully scraped.** Failed URLs are **not** billed. A 50-URL batch with 48 successes and 2 failures costs €0.096.

This is intentionally higher than calling [Scraper](/docs/scrape) 50 times (which would cost €0.025) — because Batch gives you parallel execution + retry + unified response handling on top of raw scraping. If you don't need that, fan out [Scraper](/docs/scrape) calls yourself.

## Limits

- **50 URLs / call**. Need more ? Send multiple batches, or contact us for a bulk-job endpoint with async results.
- **Public URLs only** (private / internal IPs rejected).
- **Single output format per batch** — you can't mix markdown and screenshot in one call.

## See also

- [Scraper](/docs/scrape) — single-URL variant of this endpoint.
- [Crawl](/docs/crawl) — for BFS exploration within a single domain.
- [Map](/docs/map) — for URL discovery without content extraction.
- [Diff](/docs/diff) — pair with Batch + a previous batch to monitor a list of sites.
`;
