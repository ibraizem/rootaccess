# Listing des fichiers agents AI — Allax CRM

## Backend — Core agents (`src/agents/`)

| Fichier | Rôle |
|---------|------|
| `agents.module.ts` | Module NestJS, importe BullMQ queue `agents` |
| `agents.controller.ts` | `POST /agents/chat`, `GET /agents/status/:runId`, `GET /agents/history` |
| `agents.processor.ts` | BullMQ worker (queue `agents`, lock 10min) |
| `campaign-orchestrator.service.ts` | Orchestrateur : `getGraph()`, `buildHistory()`, `for await` loop, DB lifecycle |
| `ra-tools.service.ts` | Façade typée vers RaApiService (`search`, `answer`, `chat`, `mapsSearch`, `scrape`, `embed`) |
| `crm-tools.service.ts` | Outils CRM (campagnes, Brain, workspace contexte) |
| `social-tools.service.ts` | Drafting messages LinkedIn/X |

## Backend — Graph files (`src/agents/graphs/`)

| Fichier | Lignes | Agent |
|---------|--------|-------|
| `thomas.graph.ts` | 607 | **Thomas** — orchestrateur / stratège |
| `axel.graph.ts` | 442 | **Axel** — commercial / sourcing |
| `john.graph.ts` | 506 | **John** — social media content |
| `emma.graph.ts` | 99 | **Emma** — standardiste IA |
| `types.ts` | 18 | `GraphContext`, `GraphEvent` |

## Backend — Prompts markdown (orphelins, non câblés)

| Fichier | Persona |
|---------|---------|
| `prompts/thomas.md` | ALLAX orchestrateur |
| `prompts/axel.md` | Axel outreach LinkedIn |
| `prompts/emma.md` | Emma standardiste |
| `prompts/lea.md` | Léa email nurturing |
| `prompts/camille.md` | Camille sourcing |
| `prompts/hugo.md` | Hugo WhatsApp |
| `prompts/baptiste.md` | Baptiste SEO |
| `prompts/sofia.md` | Sofia conformité |

## Backend — Social agents module (`src/social/agent/`)

| Fichier | Rôle |
|---------|------|
| `agent.graph.service.ts` | Graph generator social (pattern original `AgentGraphService`) |
| `agent.graph.insert.service.ts` | Insertion résultats en DB |
| `agent.categories.ts` | Catégories de posts |
| `agent.topics.ts` | Topics de posts |
| `agent.module.ts` | Module NestJS social agent |

## Backend — Social chat & user

| Fichier | Rôle |
|---------|------|
| `src/social/chat/agent.tool.interface.ts` | Interface tool agent |
| `src/social/chat/mastra.service.ts` | Service Mastra (social) |
| `src/social/chat/mastra.store.ts` | Store Mastra |
| `src/social/user/user.agent.ts` | Agent user social |

## Backend — Prisma

| Fichier | Rôle |
|---------|------|
| `prisma/schema.prisma` (l.684) | Model `AgentRun` (status, persona, input, output) |
| `prisma/sql-supplemental/20260525_agent_run_idempotent.sql` | SQL idempotent pour AgentRun |

## Frontend — Services & stores

| Fichier | Rôle |
|---------|------|
| `src/services/agents-api.ts` | Client API : `chat()`, `getStatus()` |
| `src/stores/agentRuns.ts` | Store Pinia agent runs |

## Frontend — Pages AI

| Fichier | Agent |
|---------|-------|
| `src/pages/ai/ThomasPage.tsx` | Interface Thomas |
| `src/pages/ai/AxelPage.tsx` | Interface Axel |
| `src/pages/ai/JohnPage.tsx` | Interface John |
| `src/pages/ai/EmmaPage.tsx` | Interface Emma |
| `src/pages/ai/CampaignPlanner.tsx` | Planificateur campagne |

## Frontend — Composants AI

| Fichier | Rôle |
|---------|------|
| `src/components/ai/AgentFloatingWidget.tsx` | Widget flottant agent |
| `src/components/ai/AgentResultPanel.tsx` | Panneau résultat |
| `src/components/ai/CopilotSidebar.tsx` | Sidebar copilot |
| `src/components/ai/AgentInput.tsx` | Input message |
| `src/components/ai/AgentHistoryPanel.tsx` | Historique |
| `src/components/ai/AgentMessage.tsx` | Bulle message |
| `src/components/ai/AgentStepPipeline.tsx` | Pipeline steps |
| `src/components/ai/AgentChatHeader.tsx` | Header chat |
| `src/components/ai/StepProgress.tsx` | Barre progression steps |
| `src/components/ai/AgentActivityFeed.tsx` | Feed activité |

## Frontend — Composants social agents

| Fichier | Rôle |
|---------|------|
| `src/components/social/agents/agent.tsx` | Agent social |
| `src/components/social/agents/agent.chat.tsx` | Chat social agent |
| `src/components/social/agents/agent.input.tsx` | Input social agent |
| `src/components/social/agents/agent.textarea.tsx` | Textarea social agent |
