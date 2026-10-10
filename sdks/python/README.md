# rootaccess — Python SDK

Official Python SDK for [RootAccess](https://rootaccess.io) — Web search, scrape, crawl, answer (RAG), embeddings, brand identity, diff, batch, monitoring. Sync **and** async.

```bash
pip install rootaccess
```

## Quick start

```python
from rootaccess import RootAccess

ra = RootAccess(api_key="sk-ra-...")
results = ra.search(query="restaurants paris 11", limit=10)
print(results["results"][0]["title"])

# Streaming SSE — answer with sources
for event in ra.answer_stream(query="How does Stripe handle subs?", model="rootaccess-fast"):
    if event.event == "sources":
        print("Sources:", event.data)
    elif event.event == "chunk":
        print(event.data["text"], end="", flush=True)

# Embeddings (BGE-m3 1024-dim, compat OpenAI)
emb = ra.embed(input=["bonjour le monde", "hello world"])
print(len(emb["data"][0]["embedding"]))  # 1024
```

## Async

```python
import asyncio
from rootaccess import AsyncRootAccess

async def main():
    async with AsyncRootAccess(api_key="sk-ra-...") as ra:
        async for event in ra.crawl_stream(url="https://example.com", max_pages=20):
            print(event.event, event.data)

asyncio.run(main())
```

## Authentication

```python
RootAccess(api_key="sk-ra-...")         # API key → X-API-Key
RootAccess(api_key="eyJhbGciOi...")     # JWT → Authorization: Bearer
```

## All 19 endpoints

`search` · `scrape` · `crawl` · `crawl_stream` · `map` · `answer` · `answer_stream` · `transcript` · `documents` · `maps_search` · `maps_reviews` · `maps_job` · `maps_job_status` · `embed` · `route` · `brand` · `diff` · `batch` · `translate` · `rephrase` · `monitor_create` · `monitor_list` · `monitor_get` · `monitor_delete` · `list_models`

## Error handling

```python
from rootaccess import RootAccess, RootAccessError

try:
    ra.scrape(url="https://example.com")
except RootAccessError as e:
    print(f"[{e.status}] {e.code}: {e.message}")
    if e.status == 402:
        print("Insufficient credits — top up via Dashboard")
```

## License

MIT.
