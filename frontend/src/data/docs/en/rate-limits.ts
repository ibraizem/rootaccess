export const rateLimitsContent = `
# Rate Limits

RootAccess uses **automatic tier-based rate limiting**. No subscription, no plan to activate — your tier is derived automatically from your **total purchased credits** (\`credits_total\`), and each endpoint has its own load multiplier so a heavy endpoint can't starve the others.

> **2× more headroom than the established market.** Every tier doubles the
> RPM cap of comparable plans on Perplexity Sonar and Tavily.

## The 6 tiers

| Tier | Total credits purchased | Base RPM (× 1.0 = scrape) |
| :---: | :--- | ---: |
| **Tier 0** | \`< $50\` | 40 |
| **Tier 1** | \`$50\` – \`$149\` | 100 |
| **Tier 2** | \`$150\` – \`$499\` | 200 |
| **Tier 3** | \`$500\` – \`$1,499\` | 400 |
| **Tier 4** | \`$1,500\` – \`$4,999\` | 1,000 |
| **Tier 5** | \`≥ $5,000\` | 2,000 |

Tier upgrades are **instant** — the moment a credit purchase clears, the new RPM cap applies on the next request. There is no waiting period, no plan to confirm.

> €2 free credits on signup get you started on Tier 0.

## RPM per endpoint × tier

Each endpoint has a **load multiplier** reflecting its real cost (a crawl is heavier than a search). The effective RPM is \`base_rpm[tier] × multiplier\`.

| Endpoint | Multiplier | T0 | T1 | T2 | T3 | T4 | T5 |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| \`/v1/crawl\`, \`/v1/map\` | ×0.25 | 10 | 25 | 50 | 100 | 250 | 500 |
| \`/v1/answer\` | ×0.5 | 20 | 50 | 100 | 200 | 500 | 1,000 |
| \`/v1/documents\` | ×0.75 | 30 | 75 | 150 | 300 | 750 | 1,500 |
| \`/v1/scrape\` (baseline) | ×1.0 | 40 | 100 | 200 | 400 | 1,000 | 2,000 |
| \`/v1/transcript\` | ×1.5 | 60 | 150 | 300 | 600 | 1,500 | 3,000 |
| \`/v1/search\` | ×2.0 | 80 | 200 | 400 | 800 | 2,000 | 4,000 |
| All other endpoints (default) | ×3.0 | 120 | 300 | 600 | 1,200 | 3,000 | 6,000 |

The default ×3.0 bucket covers: \`/v1/maps/*\`, \`/v1/route/classify\`, \`/v1/mcp/*\`, \`/v1/embed\`, \`/v1/brand\`, \`/v1/diff\`, \`/v1/batch\`, \`/v1/monitor\` (CRUD), \`/v1/translate\`, \`/v1/rephrase\`, and every CRUD endpoint (corpora, conversations, BYOK, API keys, billing, dashboard, models, admin).

RPM = requests per minute, measured over a sliding 60-second window. Each endpoint maintains its own counter, so saturating one does not affect the others.

## Special limits

- **\`/public/neuro-web/stream\`** and **\`/public/neuro-web/chat\`**: 3 requests / day / IP (these are the public, unauthenticated playgrounds — meant for demo only).
- **\`/auth/login\`**: 5 attempts / minute / IP (brute-force protection).
- **Unauthenticated traffic** on protected routes: 100 requests / minute / IP (fallback hard cap; you should always authenticate).

## Per-API-key override

You can pin a custom RPM cap on a specific API key from the dashboard (or via the admin endpoint). When set, that value takes precedence over the automatic tier limit for requests using that key.

## Response headers

Every response (success or 429) includes:

- \`X-RateLimit-Limit\`: maximum RPM for the current endpoint/tier/key.
- \`X-RateLimit-Remaining\`: requests left in the current 60-second window.
- \`X-RateLimit-Reset\`: UTC epoch seconds at which the window resets.

## 429 behaviour

When you exceed the limit, you receive HTTP \`429 Too Many Requests\` with a JSON body:

\`\`\`json
{
  "error": "429",
  "message": "Rate limit exceeded. Limit: 100 requests per minute."
}
\`\`\`

The response also carries a \`Retry-After\` header (seconds to wait). Honour it — the SDKs do this automatically with exponential backoff.

## Going above Tier 5

Need more than 4,000 RPM on \`/v1/search\` or custom isolation? Contact us — sustained high-volume capacity is provisioned per-customer.
`;
