export const modelsContent = `
# API Models

\`GET /v1/models\` renvoie la liste live des IDs de modèles disponibles pour votre compte. **Compatible OpenAI** — drop-in pour tout SDK qui appelle \`/models\`.

## Démarrage rapide

\`\`\`bash
curl "https://rootaccess.io/v1/models" \\
  -H "Authorization: Bearer VOTRE_TOKEN"
\`\`\`

\`\`\`json
{
  "object": "list",
  "data": [
    {
      "id": "ra_rapide",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "LLM open-source rapide par RootAccess — tier Rapide"
    },
    {
      "id": "ra_equilibre",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "LLM RootAccess équilibré — tier Équilibré"
    },
    {
      "id": "ra_profonde",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "LLM RootAccess à raisonnement profond — tier Profond"
    },
    {
      "id": "ra_max",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "LLM RootAccess qualité maximale — tier Max"
    },
    {
      "id": "rootaccess-fast",
      "object": "model",
      "owned_by": "rootaccess",
      "created": 1736208000,
      "description": "Inférence frontier premium sous la seconde — tier Pro"
    }
  ],
  "default": "ra_rapide"
}
\`\`\`

## Ce qui est listé

L'endpoint liste les modèles servis par RootAccess sur sa propre infrastructure :

- **\`ra_rapide\`** — LLM open-source rapide par RootAccess. Tier Rapide (0,0035 € / requête). Réponses tout-terrain.
- **\`ra_equilibre\`** — LLM RootAccess équilibré. Tier Équilibré (0,0025 € / requête). RAG web optimisé.
- **\`ra_profonde\`** — LLM RootAccess à raisonnement profond. Tier Profond (0,0030 € / requête). Analyse complexe.
- **\`ra_max\`** — LLM RootAccess qualité maximale. Tier Max (0,0050 € / requête). Output plus qualitatif.
- **\`rootaccess-fast\`** — Inférence frontier premium sous la seconde. Tier Pro (0,0045 € / requête).

Si vous avez enregistré une clé [BYOK](/docs/byok) chez un provider LLM tiers, les modèles que vous pouvez cibler avec cette clé sont **aussi** listés dans la réponse (une entrée par modèle-provider). Ils apparaissent avec leurs IDs canoniques chez le provider.

## Chaîne de résolution

Quand une requête précise \`model\`, le serveur résout via cette chaîne :

1. **Match un modèle servi par RootAccess** (\`ra_rapide\`, \`ra_equilibre\`, \`ra_profonde\`, \`ra_max\`, \`rootaccess-fast\`) → routé vers le pool correspondant.
2. **Match un préfixe modèle provider** (ex. \`openai/gpt-4o-mini\`, \`claude-sonnet-4-6\`, \`gemini-2.0-flash\`) → résolu via votre clé [BYOK](/docs/byok) enregistrée pour ce provider. Renvoie \`400\` si aucune clé BYOK ne match.
3. **\`model\` introuvable** → renvoie \`400 Bad Request\` avec la liste des IDs dispos dans le body.
4. **\`model\` est \`null\` / omis** → utilise le \`default\` configuré (typiquement \`ra_rapide\`).

## Compatibilité SDK OpenAI

\`\`\`python
from openai import OpenAI

client = OpenAI(
  base_url="https://rootaccess.io/v1",
  api_key="VOTRE_TOKEN_ROOTACCESS",
)

# Liste tous les modèles que votre compte peut cibler.
for m in client.models.list().data:
    print(m.id, "→", m.owned_by)
\`\`\`

## Tarification

\`GET /v1/models\` est **gratuit** — pas de coût par appel, pas de tokens consommés. Rate-limité comme tout autre GET (défaut 600 req/min/IP).

## Voir aussi

- [API Answer](/docs/answer) — le consommateur principal de ces IDs de modèles.
- [BYOK](/docs/byok) — ajouter des modèles de providers tiers à votre compte.
`;
