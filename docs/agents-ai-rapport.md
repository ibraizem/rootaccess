# Rapport des Agents IA — Allax CRM

> **Contexte :** 4 agents graph implémentés dans `crm-backend/src/agents/graphs/`.
> Tous utilisent le modèle local `Mini_Allax_1.7-Thinking-q8_0.gguf` via `POST /v1/chat`.
> L'orchestrateur (`CampaignOrchestratorService`) consomme chaque graph en `for await` et écrit `currentStep` en DB pour le polling frontend.
>
> **Note :** les prompts `.md` dans `src/agents/prompts/` (camille, lea, hugo, baptiste, sofia) sont des **artefacts de design non câblés** — les vrais prompts sont inline dans les fichiers `.graph.ts`.

---

## Interface commune

```typescript
// types.ts
interface GraphContext {
  message: string;
  workspaceId: string;
  userId: string;
  leadId?: string;
  campaignId?: string;
  brainCampaignId?: string;
  integrationIds?: string[];
  req: Request;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

interface GraphEvent {
  name: string;
  data?: { output?: Record<string, unknown> };
}
```

Chaque graph est un **async generator** `async *start(ctx): AsyncGenerator<GraphEvent>`.
L'orchestrateur reçoit les `yield { name }` et écrit `currentStep` en DB pour que le frontend puisse poller toutes les 2s.

---

## 1. Thomas — Orchestrateur & Stratège

**Fichier :** `src/agents/graphs/thomas.graph.ts` (607 lignes)

**Rôle :** Chef d'orchestre de campagne multi-canal. Analyse l'objectif utilisateur, produit une fiche ICP, lance des recherches marché/concurrence/sourcing, et délègue la rédaction à Axel (outreach) et John (social media). Peut aussi exécuter un `BrainCampaign`.

**Prompt fichier `.md` (non utilisé) :** `thomas.md` — nommé ALLAX, agent orchestrateur utilisant `ra_search`, `ra_answer`, `brain_create_campaign_plan`.

### Steps

| Step | Type | Prompt système (inline) |
|------|------|--------------------------|
| **Guard trivial** | Guard | *« Tu es THOMAS, assistant commercial Allax. Réponds brièvement et poliment. Si c'est un greeting, propose ton aide pour la prospection B2B. Maximum 2 phrases. »* |
| **`analyze-request`** | LLM (400 tok, temp 0.7) | *« Tu es THOMAS, chef d'orchestre et stratège de prospection Allax CRM. Analyse l'objectif et produis UNIQUEMENT cette fiche structurée SANS rien d'autre : ICP: ... Mots-clés recherche prospects: ... Cible: ... Région: ... Objectif principal: ... Requêtes web: <4 requêtes courtes max 5 mots> Requêtes maps: <2-3 requêtes maps> »* |
| **`research`** (market) | Search + LLM (300 tok, 0.7) | *« Tu es THOMAS, analyste marché B2B. Synthétise en 3-4 phrases : taille du marché, tendances, opportunités pour un acteur B2B français. »* |
| **`research`** (competition) | Search + LLM (300 tok, 0.7) | *« Tu es THOMAS, analyste concurrentiel. Identifie les acteurs clés, leur positionnement et les opportunités de différenciation en 3-4 phrases. »* |
| **`sourcing`** | Search + Maps API | *(pas de prompt LLM — appelle `raTools.search()` + `raTools.mapsSearch()` en parallèle)* |
| **`seo-audit`** (conditionnel) | LLM (400 tok, 0.7) | *« Tu es THOMAS, expert SEO. Produis un audit rapide : thème, concurrents, 5-8 mots-clés longue traîne, recommandations. 8-10 phrases. »* |
| **`compliance-check`** (conditionnel) | LLM (250 tok, 0.7) | *« Tu es THOMAS, expert en conformité. Vérifie : documents (KBIS, URSSAF, selfie), SIREN/SIRET, dirigeant, concordance. Résultat CONFORME ou points de blocage. »* |
| **`delegate-outreach`** | LLM (600 tok, 0.7) — **persona AXEL** | *« Tu es AXEL, expert en outreach B2B multi-canal. Génère une stratégie d'approche complète : 1. STRATÉGIE (séquence J0/J+3/J+7/J+14) 2. EMAIL (objet + corps + CTA) 3. LINKEDIN (mise en relation + suivi) Format === STRATÉGIE === / === EMAIL === / === LINKEDIN === »* |
| **`content`** (conditionnel, 4 sous-types) | LLM (400-600 tok, 0.7) | **Lead magnet :** *« Crée un lead magnet B2B : titre, description, format, 3 bénéfices, CTA. 250-400 mots. »* · **Newsletter :** *« Rédige une newsletter B2B : objet, préheader, intro, 2-3 sections, CTA. 350-500 mots. »* · **Landing page :** *« Rédige une page de capture B2B : H1, H2, 3 bénéfices, preuve sociale, formulaire, CTA, FAQ. »* · **Email :** *« Rédige un email B2B : objet, ouverture, corps, CTA, signature. ≤250 mots. Placeholders {{Prénom}} {{Entreprise}} »* |
| **`delegate-content`** | LLM (500 tok, 0.7) — **persona JOHN** | *« Tu es JOHN, stratège contenu B2B. Génère un plan social media : 1. 3 ACCROCHES LinkedIn 2. 2 POSTS (150-300 mots + CTA + hashtags) 3. CALENDRIER 2 semaines. Format === ACCROCHES === / === POSTS === / === CALENDRIER === »* |
| **`synthesize`** | Construction textuelle | *(pas de LLM — assemble les blocs en un plan final structuré)* |
| **`execute-plan`** (conditionnel) | Appels CRM | *(pas de LLM — `crmTools.validateBrainPlan()` + `crmTools.executeBrainPlan()`)* |

### Flux

```
Guard trivial ──si greeting/<15 chars──→ réponse directe

analyze-request
  → planned-steps (yield la liste contextuelle)
    → research (market + competition — parallèle)
      → sourcing (web + maps — parallèle)
        → [si SEO] seo-audit
          → [si conformité] compliance-check
            → delegate-outreach
              → [si contenu] content (lead magnet / newsletter / landing / email)
                → delegate-content
                  → synthesize
                    → [si brainCampaignId] execute-plan
                      → done
```

---

## 2. Axel — Commercial & Sourcing

**Fichier :** `src/agents/graphs/axel.graph.ts` (442 lignes)

**Rôle :** Sourcing B2B, parsing de requêtes, recherche enrichie (Maps + Dorking + LinkedIn), argumentaire commercial, scripts d'appel, planification RDV, création campagne CRM.

**Prompt fichier `.md` (non utilisé) :** `axel.md` — agent outreach LinkedIn/X, messages ≤300 mots, personnalisés selon `allaxData`.

### Steps

| Step | Type | Prompt système (inline) |
|------|------|--------------------------|
| **`parse-validate-queries`** | LLM (300 tok, temp 0.5) | *« Tu es AXEL, expert sourcing B2B. 1. Extrais les requêtes "métier, ville" une par ligne 2. Valide chaque ligne : métier + ville française. Format === REQUÊTES === / === VALIDATION === »* |
| **`search-enrich`** (Maps) | Maps API | *(pas de prompt — `raTools.mapsSearch()`)* |
| **`search-enrich`** (Dorking) | LLM (300 tok, 0.5) | *« Tu es AXEL. Génère 2-3 Google Dorks par requête pour trouver profils LinkedIn. Format : site:linkedin.com/in "métier" "ville" »* |
| **`search-enrich`** (LinkedIn automation) | LLM (500 tok, 0.5) | *« Tu es AXEL. Prépare campagne LinkedIn : === CONNEXIONS === 1. ... 2. ... === RELANCES === J+3: ... J+7: ... === PARAMÈTRES === Volume max: 20/jour, Créneaux: 8-10h, 12-14h, 18-20h »* |
| **`analyze-research`** (objective) | LLM (200 tok, 0.5) | *« Tu es AXEL. Détermine le type de mission : linkedin_campaign / call_campaign / mixed / meeting_prep / argumentaire / diagnostic. Réponds : TYPE + 2 phrases. »* |
| **`analyze-research`** (prospect) | Search + LLM (250 tok, 0.3) | *« Extrais UNIQUEMENT : entreprise: <nom> site: <URL> description: <2 phrases> décideur: <nom> actualités: <1 phrase> »* |
| **`generate-assets`** (argumentaire) | LLM (500 tok, 0.5) | *« Tu es AXEL. Argumentaire structuré : === VALUE PROP === ... === ANGLES === 1. 2. 3. === OBJECTIONS === Q: ... R: ... === ACCROCHE === ... »* |
| **`generate-assets`** (LinkedIn draft) | LLM (500 tok, 0.5) | *« Tu es AXEL. Message LinkedIn unique (≤250 mots) + 2 relances (J+3, J+7). Format === PREMIER === / === RELANCE J+3 === / === RELANCE J+7 === »* |
| **`generate-assets`** (call script) | LLM (600 tok, 0.5) | *« Tu es AXEL. Script appel complet : === ACCROCHE === ... === QUALIF === ... === PITCH === ... === OBJECTION === ... === CLOSING === ... »* |
| **`schedule-create`** (RDV) | Appels CRM | *(pas de prompt — `SchedulerService.getAvailableSlots()` + `AppointmentsService.createAppointment()`)* |
| **`schedule-create`** (campagne) | Appels CRM | *(pas de prompt — `CrmToolsService.createCampaign()`)* |
| **`synthesize`** | Construction textuelle | *(pas de LLM — assemble les blocs)* |

### Flux

```
parse-validate-queries
  → search-enrich (Maps + Dorking + LinkedIn — parallèle)
    → analyze-research (objective + prospect — parallèle)
      → generate-assets (argumentaire → LinkedIn draft + call script — parallèle)
        → schedule-create (RDV + campagne — parallèle)
          → synthesize → done
```

---

## 3. John — Social Media Content

**Fichier :** `src/agents/graphs/john.graph.ts` (506 lignes)

**Rôle :** Rédacteur social media B2B. Génère des posts (campagne ou unique), adapte par plateforme (LinkedIn, Twitter/X, Instagram, Facebook), génère et uploade des images, planifie et publie via le social module.

**Prompt fichier `.md` :** Aucun — John n'a pas de fichier prompt `.md`.

### Deux modes

1. **CRM mode** (texte libre) — pipeline complet de génération de contenu
2. **Social mode** (JSON `{ research, isPicture, format, tone }`) — mode autonome via `startSocial()`

### Steps — CRM mode

| Step | Type | Prompt système (inline) |
|------|------|--------------------------|
| **`research`** | Search API | *(pas de prompt LLM — `raTools.search()`)* |
| **`find-category-topic`** | LLM answer (fast) | *« Classify into ONE category: <liste> Text: "..." Output ONLY the category name. »* + idem pour topic |
| **`find-popular-posts`** | DB query | *(pas de prompt — `PostsService.findPopularPosts()`)* |
| **`generate-all-content`** | LLM (600 tok, 0.7) — **1 appel par post** | *« Tu es JOHN, rédacteur social media B2B. Génère le post [dayLabel] d'une série de [N] posts. Sujet : "...". Directives : Accroche + corps engageant, CTA, 800-1500 car., pas de hashtags. Format === HOOK === / === CONTENU === »* |
| **`prepare-platforms-media`** | Image gen + API | *(pas de prompt métier — génère une description d'image, liste les intégrations)* |
| **`upload-image`** | Upload | *(pas de prompt)* |
| **`tailor-content`** | LLM (500 tok, 0.7) — **1 appel par plateforme** | *« Adapte ce post pour [platformName] : Contraintes [plateforme] : <280 chars Twitter / 3000 LinkedIn / etc. > Génère UNIQUEMENT le contenu adapté. »* |
| **`schedule-publish`** | DB writes | *(pas de prompt — `PostsService.createPost()` pour chaque post × plateforme)* |

### Steps — Social mode (`startSocial`)

| Step | Type | Prompt |
|------|------|--------|
| `research` | Search API | *(pas de prompt)* |
| `find-category` | LLM answer | *« Classify into ONE category: ... »* |
| `find-popular-posts` | DB query | *(pas de prompt)* |
| `generate-hook` | LLM answer (fast) | *« Generate ONLY the hook (1-2 sentences). Tone: ... Use 1st/3rd person. No clickbait. Simple English. Output ONLY the hook text. »* |
| `generate-content` | LLM answer (fast) | *« Generate social media content. ... Format as JSON: {"posts":[{"content":"...","website":"...","prompt":"..."}]} »* |
| `generate-picture` | LLM chat | *« Génère une description détaillée en une phrase pour une image illustrant ce concept : "..." »* |
| `upload-pictures` | Upload | *(pas de prompt)* |
| `post-time` | DB query | *(pas de prompt — `findFreeDateTime()`)* |

### Flux

**CRM mode :**
```
research → find-category-topic → find-popular-posts
  → generate-all-content (N posts en parallèle)
    → prepare-platforms-media (image gen + liste intégrations — parallèle)
      → [si image] upload-image
        → tailor-content (1 appel par plateforme — parallèle)
          → schedule-publish (création posts DB)
            → done
```

**Social mode :**
```
research → find-category → find-popular-posts
  → generate-hook → generate-content
    → [si picture] generate-picture → upload-pictures
      → post-time → done
```

---

## 4. Emma — Standardiste IA

**Fichier :** `src/agents/graphs/emma.graph.ts` (99 lignes)

**Rôle :** Accueil multicanaux (chat, WhatsApp, appel). Qualifie la demande entrante, propose des créneaux de RDV, prépare un transfert vers un humain si nécessaire.

**Prompt fichier `.md` :** `emma.md` — standardiste IA 24/7, accueil multicanaux, qualification, prise RDV, transfert qualifié. Style chaleureuse, professionnelle, réactive.

### Steps

| Step | Type | Prompt système (inline) |
|------|------|--------------------------|
| **`analyze-qualify`** | LLM (350 tok, temp 0.5) | *« Tu es EMMA, standardiste IA 24/7. Analyse cette demande entrante et qualifie le besoin. === ANALYSE === Qui contacte ? Motif : devis/info/réclamation/RDV/partenariat. Urgence : faible/moyenne/haute. Humeur : positif/neutre/frustré. === QUALIFICATION === Type, produit, budget, délai, décideur, transfert humain OUI/NON. STYLE : <200 mots, emojis discrets ✅ »* |
| **`book-transfer`** | LLM (400 tok, 0.5) | *« Tu es EMMA. [Si transfert : "Le contact a besoin d'un humain. Propose 3 créneaux ET prépare un compte-rendu de transfert." Sinon : "Si le contact demande un RDV, propose 3 créneaux. Sinon RDV NON NÉCESSAIRE."] === RDV === 3 créneaux, motif === TRANSFERT === résumé, motif, coordonnées, contexte, prochaine action »* |
| **`synthesize`** | Construction textuelle | *(pas de LLM — assemble qualification + RDV + transfert)* |

### Flux

```
analyze-qualify → book-transfer → synthesize → done
```

---

## Orchestrateur (`campaign-orchestrator.service.ts`)

**Fichier :** `src/agents/campaign-orchestrator.service.ts` (165 lignes)

### Mapping persona → graph

| Persona API | Graph Service |
|-------------|---------------|
| `thomas` (défaut) | `ThomasGraphService` |
| `axel` | `AxelGraphService` |
| `john` | `JohnGraphService` |
| `emma` | `EmmaGraphService` |

### Cycle de vie

```
POST /api/agents/chat
  → AgentsController
    → crée AgentRun (status: pending)
    → enqueue BullMQ (queue: 'agents', lockDuration: 10min)
    → retourne { runId, status: 'accepted' }

BullMQ Worker → AgentProcessor
  → orchestrator.chat(req, params, runId)
    → buildHistory() — lit les 5 derniers runs (workspace + persona + user)
    → ctx = GraphContext { message, workspaceId, userId, history, ... }
    → graph = getGraph(persona)
    → for await (const event of graph.start(ctx)):
        • event.name === 'planned-steps' → stocke dans DB
        • event.name !== 'done' → UPDATE agentRun SET status='running', output.currentStep = event.name
        • event.name === 'done' → UPDATE agentRun SET status='done', output = { ...result }
    → retourne AgentChatResult { text, draft?, campaignId?, jobId? }

Frontend poll GET /api/agents/status/:runId toutes les 2s
  → dès que status === 'done' → stop polling + affichage
```

### Interface `AgentChatResult`

```typescript
interface AgentChatResult {
  text: string;        // Contenu principal (plan, synthèse, message)
  draft?: string;      // Brouillon actionable (email, LinkedIn, script)
  campaignId?: string; // ID campagne CRM créée (Axel, Thomas)
  jobId?: string;      // ID job sourcing (Axel)
}
```

---

## Différence AGENTS.md vs code réel

| AGENTS.md (documentation) | Code réel (implémenté) | Statut |
|---|---|---|
| Charly (stratégie) | **Thomas** (orchestrateur) | Remplacé — même rôle, nom différent |
| Camille (sourcing) | Fonctions intégrées dans **Axel** (step `parse-validate-queries`) | Prompt `.md` orphelin |
| Axel (commercial) | **Axel** (commercial + sourcing + LinkedIn) | Match partiel — prompts inline différents du `.md` |
| Léa (email) | Fonctions dans **Thomas** (step `content`) | Prompt `.md` orphelin |
| Hugo (exécution) | Fonctions dans **Thomas** (step `execute-plan`) | Prompt `.md` orphelin |
| — | **John** (social media) | Non documenté dans AGENTS.md |
| — | **Emma** (standardiste) | Non documenté dans AGENTS.md |

### Prompts `.md` orphelins (non câblés)

| Fichier | Persona | Rôle documenté |
|---------|---------|----------------|
| `camille.md` | Camille | Qualification, scoring, sourcing. Outils : `leads_create_job`, `leads_ingest_hint`. Ton neutre, rassurant, analytique. |
| `lea.md` | Léa | Rédaction email et nurturing. Ton doux, professionnel, chaleureux. Séquences de suivi et relances personnalisées. |
| `hugo.md` | Hugo | Assistant WhatsApp. Messages <200 mots, emojis discrets. Pas de prospection active. Répond aux questions des artisans. |
| `baptiste.md` | Baptiste | Expert SEO — non exploré dans ce rapport. |
| `sofia.md` | Sofia | Conformité/onboarding — non exploré dans ce rapport. |

---

## Contraintes LLM communes

- **Modèle :** `Mini_Allax_1.7-Thinking-q8_0.gguf` (slot `allax_fast`)
- **Endpoint :** `POST /v1/chat` (pas de RAG — chat pur)
- **Timeout :** 180s (backend), 600s maximum
- **`max_tokens` :** 150-800 selon le step (moyenne 300-500)
- **`temperature` :** 0.3-0.7 (0.5 par défaut pour les steps structurés, 0.7 pour les steps créatifs)
- **Génération locale :** ~5-10 tok/s → background BullMQ obligatoire
- **Pas de clé OpenAI/Cerebras** — tout passe par FFI oul-c (llama.cpp)
