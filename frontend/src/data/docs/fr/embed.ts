export const embedApiContent = `
# API Embeddings

L'**API Embeddings** transforme du texte en vecteurs denses pour la recherche sémantique, le RAG, le clustering et la classification. Modèle par défaut : **embeddings multilingues 1024-dim** (100+ langues). Compatible OpenAI \`/v1/embeddings\` — drop-in pour n'importe quel client.

## Démarrage rapide

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/embed" \\
  -H "Authorization: Bearer VOTRE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "input": "RootAccess est une API unifiée data + IA"
  }'
\`\`\`

\`\`\`python
import requests

r = requests.post(
    "https://rootaccess.io/v1/embed",
    headers={
        "Authorization": "Bearer VOTRE_TOKEN",
        "Content-Type": "application/json",
    },
    json={"input": ["Hello world", "Bonjour le monde", "你好世界"]},
)
for d in r.json()["data"]:
    print(d["index"], len(d["embedding"]))  # → 0 1024, 1 1024, 2 1024
\`\`\`

## Compatibilité SDK OpenAI

Comme le format de requête/réponse matche \`/v1/embeddings\` d'OpenAI, vous pouvez pointer n'importe quel SDK OpenAI vers nous :

\`\`\`python
from openai import OpenAI

client = OpenAI(base_url="https://rootaccess.io/v1", api_key="VOTRE_TOKEN")
vec = client.embeddings.create(
    model="bge-m3",
    input="Embeddings via RootAccess",
).data[0].embedding
\`\`\`

## Paramètres

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| \`input\` | string \\| string[] | requis | String unique ou batch (jusqu'à **100 inputs** par requête). |
| \`model\` | string | défaut serveur | Actuellement \`bge-m3\` sur la plupart des instances. Si un nom de modèle ne matche pas celui chargé, vous recevez \`400\`. |

## Réponse

\`\`\`json
{
  "object": "list",
  "data": [
    {
      "object": "embedding",
      "index": 0,
      "embedding": [0.0123, -0.0456, 0.0789, ...]
    }
  ],
  "model": "bge-m3",
  "embedding_dim": 1024,
  "usage": {
    "prompt_tokens": 18,
    "total_tokens": 18
  }
}
\`\`\`

Les vecteurs sont **L2-normalisés** : \`||embedding||_2 = 1.0\`. Cela signifie que la similarité cosinus se réduit à un produit scalaire — pratique pour les consommateurs downstream (pgvector, Qdrant, Pinecone, Weaviate).

## Modèles

| Modèle | Dim | Langues | Cas d'usage |
| :--- | :---: | :--- | :--- |
| **\`bge-m3\`** (défaut) | 1024 | 100+ | Recherche sémantique multilingue, RAG, retrieval cross-lingue |
| \`bge-small-en-v1.5\` | 384 | English uniquement | Flows anglais latency-sensitive. Plus léger, plus rapide |

Le modèle actif est configuré au boot serveur via \`EMBEDDING_MODEL\`. Découverte via [\`GET /v1/models\`](/docs/models).

## Cas d'usage

- **RAG**. Embedder votre corpus une fois, puis au query time embedder la question et utiliser cosinus pour top-K retrieval.
- **Recherche sémantique**. Remplacer la recherche keyword où les users écrivent mal ou paraphrasent.
- **Déduplication**. Cosinus > 0,95 entre deux documents = quasi-doublons ; cluster + merge.
- **Cross-lingue**. \`bge-m3\` projette "kid", "enfant", "Kind", "子供" proches dans l'espace vecteur — les recherches transfèrent entre locales.
- **Classification**. Embedder les labels une fois, embedder les inputs, cosinus-match avec le label le plus proche (zero-shot). Voir aussi [/v1/route/classify](/docs/route).

## Batching

Le batching est **fortement recommandé** — à la fois pour le throughput et le coût. Envoyer 100 textes en une seule requête :

- Paye 1 round-trip latency au lieu de 100.
- Facturé par **total tokens**, pas par appel — même prix que 100 single calls, mais ~50× plus rapide.

\`\`\`python
texts = ["doc 1...", "doc 2...", ...]  # jusqu'à 100
batches = [texts[i:i+100] for i in range(0, len(texts), 100)]
for batch in batches:
    r = client.embed(input=batch)
\`\`\`

## Tarification

**0,0001 € pour 1 000 tokens d'entrée**, facturé sur \`usage.prompt_tokens\` retourné dans la réponse. Round-trip <100ms typique pour une input 32-tokens, ~500ms pour un batch complet 100-inputs.

| Volume | Coût |
| :--- | :--- |
| 1 M tokens | 0,10 € |
| 10 M tokens (corpus RAG petit typique) | 1,00 € |
| 100 M tokens (corpus RAG moyen typique) | 10,00 € |

Comparé à OpenAI \`text-embedding-3-small\` (0,020 \\$ / 1M tokens), RootAccess est dans le même ordre de grandeur avec pricing EUR strict et un défaut multilingue.

## Limites

- **100 inputs / requête** (batch).
- **8 192 tokens / input** max (au-delà, truncated server-side).
- Les embeddings ne sont **pas** cachés serveur-side — au caller de les stocker.

## Voir aussi

- [Models](/docs/models) — découvrir le modèle d'embedding actif.
- [Route](/docs/route) — classification zero-shot construite au-dessus des embeddings.
- Guide : [Web RAG](/docs/guides/rag).
`;
