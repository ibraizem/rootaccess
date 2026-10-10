export const zeroMindContent = `
# GUIDE 5: THE "ZERO-MIND" PIPELINE (CPU INFERENCE)
### Subtitle: Sovereign Reasoning on Commodity Hardware.

## 1. THE .bin Philosophy
Why pay $3/hour for H100 GPUs for simple classification tasks?
RootAccess introduces the \`.bin\` (AI Container) format, optimized for modern CPU inference (CPU moderne).

*   **Security:** Encrypted and signed models.
*   **Speed:** "Speculative Decoding" enabled by default.
*   **Cost:** 10x lower vs GPU APIs.

## 2. Chaining Search + Reason (The "Google Killer")
This is where RootAccess shines. You can chain search and reasoning into a single atomic request.

**Endpoint: /v1/answer (The All-in-One Pipeline)**

\\\`\\\`\\\`bash
curl -X POST https://rootaccess.io/v1/answer \\
  -H "Authorization: Bearer $ZERO_KEY" \\
  -d '{
    "query": "Analyze sentiment of the latest Tesla news",
    "search_depth": "deep", 
    "model": "rootaccess-reasoning-cpu"
  }'
\\\`\\\`\\\`

### What the Backend Does (Invisible to you):
1.  **Search:** Fetches 10 recent articles about Tesla.
2.  **Scrape:** Cleans the content (removes ads/menus).
3.  **Inference (.bin):** The CPU model reads the content and generates the synthesis.
4.  **Return:** You receive only the final answer.

### Response:

\\\`\\\`\\\`json
{
  "answer": "The sentiment is mixed (Neutral/Negative).",
  "reasoning": "While sales are up [Source 1], recent safety recalls [Source 3] are worrying investors.",
  "sources": [...]
}
\\\`\\\`\\\`

> **Architecture Note:** Use this mode for background tasks (batch processing, monitoring) where you want a guaranteed answer without managing complex LangChain orchestration.
`;
