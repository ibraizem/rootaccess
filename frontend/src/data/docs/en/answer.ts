export const answerApiContent = `
# Answer API

The **Answer API** combines real-time web search, content extraction, and your choice of LLM (open source or BYOK) to produce grounded, cited answers. JSON / Markdown / HTML output, streaming SSE, and Deep Research mode.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Latest breakthroughs in quantum computing",
    "search_type": "news",
    "return_sources": true
  }'
\`\`\`

## Models

| Model ID | Tier | Notes |
| :--- | :--- | :--- |
| \`ra_rapide\` | Standard | RootAccess fast open-source LLM, balanced quality/latency. Recommended for general-purpose answers. |
| \`ra_equilibre\` | Standard | RootAccess balanced LLM specialised for web-grounded RAG (longer context, citation-friendly). |
| \`ra_profonde\` | Standard | RootAccess deep-reasoning LLM for complex analysis tasks. |
| \`ra_max\` | Standard | RootAccess max-quality LLM for highest quality output. |
| \`rootaccess-fast\` | Pro | Premium frontier inference at sub-second latency. Best for production agent workloads. |

**You can also bring your own provider key** (OpenAI, Anthropic, Google Gemini, and others) — see the [BYOK guide](/docs/byok) for the full list and pricing.

> **Discovery** — \`GET /v1/models\` returns the live list of models available to your account. Use it from your client to populate a model picker.

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string (1–2000) | required | The user question. |
| \`model\` | string | \`ra_rapide\` | One of the model IDs above, or a BYOK-enabled provider model. |
| \`system_prompt\` | string | — | Custom system instructions (overrides internal prompt). |
| \`max_output_tokens\` | int | 2000 | LLM output token cap. |
| \`temperature\` | float | 0.7 | Sampling temperature, 0–2. |
| \`search_type\` | string | \`general\` | \`general\`, \`news\`, \`finance\`, \`academic\`. |
| \`recency\` | string | \`any\` | \`any\`, \`hour\`, \`day\`, \`week\`, \`month\`, \`year\`. |
| \`country\` | string | \`us\` | ISO 3166-1 alpha-2 (\`fr\`, \`us\`, \`de\`…). |
| \`language\` | string | \`auto\` | Response language. |
| \`depth\` | string | *user pref* | \`"fast"\` / \`"balanced"\` / \`"deep"\`. **Override per-request** of the [search depth](#search-depth) configured in your dashboard Settings. If omitted, the server reads your user preference (default \`balanced\`). |
| \`domain_filter\` | string | — | CSV with \`+\`/\`-\` prefixes: \`"+pubmed.gov,-reddit.com"\`. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`html\`, \`json\` (see below). |
| \`include_citations\` | bool | true | Inline citations \`[1]\` in the answer text. |
| \`return_sources\` | bool | true | Include the \`sources\` array. |
| \`stream\` | bool | false | SSE streaming (phase + sources + chunk + done events). |
| \`corpus_id\` | UUID | — | Private RAG corpus to query in addition to / instead of the web. |
| \`images\` | string[] | — | Data-URI base64 images (PNG/JPEG/WebP/GIF). Vision-capable models only. |

## Search depth

Configurable **once** in your [dashboard Settings](/dashboard/settings) → applies to every \`/v1/answer\` request automatically. Override per-request via the \`depth\` body field.

| Mode | Search queries | Sources | LLM calls | Target latency | Extra search cost |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Fast** | 1 | 3 | 1 (drafting) | **~1.5–2 s** | 1 × €0.001 |
| **Balanced** *(default)* | 1 | 5 | 1 (drafting) | **~2–3 s** | 1 × €0.001 |
| **Deep** | decompose **5–8 sub-queries** + 2 rounds gap-check | **30–60** total | 1 decompose + 5–8 notes + 2 gap-checks + 1 drafting (**9–12 total**) | **~15–25 s** | 5–10 × €0.001 |

The Answer tier price (€0.0025 / €0.0035 / €0.0050 depending on model) is **flat per query**, independent of depth. The search cost is added separately based on the number of search queries the depth mode triggers.

## Structured JSON output

Set \`format=json\` to receive a JSON object instead of Markdown. The model is instructed to produce valid JSON.

\`\`\`bash
curl "https://rootaccess.io/v1/answer?\\
query=Top%203%20AI%20startups%20raising%20Series%20A%20in%202026&\\
format=json&\\
return_sources=true" \\
  -H "Authorization: Bearer YOUR_TOKEN"
\`\`\`

### Schema-guided JSON (recommended)

There is **no \`json_schema\` parameter** in the current API. To constrain the shape, embed the schema in your \`system_prompt\`:

\`\`\`bash
curl "https://rootaccess.io/v1/answer" -G \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  --data-urlencode "query=Find 3 AI startups that raised Series A in 2026" \\
  --data-urlencode "format=json" \\
  --data-urlencode "model=openai/gpt-4o-mini" \\
  --data-urlencode 'system_prompt=Return ONLY a JSON object matching this schema (no prose, no markdown fences):
{
  "type": "object",
  "properties": {
    "startups": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name":          {"type": "string"},
          "amount_usd":    {"type": "number"},
          "lead_investor": {"type": "string"},
          "announced":     {"type": "string", "format": "date"}
        },
        "required": ["name", "amount_usd"]
      }
    }
  },
  "required": ["startups"]
}'
\`\`\`

### What works well

- Flat objects (\`{title, snippet, url}\`).
- Arrays of objects (\`{items: [{...}, {...}]}\`).
- Nested objects up to ~3 levels.
- Enums (\`{"status": "pending|active|done"}\`).

### What to watch out for

- **No server-side validation.** If the model produces malformed JSON, you receive it raw. Use a parser with a fallback (e.g., \`JSON.parse\` in a try/catch, then re-prompt on failure).
- **Long context degrades structure.** With \`max_queries=5\` and \`search_context_size=large\`, prefer reasoning-capable models (\`gpt-4o-mini\`, \`claude-sonnet-4-6\`) over budget ones.
- **Markdown fences.** Some smaller models wrap output in \`\\\`\\\`\\\`json … \\\`\\\`\\\`\`. Strip them client-side or be explicit in the system prompt (\`"no markdown fences"\`).

> Native \`json_schema\` validation (with retries on schema violation) is on the roadmap.

## Streaming SSE

Set \`stream=true\` to receive a phased Server-Sent Events stream. Events: \`phase\`, \`subquery\`, \`sources\`, \`note\`, \`gap_check\`, \`chunk\`, \`done\`, \`error\`. Each \`phase\` event carries \`ms\` (elapsed time), useful for UX progress bars.

\`done\` includes a \`latency_breakdown\` (\`planning_ms\`, \`search_ms\`, \`template_ms\`, \`generate_ms\`, \`total_ms\`) and an optional \`permalink\` slug to share the answer at \`/r/<slug>\`.

## Per-request depth override

You can override your dashboard pref on a single request by passing \`depth\` in the body:

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Compare EU AI Act vs US EO on safety testing",
    "depth": "deep",
    "stream": true
  }'
\`\`\`

The streaming SSE for \`deep\` mode emits an enriched timeline: \`phase: decomposing\` → \`subquery\` events (one per sub-question) → \`phase: searching\` → \`phase: summarizing\` → \`phase: gap-check\` (potentially 2 rounds) → \`phase: drafting\` → \`chunk\` events → \`done\` with per-phase latency breakdown.

## Private RAG

Pass \`corpus_id=<uuid>\` to retrieve from your own private corpus (uploaded via \`/v1/corpus/:id/documents\`). Top-K chunks are merged with web sources using RRF (Reciprocal Rank Fusion). Each retrieved chunk shows \`source: "private"\` in the sources array.

## Multimodal

Attach images as data URIs (\`data:image/png;base64,…\`).

| Model | Vision support |
| :--- | :--- |
| \`ra_rapide\` / \`ra_equilibre\` / \`ra_profonde\` / \`ra_max\` (Standard) | ✅ **Available** — all RootAccess models are vision-language by default |
| \`rootaccess-fast\` (Pro) | ❌ Text-only — images silently dropped |
| **BYOK** (your own key) | Depends on the provider model you target. Most modern frontier models (GPT-4o, Claude Sonnet 4.6, Gemini 2.x) support vision natively. |

## Pipeline optimizations

The Answer pipeline is optimized at every phase:

| Optimization | Description |
| :--- | :--- |
| **Search cache** | Repeated queries hit a Moka + Postgres cache. 5-minute TTL for freshness, instant for hot paths. |
| **Parallel V8 fallback** | When HTTP extraction fails, all V8 stealth browser navigations run concurrently — not sequentially. |
| **Smart compression** | Sources under 500 chars skip LLM compression. Only long-form content gets query-oriented summarization. |
| **Answer cache** | Identical queries (same depth + model + language) return cached answers instantly. 10-minute TTL. |
| **Semantic rerank** | BGE-M3 embeddings + cosine similarity sort the most relevant sources to the top before LLM drafting. |

These optimizations reduce latency by 30-50% for repeated queries and parallel-intensive workloads.

## Pricing

| Tier | Model | Price per query |
| :--- | :--- | :--- |
| **Standard — Équilibré** | \`ra_equilibre\` | **€0.0025** |
| **Standard — Rapide** | \`ra_rapide\` | **€0.0035** |
| **Standard — Profond** | \`ra_profonde\` | **€0.0030** |
| **Max** | \`ra_max\` | **€0.0050** |
| **Pro** | \`rootaccess-fast\` | **€0.0050** |
| **BYOK** | Any model from a [supported BYOK provider](/docs/byok), using your own key | **Free routing — €0.00**. The LLM tokens themselves are billed directly by your provider on your own invoice with them; RootAccess takes nothing on top. |

The search cost depends on the depth mode you selected — see [Search depth](#search-depth) above.

> **BYOK is fully free of routing fees** — RootAccess acts as a pure passthrough between your client and your own provider key. Standard and Pro both run **only** on RootAccess-controlled infrastructure ; we never resell other providers' LLM tokens.
`;
