# Cluster E — Dédup CRM + priorisation ICP (Allax Lead V2)

- **Date** : 2026-06-01
- **Produit** : Allax Lead — pipeline premium `/v2/leads/*` (plan Max)
- **Périmètre** : Cluster E (dernier) de la roadmap d'enrichissement. Fait suite à A (INSEE), B (vérif email), C (décideurs), D (signaux datés), tous livrés.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Deux manques pour « livrer les bons leads, pas du déjà-vu » :

1. **Dédup CRM** — rien n'empêche de (re)livrer et facturer un prospect que le client a déjà dans
   son CRM. Le CRM DevLink (NestJS/Prisma) et le pipeline RA (Rust/sqlx) sont sur **2 DBs séparées**
   ([[devlink-db-strategy]]) ; le seul pont est HMAC/JWT + l'endpoint `POST /leads/allax-ingest`
   (RA pousse déjà vers le CRM via `neuro_lib::crm_webhook`).
2. **Priorisation ICP** — `ScoreContext { target_industry, target_size }` et
   `industry_fit_score`/`size_fit_score`/`intent_score` existent, mais ne sont pas combinés en un
   **classement actionnable**. Le client reçoit des scores épars, pas une liste triée « appelez ça
   d'abord ».

Cluster E ajoute : la **dédup contre le CRM du client** (flag + non-facturation) et un
**`priority_score` composite** qui agrège tout le travail des clusters A→D en un tri unique.

## 2. Décisions de design (validées)

| # | Décision | Choix retenu |
|---|----------|--------------|
| Dédup CRM | Mécanique | **Endpoint `POST /leads/allax-ingest/check` sur le CRM (HMAC), appelé en batch par le RA**, + cache Redis court |
| Doublon | Comportement | **Garder + flag `already_in_crm`, exclure du facturable** (jamais de drop silencieux) |
| ICP | Priorisation | **`priority_score` composite à pondération fixe**, tri du bulk drill |
| Gating | Où | **V2 premium uniquement** ; dédup **gracieuse** si pas de CRM / CRM injoignable |

## 3. Périmètre

**Dans le périmètre :**
- Endpoint NestJS `POST /leads/allax-ingest/check` (`crm-backend`), HMAC, requête Prisma scopée org.
- Module RA `leads_crm_dedup` : appel batch HMAC RA→CRM + cache Redis + tolérance panne.
- Flag `already_in_crm` + champ `priority_score` sur `LeadsExtractResponse` et `LeadRowDTO`.
- Calcul `priority_score` (pondération fixe) + facteur contactabilité.
- Extension de la règle de facturation (exclure `already_in_crm`).
- Tri du bulk drill (`GET /v2/leads/jobs/:id/leads`) par `priority_score` décroissant.
- Surface publique : utoipa, frontend (badge + tri/jauge), i18n FR/EN, page produit.
- Tests unitaires (RA + NestJS) + intégration mockée.

**Hors périmètre :**
- V1 (inchangé).
- Pondération réglable par l'acheteur (YAGNI ; l'ICP reste piloté par `ScoreContext`).
- Sync temps réel bidirectionnel CRM↔RA (on interroge le CRM à la demande, pas de miroir).
- Dédup pour clients sans CRM DevLink (BYOK pur) → simplement sautée.

## 4. Endpoint CRM « check » (NestJS, `crm-backend`)

Nouveau `POST /leads/allax-ingest/check` (même garde HMAC que `POST /leads/allax-ingest`,
`allax-ingest.controller.ts`) :
- **Body** : `{ "domains": string[], "sirens": string[] }`.
- **Logique** : requête Prisma sur les `leads` de l'organisation (résolue via le contexte
  HMAC/service-account, comme l'ingest) dont `website/domain` ∈ domaines OU `siren` ∈ sirens.
- **Réponse** : `{ "existing_domains": string[], "existing_sirens": string[] }` (normalisés
  minuscules). Cap d'entrée (ex 500 identifiants/appel).

## 5. Module RA de dédup

`crates/neuro-api/src/handlers/leads_crm_dedup.rs` :
`check_against_crm(state, org_id, domains: &[String], sirens: &[String]) -> ExistingSet`
- Réutilise le client HMAC RA→CRM de `neuro_lib::crm_webhook` (même base URL + secret, via env
  existante — **pas de nouveau fichier de config**, [[no-invented-config-files]]).
- **Batch** : un seul appel pour tous les identifiants d'un job.
- **Cache Redis** `crmdedup:{org}:{domain}` → bool, **TTL ~1 jour** (le CRM évolue vite ; court).
- **Tolérance** : CRM non configuré / injoignable / erreur → `ExistingSet` vide (pas de dédup, pas
  de blocage de livraison). Jamais d'échec fatal.

## 6. Comportement & facturation

- Lead dont `domain` ∈ `existing_domains` ou `siren` ∈ `existing_sirens` → `already_in_crm = true`.
  Le lead **reste** dans la réponse (transparence, [[scraping-is-the-moat]]).
- **Facturation** : la règle `billable` (déjà en place pour les emails invalides au Cluster B) est
  étendue — un lead **n'est pas facturable** si `already_in_crm == true` **OU** (email `invalid` et
  pas de téléphone). `ExtractStats.contacts_found` / `cost` reflètent le comptage filtré.

## 7. `priority_score` composite (ICP)

Score borné `0.0..1.0` :

```
priority = 0.45*intent_score + 0.25*industry_fit_score + 0.15*size_fit_score + 0.15*contactability
```

- Valeurs manquantes (`None`) → 0.5 (neutre), cohérent avec le défaut ICP existant.
- `contactability` = meilleur statut email parmi les contacts du lead :
  `deliverable = 1.0`, `risky = 0.6`, `unknown = 0.3`, `invalid` / aucun email = 0.0.
- `intent_score` inclut déjà le boost de fraîcheur du Cluster D.
- Exposé par lead. **Tri** : le bulk drill renvoie les leads par `priority_score` décroissant ; les
  leads `already_in_crm` sont rétrogradés (triés après les neufs à score égal, ou simplement leur
  flag permet au client de les filtrer).

## 8. DTOs

- `LeadsExtractResponse` (niveau entreprise) : `already_in_crm: Option<bool>`, `priority_score: Option<f32>`.
- `LeadRowDTO` (bulk) : `already_in_crm: Option<bool>`, `priority_score: Option<f32>`.
(Niveau lead/entreprise — pas par contact.)

## 9. Câblage V2 (sync + async, parité)

- **Sync** `leads_extract_inner` (bloc premium, après Cluster D) : dédup CRM (1 domaine/SIREN) →
  `already_in_crm` ; calcul `priority_score` ; comptage facturable étendu.
- **Async** `leads_export_sweeper` : dédup + `priority_score` par lead ; le drill bulk
  (`leads_jobs_drill_inner`) trie par `priority_score` décroissant.
- Gating V2 ; dédup gracieuse hors CRM.

## 10. Surface publique

- **utoipa** : champs `already_in_crm`/`priority_score` sur `LeadsExtractResponse` + `LeadRowDTO`.
- **Frontend** `LeadResultBody.tsx` : badge « Déjà dans votre CRM » + jauge/affichage du
  `priority_score` (et tri par priorité dans les vues liste). Types TS étendus.
- **i18n FR + EN** ([[i18n-fr-en-mandatory]]).
- **Page produit** : argument « ne payez jamais un doublon, appelez les mieux notés d'abord » — ton
  directeurs commerciaux ([[allax-audience-ceo-sales-director]]), sans fuite tech.

## 11. Tests

- **RA unitaires purs** : formule `priority_score` (pondération, cap, défauts None=0.5) ; facteur
  `contactability` par statut ; règle `billable` étendue (`already_in_crm`).
- **RA intégration** : check CRM mocké → flag + exclusion facturable ; tri drill par priorité.
- **NestJS** : test unitaire de `POST /leads/allax-ingest/check` (Prisma mocké) — domaines/sirens
  existants renvoyés, scope org respecté.

## 12. Cohérence avec les invariants prod-ready

- 4-sources sync sur `/v2/leads/extract` (nouveaux champs).
- sync == async : dédup + `priority_score` dans les deux pipelines ; tri dans le drill.
- 4 lieux frontend : types TS + rendu `LeadResultBody` + i18n FR + EN.
- Jamais de retour vide silencieux : doublons conservés + flagués.
- Pas de fichier de config inventé : URL/secret CRM via env existante (`crm_webhook`).
- Pas de stub : dédup + facturation + priorité + tri + endpoint CRM livrés d'un bloc
  ([[no-stubs-disguised-as-features]], [[no-deferred-work]]).
- `credits_remaining` / comptage facturable atomique : le comptage filtré reste calculé avant débit.

## 13. Risques & points d'attention

- **CRM injoignable** : dédup sautée (set vide) → on ne bloque jamais la livraison ; on logge.
- **Cohérence 2-DB** : cache court (1j) ; le CRM reste la source de vérité interrogée à la demande.
- **Volume de batch** : cap (~500 identifiants/appel) ; au-delà, découpe en plusieurs appels.
- **Clients BYOK sans CRM** : pas de dédup (comportement normal, pas une erreur).
- **Pondération `priority_score`** : valeurs par défaut ; ajustables si le terrain montre un biais.
