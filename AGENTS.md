# RootAccess V2 — AGENTS.md

Two **independent** SaaS products in one repo — NOT a monorepo with shared code.

---

## 1. RootAccess (Rust) — plateforme API

Workspace cargo 17 crates (`Cargo.toml` racine). DB = `neuro_db` (PostgreSQL). Cache = Redis.

### Commandes

```bash
# Build oul-c (llama.cpp) — une fois
cd third_party/oul-c && cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON \
  -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
  -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_SERVER=OFF \
  && cmake --build build -j$(nproc)

# Migrations
./scripts/run_migrations.sh
# Allax CRM (Prisma) : ./scripts/run-allax-crm-migrations.sh

# API (port 3000)
cargo run -p neuro-api

# Worker async
cargo run -p neuro-worker

# Build rapide (3-5× + vite que --release)
cargo build --profile=release-dev -p neuro-api

# Frontend dashboard (port 5173, proxie /v1 /auth /dashboard /admin → :3000)
cd frontend && bun install && bun run dev
```

### Quirks Rust

- **reqwest + rustls obligatoire** — `default-features=false` + `rustls-tls`. native-tls cherche OpenSSL qui conflit avec BoringSSL de wreq au link.
- **async-stripe** : `runtime-tokio-hyper-rustls` (pareil).
- **sentry** : features `reqwest` + `rustls`. Jamais `transport` (native-tls).
- **sqlx** : `runtime-tokio-rustls` (pas native-tls).
- **`.cargo/config.toml`** : `target-cpu=native` (binaire non portable). Installer `mold` pour linker ~8× plus rapide.
- **`ra-byok`** et **`ra-wasm-host`** exclus du workspace (V1 obsolète). BYOK V2 = `neuro-api/src/byok/`.
- **`MODEL_PATH=path/to/model.gguf`** pour activer l'inférence LLM locale.
- **`migrations/`** : 39 fichiers SQL séquentiels. Exécutés par `scripts/run_migrations.sh`.

---

## 2. Allax CRM (NestJS + React) — SaaS client des API RA

Dossiers **`crm-backend/`** et **`crm-frontend/`** indépendants (pas dans le workspace Rust).

### Stack

| Couche | Stack |
|--------|-------|
| Backend | NestJS 11, Prisma (PostgreSQL `devlink_crm`), BullMQ (Redis), better-auth |
| Frontend | Vite + React 19, Mantine 5, TanStack Query, Tailwind 4 |
| Services externes | MinIO (S3), LiveKit (visio), Resend (emails) |

### Commandes backend (`crm-backend/`)

```bash
npm run start:dev        # watch sur :3001
npm run test             # vitest
npx prisma generate      # après modif schema.prisma
npx prisma db push       # synchro DB sans migration
npx prisma migrate dev   # migration versionnée
./scripts/run-migrations.sh   # livraison : migrate deploy + generate (depuis crm-backend/)
npx tsc --noEmit         # typecheck
npm run seed             # seed DB
```

### Commandes frontend (`crm-frontend/`)

```bash
npm run dev              # Vite sur :3000
npm run test             # vitest + jsdom + @testing-library
npx tsc --noEmit         # typecheck (préexistants ignorables)
```

### Infrastructure locale

```bash
cd crm-backend && docker compose up -d
# PostgreSQL :5433, Redis :6379, MinIO :9000/9001, LiveKit :7880-7882
cp .env.development .env  # ajuster DATABASE_URL si besoin
```

### Architecture clé backend

- **`leads.service.ts`** — `processDynamicFields` : champs core → colonnes SQL vs `customFields` JSON. Liste dans `CORE_LEAD_FIELDS`.
- **`onModuleInit`** — `ALTER TABLE IF NOT EXISTS` nom DB (sans `@map` français) + backfill one-shot.
- **Prisma `@map("Nom colonne")`** — certains champs ont des noms français en DB. Les ALTER TABLE doivent utiliser le nom DB, pas le champ TS.
- **Typescript : CommonJS** (`module: "commonjs"`) — pas d'`import` ESM dans le backend.

### Enrichissement leads

Pipeline : SIRENE publique → Google Maps (RA API `/v1/maps/search`, cache 30min) → web scraping → annuaires. `enrichLeadFullBackground` est fire-and-forget ; le frontend **poll** toutes les 2s (max 30 tentatives).

### Intégration RA → CRM

1. **Proxy** : le CRM forwarde `/api/allax/v{1,2}/*` vers RA avec `RA_ALLAX_API_KEY`.
2. **Webhook leads** : worker Rust → `POST /api/leads/allax-ingest` (HMAC SHA-256, secret partagé `ALLAX_WEBHOOK_SECRET`).
3. **Webhook research** : `POST /api/research/session-ingest` (HMAC).
4. **Billing** : CRM facture ses users (Stripe). RA facture l'org `allax-saas` pour l'infra.

### Frontend data

- `LeadTableService.getCellValue(lead, key)` : SQL direct → fallbacks → `customFields` → fuzzy search.
- `mapLeadForFrontend` spread `customFields` + `rest` — toutes les colonnes SQL accessibles via `lead.*`.
- Drawer : `createPortal` vers `document.body`, mount state pour éviter SSR issues.
- `@/` = `./src/*` (alias Vite).

---

## 3. Buyer Portal (standalone React) — portail acheteur pour Allax Artisans

Pages dans `crm-frontend/src/pages/buyer/` (pas de dossier standalone).

| Couche | Stack |
|--------|-------|
| Frontend | Pages dans `crm-frontend/src/pages/buyer/` (Mantine + Tailwind, React Router) |
| Backend | NestJS (même backend que CRM, module `buyer/` sur `:3001`) |
| Paiement | Stripe Checkout (via webhook CRM) |

### Pages intégrées dans le CRM

Les 3 pages du buyer portal sont intégrées dans `crm-frontend/` :
- `/buyer/catalog` — Catalogue artisans (recherche par métier/département)
- `/buyer/compose` — Composer un lot + paiement Stripe
- `/buyer/lots` — Mes lots (téléchargement CSV)

### Architecture

- Routes API CRM : `/buyer/signup`, `/buyer/catalog`, `/buyer/lots`, `/buyer/contact`
- Auth : utilise better-auth du CRM (`/api/auth/sign-in/email`). Le `RolesGuard` bypass `SUPER_ADMIN`.
- Les comptes `BUYER` sont créés via `/buyer/signup` (avec mot de passe bcrypt dédié).
- Le SUPER_ADMIN peut se connecter avec ses identifiants CRM (mêmes email/password).
- Nav dans la sidebar (catégorie "Buyer Portal") — visible SUPER_ADMIN uniquement.

---

## 4. AI Agents — architecture multi-step asynchrone

5 personas (Charly, Camille, Axel, Léa, Hugo) exécutés en **BullMQ background**, pas de timeout HTTP.

Chaque agent est un **async generator** (pattern `AgentGraphService`) :
```typescript
async *start(ctx: GraphContext): AsyncGenerator<GraphEvent, void, undefined>
```
Chaque `yield { name: 'step-name' }` émet un événement de progression. L'orchestrateur
consomme le generator avec `for await (const event of graph.start(ctx))` et écrit
`output.currentStep` en DB à chaque step.

### Flux frontend → backend

```
1. POST /api/agents/chat → crée AgentRun (status: pending), enqueue BullMQ → retourne { runId }
2. BullMQ worker → AgentProcessor → orchestrator.chat() → for await graph.start()
3. Chaque yield { name } → DB output.currentStep mis à jour
4. Frontend poll GET /api/agents/status/:runId toutes les 2s
5. Dernier yield { name: 'done', data: { output: { text, draft, jobId } } } → DB finalisée
6. Frontend : stop polling → toast + affichage résultat
```

### Endpoints API

| Méthode | Route | Retour |
|---------|-------|--------|
| `POST` | `/api/agents/chat` | `{ runId, status: "accepted" }` |
| `GET` | `/api/agents/status/:runId` | `{ id, status, output, createdAt }` |

### Graphs (async generators, `AgentGraphService` pattern)

| Persona | Steps | Output data |
|---------|-------|-------------|
| **Charly** (stratégie) | `analyze` → `research-market` → `research-competition` → `generate-plan` | `text` (plan complet) |
| **Camille** (sourcing) | `parse-queries` → `validate-queries` → `search-leads` | `text` + `jobId` |
| **Axel** (commercial) | `analyze-objective` → `research-prospect` → `generate-argumentaire` → `draft-linkedin` → `draft-call-script` → `schedule-meeting` → `create-campaign` → `synthesize` | `text` + `draft` + `campaignId` |
| **Léa** (email) | `analyze-context` → `compose` → `review` | `text` + `draft` |
| **Hugo** (exécution) | `check-plan` → `prepare` → `execute` | `text` + `campaignId` |

### Fichiers clés

| Fichier | Rôle |
|---------|------|
| `crm-backend/src/agents/agents.controller.ts` | `POST/GET` endpoints, BullMQ enqueue |
| `crm-backend/src/agents/agents.processor.ts` | BullMQ worker (consume orchestrator) |
| `crm-backend/src/agents/campaign-orchestrator.service.ts` | `for await` consumption + DB lifecycle |
| `crm-backend/src/agents/graphs/charly.graph.ts` | Charly async generator (4 steps, RA search + chat) |
| `crm-backend/src/agents/graphs/camille.graph.ts` | Camille async generator (3 steps, RA maps) |
| `crm-backend/src/agents/graphs/axel.graph.ts` | Axel async generator (8 steps : analyse → recherche prospect → argumentaire → LinkedIn → script appel → RDV → campagne → synthèse) |
| `crm-backend/src/agents/graphs/lea.graph.ts` | Lea async generator (3 steps, RA chat) |
| `crm-backend/src/agents/graphs/hugo.graph.ts` | Hugo async generator (3 steps, CRM tools) |
| `crm-backend/src/agents/ra-tools.service.ts` | RA API facade : `search()`, `chat()`, `answer()`, `mapsSearch()` |
| `crm-backend/src/ra-api/ra-api.service.ts` | HTTP client vers RA : `chat()` → `POST /v1/chat` (messages format) |
| `crm-frontend/src/services/agents-api.ts` | Client API : `chat()` + `getStatus()` |
| `crm-frontend/src/pages/ai/CampaignPlanner.tsx` | UI : POST → poll → toast + step progress |

### Référence : `AgentGraphService` (social module)

Le social module (`src/social/agent/agent.graph.service.ts`) est le pattern original :
```typescript
async *start(orgId, body) {
  yield { name: 'research' };
  // RA search
  yield { name: 'find-category' };
  // RA answer classification
  yield { name: 'generate-hook' };
  // RA answer creative
  yield { name: 'generate-content' };
  // RA answer with JSON schema
  yield { name: 'done', data: { output: finalResult } };
}
```
Les agents CRM suivent ce même pattern. Le social module n'est PAS utilisé par les
agents CRM (module indépendant pour posts sociaux).

### RA API — `/v1/chat` vs `/v1/answer`

Deux endpoints LLM distincts côté Rust :

| Endpoint | Usage | Format |
|----------|-------|--------|
| `POST /v1/answer` | RAG complet (search web + synthèse) | `{ query, depth, model }` |
| `POST /v1/chat` | Chat pur (pas de RAG) | `{ messages: [{role, content}], model }` |

`RaApiService.chat()` utilise désormais `/v1/chat` directement avec le format
messages standard — plus de concaténation system+user en une query string.
Timeout 180s, `max_tokens` cap à 4096.

### Contraintes LLM

- Modèle local : `Mini_Allax_1.7-Thinking-q8_0.gguf` (slot `allax_fast`)
- `max_output_tokens` = 512-800 par step (configurable dans chaque graph)
- Pas de clé Cerebras/OpenAI — tout passe par FFI oul-c (llama.cpp)
- Temps de génération ≈ 5-10 tok/s → background execution obligatoire
