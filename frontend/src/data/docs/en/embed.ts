export const embedApiContent = `
# Embeddings API

The **Embeddings API** turns text into dense vectors for semantic search, RAG, clustering, and classification. Default model: **multilingual 1024-dim embeddings** (100+ languages). OpenAI-\`/v1/embeddings\`-compatible — drop-in for any client.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/embed" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "input": "RootAccess is a unified data + AI API"
  }'
\`\`\`

\`\`\`python
import requests

r = requests.post(
    "https://rootaccess.io/v1/embed",
    headers={
        "Authorization": "Bearer YOUR_TOKEN",
        "Content-Type": "application/json",
    },
    json={"input": ["Hello world", "Bonjour le monde", "你好世界"]},
)
for d in r.json()["data"]:
    print(d["index"], len(d["embedding"]))  # → 0 1024, 1 1024, 2 1024
\`\`\`

## OpenAI SDK compatibility

Because the request/response shape matches OpenAI's \`/v1/embeddings\`, you can point any OpenAI SDK at us:

\`\`\`python
from openai import OpenAI

client = OpenAI(base_url="https://rootaccess.io/v1", api_key="YOUR_TOKEN")
vec = client.embeddings.create(
    model="bge-m3",
    input="Embeddings via RootAccess",
).data[0].embedding
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`input\` | string \\| string[] | required | Single string or batch (up to **100 inputs** per request). |
| \`model\` | string | server default | Currently \`bge-m3\` on most instances. If a model name is given that doesn't match the loaded one, you get \`400\`. |

## Response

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

Vectors are L2-normalised: \`||embedding||_2 = 1.0\`. This means cosine similarity reduces to a dot product — convenient for downstream consumers (pgvector, Qdrant, Pinecone, Weaviate).

## Models

| Model | Dim | Languages | Use case |
| :--- | :---: | :--- | :--- |
| **\`bge-m3\`** (default) | 1024 | 100+ | Multilingual semantic search, RAG, cross-lingual retrieval |
| \`bge-small-en-v1.5\` | 384 | English only | Latency-sensitive English-only flows. Lighter, faster |

The active model is configured at server boot via \`EMBEDDING_MODEL\`. Discover it with [\`GET /v1/models\`](/docs/models).

## Use cases

- **RAG**. Embed your corpus once, then at query time embed the question and use cosine similarity for top-K retrieval.
- **Semantic search**. Replace keyword search where users misspell or paraphrase.
- **Deduplication**. Cosine > 0.95 on two documents = near-duplicate; cluster and merge.
- **Cross-lingual**. \`bge-m3\` projects "kid", "enfant", "Kind", "子供" close in vector space — searches transfer across locales.
- **Classification**. Embed labels once, embed inputs, cosine-match to the closest label (zero-shot). See also [/v1/route/classify](/docs/route).

## Batching

Batching is **strongly recommended** — both for throughput and cost. Sending 100 texts in one request:

- Pays 1 round-trip latency instead of 100.
- Is billed by **total tokens**, not per call — same price as 100 single calls, but ~50× faster.

\`\`\`python
texts = ["doc 1...", "doc 2...", ...]  # up to 100
batches = [texts[i:i+100] for i in range(0, len(texts), 100)]
for batch in batches:
    r = client.embed(input=batch)
\`\`\`

## Pricing

**€0.0001 per 1 000 input tokens**, billed on \`usage.prompt_tokens\` returned in the response. Round-trip is sub-100ms typical for a 32-token input, ~500ms for a full 100-input batch.

| Volume | Cost |
| :--- | :--- |
| 1 M tokens | €0.10 |
| 10 M tokens (typical small RAG corpus) | €1.00 |
| 100 M tokens (typical mid RAG corpus) | €10.00 |

Compared to OpenAI \`text-embedding-3-small\` (\\$0.020 / 1M tokens), RootAccess is the same order of magnitude with strict EUR pricing and a multilingual default.

## Limits

- **100 inputs / request** (batch).
- **8 192 tokens / input** maximum (anything longer is truncated server-side).
- Embeddings are **not** cached server-side — caller is expected to store them.

## See also

- [Models](/docs/models) — discover which embedding model is active.
- [Route](/docs/route) — zero-shot classification built on top of embeddings.
- Guide : [Web RAG](/docs/guides/rag).
`;
