export const routeApiContent = `
# Route API — Intent classifier + smart router

Classify a user query and decide which downstream API / agent / tool should handle it. Used as an **AI gateway** in front of expensive LLM calls — sub-100ms decisions, no LLM required.

## Usage

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/route/classify" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Find Michelin-starred restaurants near 11th arr.",
    "candidates": [
      { "id": "search",  "desc": "general web search" },
      { "id": "maps",    "desc": "google maps POIs by query + location" },
      { "id": "answer",  "desc": "rag + LLM structured answer with citations" }
    ]
  }'
\`\`\`

## Parameters

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string | yes | The user query to classify (1-1000 chars) |
| \`candidates\` | array | yes | List of \`{id, desc}\` — possible routes |
| \`threshold\` | float | no | Min confidence to pick (default 0.5) |
| \`intent\` | string | no | Optional pre-classified intent for boosting |

## Response

\`\`\`json
{
  "pick":        "maps",
  "confidence":  0.94,
  "threshold":   0.5,
  "all_scores": [
    { "id": "maps",    "score": 0.94 },
    { "id": "search",  "score": 0.41 },
    { "id": "answer",  "score": 0.28 }
  ],
  "latency_ms":  47,
  "cost":        0.0001
}
\`\`\`

If no candidate exceeds \`threshold\`, \`pick\` is \`null\` — caller falls back to a default route.

## How it works

1. **Embed the query** via a compact embedding model (384-dim).
2. **Embed each candidate \`desc\`** (cached — same candidates reused = free).
3. **Cosine similarity** between query and each candidate.
4. **Top score** wins if above \`threshold\`.

No LLM call. No token cost beyond the flat €0.0001 / call.

## Use cases

- **AI Gateway** : front your GPT/Claude calls — route simple queries to deterministic logic (cache, regex, KV lookup). Cuts LLM bills 40-60%.
- **Multi-tool agent** : your agent has 12+ tools ? Routing in 50ms instead of a full function-call LLM round each turn.
- **Intent triage** : chatbot support — auto-route between billing / tech / sales without LLM full-context.

## Pricing

**€0.0001 / call**. Candidate embeddings are cached, so repeated \`candidates\` arrays cost nothing extra.
`;
