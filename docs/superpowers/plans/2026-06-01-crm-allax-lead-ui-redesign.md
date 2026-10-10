# Refonte UI/UX Allax Lead (crm-frontend) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. La couche visuelle (JSX poli) est produite par le skill **frontend-design** lors de l'exécution ; ce plan fixe les contrats de données, la décomposition des composants et le câblage exact.

**Goal:** Refondre l'UX des 5 pages Allax Lead du CRM pour exposer tout le V2 (enrichi INSEE, statut email, décideurs, signaux datés, priority_score, already_in_crm, target_roles), en gardant le design system existant.

**Architecture:** Couche data d'abord (types `ra-api.ts` V2 + `target_roles` + plomberie bulk RA), puis refonte du `LeadResultCard` (décomposé en sous-composants), puis adaptation des 5 flux. Proxy crm-backend = pass-through générique (aucune modif).

**Tech Stack:** React 19 + Vite + Tailwind v4 + Mantine + react-query + axios (crm-frontend) ; Rust (RA, sweeper) pour la plomberie bulk.

**Contraintes :** PAS de git. NE PAS `bun run build`/`cargo build`. Autorisés : `cd crm-frontend && bunx tsc --noEmit`, `cargo check -p neuro-api`. Données jamais fabriquées (champ absent → « non disponible »/masqué).

**Pré-requis vérifiés (2026-06-01) :**
- Proxy `crm-backend/src/ra-api/allax-proxy.controller.ts` = `@All('v2/*path')` **pass-through** (relaie body + réponse fidèlement) → `target_roles` (entrée) et nouveaux champs (sortie) transitent seuls. **Aucune modif proxy.**
- `crm-frontend/src/services/ra-api.ts` : `LeadExtractData` (company sans champs V2), `LeadDecisionMaker` (sans email_status/is_decision_maker), `signals` (sans timed_signals), `leadsExtract`/`leadsJobsCreate` (sans target_roles).
- RA `LeadsJobCreateRequest` (`leads_shared.rs:~408`) = `{ queries, max_leads_per_query, language, export_to }` — **ni score_context ni target_roles**. Le scoring/enrichi bulk tourne dans `leads_export_sweeper.rs` (branche premium).
- RA sync extract supporte déjà `target_roles` (livré).
- Pages : `crm-frontend/src/pages/lead/{Discover,Extract,Bulk,History,Connectors}.tsx` ; composant `crm-frontend/src/components/allax/LeadResultCard.tsx`.

---

## Carte des fichiers

**Frontend (crm-frontend) :**
- Modif `src/services/ra-api.ts` — types V2 + `target_roles`.
- Refonte `src/components/allax/LeadResultCard.tsx` → décomposé en `src/components/allax/result/{ResultHeader,FirmographicBlock,ContactsBlock,SignalsBlock}.tsx` + `LeadResultCard.tsx` (orchestrateur).
- Modif `src/pages/lead/{Extract,Bulk,History,Discover,Connectors}.tsx`.
- Réutilise `src/components/ui/{Card,Badge,Button,Input,Skeleton}`.

**Backend (RA) :**
- Modif `crates/neuro-api/src/handlers/leads_shared.rs` (`LeadsJobCreateRequest` + persistance), `crates/neuro-worker/src/jobs.rs` (transport), `crates/neuro-api/src/leads_export_sweeper.rs` (harvest rôle en bulk premium).

---

## Phase 0 — Fondation (data layer)

### Task 1 : Types V2 dans `ra-api.ts`

**Files:** Modify `crm-frontend/src/services/ra-api.ts`

- [ ] **Step 1: Étendre `LeadDecisionMaker`**

Ajouter ces champs à l'interface `LeadDecisionMaker` :
```typescript
  email_status?: 'deliverable' | 'risky' | 'invalid' | 'unknown';
  email_confidence?: number;
  email_is_role?: boolean;
  is_decision_maker?: boolean;
```

- [ ] **Step 2: Étendre `LeadExtractData.company` + ajouter enrichment + top-level**

Dans `LeadExtractData`, ajouter au sous-objet `company` :
```typescript
    siren?: string;
    denomination_legale?: string;
    dirigeant?: string;
    code_naf?: string;
    tranche_effectifs?: string;
    categorie_entreprise?: string;
    date_creation?: string;
```
Et au niveau de `LeadExtractData` (racine) :
```typescript
  enrichment?: {
    siren_confirmed: boolean;
    sources_used: string[];
    fields: Record<string, { value: string; source: string; confidence: number }>;
  };
  already_in_crm?: boolean;
  priority_score?: number;
```

- [ ] **Step 3: Étendre `signals`**

Dans `LeadExtractData.signals`, ajouter :
```typescript
    timed_signals?: { signal: string; snippet: string; source_url: string; date?: string; recency: 'hot' | 'warm' | 'aging' | 'recent_unknown' | 'cold' }[];
    signal_freshness?: 'hot' | 'warm' | 'aging' | 'recent_unknown' | 'cold';
```

- [ ] **Step 4: Vérifier le typage**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur (ajouts optionnels, non-breaking).

---

### Task 2 : Paramètre `target_roles` (client)

**Files:** Modify `crm-frontend/src/services/ra-api.ts`

- [ ] **Step 1: Ajouter `target_roles` aux signatures**

Dans `leadsExtract(params: {...})` et `leadsJobsCreate(params: {...})`, ajouter au type du paramètre :
```typescript
      target_roles?: string[];
```
(Le corps qui POST `params` au proxy transmet le champ tel quel — vérifier que le body est envoyé intégralement, pas champ-par-champ.)

- [ ] **Step 2: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

### Task 3 : Plomberie `target_roles` + ICP dans le bulk (RA)

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`, `crates/neuro-worker/src/jobs.rs`, `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: Étendre `LeadsJobCreateRequest`**

Ajouter à la struct (`leads_shared.rs:~408`) :
```rust
    #[serde(default)]
    pub score_context: Option<crate::scoring::ScoreContext>,
    #[serde(default)]
    pub target_roles: Option<Vec<String>>,
```

- [ ] **Step 2: Persister sur le job + leads**

Dans `leads_jobs_create_inner` (créateur de job), inscrire `score_context` et `target_roles` dans la charge du job (le JSONB du job ou les lignes leads créées, selon le schéma — `grep -n "leads_jobs\|INSERT INTO leads" leads_shared.rs` pour localiser l'insert). Objectif : que ces params soient relus par le sweeper via `data`/`leads_jobs`. Stocker `target_roles` (array) et `score_context` (objet) dans le `data` JSONB du lead à l'insert (le sweeper lit déjà `data`).

> Investigation requise : repérer où le job/lead est inséré et ajouter ces 2 clés au JSONB. Si la création passe par le worker (Redis stream), transmettre via `crates/neuro-worker/src/jobs.rs` (le payload du job — voir `job.query`/`leads_job_query_index`) jusqu'à l'INSERT `leads.data`.

- [ ] **Step 3: Harvest rôle + ICP dans le sweeper (branche premium)**

Dans `scan_and_score` (`leads_export_sweeper.rs`), branche `is_premium` : lire `data.get("target_roles")` (array) et `data.get("score_context")`. Pour chaque rôle (cap 3), appeler
`crate::handlers::leads_role_harvest::harvest_people_by_role(state, &company, &source_url, role)`
→ pour chaque `DecisionMaker` trouvé, inférer+vérifier l'email via les helpers du cluster C
(`leads_decision_makers`) et injecter le décideur (nom, rôle, email, statut) dans le `merge_patch`
(clé `contacts` ou `decision_makers` selon la forme stockée). Utiliser `score_context` dans l'appel
de scoring si présent (passer à `score_lead_with_backend` au lieu de `None`).

> Investigation : le sweeper opère lead-par-lead (JSON). Réutiliser `leads_decision_makers::resolve_and_enrich` n'est pas direct (il prend `Vec<LeadContact>`). Option pragmatique : appeler `harvest_people_by_role` puis pour chaque DM, `leads_decision_makers::infer+generate+verify` (exposer un helper réutilisable `enrich_one_email(state, name, domain) -> (email, status, confidence)` extrait de `resolve_and_enrich` si besoin) et écrire les décideurs dans `merge_patch["decision_makers"]`. SIGNALER si l'extraction d'un helper réutilisable est nécessaire.

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-api && cargo check -p neuro-worker`
Expected: 0 erreur.

> **Note honnête (handoff)** : si le câblage sweeper s'avère trop invasif, fallback assumé et documenté = le bulk porte `target_roles`/ICP mais le harvest rôle reste une capacité **sync extract** ; le bulk garde son enrichi actuel. À trancher avec le user. NE PAS livrer un champ de form bulk qui ne fait rien en silence.

---

## Phase 1 — Refonte du `LeadResultCard`

### Task 4 : Décomposer `LeadResultCard` + exposer le V2

**Files:** Create `crm-frontend/src/components/allax/result/{ResultHeader,FirmographicBlock,ContactsBlock,SignalsBlock}.tsx` ; Modify `crm-frontend/src/components/allax/LeadResultCard.tsx`

- [ ] **Step 1: `ResultHeader.tsx`**

Props : `{ company, alreadyInCrm?: boolean, priorityScore?: number }`. Affiche : nom + `denomination_legale` ; si `alreadyInCrm` → `<Badge>` gris « Déjà dans le CRM » ; si `priorityScore != null` → jauge 0–100 % (barre, label « Priorité »). Réutilise `Badge`/`Card`. Tout texte FR.

- [ ] **Step 2: `FirmographicBlock.tsx`**

Props : `{ company, enrichment? }`. Affiche en grille label/valeur : SIREN (+ pastille « SIREN confirmé »/« non confirmé » depuis `enrichment.siren_confirmed`), dirigeant, NAF (`code_naf` + libellé si dispo), `tranche_effectifs`, `categorie_entreprise`, `date_creation`, `legal_form`, `capital`. Pour chaque champ présent dans `enrichment.fields[<clé>]`, afficher une micro-mention source (ex `via insee`) et un point de confiance. Champ absent → ligne « non disponible » discrète OU masquée. AUCUNE valeur fabriquée.

- [ ] **Step 3: `ContactsBlock.tsx`**

Props : `{ contacts: LeadDecisionMaker[] }`. Trie : `is_decision_maker` d'abord. Par contact : nom, rôle, `<Badge>` « Décideur » si `is_decision_maker`, email + **pastille statut** (`deliverable`=vert, `risky`=ambre, `invalid`=rouge, `unknown`=gris) + « (générique) » si `email_is_role`, téléphone (ou « non disponible »), LinkedIn (lien), SIRET. Pastille = petit `<span>` coloré + libellé.

- [ ] **Step 4: `SignalsBlock.tsx`**

Props : `{ signals }`. Affiche : `intent_score`/`industry_fit_score`/`size_fit_score` (jauges), `is_hiring`, `tech_stack` (puces), `intent_signals` ; puis **timeline `timed_signals`** : par signal, type (libellé FR) + pastille récence (`hot`=rouge, `warm`=ambre, `aging`=gris) + date si présente + lien `source_url`. `signal_freshness` mis en avant en tête.

- [ ] **Step 5: Orchestrateur `LeadResultCard.tsx`**

Réécrire pour composer `<ResultHeader>`, `<FirmographicBlock>`, `<ContactsBlock>`, `<SignalsBlock>` + le pied existant (sources_used + bouton « Injecter dans le CRM » → `CampaignInjectionModal`). Props : `{ data: LeadExtractData }`. Reste présentationnel (aucun appel réseau). Conserver la compatibilité d'usage (Extract/Bulk/History l'importent déjà).

- [ ] **Step 6: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur. Les 3 pages qui importent `LeadResultCard` compilent toujours (même nom/export).

---

## Phase 2 — Les 5 flux

### Task 5 : Extract (+ target_roles + ICP + nouvelle card)

**Files:** Modify `crm-frontend/src/pages/lead/Extract.tsx`

- [ ] **Step 1: Saisie `target_roles`**

Dans le bloc ICP du form, ajouter un champ « Rôles ciblés » en chips (état local `string[]`) : input + bouton « + » qui ajoute le rôle, chips supprimables. Placeholder « ex : directeur technique ». Stocker dans l'état du form.

- [ ] **Step 2: Transmettre au call**

Au submit, passer `target_roles: roles.length ? roles : undefined` dans `raApi.leadsExtract({...})`.

- [ ] **Step 3: Rendu résultat**

Le résultat utilise le nouveau `LeadResultCard` (déjà fait Task 4) — vérifier que `data` complet (avec enrichment/priority/already_in_crm) est passé tel quel.

- [ ] **Step 4: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

### Task 6 : Bulk (+ target_roles + ICP)

**Files:** Modify `crm-frontend/src/pages/lead/Bulk.tsx`

- [ ] **Step 1: ICP + `target_roles` au form de job**

Ajouter au formulaire de job : bloc ICP (target_industry, target_size, seller_pitch) + chips `target_roles` (même composant que Extract). Transmettre `score_context` + `target_roles` dans `raApi.leadsJobsCreate({...})`.

- [ ] **Step 2: Cartes de résultat riches**

Le drill/affichage des leads du job utilise le nouveau `LeadResultCard`.

- [ ] **Step 3: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

### Task 7 : History (tri priorité + filtres)

**Files:** Modify `crm-frontend/src/pages/lead/History.tsx`

- [ ] **Step 1: Tri par priorité**

À l'affichage des leads drillés, trier par `data.priority_score` décroissant (fallback 0). (Le backend trie déjà le drill ; ce tri client garantit l'ordre même si la source diffère.)

- [ ] **Step 2: Filtres**

Ajouter 2 contrôles : checkbox « Masquer ceux déjà dans le CRM » (filtre `data.already_in_crm === true`) + slider/numérique « Priorité minimale » (filtre `data.priority_score >= seuil`). État local, appliqué à la liste affichée.

- [ ] **Step 3: Rendu**

Chaque lead drillé → nouveau `LeadResultCard`.

- [ ] **Step 4: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

### Task 8 : Discover (pagination)

**Files:** Modify `crm-frontend/src/pages/lead/Discover.tsx`

- [ ] **Step 1: Pagination client**

Si `domains.length > 24`, paginer (24/page) avec contrôles préc./suiv. + compteur. Conserver la sélection batch à travers les pages (set d'IDs). Conserver « Extraire la sélection » → Bulk.

- [ ] **Step 2: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

### Task 9 : Connectors (polish états)

**Files:** Modify `crm-frontend/src/pages/lead/Connectors.tsx`

- [ ] **Step 1: États vides/erreur**

Empty state quand 0 connecteur (illustration discrète + CTA « Ajouter une destination »). Message d'erreur explicite si `connectorsList()` échoue (au lieu d'une liste vide silencieuse). Spinner→skeleton au chargement.

- [ ] **Step 2: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 3 — États globaux & vérification

### Task 10 : États (empty/loading/error) + responsive + revue finale

**Files:** Modify les 5 pages + sous-composants result

- [ ] **Step 1: États transverses**

Sur Extract/Bulk/History : skeleton de chargement (`Skeleton`), empty state explicite (« Aucun résultat — élargissez la zone / réessayez »), message d'erreur clair (jamais de spinner infini). Sur le `LeadResultCard` : sections vides (pas de signaux, pas de décideur indexé) affichent « non disponible », pas de bloc fantôme.

- [ ] **Step 2: Responsive**

Vérifier que les grilles 2-col (form + résultat) passent en 1-col sous `md`. Le `LeadResultCard` reste lisible sur mobile (blocs empilés).

- [ ] **Step 3: Vérification finale**

Run: `cd crm-frontend && bunx tsc --noEmit`
Expected: 0 erreur.
Run: `cd crm-frontend && bun run build` (⚠️ build complet — uniquement si le user le demande ; sinon `tsc --noEmit` suffit pour valider).
Expected: build OK.

- [ ] **Step 4: Checklist**

- [ ] Tout le V2 exposé : enrichi INSEE, statut email, décideurs, signaux datés, priority_score, already_in_crm, target_roles.
- [ ] Aucune donnée fabriquée (champ absent → « non disponible »/masqué).
- [ ] Pas de fuite tech dans les libellés UI (« données légales », « email vérifié », « signal récent » — jamais ra-pilot/INSEE/SMTP).
- [ ] Design system CRM conservé (composants `ui/`, couleurs existantes).
- [ ] `target_roles` : fonctionnel en Extract (sync) ; en Bulk selon Task 3 (sinon documenté).

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4.1 types → Task 1 ; §4.2 target_roles param → Task 2 ; §4.3 proxy → vérifié pass-through (no-op) ; §4.4 bulk plumbing → Task 3 ; §5 LeadResultCard → Task 4 ; §6 flux → Tasks 5-9 ; §7 états/responsive → Task 10 ; §8 tests → steps tsc ; §9 invariants → Task 10 Step 4.
- **Placeholders :** les composants visuels sont spécifiés par props + données + composants `ui/` réutilisés ; la couche JSX polie est produite par frontend-design à l'exécution (altitude appropriée pour « garder le DS, refondre l'UX »). Task 3 (sweeper) contient une investigation explicite + fallback honnête documenté, pas un stub silencieux.
- **Cohérence des types :** champs ajoutés en Task 1 (`email_status`, `is_decision_maker`, `enrichment`, `priority_score`, `already_in_crm`, `timed_signals`) consommés par les sous-composants Task 4 et les filtres Task 7 ; `target_roles` param (Task 2) consommé Tasks 5-6 et plombé Task 3.
- **À valider à l'exécution (signalé inline) :** le body POST de `ra-api.ts` transmet bien tout l'objet `params` (pas de pick) ; lieu d'INSERT du job/lead pour persister target_roles/score_context (Task 3 Step 2) ; faisabilité du helper réutilisable d'inférence email dans le sweeper (Task 3 Step 3).
```
