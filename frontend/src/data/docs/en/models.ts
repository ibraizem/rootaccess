export const modelsContent = `
# Models API

\`GET /v1/models\` returns the live list of model IDs available to your account. **OpenAI-compatible** — drop-in for any SDK that calls \`/models\`.

## Quick start

\`\`\`bash
curl "https://rootaccess.io/v1/models" \\
  -H "Authorization: Bearer YOUR_TOKEN"
\`\`\`

\`\`\`json
{
  "object": "list",
  "data": [
    {
      "id": "ra_rapide",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "RootAccess fast open-source LLM — Rapide tier"
    },
    {
      "id": "ra_equilibre",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "RootAccess balanced LLM — Équilibré tier"
    },
    {
      "id": "ra_profonde",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "RootAccess deep-reasoning LLM — Profond tier"
    },
    {
      "id": "ra_max",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "RootAccess max-quality LLM — Max tier"
    },
    {
      "id": "rootaccess-fast",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "Premium frontier inference under one second — Pro tier"
    }
  ],
  "default": "ra_rapide"
}
\`\`\`

## What's listed

The endpoint lists the models RootAccess serves on its own infrastructure :

- **\`ra_rapide\`** — RootAccess fast open-source LLM. Rapide tier (€0.0035 / query). General-purpose answers.
- **\`ra_equilibre\`** — RootAccess balanced LLM. Équilibré tier (€0.0025 / query). Web-optimised RAG.
- **\`ra_profonde\`** — RootAccess deep-reasoning LLM. Profond tier (€0.0030 / query). Complex analysis.
- **\`ra_max\`** — RootAccess max-quality LLM. Max tier (€0.0050 / query). Highest quality output.
- **\`rootaccess-fast\`** — Premium frontier inference at sub-second latency. Pro tier (€0.0045 / query).

If you have registered a [BYOK](/docs/byok) key for a third-party LLM provider, the models you can target with that key are **also** listed in the response (one entry per provider-model). They appear with their canonical provider model IDs.

## Resolution chain

When a request specifies \`model\`, the server resolves it through this chain :

1. **Match a RootAccess-served model** (\`ra_rapide\`, \`ra_equilibre\`, \`ra_profonde\`, \`ra_max\`, \`rootaccess-fast\`) → routed to the corresponding RootAccess pool.
2. **Match a provider model prefix** (e.g. \`openai/gpt-4o-mini\`, \`claude-sonnet-4-6\`, \`gemini-2.0-flash\`) → resolved via your registered [BYOK](/docs/byok) key for that provider. Returns \`400\` if no matching BYOK key is found.
3. **\`model\` not found anywhere** → returns \`400 Bad Request\` with the list of available IDs in the error body.
4. **\`model\` is \`null\` / omitted** → uses the configured \`default\` (typically \`ra_rapide\`).

## OpenAI SDK compatibility

\`\`\`python
from openai import OpenAI

client = OpenAI(
  base_url="https://rootaccess.io/v1",
  api_key="YOUR_ROOTACCESS_TOKEN",
)

# Lists every model your account can target.
for m in client.models.list().data:
    print(m.id, "→", m.owned_by)
\`\`\`

## Pricing

\`GET /v1/models\` is **free** — no per-call charge, no token consumption. Rate-limited like any other GET (default 600 req/min/IP).

## See also

- [Answer API](/docs/answer) — the main consumer of these model IDs.
- [BYOK](/docs/byok) — adding third-party provider models to your account.
`;
