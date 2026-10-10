export const zeroMindContent = `
# GUIDE 5 : LE PIPELINE "ZERO-MIND" (INFÉRENCE CPU) [BETA]
### Raisonnement Souverain sur Matériel Standard.

## 1. La Philosophie .bin
Pourquoi payer des GPU H100 à 3$/heure pour des tâches de classification simples ?
RootAccess introduit le format \`.bin\` (AI Container), optimisé pour l'inférence sur CPU moderne (CPU moderne).

*   **Sécurité :** Modèle chiffré et signé.
*   **Vitesse :** "Speculative Decoding" activé par défaut.
*   **Coût :** Divisé par 10 vs API GPU.

## 2. Chainer Search + Reason (Le "Google Killer")
C'est ici que RootAccess brille. Vous pouvez chainer la recherche et le raisonnement en une seule requête atomique.

**Endpoint : /v1/answer (Le Pipeline Tout-en-Un)**

\\\`\\\`\\\`bash
curl -X POST https://rootaccess.io/v1/answer \
  -H "Authorization: Bearer $ROOTACCESS_KEY" \
  -d '{
    "query": "Analyse le sentiment des dernières news sur Tesla",
    "search_depth": "deep", 
    "model": "rootaccess-reasoning-cpu"
  }'
\\\`\\\`\\\`

### Ce que fait le Backend (Invisible pour vous) :
1.  **Search :** Récupère 10 articles récents sur Tesla.
2.  **Scrape :** Nettoie le contenu (enlève pubs/menus).
3.  **Inference (.bin) :** Le modèle CPU lit le contenu et génèrent la synthèse.
4.  **Return :** Vous recevez juste la réponse finale.

### Réponse :

\\\`\\\`\\\`json
{
  "answer": "Le sentiment est mitigé (Neutre/Négatif).",
  "reasoning": "Bien que les ventes soient en hausse [Source 1], les rappels de sécurité récents [Source 3] inquiètent les investisseurs.",
  "sources": [...]
}
\\\`\\\`\\\`

> **Note d'Architecture :** Utilisez ce mode pour les tâches de fond (batch processing, veille) où vous voulez une réponse garantie sans gérer l'orchestration complexe de LangChain.
`;
