export const rateLimitsContent = `
# Limites de débit (Rate Limits)

RootAccess applique des limites **par paliers automatiques**. Pas d'abonnement, pas de forfait à activer — votre palier est dérivé automatiquement du **total de crédits achetés** (\`credits_total\`), et chaque endpoint a son propre multiplicateur de charge pour qu'un endpoint coûteux ne sature pas les autres.

> **2× plus de marge que le marché établi.** Chaque palier double le plafond
> RPM des plans comparables chez Perplexity Sonar et Tavily.

## Les 6 paliers

| Palier | Crédits achetés (cumulés) | RPM de base (× 1.0 = scrape) |
| :---: | :--- | ---: |
| **Tier 0** | \`< 50 $\` | 40 |
| **Tier 1** | \`50 $\` – \`149 $\` | 100 |
| **Tier 2** | \`150 $\` – \`499 $\` | 200 |
| **Tier 3** | \`500 $\` – \`1 499 $\` | 400 |
| **Tier 4** | \`1 500 $\` – \`4 999 $\` | 1 000 |
| **Tier 5** | \`≥ 5 000 $\` | 2 000 |

Le changement de palier est **instantané** — dès qu'un achat de crédits est confirmé, le nouveau plafond RPM s'applique à la requête suivante. Pas de délai, pas de plan à reconfirmer.

> Les 2 € offerts à l'inscription vous placent en Tier 0.

## RPM par endpoint × palier

Chaque endpoint a un **multiplicateur de charge** qui reflète son coût réel (un crawl est plus lourd qu'une recherche). Le RPM effectif est \`rpm_base[tier] × multiplicateur\`.

| Endpoint | Multiplicateur | T0 | T1 | T2 | T3 | T4 | T5 |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| \`/v1/crawl\`, \`/v1/map\` | ×0.25 | 10 | 25 | 50 | 100 | 250 | 500 |
| \`/v1/answer\` | ×0.5 | 20 | 50 | 100 | 200 | 500 | 1 000 |
| \`/v1/documents\` | ×0.75 | 30 | 75 | 150 | 300 | 750 | 1 500 |
| \`/v1/scrape\` (référence) | ×1.0 | 40 | 100 | 200 | 400 | 1 000 | 2 000 |
| \`/v1/transcript\` | ×1.5 | 60 | 150 | 300 | 600 | 1 500 | 3 000 |
| \`/v1/search\` | ×2.0 | 80 | 200 | 400 | 800 | 2 000 | 4 000 |
| Tous les autres endpoints (défaut) | ×3.0 | 120 | 300 | 600 | 1 200 | 3 000 | 6 000 |

Le bucket défaut ×3.0 couvre : \`/v1/maps/*\`, \`/v1/route/classify\`, \`/v1/mcp/*\`, \`/v1/embed\`, \`/v1/brand\`, \`/v1/diff\`, \`/v1/batch\`, \`/v1/monitor\` (CRUD), \`/v1/translate\`, \`/v1/rephrase\`, et tous les endpoints CRUD (corpora, conversations, BYOK, API keys, billing, dashboard, models, admin).

RPM = requêtes par minute, mesurées sur une fenêtre glissante de 60 secondes. Chaque endpoint maintient son propre compteur, donc en saturer un n'affecte pas les autres.

## Limites spéciales

- **\`/public/neuro-web/stream\`** et **\`/public/neuro-web/chat\`** : 3 requêtes / jour / IP (playgrounds publics non authentifiés — usage démo uniquement).
- **\`/auth/login\`** : 5 tentatives / minute / IP (protection brute-force).
- **Trafic non authentifié** sur les routes protégées : 100 requêtes / minute / IP (plafond de repli ; il faut s'authentifier).

## Override par clé d'API

Vous pouvez fixer un RPM personnalisé sur une clé d'API spécifique depuis le dashboard (ou via l'endpoint admin). Quand il est défini, ce plafond prime sur le palier automatique pour les requêtes utilisant cette clé.

## En-têtes de réponse

Chaque réponse (succès ou 429) inclut :

- \`X-RateLimit-Limit\` : RPM maximal pour le couple endpoint/palier/clé courant.
- \`X-RateLimit-Remaining\` : requêtes restantes dans la fenêtre de 60 secondes.
- \`X-RateLimit-Reset\` : timestamp UTC (secondes) du prochain reset.

## Comportement 429

En cas de dépassement, vous recevez HTTP \`429 Too Many Requests\` avec un corps JSON :

\`\`\`json
{
  "error": "429",
  "message": "Limite de taux dépassée. Limite: 100 requêtes par minute."
}
\`\`\`

La réponse porte aussi un en-tête \`Retry-After\` (secondes à attendre). Respectez-le — les SDKs le font automatiquement avec backoff exponentiel.

## Au-delà du Tier 5

Besoin de plus de 4 000 RPM sur \`/v1/search\` ou d'une isolation dédiée ? Contactez-nous — les capacités haute charge soutenues sont provisionnées au cas par cas.
`;
