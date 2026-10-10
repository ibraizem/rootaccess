export const webRagContent = `
# Guide 2: Web RAG (Retrieval-Augmented Generation)
### Feeding LLMs with Pure Signal, not HTML Noise.

## 1. The "Signal-to-Noise" Philosophy
The web is messy (Popups, Navbars, Ads, Tracking scripts).
If you send raw HTML to an LLM (OpenAI/Mistral):
*   **You waste money:** 80% of the HTML code is useless (billed tokens).
*   **You create hallucinations:** The model may read advertisement text and believe it's the article content.

**RootAccess acts as an industrial-grade purification filter.**

## 2. The "Markdown-First" Format
RootAccess does more than just remove \`<script>\` tags. Our Rust engine reconstructs the semantic structure of the page.

Transformation Example:

**Input (Web):** A complex React page with 2MB of JS.
**Output (RootAccess):**

\\\`\\\`\\\`markdown
# Article Title
*Author: John Doe | Date: Feb 17, 2026*

Here is the main article content explaining the concept...

## Technical sub-section
* Key point 1
* Key point 2
\\\`\\\`\\\`

This format is dense with information. A 1000-word article fits in less than 1.5k tokens, compared to 15k tokens for raw HTML.

## 3. Grounding Strategy (Factual Anchoring)
To prevent your RAG from inventing facts, use the **Search + Extract** combination.

### The "Fact-Check" Pattern:

1.  **Query:** "What is Nvidia's stock price?"
2.  **RootAccessSearch:** Finds \`finance.yahoo.com/quote/NVDA\`.
3.  **RootAccessExtract:** Scrapes the page.
4.  **RAG System Prompt:**
    > "You are a financial assistant. Use ONLY the Markdown context below. If the information is not there, say 'I don't know'."

## 4. Handling SPA Sites (Single Page Apps)
The nightmare of classic RAG is entirely JavaScript-based sites (React, Vue, Angular) that appear "empty" to curl or requests.

### The RootAccess Solution:
Our engine automatically detects if a page requires DOM rendering.
*   **If the site is static:** We use an ultra-fast Rust parser (50ms).
*   **If the site is dynamic:** We activate the internal rendering engine (without launching a full browser) to capture the final DOM state.

The API call remains the same. It's transparent for you.

\\\`\\\`\\\`rust
// Example of RAG integration in Rust
let context = rootaccess::extract("https://react-heavy-site.com")
    .format(Format::Markdown)
    .await?;

let prompt = format!("Context:\\n{}\\n\\nQuestion:...", context);
// Send 'prompt' to your local inference engine (.bin)
\\\`\\\`\\\`

> **Note:** Use dark code blocks with vivid syntax highlighting.

> **⚠️ Warning:** Never scrape in a loop without using our rotating residential proxies (included by default), or your server IP will be banned.

> **💡 Pro Tip:** Use the \`freshness: "day"\` parameter to force Google/Bing to return only content published in the last 24 hours.
`;
