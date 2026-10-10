export const batchApiContent = `
# API Batch

L'**API Batch** scrape 1–50 URLs en une seule requête, en parallèle, et renvoie une réponse unique avec tous les résultats. Pas de round-trips par URL, pas besoin de gérer la concurrence côté client.

Pour de l'exploration BFS sur un même site, utiliser [Crawl](/docs/crawl). Pour des URLs indépendantes (ex. liste de homepages concurrentes), Batch est la primitive adaptée.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/batch" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "urls": [
      "https://stripe.com",
      "https://anthropic.com",
      "https://vercel.com"
    ],
    "format": "markdown"
  }'
\`\`\`

\`\`\`python
import requests

urls = open("concurrents.txt").read().splitlines()  # une URL par ligne
r = requests.post(
    "https://rootaccess.io/v1/batch",
    headers={"Authorization": "Bearer VOTRE_TOKEN", "Content-Type": "application/json"},
    json={"urls": urls[:50], "format": "markdown"},
)
for result in r.json()["results"]:
    print(result["url"], "→", result["status"])
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`urls\` | string[] | requis | Liste de **1–50 URLs** à scraper. Chacune doit être absolue et résoudre vers une IP publique. |
| \`format\` | string | \`markdown\` | \`markdown\`, \`text\`, ou \`html\`. S'applique à chaque URL du batch. |

## Réponse

\`\`\`json
{
  "total_requested": 3,
  "successes": 3,
  "failures": 0,
  "results": [
    {
      "url": "https://stripe.com",
      "status": "success",
      "content": "# Stripe\\nFinancial infrastructure for the internet...",
      "metadata": { "title": "Stripe | Payments...", "fetched_at": "2026-05-18T12:34:56Z" }
    },
    {
      "url": "https://anthropic.com",
      "status": "success",
      "content": "...",
      "metadata": { "title": "Anthropic" }
    },
    {
      "url": "https://broken.example",
      "status": "failed",
      "error": "DNS resolution failed"
    }
  ],
  "latency_ms": 4280,
  "total_cost": 0.006
}
\`\`\`

Chaque \`results[*]\` a un \`status\` à \`success\` ou \`failed\`. Les entrées success portent \`content\` + \`metadata\`. Les entrées failed portent une string \`error\`.

## Modèle de concurrence

Le serveur traite jusqu'à **8 URLs en parallèle** par batch — assez pour saturer la tolérance des serveurs cibles sans déclencher les anti-bot. Pour un batch de 50 URLs avec un scrape typique à 1,5 s, vous récupérez le batch complet en ~10 s au lieu de 75 s en séquentiel.

## Cascade moteur

Même cascade scraping 2-couches que [Scraper](/docs/scrape) :

1. **Tier 1** — HTTP + Readability (tier 1), rapide.
2. **Tier 2** — Fallback Chromium-fingerprint V8 in-process pour les sites JS-heavy.

La cascade tourne **indépendamment par URL** — les sites rapides renvoient vite, les lents fallback de manière transparente sans bloquer le reste du batch.

## Cas d'usage

- **Veille concurrentielle**. Batch quotidien sur N homepages de concurrents, diff contre le contenu d'hier (cf. [Diff](/docs/diff)).
- **Enrichissement bulk de leads**. Liste de 50 lead-domains → batch scrape → injecter dans [Brand](/docs/brand) et [Answer](/docs/answer) pour des cartes lead AI-enrichies.
- **Pipelines news digest**. Batch sur les front pages de vos médias favoris, résumé par [Answer](/docs/answer).
- **Ingest RAG multi-source**. Bulk-fetch d'une liste d'URLs sources, puis indexer via [/v1/embed](/docs/embed).

## Quand utiliser Batch vs Crawl vs Map

| Pattern | Tool |
| :--- | :--- |
| 1 URL → markdown | [Scraper](/docs/scrape) |
| N URLs indépendantes → markdown | **Batch** (cette page) |
| 1 site → toutes ses sous-pages (BFS) | [Crawl](/docs/crawl) |
| 1 site → toutes les URLs (sans contenu) | [Map](/docs/map) |

## Tarification

**0,002 € par URL scrapée avec succès.** Les URLs en échec ne sont **pas** facturées. Un batch de 50 URLs avec 48 succès et 2 échecs coûte 0,096 €.

C'est volontairement plus élevé que d'appeler [Scraper](/docs/scrape) 50 fois (qui coûterait 0,025 €) — parce que Batch ajoute l'exécution parallèle + retry + handling unifié de la réponse par-dessus le scraping brut. Si vous n'avez pas besoin de ça, fan-out [Scraper](/docs/scrape) vous-même.

## Limites

- **50 URLs / appel**. Plus ? Envoyer plusieurs batches, ou nous contacter pour un endpoint bulk-job avec résultats async.
- **URLs publiques uniquement** (IPs privées/internes rejetées).
- **Format de sortie unique par batch** — vous ne pouvez pas mixer markdown et screenshot dans un même appel.

## Voir aussi

- [Scraper](/docs/scrape) — variante single-URL de cet endpoint.
- [Crawl](/docs/crawl) — pour exploration BFS dans un même domaine.
- [Map](/docs/map) — pour découverte d'URLs sans extraction de contenu.
- [Diff](/docs/diff) — pairer avec Batch + un batch précédent pour monitorer une liste de sites.
`;
