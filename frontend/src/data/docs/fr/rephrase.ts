export const rephraseApiContent = `
# API Write — Réécriture, grammaire, style

L'**API Write** réécrit un texte : corrige la grammaire, ajuste le style et le ton,
simplifie ou condense. C'est une alternative directe à DeepL Write — même
fonctionnement, **4× moins cher**, sous la même clé RootAccess que Translate,
Search ou Answer.

| Endpoint | Cas d'usage | Coût |
| :--- | :--- | :--- |
| \`POST /v1/rephrase\` | Réécrire une string ou un batch avec style + ton donné | **0,005 € / 1 000 caractères source** |

> Même tarif que Translate. Les hits cache (24h) sont gratuits.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/rephrase" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "on voulait genre vous prévenir que votre essai il finit bientôt ok",
    "style": "business",
    "tone": "diplomatic"
  }'
\`\`\`

Réponse :

\`\`\`json
{
  "rephrases": [
    {
      "detected_source_lang": "auto",
      "target_lang": "auto",
      "text": "Nous souhaitons vous informer que votre période d'essai arrive prochainement à son terme.",
      "billed_characters": 65
    }
  ],
  "total_characters": 65,
  "cost": 0.000325,
  "model": "ra_rapide",
  "style": "business",
  "tone": "diplomatic",
  "cached": false,
  "latency_ms": 310
}
\`\`\`

## Corps de requête

| Champ | Type | Requis | Description |
| :--- | :--- | :--- | :--- |
| \`text\` | string \\| array | oui | Texte à réécrire. String ou array (max 50) pour batch. |
| \`target_lang\` | string | non | ISO 639-1 + variant. \`"auto"\` conserve la langue source. Code différent = traduit + réécrit. |
| \`style\` | string | non | \`default\` \\| \`academic\` \\| \`business\` \\| \`casual\` \\| \`simple\` \\| \`concise\` |
| \`tone\` | string | non | \`default\` \\| \`enthusiastic\` \\| \`friendly\` \\| \`confident\` \\| \`diplomatic\` |
| \`context\` | string | non | Texte de cadrage non réécrit (audience, type de doc, …) |
| \`model\` | string | non | \`ra_rapide\` (défaut, tier Rapide) \\| \`ra_equilibre\` (tier Équilibré, optimisé contenu web) \\| \`ra_profonde\` (tier Profond) \\| \`ra_max\` (tier Max) \\| \`rootaccess-fast\` (tier Pro, Cerebras). BYOK non supporté sur cet endpoint. |

## Styles

| Style | Effet |
| :--- | :--- |
| \`default\` | Corrige grammaire, ponctuation, formulations maladroites. Conserve le registre. |
| \`academic\` | Terminologie précise, énoncés prudents, phrases complètes, pas de contractions. |
| \`business\` | Direct, courtois, orienté action. Voix active. |
| \`casual\` | Contractions OK, ton amical, vocabulaire accessible. |
| \`simple\` | Vocabulaire B1-B2, phrases courtes, pas de jargon. |
| \`concise\` | Coupe au moins 30 % de longueur, conserve toute l'information clé. |

## Tons

\`enthusiastic\` · \`friendly\` · \`confident\` · \`diplomatic\` · \`default\`.

Combinable librement avec n'importe quel style — par ex. \`style: "business",
tone: "enthusiastic"\` donne un copy commercial pêchu ; \`style: "simple",
tone: "friendly"\` donne du microcopy UI sympathique.

## Combiné : traduire + réécrire

Mets \`target_lang\` à un code différent de la source → l'API traduit ET réécrit
dans le style demandé.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/rephrase" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Our product is basically the best on the market period.",
    "target_lang": "FR",
    "style": "business",
    "tone": "confident"
  }'
\`\`\`

## Batch

Passe un array — jusqu'à 50 items, réécrits en parallèle côté serveur, facturés
à la somme des caractères source.

## Cache

Même logique que Translate : clé \`(text, target_lang, style, tone, model,
context)\`, TTL 24h, les hits retournent \`cached: true\` et \`cost: 0\`.

## Streaming (SSE)

Pour les documents longs où attendre la réécriture complète bloque l'interface,
utilisez l'endpoint streaming. Les tokens sont émis en Server-Sent Events
au fur et à mesure de leur production.

\`\`\`bash
curl -N -X POST "https://api.rootaccess.dev/v1/rephrase/stream" \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Le réchauffement climatique est un défi mondial complexe qui nécessite…",
    "style": "simple",
    "tone": "friendly"
  }'
\`\`\`

Chaque événement SSE contient une ligne \`data:\` avec un objet JSON partiel. Le
dernier événement porte \`"done": true\` accompagné des champs de facturation
(\`cost\`, \`latency_ms\`). L'endpoint bloquant \`POST /v1/rephrase\` n'est pas affecté.

- \`POST /v1/rephrase/stream\` — même pattern streaming pour l'API Write.

## Limites

| Limite | Valeur |
| :--- | :--- |
| Max caractères / texte | 131 072 |
| Max batch | 50 |
| Concurrence | Selon tier compte |

## Erreurs

| HTTP | Signification |
| :--- | :--- |
| 400 | Params invalides (style/tone inconnu, texte vide, batch > 50) |
| 401 | Clé API manquante ou invalide |
| 402 | Crédits insuffisants |
| 429 | Rate limit dépassé |
| 503 | Backend sélectionné non configuré |

## Tarifs concrets

| Volume | Coût |
| :--- | :--- |
| 10 000 fiches produit × 200 caractères | 10,00 € |
| 1 000 emails sortants × 500 caractères | 2,50 € |
| 100 brouillons d'articles × 5 000 caractères | 2,50 € |
| 1 M caractères / mois | 5,00 € |

DeepL Write Pro pour le même volume : **20,00 €** (4×).
`;
