export const mapsApiContent = `
# Maps API — Google Maps POI scraper

The **Maps API** extracts Points of Interest (POIs) from Google Maps via a headless browser pipeline. Three endpoints :

| Endpoint | Use case | Cost |
| :--- | :--- | :--- |
| \`POST /v1/maps/search\` | Find POIs matching a query + location | €0.005 / POI |
| \`POST /v1/maps/reviews\` | Extract reviews for a single POI | €0.001 / review |
| \`POST /v1/maps/jobs\` | Bulk async — up to 100 queries per job | €0.005 / POI |

## Search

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

### Parameters

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string | yes | 1-200 chars. Free text (\"restaurants paris 11\", \"vétérinaire\") |
| \`location\` | string | no | Optional. Free text (\"Paris\"), lat,lng (\"48.85,2.35\") or postal code |
| \`limit\` | integer | no | 1-50, default 20 |
| \`language\` | string | no | ISO 639-1, default \"fr\". Influences Google UI locale |

### Response

\`\`\`json
{
  "query": "boulangerie paris 11",
  "location": "75011",
  "count": 18,
  "pois": [
    {
      "title": "Du Pain et des Idées",
      "category": "Bakery",
      "address": "34 Rue Yves Toudic, 75010 Paris",
      "rating": 4.7,
      "review_count": 2134,
      "phone": "+33 1 42 40 44 52",
      "website": "https://dupainetdesidees.com",
      "hours_text": "Open · Closes 8 PM",
      "lat": 48.8703,
      "lng": 2.3641,
      "google_url": "https://www.google.com/maps/place/.../@48.87,2.36,15z",
      "price_range": "€€",
      "thumbnail_url": null
    }
  ],
  "latency_ms": 4350,
  "cost": 0.09,
  "cached": false
}
\`\`\`

**Caching** : Moka in-memory, TTL 24h, key = \`hash(query + location + language + limit)\`. Cache hits return in <50ms with \`"cached": true\`. Cache hits are NOT re-billed.

## Reviews

Extract reviews for a single POI :

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/maps/reviews" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "google_url": "https://www.google.com/maps/place/Le+Servan/@48.86,2.38,15z",
    "limit": 30
  }'
\`\`\`

The pipeline navigates the POI page, clicks the *Reviews* tab, scrolls to lazy-load entries, then extracts \`{author, rating, date_text, text, owner_response?}\` for each review.

## Bulk async jobs

For 1-100 queries processed in batch :

\`\`\`bash
# 1. Enqueue (returns immediately with 202 Accepted)
curl -X POST "https://rootaccess.io/v1/maps/jobs" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "queries": [
      "restaurants paris 11",
      "boulangerie lyon 3",
      "pharmacie marseille"
    ],
    "limit_per_query": 15,
    "language": "fr"
  }'

# Response : { "id": "abc-uuid", "status": "pending", "total": 3 }
\`\`\`

\`\`\`bash
# 2. Poll status (partial results visible at each completed query)
curl "https://rootaccess.io/v1/maps/jobs/$JOB_ID" \\
  -H "Authorization: Bearer $TOKEN"

# Response :
# {
#   "status": "running",  // pending | running | completed | failed | cancelled
#   "completed": 2,
#   "total": 3,
#   "results": [
#     { "query": "restaurants paris 11", "count": 15, "pois": [...], "latency_ms": 4200 },
#     { "query": "boulangerie lyon 3",   "count": 8,  "pois": [...], "latency_ms": 3850 }
#   ],
#   "total_cost": 0.115
# }
\`\`\`

\`\`\`bash
# 3. List recent jobs
curl "https://rootaccess.io/v1/maps/jobs?limit=20" \\
  -H "Authorization: Bearer $TOKEN"
\`\`\`

The worker processes queries **sequentially** (our headless engine = ~200MB RAM per session, parallelism would saturate). Expect 3-8s per query.

## Pipeline architecture

1. **Browser** : our headless engine stealth, fresh session per scrape (no DOM pollution).
2. **Navigate** : \`google.com/maps/search/<q>\`. Falls back to \`maps.google.com/maps?q=\` if blocked (multi-endpoint).
3. **Scroll** : 3-pass × 800ms on \`[role="feed"]\` to force Google's lazy-load.
4. **Extract** : multi-selector JS, prioritizing structural selectors (\`a[href*="/maps/place/"]\`, \`aria-label\`) over obfuscated CSS classes.
5. **Parse lat/lng** : from URL formats \`@<lat>,<lng>\` or \`!3d<lat>!4d<lng>\`.
6. **Diagnostics** : if 0 results, server logs include HTML length, page title, and \`has_anomaly\` flags (captcha/robot detection).

## Limits & notes

- **Lat/lng** : present on ~70-80% of POIs. Some require clicking the POI for details.
- **Phone/website** : present on ~40-60% (same reason).
- **Anti-bot** : residential proxy rotation handled on RootAccess infrastructure.
- **Cache** : results cached 24h. Re-running the same query is free.
- **Bulk** : 100 queries max per job. For larger batches, contact us.
`;
