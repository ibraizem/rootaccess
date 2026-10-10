# Allax CRM — Frontend

Application React 19 + Vite pour Allax CRM : prospection multicanal, gestion de leads, campagnes, tâches, et Research RAG.

Consomme le backend Allax CRM (NestJS, port 3001) qui proxy vers les API RootAccess (Rust, port 3000).

---

## Stack

| Technologie | Usage |
|-------------|-------|
| **React 19** | UI |
| **Vite** | Build tool |
| **TypeScript** | Langage |
| **TailwindCSS v4** | Styling (design system CRM + scope `.ax-scope` pour pages portées de l'ancienne LP) |
| **Zustand** | State management |
| **TanStack Query** | Server state (cache, sync) |
| **React Router DOM** (HashRouter) | Routage |
| **React Hook Form** | Formulaires |
| **Recharts** | Graphiques |
| **Framer Motion** | Animations |
| **FullCalendar** | Calendrier |
| **Socket.io-client** | Temps réel |
| **LiveKit** | Visioconférence |
| **better-auth** | Client authentification |
| **i18next** | Internationalisation |

## Pages

### Marketing (publiques)
- `/` — Landing page Allax CRM
- `/pricing` — Grille tarifaire + comparateur
- `/product/lead-pro`, `/product/lead-max`, `/product/research` — Pages produits
- `/legal/terms`, `/legal/privacy`, `/legal/mentions` — Pages légales

**Note** : ces pages sont portées de l'ancienne LP standalone `allax_lead/` (gardée comme référence). Le portage technique est fait, mais **le design `.ax-scope` (design system Allax Lead d'origine) doit encore être adapté au design system CRM** (Tailwind v4 natif).

### Authentification
- `/signin`, `/signup`, `/forgot-password`, `/reset-password`, `/verify`, `/auth/success`

### Dashboard & CRM
- `/dashboard` — Vue d'ensemble + KPIs
- `/leads` — Gestion des prospects (CRUD, scoring, activités, email, SMS, RDV)
- `/campaigns` — Campagnes marketing
- `/tasks`, `/tasks/:id` — Tâches + console d'exécution
- `/team`, `/teams` — Gestion équipe
- `/communications` — Centre de communications
- `/appointments` — Rendez-vous + Flash Meets
- `/dossiers`, `/dossiers/:id`, `/dossiers/new` — Résultats + wizard production
- `/billing` — Facturation classique
- `/profile` — Profil utilisateur
- `/settings` — Paramètres
- `/templates` — Templates

### Allax Lead (extraction prospects — backend RootAccess `/v{1,2}/leads/*`)
- `/lead/discover` — Découverte de domaines
- `/lead/extract` — Extraction de leads depuis un site
- `/lead/bulk` — Bulk extraction (jobs)
- `/lead/history` — Historique des jobs
- `/lead/connectors` — Connecteurs (intégrations)

### Allax Research (RAG — backend RootAccess `/v1/workspaces/*`)
- `/research/brains`, `/research/brains/:id` — Workspaces RAG
- `/research/new` — Nouvelle recherche
- `/research/library` — Bibliothèque de sessions
- `/research/exports` — Exports PDF/PPTX

### Allax shared
- `/allax/usage` — Consommation
- `/allax/api-keys` — Clés API programmatiques
- `/allax/billing` — Abonnements Allax

### Admin
- `/admin/blueprints`, `/admin/blueprint-builder` — Blueprints processus
- `/admin/saas-billing` — Abonnements Stripe (admin)
- `/admin/subcontracting` — Sous-traitance

## Architecture des routes

```
HashRouter
├── /               → Landing publique
├── /signin…        → Auth (publique)
├── /pricing…       → Marketing (scope CSS .ax-scope)
├── /meeting/:id    → Visio plein écran
└── /*              → Protégé (Layout + Sidebar)
    ├── /dashboard, /leads, /campaigns…
    ├── /lead/*     → Allax Lead
    ├── /research/* → Allax Research
    ├── /allax/*    → Allax shared
    └── /admin/*    → Admin only
```

## Communication avec le backend

Toutes les requêtes API vont vers le backend NestJS (`http://localhost:3001/api/*`) :

| Préfixe | Backend | Description |
|---------|---------|-------------|
| `/api/leads` | NestJS (CRUD CRM) | Gestion des leads en base `devlink_crm` |
| `/api/campaigns` | NestJS | Campagnes |
| `/api/tasks` | NestJS | Tâches |
| `/api/auth` | NestJS (better-auth) | Authentification |
| `/api/allax/v1/*` | NestJS → RootAccess | Proxy leads, search, scrape, maps |
| `/api/allax/v2/*` | NestJS → RootAccess | Proxy v2 leads |
| `/api/allax/dashboard/*` | NestJS → RootAccess | Stats/usage |

Les pages Allax Lead et Research ne parlent jamais directement à RootAccess ; tout passe par le proxy NestJS.

## Build & Run

```bash
bun install
bun run dev        # Vite sur :5173
bun run build      # Build production → dist/
```

## Portage allax_lead → CRM

La LP marketing standalone `allax_lead/` (Vite, port 5174, servie par le binaire Rust sur `/allax/*`) est gardée comme **référence de design**. Son portage technique vers `crm-frontend/` est déjà effectué :

- Pages : `src/pages/Landing.tsx`, `Pricing.tsx`, `products/*`, `legal/*`
- Design isolé sous la classe `.ax-scope` pour ne pas contaminer le reste du CRM

**Ce qui reste à faire** : adapter le design system Allax Lead (variables `--ax-*`, Jakarta Sans) au design system CRM natif (Tailwind v4, cartes, tables, formulaires).

## Licence

UNLICENSED
