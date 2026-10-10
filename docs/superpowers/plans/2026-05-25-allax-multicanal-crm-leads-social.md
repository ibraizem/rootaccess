# Plan d'intégration Allax — CRM + Leads + Social (Research → Agent IA)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or executing-plans for implementation task-by-task.

**Goal:** Unifier Allax CRM, Allax Lead et Allax Social Media en un pilotage de campagnes multi-canal assisté par un agent IA unique ; Research n'est plus un produit (ni LP, ni sidebar) mais une capacité backend consommée par l'agent.

**Architecture:** Le backend Social natif (ex-Postiz, `crm-backend/src/social/`) expose posts/OAuth/analytics ; `RaApiService` fournit search/answer/leads (ex-Research) ; un **Campaign Agent** (Mastra + CopilotKit déjà présents) orchestre sourcing → enrichissement → contenus sociaux → campagne CRM phoning.

**Tech Stack:** NestJS 11, Prisma, React 19, Mastra, CopilotKit, RA Rust `/v1/*`, BullMQ, LiveKit.

---

## Vision produit (à verrouiller)

| Surface | Rôle | Visible utilisateur |
|---------|------|---------------------|
| **Allax CRM** | Campagnes phoning/RDV, supervision, tunnel | Produit #1 (LP + app) |
| **Allax Lead** | Extraction domaines, Maps, enrichissement | Produit #2 (mini-SaaS) |
| **Allax Social Media** | Planning posts, OAuth 16+, outreach | Produit #3 (remplace Research sur LP) |
| **Research (RA)** | RAG search/answer, brains | **Capacité interne** — jamais vendue seule |
| **Agent Campagne** | Conception + pilotage multi-canal | Feature transverse (pas un 4e produit) |

**Règle d'or :** tout ce qui était « Allax Research » dans l'UI devient un **outil de l'agent** (contexte, veille, rédaction), pas une app séparée.

---

## État code (audit 2026-05-25)

### Déjà en place (à capitaliser)

- **Leads → CRM** : webhook `POST /api/leads/allax-ingest`, enrichissement `enrichLeadFullBackground`, UI Bulk + drawer `allaxData`.
- **Social natif porté** : ~264 fichiers `crm-backend/src/social/` — `AgentGraphService` appelle déjà `RaApiService.search` + `answer` (pattern Research).
- **Agent Mastra** : `LoadToolsService` agent `postiz`, `CopilotController` `/copilot/agent`, tools schedule post.
- **Campaign Planner UI** : `/ai/planner` — blueprint multi-canal mais **mock** (`setTimeout`).
- **Social Agents UI** : `/social/agents` — **mock** (`setTimeout`).
- **Pont lead ↔ social** : `LeadSocialOutreachSection` — mock (note CRM seulement).
- **Prisma** : modèles `Social*` + `Campaign` / `CampaignLead` coexistants.

### Dettes à fermer

| Dette | Fichiers / zones |
|-------|------------------|
| UI Research encore produit | `Layout.tsx` cat. RESEARCH, routes `/research/*`, LP `/product/research` |
| Agents mock | `SocialAgents.tsx`, `CampaignPlanner.tsx`, `LeadSocialOutreachSection.tsx` |
| Frontend social peut pointer proxy | `social-api.ts` → `/api/social/*` |
| `SocialModule` minimal (proxy only dans snapshot repo) | `social.module.ts` — activer controllers natifs si pas déjà fait localement |
| Ingest leads sans campagne | `allax-ingest.controller.ts` |
| Research webhook = billing only | `research-session-ingest.controller.ts` |
| Doc obsolète proxy | `crm-frontend/src/pages/social/PORTING.md` — à supprimer/mettre à jour |

---

## Architecture cible

```mermaid
flowchart TB
  subgraph products["Produits (LP + sidebar)"]
    CRM[Allax CRM]
    LEAD[Allax Lead]
    SOC[Allax Social Media]
  end

  subgraph agent["Feature transverse"]
    CA[Agent Campagne IA]
  end

  subgraph capabilities["Capacités internes — pas de produit"]
    RA[RA API search / answer / leads]
  end

  subgraph data["Données unifiées"]
    CAMP[Campaign + CampaignLead]
    LD[Lead + allaxData]
    POST[Social Post + Integration]
    TP[CampaignTouchpoint — nouveau]
  end

  CA --> RA
  CA --> LEAD
  CA --> SOC
  CA --> CRM
  LEAD --> LD
  LEAD --> CAMP
  SOC --> POST
  CRM --> CAMP
  LD --> TP
  POST --> TP
  CAMP --> TP
```

---

## Phase 0 — Repositionnement produit (2–3 j)

### Task 0.1 : LP & navigation — Research → Social

**Files:**
- Modify: `crm-frontend/src/components/landing/Navbar.tsx`
- Modify: `crm-frontend/src/components/landing/Footer.tsx`
- Modify: `crm-frontend/src/i18n/locales/fr.ts`, `en.ts`
- Create: `crm-frontend/src/pages/products/SocialMedia.tsx` (page produit)
- Modify: `crm-frontend/src/App.tsx` — route `/product/social-media`, redirect `/product/research` → social ou 301
- Delete or archive: `crm-frontend/src/pages/products/Research.tsx` (contenu utile → section « powered by IA » sur page Social)

- [ ] Remplacer « Allax Research » par « Allax Social Media » dans nav/footer/i18n `productPages.*`
- [ ] Créer LP Social (scheduling, OAuth, outreach B2B, **mention** « intelligence alimentée par notre moteur de recherche » sans produit Research)
- [ ] Redirect `/product/research` → `/product/social-media`

### Task 0.2 : App connectée — retirer Research comme module

**Files:**
- Modify: `crm-frontend/src/components/Layout.tsx` — supprimer catégorie `RESEARCH` et 4 entrées
- Modify: `crm-frontend/src/App.tsx` — routes `/research/*` → redirect `/ai/planner` ou page « déplacé »
- Modify: `crm-frontend/README.md`, `AGENTS.md` si mentions produit Research

- [ ] Sidebar : 3 blocs produit = SUPERVISION/OPERATIONS (CRM), LEAD, SOCIAL
- [ ] Renommer « Campaign Planner IA » → **« Agent Campagne »** (point d'entrée unique)
- [ ] Option : fusionner route `/social/agents` dans `/ai/planner` (onglets « Stratégie » / « Contenu social »)

### Task 0.3 : Billing & copy

**Files:**
- Modify: `crm-frontend/src/pages/allax/BillingPlans.tsx`
- Modify: `crm-backend` plans Allax si libellés « Research sessions »

- [ ] Renommer quota UI : `researchSessions` → **« Crédits IA / enrichissement »** (backend peut garder le champ)
- [ ] Plans : CRM + Lead pack + Social pack (aligné LP)

---

## Phase 1 — Social natif branché au CRM (1–2 sem.)

> Prérequis : backend Postiz actif (vous indiquez : déjà hors proxy). Vérifier que `SocialModule` enregistre controllers natifs, pas seulement `SocialProxyController`.

### Task 1.1 : Module NestJS Social complet

**Files:**
- Modify: `crm-backend/src/social/social.module.ts`
- Modify: `crm-backend/src/social/database/prisma/database.module.ts`
- Register: controllers `posts`, `integrations`, `media`, `oauth`, `copilot`, `autopost`

- [ ] Importer `DatabaseModule`, `AgentModule`, `UploadModule`, controllers actifs
- [ ] Retirer / désactiver `SocialProxyController` + `SocialApiService` proxy
- [ ] Préfixe routes : `/api/social/...` ou `/api/integrations/...` (choisir un seul, documenter)

### Task 1.2 : Auth unifiée CRM ↔ SocialOrganization

**Files:**
- Modify: `crm-backend/src/auth/` — mapping `User.workspaceId` → `SocialOrganization`
- Modify: guards social `GetOrgFromRequest`

- [ ] À la création workspace CRM : créer/sync `SocialOrganization`
- [ ] JWT CRM valide pour routes social (pas double login)

### Task 1.3 : Frontend `social-api.ts` → API native

**Files:**
- Modify: `crm-frontend/src/services/social-api.ts`
- Modify: pages `src/pages/social/*.tsx`

- [ ] Aligner paths sur controllers natifs (posts, profiles/integrations, media, analytics)
- [ ] Tester OAuth flow bout-en-bout depuis `SocialIntegrations.tsx`
- [ ] Supprimer `PORTING.md` obsolète

---

## Phase 2 — Agent Campagne unifié (2–3 sem.) — cœur de la vision

### Task 2.1 : Service backend `CampaignAgentService`

**Files:**
- Create: `crm-backend/src/campaign-agent/campaign-agent.module.ts`
- Create: `crm-backend/src/campaign-agent/campaign-agent.controller.ts`
- Reuse: `crm-backend/src/social/chat/mastra.service.ts`, `load.tools.service.ts`
- Reuse: `crm-backend/src/ra-api/ra-api.service.ts`
- Reuse: `crm-backend/src/leads/leads.service.ts`, `campaigns/campaigns.service.ts`

**Endpoint cible :** `POST /api/campaign-agent/chat` (SSE)

**Tools Mastra à exposer à l'agent :**

| Tool | Action |
|------|--------|
| `research_search` | `RaApiService.search` — veille, ICP, concurrence |
| `research_answer` | `RaApiService.answer` — synthèse, value prop, scripts |
| `leads_create_job` | proxy RA `leadsJobsCreate` |
| `leads_ingest_to_campaign` | ingest + `CampaignLead` |
| `social_schedule_post` | existant `integration.schedule.post` |
| `social_draft_dm` | nouveau — brouillon outreach par lead |
| `campaign_create` | `CampaignsService.create` + process statuses |
| `campaign_attach_leads` | bulk `CampaignLead` |

- [x] Orchestrateur multi-persona dans `crm-backend/src/agents/` (CHARLY/LEAD/ELIO/JOHN/TOM — MVP séquentiel, pas Mastra runtime)
- [x] Context injecté : workspace, `campaignId`, `leadId`, `brainCampaignId` (intégrations social = Phase 1)

### Task 2.2 : Remplacer les mocks frontend

**Files:**
- Modify: `crm-frontend/src/pages/ai/CampaignPlanner.tsx`
- Modify: `crm-frontend/src/pages/social/SocialAgents.tsx` (ou fusion dans planner)
- Create: `crm-frontend/src/services/campaign-agent-api.ts`

- [x] `CampaignPlanner` → `/api/agents/chat` avec onglets par persona + SSE optionnel (`?stream=true`)
- [x] Blueprint JSON CHARLY (Brain `CampaignPlan`) — Zod structuré multi-canal = Phase 3
- [x] Bouton « Créer campagne » CRM (CHARLY) ; LEAD/ELIO/JOHN/TOM branchés (plus mock setTimeout sur SocialAgents / outreach)

### Task 2.3 : Research absorbé — pas d'UI Brains

**Files:**
- Modify: `crm-backend/src/research/` — réduire à service interne
- Keep: `research-session-ingest` pour billing
- Optional: `crm-backend/src/brain/` — exposer comme « contexte » agent, pas CRUD utilisateur

- [ ] Supprimer routes publiques brains si non nécessaires à l'agent
- [ ] `AgentGraphService.start` — garder search/answer comme référence pour posts
- [ ] Documenter : « Brains » = workspace RA référencé par `workspace_id`, configuré via admin/agent

---

## Phase 3 — Synergies Leads + Social → Campagne (2 sem.)

### Task 3.1 : Modèle `Campaign` multi-canal

**Files:**
- Modify: `crm-backend/prisma/schema.prisma`
- Migration SQL

```prisma
// Ajouts indicatifs
model Campaign {
  // ...
  channels        String[]  // PHONE, EMAIL, SMS, SOCIAL
  leadJobId       String?   // job RA source
  icpSnapshot     Json?
  agentBlueprint  Json?     // dernier plan IA validé
}

model CampaignTouchpoint {
  id          String
  campaignId  String
  leadId      String
  channel     String   // SOCIAL_LINKEDIN | EMAIL | PHONE ...
  status      String   // PLANNED | DONE | FAILED
  scheduledAt DateTime?
  externalRef String?  // postId, callId, etc.
  payload     Json?
}
```

- [ ] Migration + types frontend

### Task 3.2 : Ingest leads directement dans campagne

**Files:**
- Modify: `crm-backend/src/leads/allax-ingest.controller.ts`
- Modify: `crm-frontend/src/pages/lead/Bulk.tsx`

- [ ] Body : `campaign_id?: string` → créer `CampaignLead` à l'upsert
- [ ] UI Bulk : sélecteur campagne avant injection

### Task 3.3 : Fiche lead — outreach social réel

**Files:**
- Modify: `crm-frontend/src/components/LeadSocialOutreachSection.tsx`
- Backend: tool `social_draft_dm` + log activité lead

- [ ] Draft via agent (contacts `allaxData`, value prop)
- [ ] Envoi : schedule post ciblé OU log + statut touchpoint (DM API selon provider)
- [ ] Lier touchpoint à `CampaignTouchpoint`

### Task 3.4 : Dashboard campagne multi-canal

**Files:**
- Modify: pages supervision CRM existantes
- Create: composant `CampaignChannelFunnel.tsx`

- [ ] Tunnel : Leads sourcés → Social touch → Phoning → RDV
- [ ] KPIs par canal (pas seulement statut phoning)

---

## Phase 4 — Parcours utilisateur bout-en-bout (validation)

**Scénario E2E à tester :**

1. Utilisateur ouvre **Agent Campagne**, décrit : « 50 ostéopathes PACA, LinkedIn + phoning »
2. Agent appelle `research_answer` → ICP + pitch
3. Agent lance `leads_create_job` → poll → `leads_ingest_to_campaign`
4. Agent propose calendrier posts + DMs LinkedIn (`social_schedule_post`, `social_draft_dm`)
5. Utilisateur valide → campagne CRM créée avec process custom
6. Commercial ouvre supervision : voit leads, touchpoints sociaux planifiés, file phoning LiveKit

- [ ] Test manuel E2E
- [ ] Test billing : ingest leads + session research toujours trackés

---

## Ordre d'exécution recommandé

| Sprint | Livrable |
|--------|----------|
| S1 | Phase 0 (LP, sidebar, redirects) |
| S2 | Phase 1 (social natif + auth + social-api) |
| S3 | Phase 2.1–2.2 (agent backend + planner réel) |
| S4 | Phase 3.1–3.3 (campagne multi-canal + ingest + drawer) |
| S5 | Phase 3.4 + Phase 4 (dashboard + E2E) |

---

## Ce qu'on ne fait PAS (scope guard)

- Pas de 4e produit « Agent IA » sur la LP (feature incluse dans les 3 produits)
- Pas de sidebar « Brains / Bibliothèque Research »
- Pas de duplication UI Research + Agent Social (un seul chat orchestrateur)
- Pas de réécriture complète du moteur Leads RA (reste Rust, consommé via API)

---

## Risques & mitigations

| Risque | Mitigation |
|--------|------------|
| Double org CRM / Social | Sync workspace → SocialOrganization à l'onboarding |
| Agent trop large (tools) | MVP tools : research + leads job + campaign create + schedule post |
| OAuth social par lead (DM) | V1 : brouillon + copie ; V2 : API LinkedIn selon scopes |
| Billing « research » incompris | Renommer en UI, garder champs backend |

---

## Fichiers pivot (référence rapide)

| Domaine | Fichier |
|---------|---------|
| Agent social (Mastra) | `crm-backend/src/social/chat/load.tools.service.ts` |
| Research dans graph | `crm-backend/src/social/agent/agent.graph.service.ts` |
| Agent Campagne UI | `crm-frontend/src/pages/ai/CampaignPlanner.tsx` |
| Social → planner | `crm-frontend/src/pages/social/SocialAgents.tsx` → redirect `?tab=john` |
| Ingest leads | `crm-backend/src/leads/allax-ingest.controller.ts` |
| Outreach lead | `crm-frontend/src/components/LeadSocialOutreachSection.tsx` (ELIO via agents API) |
| Agents backend | `crm-backend/src/agents/` |
| LP Research | `crm-frontend/src/pages/products/Research.tsx` |

---

## Phase 2 — livré (2026-05-25)

**Backend :** `crm-tools.service.ts`, `social-tools.service.ts`, prompts `lead|elio|john|tom.md`, routage `CampaignOrchestratorService`, DTO étendu sur `POST /api/agents/chat`, imports `BrainModule` + `CampaignsModule` + `LeadsModule`.

**Frontend :** onglets Agent Campagne, `agents-api.ts` multi-persona, redirect `/social/agents`, ELIO sur fiche lead, lien Bulk → planner LEAD, sidebar « Agent Campagne ».

**Encore stub / Phase 3 :** `AgentGraphService` (posts avec image/catégories), OAuth DM LinkedIn, `CrmToolsService.createCampaign` depuis agent, blueprint Zod unifié, touchpoints `CampaignTouchpoint`, Mastra tool-calling complet.
