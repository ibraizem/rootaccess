# RootAccess V2

Plateforme API orientée recherche web / scraping / extraction de leads / LLM. Backend Rust (Axum + Tokio), frontend Vite/React, inférence LLM locale via FFI vers llama.cpp.

Base de données : `neuro_db` (PostgreSQL). Cache : Redis.

---

## Architecture

```
rootaccess-v2/
├── crates/neuro-api         ← API HTTP Axum (port 3000)
├── crates/neuro-worker      ← Worker async (Redis Streams)
├── crates/nc-convert        ← Conversion modèles (AIC, GGUF, K/I-quants, BitNet)
├── crates/ra-pilot-*        ← Moteur de rendu web in-process (html5ever + deno_core/V8 + CDP)
├── crates/allax-research    ← Export PDF/PPTX server-side (pour Allax CRM)
├── frontend/                ← Dashboard client (Vite + React)
├── allax_lead/              ← LP marketing Allax (référence, design à adapter)
├── third_party/oul-c        ← llama.cpp vendor (FFI dynamique)
├── sdks/                    ← 10 clients API (python, ts, go, rust, java…)
├── migrations/              ← 39 migrations SQL partagées
└── config/                  ← BYOK providers + routing policies
```

## Stack

| Technologie | Usage |
|-------------|-------|
| **Rust** (Axum 0.7) | Serveur HTTP principal |
| **Tokio** | Runtime async |
| **SQLx** (Postgres) | Persistance (`neuro_db`) |
| **Redis** | Cache, rate-limit, streams worker |
| **Stripe** | Billing |
| **Prometheus** | Métriques |
| **Sentry** | Error tracking |
| **oul-c** (llama.cpp) | Inférence LLM locale (GGUF) |
| **ra-pilot** (html5ever + deno_core) | Scraping stealth in-process |
| **Vite + React 19** | Dashboard client |

## Base de données

`neuro_db` contient les tables du socle RootAccess :
- users, organizations, api_keys, subscriptions
- searches, scrapes, maps, crawls, leads, leads_jobs
- workspaces (RAG), research_sessions, conversations
- documents, corpus (RAG), answers, permalinks
- billing (credits, usage logs, Stripe)
- byok_provider_keys, admin_provider_keys
- monitor_jobs, search_cache
- settings, user_preferences

Les tables `leads`, `leads_jobs`, `research_sessions` sont écrites par le worker Rust et lues par Allax CRM (webhook HMAC).

## Endpoints

### Public
- `GET /health` — Health check
- `POST /auth/register`, `POST /auth/login` — Auth
- `POST /webhook/stripe` — Webhook Stripe
- `GET /metrics` — Prometheus

### Protégés (JWT ou X-API-Key)
- `GET /auth/me` — Profil
- Dashboard : stats, settings, keys, usage
- Billing : subscription, portal, add-funds

### APIs facturables (RootAccess)
- `GET /v1/search` — Recherche web
- `GET /v1/scrape` — Scraping single-page
- `GET /v1/map` — Sitemap discovery
- `GET /v1/answer` — RAG avec synthèse LLM
- `GET /v1/transcript` — Transcription
- `GET /v1/crawl` — Crawl multi-page avec stream SSE
- `GET /v1/documents` — Parsing documents (PDF, image → OCR)
- `POST /v1/route` — Routage intelligent
- `GET /v1/mcp/tools`, `POST /v1/mcp/call` — MCP protocol
- `POST /v1/tts` — TTS (Darija, OuteTTS 500M)
- `POST /v1/leads/extract` — Extraction leads (consommé par Allax CRM)
- `POST /v1/workspaces/:id/search` — Research RAG (consommé par Allax CRM)
- `POST /v1/maps/search` — Recherche POI Google Maps

### Admin
Stats, users, orgs, usage, rate-limits, system/diagnostics, system/settings.

## Intégration Allax CRM

Allax CRM (SaaS NestJS distinct, base `devlink_crm`) consomme les API RootAccess :

1. **Proxy service-account** : le CRM forwarde les requêtes de ses utilisateurs via `/api/allax/v{1,2}/*` en s'authentifiant avec une clé API dédiée (`X-API-Key`). Toutes les requêtes sont attribuées à l'org machine `allax-saas`.

2. **Webhook leads** : le worker Rust pousse les leads extraits dans le CRM via `POST /api/leads/allax-ingest` (signé HMAC SHA-256).

3. **Webhook research** : les sessions Research complétées sont trackées dans le CRM via `POST /api/research/session-ingest` (signé HMAC).

4. **Billing** : Allax CRM tracke la consommation (leads, sessions) et facture ses propres utilisateurs (Stripe), tandis que RootAccess facture l'org `allax-saas` pour l'infra sous-jacente.

## Build & Run

```bash
# 1. Builder oul-c (une fois)
cd third_party/oul-c
cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON \
      -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
      -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_SERVER=OFF
cmake --build build -j$(nproc)

# 2. Lancer les migrations
./scripts/run_migrations.sh

# 3. Backend API
cargo run -p neuro-api       # écoute sur 0.0.0.0:3000

# 4. Frontend
cd frontend && bun install && bun run dev   # Vite sur :5173

# 5. Worker
cargo run -p neuro-worker
```

`MODEL_PATH=path/to/model.gguf` pour activer l'inférence LLM locale.

### TTS (Darija)

```bash
# Backend (depuis la racine)
TTS_BIN_PATH=third_party/oul-c/build/bin/llama-tts \
TTS_MODEL_PATH=models/darija-tts-q8_0.gguf \
TTS_WAVTOKENIZER_PATH=models/wavtokenizer-large-75-f16.gguf \
cargo run -p neuro-api

# Frontend standalone (autre terminal)
cd tts-frontend && bun run dev

# Test
curl -X POST 'http://localhost:3000/v1/tts?temperature=0.65' \
  -F 'text=منين كنت صغير' \
  -o test.wav
```

## Profil de build rapide

```bash
cargo build --profile=release-dev -p neuro-api   # 3-5× plus rapide que --release
```

## Licence

MIT
