export const buildingAgentsContent = `
# Guide 1 : Construire des Agents Autonomes
### L'Architecture de la "Boucle Sensorielle" à Latence Nulle.

## 1. Introduction : Le Problème de la Perception
Un Agent IA est une boucle de contrôle : **Observer** &rarr; **Orienter** &rarr; **Décider** &rarr; **Agir**.
La plupart des agents échouent à l'étape "Observer" car les APIs de recherche classiques introduisent une latence de 2 à 5 secondes. Pour un agent vocal ou de trading, c'est inacceptable.

Ce guide explique comment utiliser RootAccess comme le système sensoriel temps réel de votre agent.

## 2. L'Architecture "Zero-Wait"
L'objectif est d'injecter le contexte du monde réel dans la fenêtre de contexte du LLM pendant que l'utilisateur parle ou avant que le modèle ne commence à générer.

### Le Pipeline Séquentiel (Classique vs RootAccess)

❌ **Architecture Legacy (Lente)**
\`User Query\` -> \`LLM (Call Tool)\` -> \`Python Script\` -> \`Puppeteer (Spin up Chrome)\` -> \`Wait 3s\` -> \`Parse HTML\` -> \`LLM Response\`.
**Total : ~6 secondes.**

✅ **Architecture RootAccess (Rapide)**
\`User Query\` -> \`RootAccessSearch (Parallel)\` -> \`RootAccessExtract (Rust)\` -> \`Inject Context\` -> \`LLM Stream\`.
**Total : ~400ms (Invisible pour l'utilisateur).**

## 3. Implémentation : La Boucle de Recherche
Pour un agent de vente ou de support, utilisez l'endpoint \`/v1/search\` avec le mode strict.

\`\`\`bash
# Récupérer les faits bruts sans naviguer (Mode Ultra-Rapide)
curl -X POST https://rootaccess.io/v1/search \\
  -H "Authorization: Bearer $ROOTACCESS_KEY" \\
  -d '{
    "query": "Dernières fonctionnalités Rust 1.85",
    "mode": "fast",
    "num_results": 3
  }'
\`\`\`

Sortie JSON Normalisée (Prête pour l'Agent) :

\`\`\`json
{
  "latency_ms": 142,
  "results": [
    {
      "title": "Announcing Rust 1.85.0",
      "snippet": "Stabilization of async closures and const traits...",
      "source": "blog.rust-lang.org",
      "url": "..."
    }
  ]
}
\`\`\`

> **Conseil d'Ingénieur :** N'envoyez pas tout le JSON au LLM. Extrayez uniquement les champs \`snippet\` et \`source\` pour économiser des tokens.

## 4. Deep Diving : Quand l'Agent doit "Lire"
Si le snippet ne suffit pas, l'agent doit "lire" la page. N'utilisez jamais de HTML brut. Cela pollue l'attention du modèle.
Utilisez \`/v1/scrape\` pour obtenir du Markdown.

\`\`\`bash
curl -X POST https://rootaccess.io/v1/scrape \\
  -d '{ "url": "https://target.com/pricing", "format": "markdown" }'
\`\`\`

**Workflow de Décision de l'Agent :**
1. **Check :** L'info est-elle dans le snippet Search ?
2. **Si OUI :** Répondre.
3. **Si NON :** Appeler \`/scrape\` sur l'URL la plus pertinente &rarr; Répondre.
`;
