export const monitorApiContent = `
# Monitor API

The **Monitor API** schedules a RootAccess endpoint to run on a recurring cadence and **fires a webhook** when a change is detected between consecutive runs.

Use cases :
- Track a competitor's pricing page and get notified when it changes.
- Watch a regulator's site for new articles matching keywords (RGPD, CNIL…).
- Poll a Map of a target site daily and be notified when new URLs appear.
- Monitor a news query and trigger downstream agents on fresh stories.

The scheduler runs inside the API process — there is no separate worker to deploy. Jobs created here start executing on the next tick (default 60 s).

## Create a monitor

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/monitor" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "kind": "crawl",
    "query": "https://www.cnil.fr",
    "params": {
      "max_pages": 200,
      "max_depth": 3,
      "keywords": ["RGPD", "CNIL", "cookies", "DPO"]
    },
    "frequency_minutes": 60,
    "webhook_url": "https://your-server.example.com/hooks/rootaccess",
    "webhook_secret": "wh_secret_4f8a9b2c..."
  }'
\`\`\`

## Parameters

| Parameter | Type | Description |
| :--- | :--- | :--- |
| \`kind\` | string | One of \`search\`, \`scrape\`, \`map\`, \`crawl\`, \`answer\`. |
| \`query\` | string | Query (for search/answer) or URL (for scrape/map/crawl). 1–2000 chars. |
| \`params\` | object | Endpoint-specific params (\`search_type\`, \`recency\`, \`keywords\`, \`max_pages\`…). Forwarded to the target endpoint at each run. |
| \`frequency_minutes\` | int (5–1440) | Poll cadence. Minimum 5 minutes, maximum once per day. |
| \`webhook_url\` | string (HTTPS) | Webhook called on detected change. Must be \`https://\`. |
| \`webhook_secret\` | string | Optional. If set, each webhook delivery carries \`X-RootAccess-Signature: hmac-sha256(secret, body)\`. |
| \`condition\` | string | Optional expression evaluated against the diff. Empty = fire on any change. |

## Webhook payload

When the condition matches, your endpoint receives a POST :

\`\`\`json
{
  "monitor_id": "0c5c8b1a-...",
  "kind": "crawl",
  "fired_at": "2026-05-17T01:42:13Z",
  "previous_state_hash": "9f3a...",
  "current_state": { /* the new result from the endpoint */ },
  "diff": { /* what changed since last run */ }
}
\`\`\`

Signature header (if \`webhook_secret\` is set) :

\`\`\`
X-RootAccess-Signature: hmac-sha256=<hex>
X-RootAccess-Monitor-Id: 0c5c8b1a-...
X-RootAccess-Delivery: <uuid>
\`\`\`

Your handler should verify the signature and respond \`2xx\` within 10 seconds. Non-2xx triggers retries with exponential backoff (5 retries over ~30 minutes).

## Manage jobs

| Method | Path | Purpose |
| :--- | :--- | :--- |
| \`POST\` | \`/v1/monitor\` | Create a new job |
| \`GET\` | \`/v1/monitor\` | List the org's jobs (most recent first, max 200) |
| \`PATCH\` | \`/v1/monitor/:id\` | Pause / resume (\`{"status":"paused"}\` or \`{"status":"active"}\`) |
| \`DELETE\` | \`/v1/monitor/:id\` | Permanently delete |

## Pricing

Each monitor run is charged at the **standard rate of its underlying endpoint** (e.g., a crawl monitor running every hour on 50 pages = 24 runs × 50 pages × €0.0005 = €0.6/day). Failed runs (the target site is down, your webhook returns 5xx, etc.) are **not billed**.

The monitor management itself is free — there's no surcharge for the scheduler.
`;
