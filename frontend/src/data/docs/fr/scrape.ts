export const scrapeApiContent = `
# API Scraper

L'**API Scraper** transforme n'importe quel site web en données prêtes pour les LLMs. Gère le rendu JavaScript (V8 in-process), les protections anti-bot (TLS-fingerprint Chromium) et la conversion de format automatiquement.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/scrape" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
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
        "Authorization": "Bearer VOTRE_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "url": "https://react.dev",
        "format": "markdown",
    },
)
print(response.json()["content"])
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | requis | URL absolue de la page à scraper. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`html\`, \`screenshot\`. |
| \`stealth\` | bool | \`false\` | Force le rendu JS via le moteur Chromium-fingerprint (plus lent, gère les SPA). |
| \`wait_for\` | string | — | Sélecteur CSS à attendre avant extraction (sites SPA-heavy). |
| \`timeout_ms\` | int | 15000 | Timeout requête en ms. |
| \`include_images\` | bool | \`false\` | Inclut les URLs d'images dans la sortie markdown. |
| \`user_agent\` | string | — | Override de l'UA par défaut (rotation auto sinon). |

## Formats supportés

| Format | Description |
| :--- | :--- |
| \`markdown\` | Markdown propre et structuré (défaut). Nav/ads/footers nettoyés. |
| \`html\` | HTML brut, post-render. À utiliser pour les parsers downstream qui ont besoin de la fidélité DOM. |
| \`screenshot\` | Capture pleine-page PNG encodée en base64 data URI. |

## Cascade moteur

Le scraper tente d'abord le moteur le moins cher et fallback :

1. **Tier 1 — HTTP + Readability** (\`webclaw\`). Rapide, pas de JS. Fonctionne pour ~80% des sites news, blogs, docs.
2. **Tier 2 — Stealth JS rendering tier 2** (in-process). Déclenché quand tier 1 renvoie du contenu vide, quand \`stealth: true\`, ou quand le site est une SPA connue. Plus lent mais gère les sites JS-heavy sans binaire headless browser.

Mettre \`stealth: true\` pour skip tier 1 et aller direct au rendu JS.

## Features

- **Rendu JS in-process**. Pas de binaire Chrome/Chromium nécessaire côté serveur — runtime V8 embarqué.
- **TLS fingerprinting**. Les requêtes sortantes matchent un handshake Chromium réel, bypass la plupart des détecteurs JA3.
- **Anti-bot bypass**. Rotation proxies résidentiels, rotation UA, randomisation viewport.
- **Ad blocking**. Barres nav, footers, cookie banners, ads, et tracking pixels sont retirés avant conversion.

## Réponse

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

## Tarification

| Format | Prix par page |
| :--- | :--- |
| \`markdown\` / \`html\` | **0,0005 €** |
| \`screenshot\` | **0,001 €** |

Le rendu JS (\`stealth=true\` ou fallback auto) n'ajoute aucun frais. Les scrapes en échec (4xx/5xx après retries) ne sont **pas** facturés.
`;
