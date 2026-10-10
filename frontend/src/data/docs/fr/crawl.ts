export const crawlApiContent = `
# API Crawl

L'**API Crawl** explore récursivement un site web depuis une URL racine : BFS sur les liens internes, même domaine uniquement, contenu extrait page par page (Markdown / texte / HTML). Deux modes : bloquant (\`/v1/crawl\`) ou streaming SSE live (\`/v1/crawl/stream\`).

## Démarrage rapide (bloquant)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/crawl" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://docs.python.org/3/",
    "max_pages": 50,
    "max_depth": 2
  }'
\`\`\`

## Démarrage rapide (streaming SSE)

Utilisez \`/v1/crawl/stream\` pour suivre la progression live sur de gros crawls — vous recevez chaque page dès qu'elle est scrappée, sans attendre la fin du crawl.

\`\`\`bash
curl -N -X POST "https://rootaccess.io/v1/crawl/stream" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://docs.python.org/3/",
    "max_pages": 200
  }'
\`\`\`

Événements SSE émis : \`phase\`, \`page\`, \`error\`, \`done\`. \`done\` porte \`total_pages\` et \`latency_ms\`.

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`url\` | string | requis | URL racine. Même domaine uniquement. |
| \`max_depth\` | int (1–5) | 2 | Profondeur des liens à suivre (1 = liens directs de la racine). |
| \`max_pages\` | int (1–500) | 50 | Plafond strict de pages crawlées. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`text\`, ou \`html\`. |
| \`stealth\` | bool | false | Force le tier JS-rendering (Chromium-fingerprint, plus lent ; bypass Cloudflare / anti-bots avancés). |
| \`keywords\` | string[] | — | Filtre pages retournées par mot-clé (case-insensitive, **OR-logic**). Seules les pages dont le titre OU le contenu matche au moins un keyword sont retournées. |
| \`exclude_patterns\` | string[] | — | Skip les URLs matchant l'un de ces patterns regex. |
| \`follow_external\` | bool | false | Autorise les sous-domaines même eTLD+1 (ex: crawl sur \`docs.python.org\` suivra \`pypi.python.org\`). |

## Filtre keyword — exemple veille concurrentielle

Cas d'usage typique : **veille légale / réglementaire**. Crawler un cabinet d'avocats ou un site régulateur et ne garder que les articles touchant à certains sujets :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/crawl" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://www.cnil.fr",
    "max_pages": 200,
    "max_depth": 3,
    "keywords": ["RGPD", "CNIL", "cookies", "données personnelles", "DPO"]
  }'
\`\`\`

Résultat : seules les pages matchant l'un de ces termes sont retournées. Le crawler explore quand même tout le site pour les trouver — la facturation se fait sur les **pages crawlées avec succès**, pas sur les pages renvoyées. Vous pouvez crawler 200 pages et recevoir les 12 qui parlent vraiment de vos sujets.

## Forme de réponse

\`\`\`json
{
  "total_pages": 12,
  "root_url": "https://www.cnil.fr",
  "pages": [
    {
      "url": "https://www.cnil.fr/fr/...",
      "title": "Cookies et traceurs : que dit la loi ?",
      "content": "# Cookies et traceurs...",
      "depth": 2,
      "links_found": 47,
      "fetched_at": "2026-05-18T12:34:56Z"
    }
  ],
  "latency_ms": 18450
}
\`\`\`

## Tarification

**0,0005 € par page crawlée avec succès.** Les pages en échec sont gratuites. Le filtrage par \`keywords\` ne fait **pas** baisser le coût — le crawler fait quand même le boulot ; vous récupérez juste un set de résultats plus propre. Même prix pour les endpoints bloquant et streaming.

## Moteur

Même stack scraping 3-couches que [Scraper](/docs/scrape) : \`spider\` (BFS engine, concurrence adaptive, robots.txt, sitemap, cache ETag) + \`webclaw\` (HTTP + extract) + fallback Chromium-fingerprint V8 pour les pages JS-heavy.

## Limites

- **Même domaine uniquement** : les liens externes ne servent qu'à la découverte, jamais crawlés. Utilisez \`follow_external: true\` pour autoriser les sous-domaines.
- \`max_pages × max_depth\` est borné par votre tier rate-limit (cf. [Rate Limits](/docs/rate-limits)).
- Pour de la découverte d'URL sans extraction de contenu, utilisez [Map](/docs/map) — moins cher et plus rapide.
- Pour du batch sur URLs indépendantes sans BFS, utilisez [Batch](/docs/batch).
`;
