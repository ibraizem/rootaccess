export const mapApiContent = `
# Map API

The **Map API** is the fastest way to discover all URLs on a website. It checks the sitemap first, then falls back to a BFS crawl. Up to **100 000 URLs per request**.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/map" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "domain_url": "https://stripe.com",
    "url_limit": 10000
  }'
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`domain_url\` | string | required | Seed URL. |
| \`url_limit\` | int (1–100 000) | 5 000 | Hard cap on URLs returned. |
| \`timeout\` | int (1 000–60 000) | 15 000 | Total operation timeout in milliseconds. |
| \`max_depth\` | int (1–10) | 2 | BFS depth when no sitemap is found. |
| \`search_filter\` | string | — | Filter returned URLs by substring (case-insensitive). |
| \`ignore_sitemap\` | bool | false | Skip sitemap discovery and go straight to BFS. |
| \`include_subdomains\` | bool | false | Allow following links into subdomains of the seed host. |
| \`proxy_country\` | string | — | ISO 3166-1 alpha-2 country code (\`NZ\`, \`US\`, \`DE\`…). Routes outbound requests through a resident proxy in that country. Requires \`OBSCURA_PROXY_<COUNTRY>\` to be configured server-side. Fail-soft when missing. |

## Geo-routing example — country-locked sites

Some sites block traffic outside a specific country. Use \`proxy_country\` to route through a resident proxy:

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/map" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "domain_url": "https://example.co.nz",
    "url_limit": 5000,
    "proxy_country": "NZ"
  }'
\`\`\`

If the server has \`OBSCURA_PROXY_NZ\` configured (e.g., \`socks5://nz.proxy.example.com:1080\`), the request goes through it. Otherwise it falls back to a direct request and emits a warning in the logs.

## Response shape

\`\`\`json
{
  "urls": ["https://example.com/", "https://example.com/about", ...],
  "total": 4732,
  "source": "sitemap"
}
\`\`\`

\`source\` is \`sitemap\` when URLs came from \`sitemap.xml\` or \`robots.txt\`, otherwise \`crawl\`.

## Pricing

\`€0.001\` flat per call, regardless of how many URLs are returned. 10 URLs costs the same as 100 000.

## When to use Map vs Crawl

- **Map** discovers URLs only (titles + paths). Cheap, fast.
- **Crawl** fetches full Markdown content for each URL. Use after Map when you've decided which pages to read.
`;
