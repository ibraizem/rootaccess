# Refonte du front Allax Leads — Design

**Date :** 2026-06-03
**Statut :** approuvé (design), prêt pour plan d'implémentation
**Périmètre :** `crm-frontend` uniquement. Aucun changement Rust/NestJS requis — on réutilise les endpoints existants.

---

## 1. Problème

Les pages Allax Leads actuelles (`Discover`, `Extract`, `Bulk`, `History`, `Connectors`) :

- éclatent un parcours unique en 5 pages techniques, calquées sur les endpoints et non sur le besoin métier ;
- exposent des options non pertinentes en façade (tier pro/max, include_web, profondeur…) qui noient l'utilisateur ;
- n'exploitent pas la puissance backend de bout en bout : Google Maps (fan-out villes), scrape/crawl de sites, base locale 118 k contacts (22 k emails), harvester de décideurs ;
- le `LeadDetailsDrawer` de la page `Leads` a **8 onglets** (`details / allax / insights / social / history / actions / interview / training`) → surcharge cognitive, UX KO.

Le besoin réel de l'utilisateur (directeur commercial Allax Lead) est **simple** :

> « Je veux des clients dans un secteur d'activité et une région → trouve-moi les entreprises **et leurs contacts** (téléphone + email, priorité absolue). »

## 2. Objectif

Refondre le front pour servir ce parcours en deux pages claires, en affichant et en exploitant toute la chaîne d'enrichissement existante, avec une UX simple par défaut et des options avancées repliées.

**Critères de succès :**

1. Depuis la page Prospection, l'utilisateur saisit un secteur (mot-clé libre) + une zone (ville, département ou région) et obtient une liste d'entreprises avec, **progressivement et automatiquement**, leur téléphone et leur email.
2. Une zone « département » ou « région » déclenche un fan-out automatique sur plusieurs villes (comme la collecte des 500 GMS).
3. L'utilisateur sélectionne des résultats et les injecte dans une campagne CRM en un clic.
4. Le drawer de la page Pipeline passe de 8 à **3 onglets** (Contact / Entreprise / Activité) + un menu « ⋯ », avec le contact (tél + email) mis en avant en premier.

**Hors périmètre (YAGNI) :**

- Refonte du design-system global (couleurs, fonts) — on suit l'existant.
- Nouvel endpoint d'orchestration serveur (fan-out + enrichissement en un appel streamé) — l'orchestration reste côté front en V1 ; un endpoint serveur pourra être ajouté plus tard si la charge l'exige.
- Refonte des connecteurs et du moteur de jobs bulk côté backend.

## 3. Architecture — 2 pages + réglages

| Avant (5 pages 1er niveau) | Après |
| --- | --- |
| `lead/Discover` | **`lead/Prospection`** (fusion Discover + Extract + Bulk) |
| `lead/Extract` | → fusionné dans Prospection (enrichissement par ligne) |
| `lead/Bulk` | → fusionné dans Prospection (fan-out de zone) |
| `Leads` (page CRM) | **`Leads` / Pipeline** (conservée, table nettoyée + drawer 3 onglets) |
| `lead/History` | → panneau « Jobs » dans Réglages Allax |
| `lead/Connectors` | → panneau « Connecteurs » dans Réglages Allax |

**Navigation :** le groupe « Allax Leads » de la sidebar expose **Prospection** et **Pipeline** comme entrées principales ; **History** et **Connectors** deviennent des sous-entrées « Réglages » (ou un menu engrenage), plus des items de 1er niveau.

**Frontend-only :** tous les appels passent par `raApi` (proxy `/api/allax/*` → RA). Endpoints réutilisés, sans modification :

- `raApi.leadsDiscover({industry, location, keywords, limit, language, include_web})` → entreprises via Maps (`domain`, `google_maps.name`, `verified_address`, `verified_phone`, `category`).
- `raApi.leadsExtract(...)` (par domaine) → emails, contacts, décideurs (scrape site + harvester).
- `raApi.leadsEnrichPhone({name, address?, city?, company?, siren?, siret?})` → `{phones, contacts}` depuis la base locale 118 k + annuaire.
- `allaxCampaignInject` (backend NestJS, déjà câblé) → injection campagne avec dedup par `allaxStoreKey`.

## 4. Page « Prospection »

### 4.1 Layout

```
┌─────────────────────────────────────────────────────────────┐
│  Trouvez vos clients                                          │
│  ┌───────────────┐  ┌──────────────────┐  ┌──────────────┐  │
│  │ Secteur 🔎    │  │ Zone : Lyon ▾    │  │  Rechercher  │  │
│  │ "plombier"    │  │ ville/dépt/région│  └──────────────┘  │
│  └───────────────┘  └──────────────────┘   ⚙ options ▾      │
├─────────────────────────────────────────────────────────────┤
│  142 entreprises · enrichissement 38% ▓▓▓░░  [Tout sélect.] │
│ ☐  Plomberie Durand · Lyon 3   ☎ 04 78… ✉ contact@… ⟳      │
│ ☐  SARL Martin Chauffage       ☎ 04 72… ✉ (recherche…) ⟳   │
│ ☐  …  décideur: Jean D. (Gérant) ☎ direct ✉ j.durand@…     │
├─────────────────────────────────────────────────────────────┤
│            [ Injecter 24 sélectionnés en campagne ]          │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Saisie

- **Secteur** : champ texte libre (mot-clé), placeholder « supermarché, plombier, cabinet dentaire… ». Mappé sur `industry`.
- **Zone** : champ unique acceptant **ville**, **département** (n° ou nom) ou **région**. Un sélecteur de granularité (auto-détecté + ajustable) détermine le comportement :
  - *ville* → un seul appel `leadsDiscover({location: ville})`.
  - *département / région* → **fan-out** : le front résout une liste de villes du périmètre (table statique embarquée `zones-fr.ts`, voir §4.4) puis lance un `leadsDiscover` par ville, en concaténant et dédupliquant les résultats (clé = `domain` ou, à défaut, `google_maps.name` + adresse).
- **Options avancées** (repliées par défaut, bouton « ⚙ options ») : `limit` par ville, `language`, `include_web`, rôles ciblés pour le harvester (directeur / achat / technique…), « exclure les entreprises déjà en CRM ». Aucune option technique (tier, etc.) en façade.

### 4.3 Enrichissement progressif automatique

Dès que `leadsDiscover` renvoie les entreprises, elles s'affichent **immédiatement** avec ce que Maps fournit (nom, adresse, **téléphone établissement** `verified_phone`, site `domain`, catégorie). En arrière-plan, pour **chaque entreprise du jeu de résultats** (tout, pas seulement la page visible — le coût n'est pas une contrainte), le front lance :

1. **Base locale** — `leadsEnrichPhone({company, city, address, siren?, siret?})` → `phones` + `contacts` (instantané, gratuit).
2. **Scrape site** — `leadsExtract(domain)` → emails + contacts + décideurs (si l'entreprise a un domaine).

Chaque ligne se remplit en direct (indicateur `⟳` par ligne) ; une barre de progression globale affiche « enrichissement N % ». Le tri par défaut place en haut les entreprises **contactables** (tél + email présents).

**Concurrence (pas une borne de coût) :** l'enrichissement traite **l'intégralité des résultats**, y compris au-delà de la page affichée. La seule limite est technique — une file à concurrence bornée (ex. 6–8 requêtes simultanées) pour ne pas saturer le proxy RA — mais **toutes** les entreprises sont enrichies, pas seulement celles visibles. La seule économie d'appel conservée : si une ligne a déjà tél **et** email après la base locale, on n'appelle pas `leadsExtract` (résultat déjà complet, pas un plafond de coût).

### 4.4 Résolution des zones (`zones-fr.ts`)

Table statique côté front : départements (n° + nom) → principales villes ; régions → départements. Pour un département/région, le fan-out cible les N plus grandes villes (N configurable dans options, défaut raisonnable). C'est une donnée de référence, pas de la config infra — embarquée dans le bundle.

### 4.5 Colonnes & sélection

Colonnes : `☐ | Entreprise · Ville | Téléphone | Email | Décideur/Contact | Source(s)`. Cases à cocher par ligne + « Tout sélectionner » (sur la page ou sur tout le jeu). Le bouton « Injecter N sélectionnés » ouvre la modale de campagne existante (`CampaignInjectionModal`) et appelle `allaxCampaignInject` avec la forme imbriquée attendue par le CRM (`data.company.name` / `domain` / `contacts[]`, cf. mémoire `allax-lead-front-crm-shape`).

## 5. Page « Pipeline / Leads »

### 5.1 Table

Conserver la table CRM existante (`pages/Leads.tsx`, `LeadTableService`), nettoyée pour mettre en avant les colonnes utiles au parcours : contact, **téléphone**, **email**, société, statut, score. Filtres et colonnes restent pilotés par l'existant (`leads_filters`, `leads_columns_v3`).

### 5.2 Drawer — 3 onglets + menu « ⋯ »

Le `LeadDetailsDrawer` passe de 8 onglets à 3, plus un menu « ⋯ » pour les fonctions secondaires :

| Onglet | Contenu | Provenance (onglets actuels) |
| --- | --- | --- |
| **Contact** *(défaut)* | Nom + **téléphone** + **email** en évidence, liste des décideurs/contacts, **bouton « Enrichir »** (base locale → annuaire, déjà implémenté dans `LeadDetailsSection`), actions rapides appeler / mailer | `details` (bloc contact) |
| **Entreprise** | Firmographie, SIREN/SIRET, données Maps (note, avis, horaires, adresse), signaux/intent, panneau solaire | `details` (firmo) + `insights` |
| **Activité** | Statut, historique, notes, actions, RDV | `history` + `actions` |
| **⋯ (menu)** | Interview, Formation, Social/outreach | `interview` + `training` + `social` |

Le contenu existant est **réorganisé**, pas supprimé : chaque section actuelle est rattachée à un des 3 onglets ou au menu « ⋯ ». L'onglet **Contact** est ouvert par défaut.

## 6. Découpage en composants (frontend)

Objectif : fichiers focalisés, une responsabilité chacune. Suivre les patterns existants (`components/ui/Card`, `components/allax/*`, hooks `useSessionStorage`).

**À créer :**

- `src/pages/lead/Prospection.tsx` — page conteneur : état de recherche, pagination, orchestration enrichissement, sélection, injection.
- `src/components/allax/prospection/SearchBar.tsx` — secteur + zone + bouton + toggle options avancées.
- `src/components/allax/prospection/AdvancedOptions.tsx` — panneau repliable (limit, language, include_web, rôles, exclure-CRM).
- `src/components/allax/prospection/ResultsTable.tsx` — table résultats + cases à cocher + tri contactabilité + barre de progression.
- `src/components/allax/prospection/ResultRow.tsx` — une ligne : champs Maps + slots enrichis (tél, email, décideur) + indicateur `⟳`.
- `src/services/prospection/zones-fr.ts` — table statique départements/régions → villes.
- `src/services/prospection/useProspection.ts` — hook : `search()` (fan-out + dedup), `enrichAll(rows)` (enrichit tout le jeu, file à concurrence bornée, base locale + extract), états `progress`, `loading`.

**À modifier :**

- `src/components/LeadDetailsDrawer.tsx` — réduire à 3 onglets + menu « ⋯ », réaffecter les sections existantes.
- `src/App.tsx` (routes) — ajouter `/lead/prospection` ; déplacer `/lead/history` et `/lead/connectors` sous un groupe « Réglages » ; retirer les entrées Discover/Extract/Bulk de 1er niveau (rediriger `/lead/discover` → `/lead/prospection`).
- Sidebar / navigation — exposer **Prospection** + **Pipeline**, regrouper History/Connectors en Réglages.

**À conserver tel quel :** `CampaignInjectionModal`, `LeadDetailsSection` (bouton enrichir déjà présent), `LeadResultCard` et les blocs `result/*` (réutilisables dans `ResultRow`), backend NestJS et endpoints RA.

**Suppression différée (pas dans cette refonte) :** les fichiers `lead/Discover.tsx`, `lead/Extract.tsx`, `lead/Bulk.tsx` restent dans le repo mais ne sont plus routés en 1er niveau ; leur retrait définitif se fera une fois la Prospection validée en usage réel.

## 7. Flux de données

```
[SearchBar] secteur + zone
      │
      ▼
[useProspection.search]
   zone=ville ─────────────► leadsDiscover(1 ville)
   zone=dépt/région ──► zones-fr → leadsDiscover × N villes → concat + dedup(domain|name+addr)
      │
      ▼
[ResultsTable] affiche entreprises (Maps: nom, adresse, verified_phone, domain)
      │  (tout le jeu de résultats)
      ▼
[useProspection.enrichAll]  (file concurrence ≤ 6–8, technique)
   ├─ leadsEnrichPhone(company,city,addr,siren?) → phones + contacts (base locale 118k)
   └─ leadsExtract(domain) → emails + décideurs (scrape + harvester)   [si domain et pas déjà contactable]
      │  remplit chaque ResultRow en direct + progress %
      ▼
[sélection] ──► CampaignInjectionModal ──► allaxCampaignInject(data.company.*, contacts[])  → CRM (dedup allaxStoreKey)
```

## 8. Gestion d'erreurs

- **Échec d'un appel `leadsDiscover` (une ville du fan-out)** : la ville est ignorée, les autres continuent ; un compteur « X/N villes » signale la couverture partielle (pas de troncature silencieuse — cf. invariant « No silent caps »).
- **Échec d'enrichissement d'une ligne** (`leadsEnrichPhone` ou `leadsExtract`) : la ligne garde ses données Maps, l'indicateur passe en état « partiel » (icône discrète), aucune erreur bloquante. Un retry manuel par ligne est possible.
- **Aucun résultat** : message clair + suggestions (élargir la zone, reformuler le secteur).
- **Injection** : erreurs remontées par la modale existante (déjà gérées).

## 9. i18n

Tous les nouveaux composants utilisent `useTranslation` avec clés **FR + EN** dans `i18n/locales` (invariant `i18n-fr-en-mandatory`). Aucun texte en dur. Les libellés métier (Secteur, Zone, Téléphone, Email, Décideur, Injecter, Enrichissement…) sont ajoutés sous un namespace `prospection`.

## 10. Tests

Le code front n'a pas de pipeline de tests unitaires systématique ; vérification via dev server (cf. mémoire `crm-frontend-ts-baseline` : pas de `tsc` global, grep ciblé + dev server). Stratégie de validation :

1. **Type-check ciblé** : `tsc --noEmit` limité aux nouveaux fichiers (ou grep d'erreurs sur les fichiers touchés), pas de build prod.
2. **`useProspection` (logique pure)** : si une infra de test est disponible (`vitest`), tests unitaires sur `resolveZone()` (ville vs dépt vs région → liste de villes) et `dedupeResults()` (clé domain|name+addr). Sinon, fonctions pures exportées + vérification manuelle documentée.
3. **Parcours manuel** sur dev server : secteur + ville → résultats + enrichissement progressif visible ; secteur + département → fan-out ; sélection → injection → présence dans Pipeline ; drawer 3 onglets, Contact par défaut, bouton Enrichir fonctionnel.

## 11. Invariants respectés (référence mémoire)

- **`allax-lead-front-crm-shape`** : injection avec forme imbriquée `data.company.name` / `domain` / `contacts[]` ; dedup CRM par `allaxStoreKey`.
- **`bulk-vs-maps-engine`** : énumérer les entreprises d'un secteur/zone = Maps (`leadsDiscover`/`/v1/maps/search`), jamais les jobs bulk web-search.
- **`i18n-fr-en-mandatory`** : FR + EN sur tous les nouveaux composants.
- **`no-fake-features` / `no-stubs-disguised-as-features`** : aucune donnée fabriquée ; chaque slot enrichi vient d'un appel réel ; pas d'onglet/option qui ne fait rien.
- **`no-invented-config-files`** : `zones-fr.ts` est une donnée de référence embarquée dans le bundle front, pas un fichier de config infra.
- **`frontend-public-must-reflect-apis`** : la refonte expose les capacités réelles du backend (Maps, extract, base locale, harvester).
