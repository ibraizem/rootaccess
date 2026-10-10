export const diffApiContent = `
# Diff API

The **Diff API** compares a page against a previous version — either a previous URL snapshot or a previous markdown content you already have — and returns a structured diff (added/removed/changed text blocks, plus a summary).

Two modes :

1. **URL vs URL** — pass \`previous_url\` to compare the current URL against a different URL (typically the same page on a staging environment, or an archived snapshot).
2. **URL vs Content** — pass \`previous_content\` (markdown text) to compare the current URL against a previous content you have in your DB or cache.

## Quick start (URL vs URL)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/diff" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/pricing",
    "previous_url": "https://example.com/pricing?ts=2026-04-01"
  }'
\`\`\`

## Quick start (URL vs Content)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/diff" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/pricing",
    "previous_content": "# Pricing\\nFree plan: 100 calls/month..."
  }'
\`\`\`

\`\`\`python
import requests, pathlib
old_md = pathlib.Path("snapshots/pricing-2026-04.md").read_text()

r = requests.post(
    "https://rootaccess.io/v1/diff",
    headers={"Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://example.com/pricing", "previous_content": old_md},
)
diff = r.json()
print(f"{diff['additions_count']} additions, {diff['deletions_count']} deletions")
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | required | URL to snapshot **now**. Validated, must be public. |
| \`previous_url\` | string | — | URL of a previous snapshot (mode 1). |
| \`previous_content\` | string | — | Previous markdown content (mode 2). |

\`previous_url\` and \`previous_content\` are mutually exclusive. **At least one** must be provided. If both are given, \`previous_url\` takes precedence.

## Response

\`\`\`json
{
  "url": "https://example.com/pricing",
  "mode": "url_vs_url",
  "summary": "5 additions, 2 deletions. Pricing changed in Pro tier section.",
  "additions": [
    { "block": "## New Plan: Scale", "section": "Pricing" },
    { "block": "Includes priority support and dedicated SLAs.", "section": "Pricing" }
  ],
  "deletions": [
    { "block": "Free tier limited to 100 calls/month.", "section": "Pricing" }
  ],
  "modifications": [
    {
      "section": "Pricing > Pro",
      "before": "$29/month, 10 000 calls",
      "after":  "$29/month, 25 000 calls"
    }
  ],
  "additions_count": 5,
  "deletions_count": 2,
  "modifications_count": 1,
  "stability_score": 0.72,
  "latency_ms": 2840
}
\`\`\`

\`stability_score\` is a 0..1 metric : \`1.0\` means the two snapshots are identical, \`0.0\` means complete rewrite. Useful for alerting (\`if score < 0.5: notify product team\`).

## How it works

1. **Fetch the current URL** via the tier 1 HTTP (TLS-fingerprint, 80% of sites without JS).
2. **Extract clean markdown** (Readability-style: drop nav, ads, footers).
3. **Run a structural diff** on the cleaned markdown — block-level (paragraphs, headings, list items), not line-level — so cosmetic re-wrapping doesn't pollute results.
4. **Group changes by section** based on heading hierarchy.

## Use cases

- **Price-change alerting**. Diff a competitor's pricing page weekly ; if \`stability_score < 0.8\` push a Slack notification with the diff.
- **Terms-of-service tracking**. Legal teams monitor SaaS T&Cs : diff against the last reviewed copy, flag only when wording changes.
- **Rebrand detection**. Combine with [Brand](/docs/brand) : when colours or logo change AND content changes, you're seeing a rebrand.
- **Regression QA**. Diff the staging URL against prod after every deploy ; surface accidental copy changes before they ship.
- **Content audit**. Diff a clone's marketing site against the source's to find missing translations or stale copy.

## Limits

- **Two URLs / call**.
- **Public URLs only**. URLs resolving to private/internal IPs are rejected.
- **Markdown comparison**, not pixel-perfect rendering. If you need visual diff (screenshot-vs-screenshot), use [Scraper](/docs/scrape) with \`format: "screenshot"\` and an image-diff tool client-side.
- The diff runs server-side ; no LLM call is made — the structural diff is deterministic and reproducible.

## Pricing

**€0.004 per diff**, flat. Includes :

- 1 fetch of the current URL (worth €0.0005).
- 1 fetch of the previous URL **if** mode 1 (worth €0.0005).
- The diff computation and structuring.

So the marginal cost of a diff over two raw scrapes is about €0.003 — that's the value of the structural-diff layer.

## See also

- [Scraper](/docs/scrape) — to capture the snapshot yourself and pass \`previous_content\` next call.
- [Monitor](/docs/monitor) — automate diff-on-schedule with webhook notifications.
- [Brand](/docs/brand) — pair with Diff to detect rebrands automatically.
`;
