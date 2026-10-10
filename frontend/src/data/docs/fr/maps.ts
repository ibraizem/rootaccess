export const mapsApiContent = `
# Maps API — Scraper de POIs Google Maps

L'**API Maps** extrait des Points d'Intérêt (POIs) de Google Maps via un pipeline headless. Trois endpoints :

| Endpoint | Cas d'usage | Coût |
| :--- | :--- | :--- |
| \`POST /v1/maps/search\` | Trouver des POIs par requête + localisation | 0,005 € / POI |
| \`POST /v1/maps/reviews\` | Extraire les avis d'un POI | 0,001 € / avis |
| \`POST /v1/maps/jobs\` | Bulk async — jusqu'à 100 requêtes par job | 0,005 € / POI |

## Recherche

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/maps/search" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "boulangerie paris 11",
    "location": "75011",
    "limit": 20,
    "language": "fr"
  }'
\`\`\`

### Paramètres

| Champ | Type | Requis | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string | oui | 1-200 caractères |
| \`location\` | string | non | Texte libre, lat,lng ou code postal |
| \`limit\` | integer | non | 1-50, défaut 20 |
| \`language\` | string | non | ISO 639-1, défaut \"fr\" |

### Réponse

\`\`\`json
{
  "query": "boulangerie paris 11",
  "count": 18,
  "pois": [
    {
      "title": "Du Pain et des Idées",
      "category": "Boulangerie",
      "address": "34 Rue Yves Toudic, 75010 Paris",
      "rating": 4.7,
      "review_count": 2134,
      "phone": "+33 1 42 40 44 52",
      "website": "https://dupainetdesidees.com",
      "lat": 48.8703,
      "lng": 2.3641,
      "google_url": "https://www.google.com/maps/place/...",
      "price_range": "€€"
    }
  ],
  "latency_ms": 4350,
  "cost": 0.09,
  "cached": false
}
\`\`\`

**Cache** : Moka in-memory, TTL 24h, key = \`hash(query + location + language + limit)\`. Les hits cache renvoient en <50ms avec \`"cached": true\` — **non refacturés**.

## Avis (Reviews)

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/maps/reviews" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{ "google_url": "https://www.google.com/maps/place/...", "limit": 30 }'
\`\`\`

Navigate la page POI, clique l'onglet *Avis*, scroll pour lazy-load, puis extrait \`{author, rating, date_text, text, owner_response?}\` pour chaque avis.

## Jobs bulk asynchrones

Pour 1-100 requêtes en batch :

\`\`\`bash
# 1. Enqueue (réponse immédiate, 202 Accepted)
curl -X POST "https://rootaccess.io/v1/maps/jobs" \\
  -H "Authorization: Bearer $TOKEN" \\
  -d '{
    "queries": ["restaurants paris 11", "boulangerie lyon 3"],
    "limit_per_query": 15
  }'
# → { "id": "uuid", "status": "pending", "total": 2 }
\`\`\`

\`\`\`bash
# 2. Polling status + résultats partiels
curl "https://rootaccess.io/v1/maps/jobs/$JOB_ID" \\
  -H "Authorization: Bearer $TOKEN"
\`\`\`

Le worker processe les queries **séquentiellement** côté infra RootAccess. Compter 3-8s par query.

## Pipeline d'extraction

1. **Browser** : moteur headless propriétaire, session fresh par scrape (pas de pollution DOM).
2. **Navigate** : \`google.com/maps/search/<q>\`. Fallback \`maps.google.com/maps?q=\` si bloqué.
3. **Scroll** : 3-pass × 800ms sur \`[role="feed"]\` pour forcer le lazy-load Google.
4. **Extract** : JS multi-sélecteur, priorise les sélecteurs structurels stables.
5. **Parse lat/lng** : depuis \`@<lat>,<lng>\` ou \`!3d<lat>!4d<lng>\` dans l'URL.
6. **Diagnostics** : si 0 result, le serveur loggue HTML length, page title, et flag \`has_anomaly\` (détection captcha/robot).

## Limites

- **Lat/lng** : présents sur 70-80% des POIs (Google n'expose la coord précise que sur la page détail).
- **Phone/website** : 40-60% (même raison).
- **Anti-bot Google** : rotation proxies résidentiels gérée côté infra RootAccess.
- **Cache 24h** auto sur toutes les queries.
- **Bulk** : 100 queries max par job. Au-delà, contactez-nous.
`;
