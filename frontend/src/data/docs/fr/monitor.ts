export const monitorApiContent = `
# API Monitor

L'**API Monitor** planifie l'exécution récurrente d'un endpoint RootAccess et **déclenche un webhook** quand un changement est détecté entre deux runs consécutifs.

Cas d'usage :
- Tracker la page de pricing d'un concurrent et être notifié quand elle change.
- Surveiller le site d'un régulateur pour de nouveaux articles matchant des mots-clés (RGPD, CNIL…).
- Polluer un Map d'un site cible quotidiennement et être notifié quand de nouvelles URLs apparaissent.
- Monitorer une query news et déclencher des agents downstream sur les nouvelles fresh.

Le scheduler tourne à l'intérieur du process API — pas de worker séparé à déployer. Les jobs créés ici commencent à s'exécuter au prochain tick (défaut 60 s).

## Créer un monitor

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/monitor" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "kind": "crawl",
    "query": "https://www.cnil.fr",
    "params": {
      "max_pages": 200,
      "max_depth": 3,
      "keywords": ["RGPD", "CNIL", "cookies", "DPO"]
    },
    "frequency_minutes": 60,
    "webhook_url": "https://votre-serveur.example.com/hooks/rootaccess",
    "webhook_secret": "wh_secret_4f8a9b2c..."
  }'
\`\`\`

## Paramètres

| Paramètre | Type | Description |
| :--- | :--- | :--- |
| \`kind\` | string | Parmi \`search\`, \`scrape\`, \`map\`, \`crawl\`, \`answer\`. |
| \`query\` | string | Query (pour search/answer) ou URL (pour scrape/map/crawl). 1–2000 chars. |
| \`params\` | object | Params spécifiques à l'endpoint (\`search_type\`, \`recency\`, \`keywords\`, \`max_pages\`…). Forwardés à l'endpoint cible à chaque run. |
| \`frequency_minutes\` | int (5–1440) | Cadence du poll. Minimum 5 minutes, maximum une fois par jour. |
| \`webhook_url\` | string (HTTPS) | Webhook appelé en cas de détection. Doit être \`https://\`. |
| \`webhook_secret\` | string | Optionnel. Si défini, chaque livraison webhook porte \`X-RootAccess-Signature: hmac-sha256(secret, body)\`. |
| \`condition\` | string | Expression optionnelle évaluée contre le diff. Vide = fire sur n'importe quel changement. |

## Payload webhook

Quand la condition matche, votre endpoint reçoit un POST :

\`\`\`json
{
  "monitor_id": "0c5c8b1a-...",
  "kind": "crawl",
  "fired_at": "2026-05-17T01:42:13Z",
  "previous_state_hash": "9f3a...",
  "current_state": { /* nouveau résultat de l'endpoint */ },
  "diff": { /* ce qui a changé depuis le dernier run */ }
}
\`\`\`

Header signature (si \`webhook_secret\` défini) :

\`\`\`
X-RootAccess-Signature: hmac-sha256=<hex>
X-RootAccess-Monitor-Id: 0c5c8b1a-...
X-RootAccess-Delivery: <uuid>
\`\`\`

Votre handler doit vérifier la signature et répondre \`2xx\` en moins de 10 secondes. Non-2xx déclenche des retries avec backoff exponentiel (5 retries sur ~30 minutes).

## Gérer les jobs

| Méthode | Path | But |
| :--- | :--- | :--- |
| \`POST\` | \`/v1/monitor\` | Créer un nouveau job |
| \`GET\` | \`/v1/monitor\` | Lister les jobs de l'org (récents en premier, max 200) |
| \`PATCH\` | \`/v1/monitor/:id\` | Pause / resume (\`{"status":"paused"}\` ou \`{"status":"active"}\`) |
| \`DELETE\` | \`/v1/monitor/:id\` | Suppression définitive |

## Tarification

Chaque run de monitor est facturé au **tarif standard de son endpoint sous-jacent** (ex. un crawl monitor toutes les heures sur 50 pages = 24 runs × 50 pages × 0,0005 € = 0,6 €/jour). Les runs échoués (site cible down, webhook 5xx, etc.) ne sont **pas facturés**.

La gestion du monitor lui-même est gratuite — pas de surcharge pour le scheduler.
`;
