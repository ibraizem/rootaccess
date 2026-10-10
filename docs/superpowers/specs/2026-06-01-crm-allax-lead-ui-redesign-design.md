# Refonte UI/UX Allax Lead (crm-frontend)

- **Date** : 2026-06-01
- **App** : `crm-frontend` (React 19 + Vite + Tailwind v4 + Mantine, react-query, axios)
- **Objectif** : refondre la structure/UX des pages Allax Lead pour exploiter TOUT ce qui a été construit côté RA (clusters A→E + harvester par rôle), et permettre au user de piloter ses runs (dont le test 1000 hypermarchés) depuis le CRM.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Les 5 pages Allax Lead du CRM (`crm-frontend/src/pages/lead/{Discover,Extract,Bulk,History,Connectors}.tsx`)
sont **fonctionnelles** mais **antérieures** aux clusters A→E + au harvester par rôle. Le composant
central `components/allax/LeadResultCard.tsx` rend l'**ancienne forme** de réponse : il n'expose
PAS l'enrichi INSEE (SIREN/dénomination/dirigeant/NAF/effectifs), le **statut de vérification
email**, les **décideurs** (`is_decision_maker`), les **signaux datés**, le **`priority_score`**, le
flag **`already_in_crm`**, ni l'entrée **`target_roles`**. C'est l'« UI inadaptée à l'usage attendu ».

Flux confirmé : `crm-frontend` → **proxy crm-backend** (`/api/allax/*`, cookie better-auth) → **RA**
(`/v2/leads/*`). Le client est `crm-frontend/src/services/ra-api.ts`.

## 2. Décisions de design (validées)

| # | Décision | Choix |
|---|----------|-------|
| Direction | Visuel | **Garder le design system CRM** (Tailwind/Mantine, composants `ui/`), refondre la **structure/UX** |
| Portée | Étendue | **Tout** : data layer + refonte `LeadResultCard` + 5 flux. Le plan séquence fondation+card d'abord |
| i18n | Langue | **FR conservé** (outil interne ; la règle i18n FR/EN vise le public). Override possible |
| Données | Honnêteté | Champs vides (portable, DT non indexé) → **"non disponible"**, jamais fabriqués |

## 3. Périmètre

**Dans le périmètre :**
- Data layer : types `ra-api.ts` reflétant le V2 + `target_roles` (extract & bulk) ; vérif pass-through
  du proxy crm-backend ; plomberie `target_roles` dans le job bulk RA.
- Refonte `LeadResultCard` (cœur, utilisé par Extract/Bulk/History).
- UX des 5 pages : Discover, Extract (+target_roles+ICP), Bulk (+target_roles+ICP), History (tri
  priorité + filtres), Connectors (polish états).
- États vides/chargement/erreur soignés ; densité mobile.

**Hors périmètre :**
- Nouveau langage visuel ; refonte du CRM hors section Lead.
- i18n FR/EN des pages lead (conservé FR).
- Nouvelles capacités backend RA (déjà livrées clusters A→E + harvester).

## 4. Data layer (fondation — prérequis)

### 4.1 `ra-api.ts` — types de réponse V2
Étendre les interfaces de réponse leads pour inclure :
- `company`: `siren?`, `denomination_legale?`, `dirigeant?`, `code_naf?`, `tranche_effectifs?`,
  `categorie_entreprise?`, `date_creation?` (en plus de l'existant `legal_form?`, `capital?`).
- `enrichment?`: `{ siren_confirmed: boolean, sources_used: string[],
  fields: Record<string, { value: string, source: string, confidence: number }> }`.
- `contacts[]`: `email_status?`, `email_confidence?`, `email_is_role?`, `is_decision_maker?`.
- `signals`: `timed_signals?: { signal, snippet, source_url, date?, recency }[]`,
  `signal_freshness?`.
- top-level `LeadExtractData` & `LeadRow.data` : `already_in_crm?: boolean`, `priority_score?: number`.

### 4.2 Paramètres de requête
- `leadsExtract(params)` & `leadsJobsCreate(params)` : ajouter `target_roles?: string[]` au payload.

### 4.3 Proxy crm-backend
Vérifier que le proxy `/api/allax/*` **forward le body de requête tel quel** et **renvoie le JSON RA
brut** (pas de whitelist de champs en entrée/sortie). Si whitelist : ajouter `target_roles` (entrée)
+ les nouveaux champs (sortie). Sinon, rien à faire (pass-through générique).

### 4.4 Plomberie `target_roles` dans le bulk RA
Le job bulk (`/v2/leads/jobs` → worker → extract) doit transmettre `target_roles` jusqu'à l'extract.
Vérifier le flux côté RA (`LeadJobQuery`/`LeadsJobCreateRequest` → payload worker → `LeadsExtractRequest`).
Ajouter `target_roles` aux structures intermédiaires si absent. (Sync extract le supporte déjà.)

## 5. Refonte `LeadResultCard` (cœur)

Carte structurée en blocs, réutilisant `Card`/`Badge`/composants `ui/` :

1. **En-tête** : nom + `denomination_legale` ; **badge `already_in_crm`** (gris « Déjà dans le CRM »)
   si vrai ; **jauge `priority_score`** (0–100 %, barre colorée).
2. **Firmographique (INSEE)** : SIREN (+ pastille « confirmé »/« non confirmé » selon
   `enrichment.siren_confirmed`), dirigeant, NAF (code + libellé), tranche d'effectifs, catégorie
   entreprise, date de création, forme juridique, capital. Chaque champ affiche sa **source** et un
   indicateur de **confiance** (depuis `enrichment.fields[...]`). Champs absents → « non disponible ».
3. **Contacts** : par contact → nom, rôle, **badge « Décideur »** si `is_decision_maker`, email +
   **pastille statut** (`deliverable`=vert, `risky`=ambre, `invalid`=rouge, `unknown`=gris) +
   « (générique) » si `email_is_role`, téléphone, LinkedIn, SIRET. Tri : décideurs d'abord.
4. **Signaux** : `intent_score` (+ indicateur si boosté par fraîcheur), `industry_fit`, `size_fit`,
   `is_hiring`, `tech_stack` ; **timeline des signaux datés** (type + pastille récence
   Hot/Warm/Aging + date + lien source).
5. **Pied** : `sources_used` (puces), action **« Injecter dans le CRM »** (conserve
   `CampaignInjectionModal` existant).

Le composant reste **présentationnel** (reçoit `data`), pas d'appel réseau interne.

## 6. Les 5 flux

- **Discover** : conserver le form gratuit ; **pagination/scroll virtualisé** des domaines (gros
  volumes) ; sélection batch → « Extraire la sélection » (→ Bulk) conservé.
- **Extract** : ajouter **`target_roles`** (saisie en chips, ex « directeur technique ») dans le bloc
  ICP ; résultat = nouveau `LeadResultCard`. Conserver l'injection CRM.
- **Bulk** : ajouter `target_roles` + ICP au formulaire de job ; cartes de résultat riches ; polish
  progress/polling/coût ; auto-inject conservé.
- **History** : drill **trié par `priority_score` décroissant** ; **filtres** (masquer
  `already_in_crm`, priorité minimale) ; `LeadResultCard` riche dans l'expand.
- **Connectors** : déjà fonctionnel → polish états vides/erreur uniquement.

## 7. États & responsive

Empty states explicites (aucun domaine / aucun signal / DT non trouvé → « non disponible »),
skeletons de chargement (`Skeleton` existant), messages d'erreur clairs (pas de spinner infini),
densité mobile revue (les grilles 2-col passent en 1-col proprement).

## 8. Tests & honnêteté

- `cd crm-frontend && bunx tsc --noEmit` vert.
- Aucune donnée fabriquée : un champ absent côté API s'affiche « non disponible » / masqué, jamais
  rempli d'une valeur factice ([[no-fake-features]]).
- Vérification visuelle manuelle par le user (il pilote ses runs depuis le CRM).

## 9. Cohérence & invariants

- **4 lieux** (adaptés au CRM) : types `ra-api.ts` + composant `LeadResultCard`/pages + (i18n FR
  interne, pas de double-locale requis ici).
- **Reflet API** : toute la surface V2 (clusters A→E + harvester) est exposée dans l'UI
  ([[frontend-public-must-reflect-apis]] adapté au front CRM interne).
- **Pas de fuite tech** : libellés orientés usage commercial, pas de « ra-pilot/INSEE CSV/SMTP » dans
  l'UI ([[no-internal-tech-leaks]]) — on dit « données légales », « email vérifié », « signal récent ».
- **Pas de stub** : chaque flux livré bout-en-bout ([[no-stubs-disguised-as-features]]).

## 10. Risques & points d'attention

- **Proxy pass-through** : si le proxy crm-backend filtre les champs, les nouveaux champs n'arrivent
  pas → à vérifier en premier (sinon toute la refonte card est aveugle).
- **`target_roles` bulk** : si la plomberie worker ne le transmet pas, le bulk ne chasse pas les
  rôles (l'extract sync, oui). À câbler dans la fondation.
- **Volume Discover/History** : pagination nécessaire pour éviter le scroll lourd à 100+/1000+.
- **`LeadResultCard` ~25K actuel** : refonte = bonne occasion de le scinder en sous-composants
  (en-tête, firmographique, contacts, signaux) pour la lisibilité/maintenance.
