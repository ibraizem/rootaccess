export const documentsApiContent = `
# Documents API — Multi-format extraction

Parse PDFs, Office docs (Word / Excel / PowerPoint), HTML, Markdown and plain text into clean structured content ready for LLM ingestion or full-text indexing. Table-aware, OCR fallback for scans.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/documents/parse" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/report.pdf",
    "format": "markdown"
  }'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/documents/parse",
    headers={"Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://example.com/report.pdf", "format": "markdown"},
)
print(r.json()["content"])
\`\`\`

## Parameters

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | yes | URL of the document to extract |
| \`format\` | string | no | \`markdown\` (default), \`text\`, \`json\` |
| \`preserve_tables\` | bool | no | Keep tables as markdown grids (default \`true\`) |
| \`ocr\` | string | no | \`auto\` (default), \`force\`, \`off\` |

## Supported formats

- **PDF** — table-aware, OCR fallback for scans.
- **DOCX / DOC** — styles preserved.
- **XLSX / XLS** — sheets converted to markdown tables.
- **PPTX / PPT** — slides as sections.
- **HTML** — cleaned (no nav/footer/ads).
- **MD / TXT** — passthrough with sanitization.
- **CSV** — table preview + column stats.

## Response

\`\`\`json
{
  "url":         "https://example.com/report.pdf",
  "format":      "markdown",
  "mime_type":   "application/pdf",
  "content":     "# Annual Report 2025\\n\\n## Executive Summary\\n...",
  "metadata": {
    "pages":      42,
    "title":      "Annual Report 2025",
    "author":     "Acme Corp",
    "created":    "2025-03-15",
    "language":   "en"
  },
  "tables_count":   8,
  "images_count":   23,
  "token_count":    14820,
  "latency_ms":     2340,
  "cost":           0.084
}
\`\`\`

## Pricing

**€0.002 per document** extracted. OCR is included (no extra fee). Multi-page documents are billed as a single document — there is no per-page surcharge on this endpoint.

Max document size : **20 MB**.
`;
