export const crawlApiContent = `
# Crawl API

The **Crawl API** recursively explores a website from a seed URL: BFS over internal links, single-domain only, content extracted page by page (Markdown / text / HTML). Two modes: blocking (\`/v1/crawl\`) or live SSE stream (\`/v1/crawl/stream\`).

## Quick start (blocking)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/crawl" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://docs.python.org/3/",
    "max_pages": 50,
    "max_depth": 2
  }'
\`\`\`

## Quick start (streaming SSE)

Use \`/v1/crawl/stream\` for live progress on large crawls — you receive each page as soon as it's scraped, instead of waiting for the entire crawl to finish.

\`\`\`bash
curl -N -X POST "https://rootaccess.io/v1/crawl/stream" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://docs.python.org/3/",
    "max_pages": 200
  }'
\`\`\`

SSE events emitted: \`phase\`, \`page\`, \`error\`, \`done\`. \`done\` carries \`total_pages\` and \`latency_ms\`.

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | required | Seed URL. Same domain only. |
| \`max_depth\` | int (1–5) | 2 | How deep to follow links (1 = direct links of root). |
| \`max_pages\` | int (1–500) | 50 | Hard cap on pages crawled. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`text\`, or \`html\`. |
| \`stealth\` | bool | false | Force the JS-rendering tier (Chromium-fingerprint, slower; bypasses Cloudflare / advanced anti-bots). |
| \`keywords\` | string[] | — | Filter returned pages by keyword (case-insensitive, **OR-logic**). Only pages whose title OR content matches at least one keyword are returned. |
| \`exclude_patterns\` | string[] | — | Skip URLs matching any of these regex patterns. |
| \`follow_external\` | bool | false | Allow same-eTLD+1 subdomains (e.g., \`docs.python.org\` crawl will follow \`pypi.python.org\`). |

## Keyword filter — competitive watch example

A typical use case: **legal / regulatory watch**. Crawl a law firm or regulator site and keep only articles touching specific topics:

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/crawl" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://www.cnil.fr",
    "max_pages": 200,
    "max_depth": 3,
    "keywords": ["RGPD", "CNIL", "cookies", "données personnelles", "DPO"]
  }'
\`\`\`

Result: only the pages matching one of those terms are returned. The crawler still explores the whole site to find them — billing is on **pages successfully crawled**, not on pages returned. So you can crawl 200 pages and get back the 12 that actually mention your topics.

## Response shape

\`\`\`json
{
  "total_pages": 12,
  "root_url": "https://www.cnil.fr",
  "pages": [
    {
      "url": "https://www.cnil.fr/fr/...",
      "title": "Cookies et traceurs : que dit la loi ?",
      "content": "# Cookies et traceurs...",
      "depth": 2,
      "links_found": 47,
      "fetched_at": "2026-05-18T12:34:56Z"
    }
  ],
  "latency_ms": 18450
}
\`\`\`

## Pricing

**€0.0005 per page successfully crawled.** Failed pages cost nothing. Filtering by \`keywords\` does **not** discount the cost — the crawler still does the work; you just get a cleaner result set. Same price for blocking and streaming endpoints.

## Engine

Same 3-layer scraping stack as [Scraper](/docs/scrape): \`spider\` (BFS engine, adaptive concurrency, robots.txt, sitemap, ETag cache) + \`webclaw\` (HTTP + extract) + Chromium-fingerprint V8 fallback for JS-heavy pages.

## Limits

- **Same-domain only**: external links are followed for discovery only, never crawled. Use \`follow_external: true\` to allow subdomains.
- \`max_pages × max_depth\` is bounded by your rate-limit tier (see [Rate Limits](/docs/rate-limits)).
- For URL discovery without content extraction, use [Map](/docs/map) instead — it's cheaper and faster.
- For batch independent URLs without BFS, use [Batch](/docs/batch).
`;
