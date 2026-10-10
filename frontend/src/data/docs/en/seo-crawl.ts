export const seoCrawlContent = `
# GUIDE 3: MASSIVE CRAWL & MAPPING (SEO)
### Subtitle: How to map 10,000 pages without melting your server.

## 1. The Discovery Strategy
Most scrapers fail at scale because they try to "click" on everything. That’s slow and easily detected.
RootAccess uses a surgical approach based on the web graph structure.

### The Mapping Pipeline
*   **Sitemap First:** We attack \`/sitemap.xml\` and \`/robots.txt\` first. It’s the fastest method (O(1)) to discover 90% of URLs.
*   **Breadth-First Search (BFS):** If no sitemap is found, our Rust engine launches a BFS crawl limited to depth 2 or 3.
*   **Hash-Based Deduplication:** Every URL is hashed. Zero duplicates.

## 2. Implementation: The /v1/map Endpoint
Use this endpoint to generate SEO audits or prepare training datasets.

\\\`\\\`\\\`bash
# Map an entire domain (Max 5000 pages by default)
curl -X POST https://rootaccess.io/v1/map \\
  -H "Authorization: Bearer $ZERO_KEY" \\
  -d '{
    "url": "https://example-ecommerce.com",
    "include_subdomains": false,
    "format": "json_list"
  }'
\\\`\\\`\\\`

### Streaming Response (NDJSON):
For massive sites, do not load everything into memory. Consume the stream.

\\\`\\\`\\\`json
{"url": "https://...", "status": 200, "depth": 0}
{"url": "https://...", "status": 200, "depth": 1}
...
\\\`\\\`\\\`

> **Performance Note:** Our engine can map ~800 pages/second on a standard fiber connection thanks to Rust's asynchronous I/O (Tokio).
`;
