export const translateApiContent = `
# API Translate — Traduction multi-langues

L'**API Translate** est une alternative directe à DeepL / Google Translate. Un seul
endpoint, 30+ langues plus variantes régionales, contrôle de formalité, glossaire,
batch jusqu'à 50.

| Endpoint | Cas d'usage | Coût |
| :--- | :--- | :--- |
| \`POST /v1/translate\` | Texte unique ou batch | **0,005 € / 1 000 caractères** |

> 4× moins cher que DeepL Pro (0,020 € / 1k caractères) et que Google Translate.
> Les hits cache (24h) sont gratuits.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/translate" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Hello, how are you?",
    "source_lang": "auto",
    "target_lang": "FR"
  }'
\`\`\`

Réponse :

\`\`\`json
{
  "translations": [
    {
      "detected_source_lang": "EN",
      "text": "Bonjour, comment allez-vous ?",
      "billed_characters": 19
    }
  ],
  "total_characters": 19,
  "cost": 0.0000095,
  "model": "ra_rapide",
  "cached": false,
  "latency_ms": 280
}
\`\`\`

## Corps de requête

| Champ | Type | Requis | Description |
| :--- | :--- | :--- | :--- |
| \`text\` | string \\| array | oui | Texte à traduire. String pour un item, array (max 50) pour batch. |
| \`target_lang\` | string | oui | Code ISO 639-1 avec variant optionnel (\`EN-US\`, \`PT-BR\`). |
| \`source_lang\` | string | non | ISO ou \`"auto"\`. Défaut \`"auto"\`. |
| \`formality\` | string | non | \`default\` \\| \`more\` \\| \`less\`. Actif sur DE, FR, IT, ES, NL, PL, PT, JA, RU. |
| \`context\` | string | non | Texte additionnel non traduit pour désambiguïser. |
| \`preserve_formatting\` | bool | non | Défaut \`true\`. Préserve retours ligne, casse, HTML/Markdown inline. |
| \`model\` | string | non | \`ra_rapide\` (défaut, tier Rapide) \\| \`ra_equilibre\` (tier Équilibré, optimisé contenu web) \\| \`ra_profonde\` (tier Profond) \\| \`ra_max\` (tier Max) \\| \`rootaccess-fast\` (tier Pro, Cerebras). BYOK non supporté sur cet endpoint. |
| \`glossary\` | object | non | Map \`{ terme_source: terme_cible }\` pour forcer des traductions exactes. |

## Langues supportées

**Codes principaux :** AR, BG, CS, DA, DE, EL, EN, ES, ET, FI, FR, HU, ID, IT, JA, KO,
LT, LV, NB, NL, PL, PT, RO, RU, SK, SL, SV, TR, UK, ZH.

**Variantes régionales (target only) :** \`EN-US\`, \`EN-GB\`, \`PT-PT\`, \`PT-BR\`, \`ES-419\`,
\`FR-CA\`, \`DE-CH\`, \`ZH-HANS\`, \`ZH-HANT\`.

## Traduction batch

Passe un array pour traduire jusqu'à 50 textes en parallèle. Facturation = somme des
caractères source. La clé de cache est calculée sur le batch entier — relancer deux fois
le même batch dans la fenêtre 24h = coût zéro la deuxième fois.

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/translate" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": [
      "Bienvenue sur notre plateforme.",
      "Votre essai expire dans 7 jours.",
      "Renouvelez pour conserver vos données."
    ],
    "target_lang": "EN-US",
    "formality": "less"
  }'
\`\`\`

## Formalité

Le champ \`formality\` bascule le registre sur les langues qui distinguent :

| Langue | \`more\` (formel) | \`less\` (informel) |
| :--- | :--- | :--- |
| FR | vous | tu |
| DE | Sie | du |
| ES | usted | tú |
| IT | Lei | tu |
| JA | desu/masu | da/casual |

Les langues qui ne distinguent pas retombent silencieusement sur \`default\`.

## Contexte

Le champ \`context\` apporte de l'information que le modèle utilise pour désambiguïser
mais qu'il **ne traduit pas**.

\`\`\`json
{
  "text": "The button is broken.",
  "target_lang": "FR",
  "context": "Bug report about a UI button in a SaaS dashboard."
}
\`\`\`

Sans contexte, "button" pourrait devenir "bouton-pression". Avec contexte → "bouton".

## Glossaire

Force la traduction exacte sur la terminologie critique (noms de produits, jargon,
mentions légales).

\`\`\`json
{
  "text": "Notre produit Helix scale automatiquement les workloads.",
  "target_lang": "EN-US",
  "glossary": {
    "Helix": "Helix",
    "scale": "auto-scale",
    "workloads": "workloads"
  }
}
\`\`\`

Les entrées sont injectées dans le system prompt avec consigne stricte de préservation.

## Modèles

| Valeur | Backend | Cas d'usage |
| :--- | :--- | :--- |
| \`fast\` *(défaut)* | Cluster inference haut débit | UI temps réel, latence sub-seconde. |
| \`quality\` | LLM premium | Contenu long, marketing, juridique. |
| \`local\` | Modèle self-hosted (Enterprise) | Déploiements air-gapped. |

## Cache

Toute réponse réussie est cachée 24h sur la clé \`(text, source_lang, target_lang,
formality, model, context)\`. Les hits sont facturés **0 €**, retournent immédiatement
avec \`"cached": true\` et \`"cost": 0\`. Parfait pour la localisation de contenu statique
récurrent (pages produit, emails).

## Streaming (SSE)

Pour les documents longs (>10 k caractères) où attendre la réponse complète bloquerait
l'interface, utilisez l'endpoint streaming. Les tokens sont émis en Server-Sent Events
au fur et à mesure de leur production.

\`\`\`bash
curl -N -X POST "https://api.rootaccess.dev/v1/translate/stream" \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "text": "Lorem ipsum dolor sit amet, consectetur adipiscing elit…",
    "source_lang": "auto",
    "target_lang": "FR",
    "model": "ra_rapide"
  }'
\`\`\`

Chaque événement SSE contient une ligne \`data:\` avec un objet JSON partiel. Le
dernier événement porte \`"done": true\` accompagné des champs de facturation
(\`cost\`, \`latency_ms\`). L'endpoint bloquant \`POST /v1/translate\` n'est pas affecté.

- \`POST /v1/translate/stream\` — UX type DeepL pour les documents longs (>10 k caractères).

## Limites

| Limite | Valeur |
| :--- | :--- |
| Max caractères par texte | 131 072 |
| Max taille batch | 50 |
| Max corps requête | 1 MB |
| Requêtes concurrentes | Selon tier compte (défaut 20) |

## Erreurs

| HTTP | Signification |
| :--- | :--- |
| 400 | Params invalides (code langue inconnu, texte vide, batch > 50) |
| 401 | Clé API manquante ou invalide |
| 402 | Crédits insuffisants |
| 429 | Rate limit dépassé |
| 503 | Backend sélectionné non configuré |

## Exemples de prix

| Volume | Coût |
| :--- | :--- |
| 1 page produit (5 000 caractères) traduite en 5 langues | 0,125 € |
| 100 avis utilisateurs × 200 caractères, 1 langue | 0,10 € |
| 10 000 strings UI SaaS × 80 caractères, 1 langue | 4,00 € |
| 1 M caractères / mois | 5,00 € |

DeepL Pro pour 1 M caractères = **20,00 €** (4×) avant les 4,99 €/mois d'abonnement.
`;
