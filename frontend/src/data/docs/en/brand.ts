export const brandApiContent = `
# Brand API

The **Brand API** extracts a brand-identity snapshot from any public website : company name, logo variants (light/dark/SVG), brand colour palette, font stack, favicon, and Open Graph image. Single HTTP call, JSON response. No headless browser on your side.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/brand" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "https://stripe.com"}'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/brand",
    headers={"Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://stripe.com"},
)
brand = r.json()
print(brand["name"], brand["colors"])
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | required | Absolute URL of the brand homepage. Validated, must not point to a private/internal IP. |

## Response

\`\`\`json
{
  "url": "https://stripe.com",
  "name": "Stripe",
  "colors": [
    { "value": "#635BFF", "role": "primary",   "source": "css-var" },
    { "value": "#0A2540", "role": "secondary", "source": "css-var" },
    { "value": "#FFFFFF", "role": "background","source": "css-var" }
  ],
  "fonts": [
    { "family": "Sohne",  "role": "heading", "source": "font-face" },
    { "family": "Camphor","role": "body",    "source": "css-var"   }
  ],
  "logos": [
    { "src": "https://stripe.com/img/v3/logo-light.svg",  "variant": "light", "format": "svg" },
    { "src": "https://stripe.com/img/v3/logo-dark.svg",   "variant": "dark",  "format": "svg" }
  ],
  "logo_url":    "https://stripe.com/img/v3/logo-light.svg",
  "favicon_url": "https://stripe.com/favicon.ico",
  "og_image":    "https://stripe.com/img/og.png",
  "latency_ms":  640
}
\`\`\`

\`colors\` and \`fonts\` are sorted in salience order — \`colors[0]\` is the primary brand colour, \`fonts[0]\` is the dominant heading font. \`logos\` includes every variant we can detect (light/dark/SVG/PNG) so you can pick the one that matches your UI mode.

## How extraction works

1. **Fetch HTML** with a Chromium TLS fingerprint (handles most bot walls).
2. **Parse the DOM** for OG meta tags, manifest icons, theme-color, favicons.
3. **Walk CSS** for custom properties (\`--color-primary\`, etc.) and \`@font-face\` declarations.
4. **Sample inline styles** for prominent background / accent colours.
5. **Resolve relative URLs** so every logo/icon URL in the response is absolute.

The pipeline is purely server-side : no headless Chromium binary on your side, no API key for a third-party brand catalogue, no scraping quota to worry about.

## Use cases

- **Lead-gen enrichment**: pipe a CRM list through Brand to enrich each domain with its logo, palette, and OG image — populate email signatures, sales decks, customer portals.
- **Competitive monitoring**: snapshot brand identity weekly; diff palette and logo changes (rebrand detection).
- **Auto-themed white-label UI**: customer onboards by entering a URL ; you fetch their palette and instantly skin the dashboard.
- **Vendor due diligence**: pre-fill a vendor card with the brand colours, fonts, and visual assets before a procurement meeting.
- **Email personalisation**: send a "we've reviewed your site" cold-email that opens with the recipient's actual brand colour bar.

## Limits

- **One URL per call**. For bulk use [Batch](/docs/batch) wrapping individual Brand calls, or contact us for a dedicated bulk endpoint.
- **Public sites only**. URLs resolving to private / internal / loopback IPs are rejected.
- **Static-rendered HTML preferred**. Heavy SPA sites (where the brand info lives in client-only React state) may return partial results — try [Scraper](/docs/scrape) with \`stealth: true\` first if you need to force JS rendering.

## Pricing

**€0.003 per call**, flat. Failed extractions (4xx after retries, blocked) are **not** billed.

## See also

- [Scraper](/docs/scrape) — for full page content, not just brand metadata.
- [Diff](/docs/diff) — diff a brand snapshot against a baseline to detect rebrands.
- [Batch](/docs/batch) — wrap Brand calls when you have a list of domains.
`;
