export const searchApiContent = `
# Web Search API

The **Web Search API** provides real-time access to global web index data via multiple engines (Bing, Brave, DuckDuckGo, Yahoo) merged behind one endpoint. Standard web search, news, academic papers, images, videos.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "latest spacex launch",
    "country": "us"
  }'
\`\`\`

\`\`\`python
import requests

response = requests.post(
    "https://rootaccess.io/v1/search",
    headers={
        "Authorization": "Bearer YOUR_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "query": "latest spacex launch",
        "country": "us",
    },
)
print(response.json())
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string (1–2000) | required | The search query. |
| \`country\` | string | \`us\` | ISO 3166-1 alpha-2 country (\`fr\`, \`us\`, \`de\`, \`jp\`, …). |
| \`limit\` | int | 10 | Max results (1–50). |
| \`search_type\` | string | \`general\` | \`general\`, \`news\`, \`scholar\`, \`images\`, \`videos\`. |
| \`recency\` | string | \`any\` | \`any\`, \`hour\`, \`day\`, \`week\`, \`month\`, \`year\`. |
| \`mode\` | string | \`standard\` | \`standard\` or \`pro\` (auto-enables expand + denoise + cluster). |
| \`expand\` | bool | false | LLM query expansion (paraphrases). Auto-on in \`mode=pro\`. |
| \`denoise\` | bool | false | Anti-SEO-spam heuristic + URL dedup. Auto-on in \`mode=pro\`. |
| \`cluster\` | bool | false | Lightweight site/domain clustering. Auto-on in \`mode=pro\`. |
| \`domain_filter\` | string[] | — | Whitelist only these domains (\`["arxiv.org", "nature.com"]\`). |
| \`exclude_domains\` | string[] | — | Blacklist these domains. |

## Pro mode

\`mode=pro\` automatically enables:

- \`expand=true\` (LLM query expansion when an engine is available)
- \`denoise=true\` (heuristic anti-SEO spam filtering + URL deduplication)
- \`cluster=true\` (lightweight clustering by site/domain)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "rust axum sse",
    "mode": "pro"
  }'
\`\`\`

Or pin the flags manually:

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "rust axum sse",
    "expand": true,
    "denoise": true,
    "cluster": true
  }'
\`\`\`

## Search types

| Type | Description |
| :--- | :--- |
| \`general\` | Standard web search (default). |
| \`news\` | Recent news articles, ordered by recency. |
| \`scholar\` | Academic papers, theses, citations. |
| \`images\` | Image results with thumbnail URLs. |
| \`videos\` | Video results (YouTube, Vimeo, etc.). |

## Advanced filtering

Restrict to specific domains and time windows:

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "machine learning",
    "domain_filter": ["arxiv.org", "nature.com"],
    "recency": "month"
  }'
\`\`\`

## Response structure

\`\`\`json
{
  "results": [
    {
      "title": "SpaceX launches Starship...",
      "link": "https://www.spacex.com/...",
      "snippet": "SpaceX has successfully launched...",
      "date": "2 hours ago",
      "source": "SpaceX"
    }
  ],
  "clusters": [
    {
      "label": "spacex.com",
      "results": [
        {
          "title": "SpaceX launches Starship...",
          "link": "https://www.spacex.com/...",
          "snippet": "SpaceX has successfully launched...",
          "source": "web",
          "published_date": null
        }
      ]
    }
  ]
}
\`\`\`

## Pricing

**€0.001 / query**, flat. No markup for \`mode=pro\` — the extra heuristics run server-side at no extra cost. Multi-query expansion in \`/v1/answer\` does multiply this fee (see [Answer API](/docs/answer)).
`;
