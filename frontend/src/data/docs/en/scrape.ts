export const scrapeApiContent = `
# Scraper API

The **Scraper API** turns any website into LLM-ready data. It handles JavaScript rendering (V8 in-process), anti-bot protections (Chromium TLS fingerprinting), and format conversion automatically.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/scrape" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://react.dev",
    "format": "markdown"
  }'
\`\`\`

\`\`\`python
import requests

response = requests.post(
    "https://rootaccess.io/v1/scrape",
    headers={
        "Authorization": "Bearer YOUR_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "url": "https://react.dev",
        "format": "markdown",
    },
)
print(response.json()["content"])
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | required | Absolute URL of the page to scrape. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`html\`, \`screenshot\`. |
| \`stealth\` | bool | \`false\` | Force JS rendering via Chromium-fingerprint engine (slower, handles SPA). |
| \`wait_for\` | string | — | CSS selector to wait for before extracting (SPA-heavy sites). |
| \`timeout_ms\` | int | 15000 | Request timeout in ms. |
| \`include_images\` | bool | \`false\` | Embed image URLs in markdown output. |
| \`user_agent\` | string | — | Override default UA string (rotated by default). |

## Supported formats

| Format | Description |
| :--- | :--- |
| \`markdown\` | Clean, structured markdown (default). Stripped of nav/ads/footers. |
| \`html\` | Raw HTML, post-render. Use this for downstream parsers that need DOM fidelity. |
| \`screenshot\` | Full-page PNG screenshot encoded as base64 data URI. |

## Engine cascade

The scraper tries the cheapest engine first and falls back:

1. **Tier 1 — Fast HTTP + Readability**. No JS. Works for ~80% of news sites, blogs, docs.
2. **Tier 2 — Stealth JS rendering (in-process)**. Triggered when tier 1 returns empty content, when \`stealth: true\`, or when the site is a known SPA. Slower but handles JS-heavy sites with a Chromium-fingerprinted runtime.
3. **Tier 3 — Full headless Chrome**. Fallback for the hardest anti-bot SPAs (Datadome, PerimeterX, Cloudflare Turnstile). Triggered automatically when tier 2 returns insufficient content.

Set \`stealth: true\` to skip tier 1 and go straight to JS rendering.

## Features

- **JS rendering in-process**. No Chrome/Chromium binary needed on the server — we ship a V8 runtime.
- **TLS fingerprinting**. Outgoing requests match a real Chromium handshake, bypassing most JA3-based bot detectors.
- **Anti-bot bypass**. Residential proxy rotation, UA rotation, viewport randomisation.
- **Ad blocking**. Nav bars, footers, cookie banners, ads, and tracking pixels are stripped before conversion.

## Response

\`\`\`json
{
  "url": "https://react.dev",
  "content": "# React\\n\\nThe library for web and native user interfaces...",
  "format": "markdown",
  "metadata": {
    "title": "React",
    "description": "The library for web and native user interfaces",
    "language": "en",
    "fetched_at": "2026-05-18T12:34:56Z",
    "tier": "http"
  }
}
\`\`\`

## Pricing

| Format | Price per page |
| :--- | :--- |
| \`markdown\` / \`html\` | **€0.0005** |
| \`screenshot\` | **€0.001** |

JS rendering (\`stealth=true\` or auto-fallback) carries no additional fee. Failed scrapes (4xx/5xx after retries) are **not** billed.
`;
