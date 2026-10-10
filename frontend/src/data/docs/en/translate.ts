export const translateApiContent = `
# Translate API — Multi-language translation

The **Translate API** is a drop-in replacement for DeepL / Google Translate. One endpoint,
30+ languages plus regional variants, formality controls, glossary, batch up to 50.

| Endpoint | Use case | Cost |
| :--- | :--- | :--- |
| \`POST /v1/translate\` | Single text or batch translation | **€0.005 / 1 000 chars** |

> 4× cheaper than DeepL Pro (€0.020 / 1k chars), 4× cheaper than Google Translate.
> Cache hits within 24h are free.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/translate" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Bonjour, comment allez-vous ?",
    "source_lang": "auto",
    "target_lang": "EN-US"
  }'
\`\`\`

Response:

\`\`\`json
{
  "translations": [
    {
      "detected_source_lang": "FR",
      "text": "Hello, how are you doing?",
      "billed_characters": 30
    }
  ],
  "total_characters": 30,
  "cost": 0.00015,
  "model": "ra_rapide",
  "cached": false,
  "latency_ms": 280
}
\`\`\`

## Request body

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| \`text\` | string \\| array | yes | Text to translate. String for a single item, array (up to 50) for batch. |
| \`target_lang\` | string | yes | ISO 639-1 code, with optional variant (\`EN-US\`, \`PT-BR\`). Case-insensitive. |
| \`source_lang\` | string | no | ISO code or \`"auto"\` for detection. Default \`"auto"\`. |
| \`formality\` | string | no | \`default\` \\| \`more\` \\| \`less\`. Supported for DE, FR, IT, ES, NL, PL, PT, JA, RU. |
| \`context\` | string | no | Untranslated text providing disambiguation context. |
| \`preserve_formatting\` | bool | no | Default \`true\`. Preserves line breaks, casing, inline HTML/Markdown. |
| \`model\` | string | no | \`ra_rapide\` (default, Rapide tier) \\| \`ra_equilibre\` (Équilibré tier, web-optimised) \\| \`ra_profonde\` (Profond tier) \\| \`ra_max\` (Max tier) \\| \`rootaccess-fast\` (Pro tier, Cerebras). BYOK not supported on this endpoint. |
| \`glossary\` | object | no | Map of \`{ source_term: target_term }\` to force exact translations. |

## Supported languages

**Main codes:** AR, BG, CS, DA, DE, EL, EN, ES, ET, FI, FR, HU, ID, IT, JA, KO, LT, LV,
NB, NL, PL, PT, RO, RU, SK, SL, SV, TR, UK, ZH.

**Target-only regional variants:** \`EN-US\`, \`EN-GB\`, \`PT-PT\`, \`PT-BR\`, \`ES-419\`,
\`FR-CA\`, \`DE-CH\`, \`ZH-HANS\`, \`ZH-HANT\`.

## Batch translation

Pass an array for up to 50 strings. Translated in parallel, billed at the sum of source
character counts. Cache key is computed over the full batch — same batch twice = 0 cost
the second time within 24h.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/translate" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": [
      "Welcome to our platform.",
      "Your trial expires in 7 days.",
      "Renew now to keep your data."
    ],
    "target_lang": "FR",
    "formality": "more"
  }'
\`\`\`

## Formality

The \`formality\` field controls register on languages that distinguish:

| Lang | \`more\` (formal) | \`less\` (informal) |
| :--- | :--- | :--- |
| FR | vous | tu |
| DE | Sie | du |
| ES | usted | tú |
| IT | Lei | tu |
| JA | desu/masu | da/casual |
| NL, PL, PT, RU | formal pronouns | informal pronouns |

Unsupported languages silently fall back to \`default\`.

## Context

The \`context\` field provides additional information that the model uses to disambiguate
but does **not** translate. Useful for product names, jargon, tone-of-voice cues.

\`\`\`json
{
  "text": "Le bouton est cassé.",
  "target_lang": "EN-US",
  "context": "This is a UI bug report about a button in a SaaS dashboard."
}
\`\`\`

Without context, "bouton" might translate to "spot/pimple". With context → "button".

## Glossary

Force exact translations for terminology that must stay consistent (brand names, product
SKUs, legal terms, domain jargon).

\`\`\`json
{
  "text": "Notre produit Helix permet le scaling automatique des workloads.",
  "target_lang": "EN-US",
  "glossary": {
    "Helix": "Helix",
    "scaling": "auto-scaling",
    "workloads": "workloads"
  }
}
\`\`\`

Glossary entries are injected into the model's system prompt with a hard constraint to
preserve them verbatim in the output.

## Models

| Value | Backend | Use case |
| :--- | :--- | :--- |
| \`fast\` *(default)* | High-throughput inference cluster | Real-time UI, sub-second latency. |
| \`quality\` | Premium LLM | Long-form, marketing copy, legal text. |
| \`local\` | Self-hosted model (Enterprise only) | Air-gapped deployments. |

## Caching

A successful response is cached for 24 hours, keyed on \`(text, source_lang, target_lang,
formality, model, context)\`. Cache hits are billed at **€0** — they return immediately
with \`"cached": true\` and \`"cost": 0\`. Use it to keep your localization layer cheap
under repeated views of the same static content (product pages, emails).

## Streaming (SSE)

For long documents (>10k chars) where blocking until the full translation finishes
would hurt UX, use the streaming endpoint. Tokens are emitted as Server-Sent Events
as soon as they are produced.

\`\`\`bash
curl -N -X POST "https://api.rootaccess.dev/v1/translate/stream" \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Lorem ipsum dolor sit amet, consectetur adipiscing elit…",
    "source_lang": "auto",
    "target_lang": "FR",
    "model": "ra_rapide"
  }'
\`\`\`

Each SSE event carries a \`data:\` line with a partial JSON object. The final event
contains \`"done": true\` along with billing fields (\`cost\`, \`latency_ms\`). The
\`POST /v1/translate\` blocking endpoint is unaffected.

- \`POST /v1/translate/stream\` — DeepL-like UX for long documents (>10k chars).

## Limits

| Limit | Value |
| :--- | :--- |
| Max characters per text | 131 072 |
| Max batch size | 50 strings |
| Max request body | 1 MB |
| Concurrent requests | Account-tier dependent (default 20) |

## Errors

| HTTP | Meaning |
| :--- | :--- |
| 400 | Invalid params (unknown lang code, empty text, batch > 50) |
| 401 | Missing or invalid API key |
| 402 | Out of credits |
| 429 | Rate limit hit |
| 503 | Selected backend not configured |

## Pricing examples

| Volume | Cost |
| :--- | :--- |
| 1 product page (5 000 chars) translated to 5 languages | €0.125 |
| 100 user reviews × 200 chars each, 1 language | €0.10 |
| 10 000 SaaS UI strings × 80 chars, 1 language | €4.00 |
| 1 M chars / month | €5.00 |

Compare to DeepL Pro: 1 M chars = **€20.00** (4×) before the €4.99/month subscription.
`;
