export const byokContent = `
# Bring Your Own Key (BYOK)

Use **your own provider API keys** through RootAccess's unified gateway. Pure passthrough — RootAccess charges **€0.00** for routing your key. You pay your provider directly.

## Why BYOK

- **Token cost passthrough.** When you use your own OpenAI / Anthropic / Cerebras / Groq / Google key, you pay only that provider's published token rate. No markup.
- **One unified API.** Keep \`/v1/answer\` as the only integration point. Switch from Cerebras to Anthropic by changing one parameter — no code change.
- **All RootAccess features still apply.** Web search, citations, streaming SSE, Deep Research, private corpora, image attachments — all work identically with BYOK.
- **Encrypted at rest.** Keys are stored AES-256-GCM with per-server master key. Never sent to logs, never reused across users.

## Supported providers

| Provider | Model ID prefix | Vision | Strengths |
| :--- | :--- | :--- | :--- |
| Cerebras | \`cerebras/<model>\` | ❌ | Ultra-low latency on GPT-OSS |
| OpenAI | \`openai/<model>\`, \`gpt-*\` | ✅ | Reasoning, structured output |
| Anthropic | \`anthropic/<model>\`, \`claude-*\` | ✅ | Long context, careful reasoning |
| Groq | \`groq/<model>\` | ⚠️ Model-dependent | LPU inference, fastest tokens/sec on Llama |
| Google | \`google/<model>\`, \`gemini/<model>\`, \`gemini-*\` | ✅ | 2M-token context, native multimodal |

## Register a key

Open **Dashboard → BYOK → Add key**, pick the provider, paste your key, give it an optional label. The key is encrypted on save; the plaintext is never shown again.

| Provider | Where to get a key | Free tier? |
| :--- | :--- | :--- |
| Cerebras | [cloud.cerebras.ai](https://cloud.cerebras.ai/) | ✅ Generous |
| OpenAI | [platform.openai.com](https://platform.openai.com/api-keys) | ❌ Paid |
| Anthropic | [console.anthropic.com](https://console.anthropic.com/) | ✅ Trial credits |
| Groq | [console.groq.com](https://console.groq.com/keys) | ✅ Generous |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/apikey) | ✅ Very generous |

You can only have **one active key per provider per user**. To rotate, revoke the old one first (the BYOK panel has a Revoke button), then register the new one.

## Usage

Once registered, BYOK kicks in automatically when you target a model from the matching provider. No request flag needed.

\`\`\`bash
# Register a key (Dashboard does this for you via UI)
# Then call /v1/answer with any matching model:

curl -X POST "https://rootaccess.io/v1/answer" \\
  -H "Authorization: Bearer YOUR_ROOTACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Summarise the latest EU AI Act amendments",
    "model": "anthropic/claude-sonnet-4-6"
  }'
\`\`\`

The response includes \`provider: "anthropic"\` and \`used_byok: true\` so you can verify routing.

## Pricing

| Mode | Per-call cost | Token cost |
| :--- | :--- | :--- |
| Rapide tier — \`ra_rapide\` (RootAccess open-source LLM, fast) | €0.0035 | included |
| Équilibré tier — \`ra_equilibre\` (RootAccess open-source LLM, web-optimised) | €0.0025 | included |
| Profond tier — \`ra_profonde\` (RootAccess open-source LLM, deep reasoning) | €0.0030 | included |
| Max tier — \`ra_max\` (RootAccess open-source LLM, max quality) | €0.0050 | included |
| Pro tier — \`rootaccess-fast\` (Cerebras) | €0.0050 | included in markup |
| **BYOK** | **Free passthrough (€0.00)** | direct from provider, your bill |

BYOK is a pure passthrough — RootAccess charges nothing for routing your key. You pay your provider directly on their dashboard. The orchestration around the call (web search, content extraction, deduplication, citation, RAG fusion, retries, response storage, rate-limit enforcement) is also free when you bring your own key.

## Security model

- **AES-256-GCM** with per-server master key (\`BYOK_ENCRYPTION_KEY\` env var, 32 random bytes hex).
- **No plaintext logs.** Keys never appear in request logs, Sentry, or admin views.
- **Per-user isolation.** A user can never read or use another user's keys.
- **Revocation.** \`Revoke\` deletes the encrypted ciphertext from the database; previously active key becomes immediately unusable.
- **Audit trail.** Every BYOK lookup records \`(user_id, provider, key_id)\` in api_logs.

## Limitations

- BYOK applies only to **LLM inference**. RootAccess infrastructure capabilities (web search, anti-bot scraping, multilingual embeddings) always run on our server infrastructure — no BYOK for those.
- If your BYOK key returns a 401 / quota error, RootAccess **falls back to the server-side key** for that request (and charges Pro tier). This keeps your end-users from seeing breakage while you fix billing on your provider side. Configurable via dashboard.

## Roadmap

- Self-serve key rotation API (\`POST /v1/byok/:provider/rotate\`).
- Per-key spending limits with auto-revoke at threshold.
- Cohere, Mistral, xAI Grok, DeepSeek BYOK.
`;
