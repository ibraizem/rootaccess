export const buildingAgentsContent = `
# Guide 1: Building Autonomous Agents
### The Zero-Latency "Sensory Loop" Architecture.

## 1. Introduction: The Perception Problem
An AI Agent is a control loop: **Observe** &rarr; **Orient** &rarr; **Decide** &rarr; **Act**.
Most agents fail at the "Observe" stage because classic search APIs introduce 2 to 5 seconds of latency. For a voice or trading agent, this is unacceptable.

This guide explains how to use RootAccess as your agent's real-time sensory system.

## 2. The "Zero-Wait" Architecture
The goal is to inject real-world context into the LLM's context window while the user is speaking or before the model starts generating.

### The Sequential Pipeline (Classic vs RootAccess)

❌ **Legacy Architecture (Slow)**
\`User Query\` -> \`LLM (Call Tool)\` -> \`Python Script\` -> \`Puppeteer (Spin up Chrome)\` -> \`Wait 3s\` -> \`Parse HTML\` -> \`LLM Response\`.
**Total: ~6 seconds.**

✅ **RootAccess Architecture (Fast)**
\`User Query\` -> \`ZeroSearch (Parallel)\` -> \`ZeroExtract (Rust)\` -> \`Inject Context\` -> \`LLM Stream\`.
**Total: ~400ms (Invisible to the user).**

## 3. Implementation: The Search Loop
For a sales or support agent, use the \`/v1/search\` endpoint with strict mode.

\\\`\\\`\\\`bash
# Fetch raw facts without navigating (Ultra-Fast Mode)
curl -X POST https://rootaccess.io/v1/search \\
  -H "Authorization: Bearer $ZERO_KEY" \\
  -d '{
    "query": "Latest Rust 1.85 features",
    "mode": "fast",
    "num_results": 3
  }'
\\\`\\\`\\\`

Normalized JSON Output (Agent-Ready):

\\\`\\\`\\\`json
{
  "latency_ms": 142,
  "results": [
    {
      "title": "Announcing Rust 1.85.0",
      "snippet": "Stabilization of async closures and const traits...",
      "source": "blog.rust-lang.org",
      "url": "..."
    }
  ]
}
\\\`\\\`\\\`

> **Engineer's Tip:** Don't send the entire JSON to the LLM. Extract only the \`snippet\` and \`source\` fields to save tokens.

## 4. Deep Diving: When the Agent Must "Read"
If the snippet is not enough, the agent must "read" the page. Never use raw HTML. It pollutes the model's attention.
Use \`/v1/scrape\` to get Markdown.

\\\`\\\`\\\`bash
curl -X POST https://rootaccess.io/v1/scrape \\
  -d '{ "url": "https://target.com/pricing", "format": "markdown" }'
\\\`\\\`\\\`

**Agent Decision Workflow:**
1. **Check:** Is the info in the Search snippet?
2. **If YES:** Answer.
3. **If NO:** Call \`/scrape\` on the most relevant URL &rarr; Answer.
`;
