export const mapApiContent = `
# API Map

L'**API Map** est le moyen le plus rapide de découvrir toutes les URLs d'un site web. Elle vérifie le sitemap d'abord, puis fait un BFS crawl en fallback. Jusqu'à **100 000 URLs par requête**.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/map" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "domain_url": "https://stripe.com",
    "url_limit": 10000
  }'
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`domain_url\` | string | requis | URL racine. |
| \`url_limit\` | int (1–100 000) | 5 000 | Plafond d'URLs retournées. |
| \`timeout\` | int (1 000–60 000) | 15 000 | Timeout total de l'opération en millisecondes. |
| \`max_depth\` | int (1–10) | 2 | Profondeur BFS si aucun sitemap n'est trouvé. |
| \`search_filter\` | string | — | Filtre des URLs retournées par substring (case-insensitive). |
| \`ignore_sitemap\` | bool | false | Saute la découverte sitemap, passe directement au BFS. |
| \`include_subdomains\` | bool | false | Autorise le suivi des liens vers les sous-domaines de l'hôte racine. |
| \`proxy_country\` | string | — | Code pays ISO 3166-1 alpha-2 (\`NZ\`, \`US\`, \`DE\`…). Route les requêtes sortantes via un proxy résident dans ce pays. Nécessite \`OBSCURA_PROXY_<COUNTRY>\` configuré côté serveur. Fail-soft si absent. |

## Exemple geo-routing — sites bloqués par pays

Certains sites bloquent le trafic hors d'un pays donné. Utilisez \`proxy_country\` pour router via un proxy résident :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/map" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "domain_url": "https://example.co.nz",
    "url_limit": 5000,
    "proxy_country": "NZ"
  }'
\`\`\`

Si le serveur a \`OBSCURA_PROXY_NZ\` configuré (ex. \`socks5://nz.proxy.example.com:1080\`), la requête passe au travers. Sinon elle part en direct et un warning est loggé.

## Forme de la réponse

\`\`\`json
{
  "urls": ["https://example.com/", "https://example.com/about", ...],
  "total": 4732,
  "source": "sitemap"
}
\`\`\`

\`source\` vaut \`sitemap\` quand les URLs viennent de \`sitemap.xml\` ou \`robots.txt\`, sinon \`crawl\`.

## Tarification

\`0,001 €\` flat par appel, peu importe le nombre d'URLs retournées. 10 URLs coûtent autant que 100 000.

## Quand utiliser Map vs Crawl

- **Map** découvre les URLs uniquement (titres + chemins). Pas cher, rapide.
- **Crawl** récupère le contenu Markdown complet de chaque URL. À utiliser après Map quand vous avez sélectionné les pages à lire.
`;
