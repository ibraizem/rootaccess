export const seoCrawlContent = `
# GUIDE 3 : CRAWL MASSIF & CARTOGRAPHIE (SEO) [STABLE]
### Comment mapper 10 000 pages sans faire fondre votre serveur.

## 1. La Stratégie de Découverte
La plupart des scrapers échouent à l'échelle parce qu'ils essaient de "cliquer" partout. C'est lent et détectable.
RootAccess utilise une approche chirurgicale basée sur la structure du graphe web.

### Le Pipeline de Cartographie

*   **Sitemap First :** Nous attaquons d'abord \`/sitemap.xml\` et \`/robots.txt\`. C'est la méthode la plus rapide (O(1)) pour obtenir 90% des URLs.
*   **Breadth-First Search (BFS) :** Si pas de sitemap, notre moteur Rust lance un crawl BFS limité à la profondeur 2 ou 3.
*   **Déduplication Hash-Based :** Chaque URL est hashée. Zéro doublon.

## 2. Implémentation : L'Endpoint /v1/map
Utilisez cet endpoint pour générer des audits SEO ou préparer un dataset d'entraînement.

\\\`\\\`\\\`bash
# Cartographier un domaine entier (Max 5000 pages par défaut)
curl -X POST https://rootaccess.io/v1/map \
  -H "Authorization: Bearer $ROOTACCESS_KEY" \
  -d '{
    "url": "https://example-ecommerce.com",
    "include_subdomains": false,
    "format": "json_list"
  }'
\\\`\\\`\\\`

### Réponse Streaming (NDJSON) :
Pour des sites massifs, ne chargez pas tout en mémoire. Consommez le flux.

\\\`\\\`\\\`json
{"url": "https://...", "status": 200, "depth": 0}
{"url": "https://...", "status": 200, "depth": 1}
...
\\\`\\\`\\\`

> **Performance Note :** Notre moteur peut mapper ~800 pages/seconde sur une connexion fibre standard grâce à l'IO asynchrone de Rust (Tokio).
`;
