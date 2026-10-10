export const sdkPythonContent = `
# Python SDK

Official RootAccess SDK for Python 3.9+. Covers all **19 endpoints** with sync **and** async clients, both with iterator-based SSE streaming.

\`\`\`bash
pip install rootaccess
\`\`\`

Source : [github.com/rootaccess/sdk-python](https://github.com/rootaccess) — MIT.

## Quick start (sync)

\`\`\`python
from rootaccess import RootAccess

client = RootAccess("sk-ra-...")
# JWTs also work: RootAccess("eyJhbGciOi...")

result = client.search(query="best restaurants paris 11e", limit=10)
for s in result["sources"]:
    print(s["url"])
\`\`\`

## Quick start (async)

\`\`\`python
import asyncio
from rootaccess import AsyncRootAccess

async def main():
    async with AsyncRootAccess("sk-ra-...") as client:
        result = await client.search(query="latest LLM benchmarks")
        return result

asyncio.run(main())
\`\`\`

## Auth detection

| Key prefix | Header set |
| :--- | :--- |
| \`sk-ra-...\` (API key) | \`X-API-Key: <key>\` |
| \`eyJ...\` (JWT) | \`Authorization: Bearer <jwt>\` |

## Streaming SSE

### Sync

\`\`\`python
for event in client.crawl_stream(url="https://example.com", limit=50):
    if event.event == "page":
        print("scraped:", event.data["url"])
\`\`\`

### Async

\`\`\`python
async def stream_answer():
    async with AsyncRootAccess("sk-ra-...") as client:
        async for ev in client.answer_stream(query="What is RAG?"):
            if ev.event == "chunk":
                print(ev.data["text"], end="", flush=True)
\`\`\`

## All 19 endpoints

\`\`\`python
# Search / Scrape / Map / Crawl
client.search(query=..., limit=10)
client.scrape(url=...)
client.map(url=...)
client.crawl(url=..., limit=50)

# Answer + Deep Research
client.answer(query=..., deep=True, search_context_size="large")

# Video / Documents / Maps
client.transcript(video_url=...)
client.documents(url=...)
client.maps_search(query=..., location="Paris, France")
client.maps_reviews(place_id=...)
job = client.maps_job(query=..., location=..., max_pois=200)
client.maps_job_status(job["job_id"])

# Embeddings + classification
client.embed(input=["hello", "world"])
client.route(query="transcribe this video")

# Brand / Diff / Batch
client.brand(url=...)
client.diff(url=..., baseline_html=...)
client.batch(urls=["...", "..."])

# Translate / Rephrase
client.translate(text=..., target_lang="es")
client.rephrase(text=..., style="formal")

# Monitor CRUD
client.monitor_create(url=..., frequency="daily")
client.monitor_list()
client.monitor_get(monitor_id)
client.monitor_delete(monitor_id)

# Model discovery
client.list_models()
\`\`\`

## Error handling

\`\`\`python
from rootaccess import RootAccess, RootAccessError

try:
    client.scrape(url="https://broken.example")
except RootAccessError as err:
    print(err.status, err.body)
\`\`\`

## Configuration

\`\`\`python
client = RootAccess(
    "sk-ra-...",
    base_url="https://rootaccess.io",   # default
    timeout=60.0,                        # seconds
)
\`\`\`

Both sync and async clients accept the same kwargs.
`;
