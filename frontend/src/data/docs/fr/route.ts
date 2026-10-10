export const routeApiContent = `
# Route API — Classifieur d'intention + router intelligent

Classifie une requête utilisateur et décide quelle API / agent / tool downstream doit la traiter. Utilisée comme **AI gateway** en amont des appels LLM coûteux — décisions <100ms, sans LLM.

## Usage

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/route/classify" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "Trouve les restaurants étoilés à Paris 11",
    "candidates": [
      { "id": "search",  "desc": "recherche web généraliste" },
      { "id": "maps",    "desc": "POIs Google Maps par requête + localisation" },
      { "id": "answer",  "desc": "rag + réponse LLM structurée avec citations" }
    ]
  }'
\`\`\`

## Paramètres

| Champ | Type | Requis | Description |
| :--- | :--- | :--- | :--- |
| \`query\` | string | oui | Requête à classifier (1-1000 chars) |
| \`candidates\` | array | oui | Liste de \`{id, desc}\` — routes possibles |
| \`threshold\` | float | non | Confidence min pour pick (défaut 0.5) |
| \`intent\` | string | non | Intent pré-classifié optionnel pour boosting |

## Réponse

\`\`\`json
{
  "pick":        "maps",
  "confidence":  0.94,
  "threshold":   0.5,
  "all_scores": [
    { "id": "maps",    "score": 0.94 },
    { "id": "search",  "score": 0.41 },
    { "id": "answer",  "score": 0.28 }
  ],
  "latency_ms":  47,
  "cost":        0.0001
}
\`\`\`

Si aucun candidat ne dépasse \`threshold\`, \`pick\` est \`null\` — le caller fallback sur une route par défaut.

## Comment ça marche

1. **Embed la query** via un modèle d'embeddings compact (384-dim).
2. **Embed chaque \`desc\` candidat** (caché — mêmes candidates réutilisés = gratuit).
3. **Cosine similarity** entre query et chaque candidate.
4. **Top score** gagne si au-dessus de \`threshold\`.

Pas d'appel LLM. Pas de coût token au-delà du flat 0,0001 € / appel.

## Cas d'usage

- **AI Gateway** : devant tes appels GPT/Claude — route les queries simples vers du déterministe (cache, regex, KV lookup). Réduit facture LLM 40-60%.
- **Agent multi-tools** : ton agent a 12+ tools ? Routing en 50ms au lieu d'un function-call LLM full-context à chaque tour.
- **Triage d'intent** : chatbot support — auto-route entre billing / technique / sales sans passer par un LLM full-context.

## Tarif

**0,0001 € / appel**. Les embeddings des candidates sont cachés — réutiliser le même array \`candidates\` ne coûte rien de plus.
`;
