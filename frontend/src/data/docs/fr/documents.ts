export const documentsApiContent = `
# Documents API — Extraction multi-format

Parse PDF, Office (Word / Excel / PowerPoint), HTML, Markdown et texte brut en contenu structuré propre, prêt pour ingestion LLM ou indexation full-text.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/documents/parse" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/rapport.pdf",
    "format": "markdown"
  }'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/documents/parse",
    headers={"Authorization": "Bearer VOTRE_TOKEN", "Content-Type": "application/json"},
    json={"url": "https://example.com/rapport.pdf", "format": "markdown"},
)
print(r.json()["content"])
\`\`\`

## Paramètres

| Champ | Type | Requis | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | oui | URL du document à extraire |
| \`format\` | string | non | \`markdown\` (défaut), \`text\`, \`json\` |
| \`preserve_tables\` | bool | non | Conserver tableaux en grilles markdown (défaut \`true\`) |
| \`ocr\` | string | non | \`auto\` (défaut), \`force\`, \`off\` |

## Formats supportés

- **PDF** — table-aware, OCR fallback pour scans.
- **DOCX / DOC** — styles préservés.
- **XLSX / XLS** — feuilles → tableaux markdown.
- **PPTX / PPT** — slides → sections.
- **HTML** — nettoyé (no nav/footer/ads).
- **MD / TXT** — passthrough avec sanitization.
- **CSV** — preview + stats par colonne.

## Réponse

\`\`\`json
{
  "url":         "https://example.com/rapport.pdf",
  "format":      "markdown",
  "mime_type":   "application/pdf",
  "content":     "# Rapport Annuel 2025\\n\\n## Synthèse\\n...",
  "metadata": {
    "pages":      42,
    "title":      "Rapport Annuel 2025",
    "author":     "Acme Corp",
    "created":    "2025-03-15",
    "language":   "fr"
  },
  "tables_count":   8,
  "images_count":   23,
  "token_count":    14820,
  "latency_ms":     2340,
  "cost":           0.084
}
\`\`\`

## Tarification

**0,002 € par document** extrait. OCR inclus (no extra fee). Les documents multi-pages sont facturés comme un seul document — il n'y a pas de surcoût par page sur cet endpoint.

Taille max : **20 MB** par fichier.
`;
