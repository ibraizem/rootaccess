export const rephraseApiContent = `
# Write API — Rephrase, grammar fix, style

The **Write API** rewrites text to fix grammar, adjust style and tone, simplify or
condense. It's a direct alternative to DeepL Write — same idea, **4× cheaper** and
exposed under the same RootAccess key as Translate, Search, and Answer.

| Endpoint | Use case | Cost |
| :--- | :--- | :--- |
| \`POST /v1/rephrase\` | Rewrite a string or batch with a given style & tone | **€0.005 / 1 000 source chars** |

> Same tariff as Translate. Cache hits within 24h are free.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/rephrase" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "we wanted to like inform you that your trial it will expire soon ok",
    "style": "business",
    "tone": "diplomatic"
  }'
\`\`\`

Response:

\`\`\`json
{
  "rephrases": [
    {
      "detected_source_lang": "auto",
      "target_lang": "auto",
      "text": "We would like to let you know that your trial period will be ending soon.",
      "billed_characters": 67
    }
  ],
  "total_characters": 67,
  "cost": 0.000335,
  "model": "ra_rapide",
  "style": "business",
  "tone": "diplomatic",
  "cached": false,
  "latency_ms": 310
}
\`\`\`

## Request body

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| \`text\` | string \\| array | yes | Text to rewrite. String for a single item, array (up to 50) for batch. |
| \`target_lang\` | string | no | ISO 639-1 (+ variant). \`"auto"\` keeps the source language. Different code = translate + rewrite. |
| \`style\` | string | no | \`default\` \\| \`academic\` \\| \`business\` \\| \`casual\` \\| \`simple\` \\| \`concise\` |
| \`tone\` | string | no | \`default\` \\| \`enthusiastic\` \\| \`friendly\` \\| \`confident\` \\| \`diplomatic\` |
| \`context\` | string | no | Untranslated framing text (target audience, document type, …) |
| \`model\` | string | no | \`ra_rapide\` (default, Rapide tier) \\| \`ra_equilibre\` (Équilibré tier, web-optimised) \\| \`ra_profonde\` (Profond tier) \\| \`ra_max\` (Max tier) \\| \`rootaccess-fast\` (Pro tier, Cerebras). BYOK not supported on this endpoint. |

## Styles

| Style | What it does |
| :--- | :--- |
| \`default\` | Fixes grammar, punctuation, awkward phrasing. Preserves register. |
| \`academic\` | Precise terminology, hedged claims, full sentences, no contractions. |
| \`business\` | Direct, courteous, action-oriented. Active voice. |
| \`casual\` | Contractions OK, friendly phrasing, accessible vocabulary. |
| \`simple\` | B1-B2 vocabulary, short sentences, no jargon. |
| \`concise\` | Cuts at least 30% of length, keeps all key information. |

## Tones

\`enthusiastic\` · \`friendly\` · \`confident\` · \`diplomatic\` · \`default\`.

Combine freely with any style — e.g. \`style: "business", tone: "enthusiastic"\`
gives upbeat sales copy; \`style: "simple", tone: "friendly"\` gives helpful UI
microcopy.

## Combined translate + rewrite

Set \`target_lang\` to a language different from the input → the API translates AND
rewrites in the requested style.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/rephrase" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Notre produit, en gros, c'\\''est le meilleur sur le marché.",
    "target_lang": "EN-US",
    "style": "business",
    "tone": "confident"
  }'
\`\`\`

## Batch

Pass an array — up to 50 items, rewritten in parallel server-side, billed at the
sum of source character counts.

## Caching

Same key as Translate: \`(text, target_lang, style, tone, model, context)\` → TTL
24h, hits return \`cached: true\` and \`cost: 0\`.

## Streaming (SSE)

For long documents where waiting for the full rewrite blocks the UI, use the
streaming endpoint. Tokens are emitted as Server-Sent Events as they are produced.

\`\`\`bash
curl -N -X POST "https://api.rootaccess.dev/v1/rephrase/stream" \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Climate change is a complex global challenge that requires…",
    "style": "simple",
    "tone": "friendly"
  }'
\`\`\`

Each SSE event carries a \`data:\` line with a partial JSON object. The final event
contains \`"done": true\` along with billing fields (\`cost\`, \`latency_ms\`). The
\`POST /v1/rephrase\` blocking endpoint is unaffected.

- \`POST /v1/rephrase/stream\` — same streaming pattern for the Write API.

## Limits

| Limit | Value |
| :--- | :--- |
| Max chars per text | 131 072 |
| Max batch size | 50 |
| Concurrent requests | Account-tier dependent |

## Errors

| HTTP | Meaning |
| :--- | :--- |
| 400 | Invalid params (unknown style/tone, empty text, batch > 50) |
| 401 | Missing or invalid API key |
| 402 | Out of credits |
| 429 | Rate limit hit |
| 503 | Selected backend not configured |

## Pricing

| Volume | Cost |
| :--- | :--- |
| 10 000 product descriptions × 200 chars | €10.00 |
| 1 000 outbound sales emails × 500 chars | €2.50 |
| 100 long-form blog drafts × 5 000 chars | €2.50 |
| 1 M chars / month | €5.00 |

Compare to DeepL Write Pro: same volume costs **€20.00** (4×).
`;
