export const searchApiContent = `
# API Web Search

L'**API Web Search** offre un accès temps réel à l'index web mondial via plusieurs moteurs (Bing, Brave, DuckDuckGo, Yahoo) fusionnés derrière un seul endpoint. Recherche web standard, news, papers académiques, images, vidéos.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "dernière fusée spacex",
    "country": "fr"
  }'
\`\`\`

\`\`\`python
import requests

response = requests.post(
    "https://rootaccess.io/v1/search",
    headers={
        "Authorization": "Bearer VOTRE_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "query": "dernière fusée spacex",
        "country": "fr",
    },
)
print(response.json())
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string (1–2000) | requis | La requête de recherche. |
| \`country\` | string | \`us\` | Code pays ISO 3166-1 alpha-2 (\`fr\`, \`us\`, \`de\`, \`jp\`, …). |
| \`limit\` | int | 10 | Nombre max de résultats (1–50). |
| \`search_type\` | string | \`general\` | \`general\`, \`news\`, \`scholar\`, \`images\`, \`videos\`. |
| \`recency\` | string | \`any\` | \`any\`, \`hour\`, \`day\`, \`week\`, \`month\`, \`year\`. |
| \`mode\` | string | \`standard\` | \`standard\` ou \`pro\` (auto-active expand + denoise + cluster). |
| \`expand\` | bool | false | Expansion LLM de la query (paraphrases). Auto-on en \`mode=pro\`. |
| \`denoise\` | bool | false | Filtrage anti-SEO-spam + dédup URL. Auto-on en \`mode=pro\`. |
| \`cluster\` | bool | false | Clustering léger par site/domaine. Auto-on en \`mode=pro\`. |
| \`domain_filter\` | string[] | — | Whitelist (\`["arxiv.org", "nature.com"]\`). |
| \`exclude_domains\` | string[] | — | Blacklist de domaines. |

## Mode pro

\`mode=pro\` active automatiquement :

- \`expand=true\` (expansion LLM de la query quand un engine est dispo)
- \`denoise=true\` (filtrage anti-SEO-spam + dédup URL)
- \`cluster=true\` (clustering léger par site/domaine)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "rust axum sse",
    "mode": "pro"
  }'
\`\`\`

Ou activer les flags manuellement :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "rust axum sse",
    "expand": true,
    "denoise": true,
    "cluster": true
  }'
\`\`\`

## Types de recherche

| Type | Description |
| :--- | :--- |
| \`general\` | Recherche web standard (défaut). |
| \`news\` | Articles de presse récents, triés par fraîcheur. |
| \`scholar\` | Papers académiques, thèses, citations. |
| \`images\` | Résultats images avec URLs miniatures. |
| \`videos\` | Résultats vidéos (YouTube, Vimeo, etc.). |

## Filtres avancés

Restreindre à des domaines ou fenêtres temporelles spécifiques :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/search" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "machine learning",
    "domain_filter": ["arxiv.org", "nature.com"],
    "recency": "month"
  }'
\`\`\`

## Structure de réponse

\`\`\`json
{
  "results": [
    {
      "title": "SpaceX lance Starship...",
      "link": "https://www.spacex.com/...",
      "snippet": "SpaceX a réussi à lancer...",
      "date": "il y a 2 heures",
      "source": "SpaceX"
    }
  ],
  "clusters": [
    {
      "label": "spacex.com",
      "results": [
        {
          "title": "SpaceX lance Starship...",
          "link": "https://www.spacex.com/...",
          "snippet": "SpaceX a réussi à lancer...",
          "source": "web",
          "published_date": null
        }
      ]
    }
  ]
}
\`\`\`

## Tarification

**0,001 € / requête**, flat. Pas de markup pour \`mode=pro\` — les heuristiques tournent serveur-side sans surcoût. L'expansion multi-query dans \`/v1/answer\` multiplie ce frais (cf. [Answer API](/docs/answer)).
`;
