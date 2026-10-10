# Allax CRM — Backend

API REST NestJS pour Allax CRM, un SaaS de prospection multicanal et gestion de la relation client.

Base de données : `devlink_crm` (PostgreSQL via Prisma). Cache & jobs : Redis (BullMQ).

Consomme les API RootAccess (Rust) pour l'extraction de leads, la recherche web, le scraping, et le RAG.

---

## Architecture

```
crm-backend/
├── src/
│   ├── auth/               ← Authentification (better-auth, JWT, 2FA, RBAC)
│   ├── users/              ← Gestion utilisateurs
│   ├── leads/              ← Leads CRM + ingestion Allax (webhook RA → CRM)
│   ├── campaigns/          ← Campagnes marketing multi-canal
│   ├── tasks/              ← Tâches avec SLA et workflow
│   ├── appointments/       ← Rendez-vous + Flash Meets
│   ├── calendar/           ← Synchronisation Google Calendar
│   ├── livekit/            ← Visioconférence intégrée
│   ├── communications/     ← Emails, SMS, notifications
│   ├── billing/            ← Facturation classique
│   ├── saas-billing/       ← Abonnements Stripe
│   ├── allax-billing/      ← Tracking consommation Allax (leads, research)
│   ├── ra-api/             ← Proxy vers API RootAccess (service-account)
│   ├── research/           ← Webhook sessions Research
│   ├── brain/              ← IA / clustering leads
│   ├── processes/          ← Orchestration workflows (blueprints)
│   ├── result-unit/        ← Unités de résultat
│   ├── cdo/                ← Centre de données opérationnel
│   ├── compliance/         ← Conformité (RGPD, K-BIS, SIREN)
│   ├── subcontracting/     ← Sous-traitance
│   ├── orders/             ← Commandes
│   ├── partner/            ← Portail partenaires
│   ├── pdf/                ← Génération PDF
│   ├── ocr/                ← OCR documents (via RA API parse-bytes)
│   ├── prospecting/        ← Prospection automatisée
│   ├── webhooks/           ← Webhooks entrants/sortants
│   ├── settings/           ← Configuration application
│   ├── stats/              ← Statistiques & analytics
│   ├── audit/              ← Audit trail complet
│   └── prisma/             ← ORM Prisma (60+ modèles)
└── prisma/schema.prisma    ← Schéma de données
```

## Stack

| Technologie | Usage |
|-------------|-------|
| **NestJS 11** | Framework backend |
| **TypeScript** | Langage |
| **Prisma** | ORM PostgreSQL (`devlink_crm`) |
| **better-auth** | Auth (cookies, 2FA, RBAC, JWKS) |
| **BullMQ** | Jobs asynchrones |
| **Redis** | Cache & broker |
| **Stripe** | Paiements & abonnements |
| **Resend** | Emails transactionnels |
| **LiveKit** | Visioconférence |
| **Socket.io** | Temps réel |
| **Pino** | Logging structuré |
| **Google APIs** | Calendar, Maps, OAuth |

## Intégration RootAccess

Allax CRM est **client** des API RootAccess (le SaaS Rust). Deux modes :

### 1. Proxy utilisateur → `/api/allax/*`
Le `AllaxProxyController` expose les API RootAccess derrière `/api/allax/v1/*` et `/api/allax/v2/*`. Authentification :
- **Utilisateur** : cookie better-auth (côté CRM)
- **Machine** : clé API `RA_ALLAX_API_KEY` (service-account org `allax-saas`)

Endpoints consommés :
- `POST /v1/leads/extract` → extraction de leads depuis un site web
- `POST /v1/workspaces/:id/search` → recherche RAG (Research)
- `GET /v1/search`, `GET /v1/scrape`, `GET /v1/map` → recherche web
- `POST /v1/maps/search`, `/v1/maps/reviews`, `/v1/maps/photos` → Google Maps
- `POST /v1/answer` → synthèse LLM
- `POST /v1/embed` → embeddings
- `POST /v1/documents/parse-bytes` → OCR
- `/dashboard/*` → stats/compteurs

### 2. Webhook machine → ingestion leads
Le worker Rust RootAccess pousse les leads extraits vers `POST /api/leads/allax-ingest` (HMAC SHA-256). Upsert par `(workspaceId, allaxDomain)`.

### 3. Webhook research
Les sessions Research complétées sont trackées via `POST /api/research/session-ingest` (HMAC SHA-256).

## Base de données

`devlink_crm` (PostgreSQL) — distincte de `neuro_db` (RootAccess) :

- User, Workspace, Team — Organisation multi-tenant
- Lead, LeadActivity, LeadScore — Gestion des prospects
- Campaign — Campagnes marketing
- Task, TaskEvent, Sla — Tâches avec SLA
- Appointment — Rendez-vous
- Invoice, Billing — Facturation
- Order — Commandes
- ProcessBlueprint — Blueprints de processus
- AllaxUsageRecord — Tracking consommation Allax
- Communication, Notification — Communications
- ApiKey — Clés API programmatiques
- AuditLog — Audit trail

## Build & Run

```bash
# Pré-requis : PostgreSQL + Redis
cp .env.development .env    # Configurer DATABASE_URL (devlink_crm)

# Installer les dépendances
bun install

# Initialiser la base
bun run prisma:generate
bun run prisma:push
bun run seed

# Lancer le backend
bun run start:dev            # Écoute sur :3001
```

## Scripts

| Commande | Description |
|----------|-------------|
| `bun run start:dev` | Dev (watch) |
| `bun run build` | Build production |
| `bun run start:prod` | Production |
| `bun run test` | Tests unitaires (vitest) |
| `bun run lint` | Linting ESLint |
| `bun run prisma:generate` | Générer client Prisma |
| `bun run seed` | Peupler la DB |

## Authentification

RBAC complet avec better-auth :
- `SUPER_ADMIN` — Accès global, multi-workspace
- `ADMIN` — Gestion équipe, paramètres
- `MANAGER` — Supervision agents
- `AGENT` — Accès limité à ses données
- `PARTNER` — Accès portail partenaire

## Licence

UNLICENSED
