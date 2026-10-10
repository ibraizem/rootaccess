export const quickStartContent = `
# Démarrage Rapide

Soyez opérationnel avec **RootAccess** en moins de 5 minutes.

## 1. Obtenez votre Clé API

Inscrivez-vous sur [rootaccess.io/dashboard](https://rootaccess.io/dashboard) pour obtenir votre clé API. Nous offrons **2€ de crédits gratuits** aux nouveaux utilisateurs, ce qui est suffisant pour environ 1 000 requêtes de recherche.

## 2. Faire une requête brute (via cURL)

L'API est accessible via HTTP standard. Voici comment tester rapidement :

### Recherche Web
\`\`\`bash
curl "https://rootaccess.io/v1/search?query=dernières%20actualités%20IA&country=fr" \\
  -H "Authorization: Bearer VOTRE_TOKEN"
\`\`\`

### Scraping
\`\`\`bash
curl "https://rootaccess.io/v1/scrape?url=https://news.ycombinator.com&format=markdown" \\
  -H "Authorization: Bearer VOTRE_TOKEN"
\`\`\`


## 3. Faites votre première requête

Voici comment effectuer une recherche web simple :

\`\`\`python
import requests

API_URL = "https://rootaccess.io/v1/search"
TOKEN = "VOTRE_TOKEN"

response = requests.get(
    API_URL,
    headers={"Authorization": f"Bearer {TOKEN}"},
    params={
        "query": "dernières actualités IA",
        "country": "fr"
    }
)

data = response.json()
for result in data["results"]:
    print(f"- {result['title']}: {result['link']}")
\`\`\`


## Prochaines Étapes

*   Consultez [l'API Answer](/docs/answer) pour construire des pipelines RAG.
*   En savoir plus sur les [Limites de Taux](/docs/rate-limits).
*   Explorez [l'API Scraper](/docs/scrape) pour extraire du contenu.
`;
