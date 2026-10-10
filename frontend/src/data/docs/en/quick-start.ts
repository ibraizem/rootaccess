export const quickStartContent = `
# Quick Start

Get up and running with **RootAccess** in less than 5 minutes.

## 1. Get your API Key

Sign up at [rootaccess.io/dashboard](https://rootaccess.io/dashboard) to get your API key. We offer **€2 in free credits** to new users, which is enough for ~1,000 search requests.

## 2. Make a Raw Request (via cURL)

The API is accessible via standard HTTP. Here is how to test it quickly:

### Web Search
\`\`\`bash
curl "https://rootaccess.io/v1/search?query=latest%20AI%20news&country=us" \\
  -H "Authorization: Bearer YOUR_TOKEN"
\`\`\`

### Scraping
\`\`\`bash
curl "https://rootaccess.io/v1/scrape?url=https://news.ycombinator.com&format=markdown" \\
  -H "Authorization: Bearer YOUR_TOKEN"
\`\`\`


## 3. Make your first request

Here is how to perform a simple web search:

\`\`\`python
import requests

API_URL = "https://rootaccess.io/v1/search"
TOKEN = "YOUR_TOKEN"

response = requests.get(
    API_URL,
    headers={"Authorization": f"Bearer {TOKEN}"},
    params={
        "query": "latest AI news",
        "country": "us"
    }
)

data = response.json()
for result in data["results"]:
    print(f"- {result['title']}: {result['link']}")
\`\`\`


## Next Steps

*   Check out the [Answer API](/docs/answer) to build RAG pipelines.
*   Learn about [Rate Limits](/docs/rate-limits).
*   Explore the [Scraper API](/docs/scrape) to extract content.
`;
