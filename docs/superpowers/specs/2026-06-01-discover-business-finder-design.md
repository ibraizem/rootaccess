# Refonte Découverte — Annuaire de commerces (Allax Lead)

- **Date** : 2026-06-01
- **Périmètre** : page `crm-frontend/src/pages/lead/Discover.tsx` + endpoint RA `/v{1,2}/leads/discover` (réponse enrichie).
- **Objectif** : transformer la Découverte d'une « liste de domaines nus » en un **annuaire de commerces Google Maps** sélectionnable (nom + adresse + téléphone + catégorie…), avec des critères simples, pour piloter « les supermarchés d'une région que je sélectionne ».
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

La Découverte actuelle est inexploitable pour l'usage attendu :
1. **Le nom du commerce est perdu.** `discover_inner` scrape des POI Google Maps (qui ont un
   `title` = nom de l'établissement) mais construit un `GoogleMapsData` **sans champ `name`** →
   le nom est jeté. Le résultat `DiscoverDomain = { domain, google_maps }` ne porte que le **site
   web** + adresse/téléphone/catégorie partiels. Cause racine vérifiée (`leads_shared.rs`,
   struct `GoogleMapsData`).
2. **Le tier recherche-web renvoie des domaines nus** (host sans aucune donnée) → bruit.
3. **Critères durs à choisir** : form chargé (Industrie / Zone / Mots-clés / Langue / Pro-Max).

Cible utilisateur : trouver les commerces réels d'une zone (ex supermarchés d'une région), les voir
avec leurs champs, **en sélectionner**, puis enrichir la sélection.

## 2. Décisions de design (validées)

| # | Décision | Choix |
|---|----------|-------|
| Modèle | Unité de résultat | **Commerce (POI Google Maps)**, Maps-first ; tier web = option |
| Profondeur | Au stade Discover | **Niveau Maps** (nom/adresse/tél/catégorie/note/site/horaires) ; l'enrichi complet (SIREN/email/décideurs) vient de **Extract** sur la sélection (loss-leader) |
| Critères | Form | **2 champs essentiels** (Type de commerce + Zone) + curseur Nombre ; reste en « Avancé » replié |
| Sans site | Commerces sans domaine | **Conservés** (Maps + tentative INSEE par nom), marqués « enrichi limité » ; `domain` devient optionnel |

## 3. Périmètre

**Dans le périmètre :**
- Backend RA : ajouter `name` à `GoogleMapsData` + propager `POI.title` (discover ET maps lookup
  extract) ; discover Maps-first ; `DiscoverDomain.domain` optionnel ; tier web en option.
- Frontend : refonte `Discover.tsx` (form épuré + liste de commerces sélectionnable + action extraire
  la sélection).
- `ra-api.ts` : types `DiscoverDomain`/`LeadGoogleMaps` mis à jour.

**Hors périmètre :**
- Multi-requêtes Maps par sous-zone pour exhaustivité région (amélioration ultérieure).
- Enrichissement complet au stade Discover (reste à Extract).
- Refonte des autres pages lead (déjà faites).

## 4. Backend (RA)

### 4.1 `GoogleMapsData.name`
Ajouter `#[serde(skip_serializing_if = "Option::is_none")] pub name: Option<String>` à
`GoogleMapsData` (`leads_shared.rs`). Le peupler avec `POI.title` partout où `GoogleMapsData` est
construit depuis un POI : dans `discover_inner` (tier maps) ET dans le maps lookup de
`leads_extract_inner` (cohérence des 4 sources).

### 4.2 Discover Maps-first + commerces sans site
- Dans `discover_inner`, le tier Maps produit un résultat par POI **même sans site web** :
  `DiscoverDomain { domain: Option<String>, google_maps: Some(GoogleMapsData{ name, ... }) }`.
  `domain` = host du `website` du POI si présent, sinon `None`.
- `DiscoverDomain.domain` passe de `String` à `Option<String>` (mettre à jour la struct + tous les
  usages : sérialisation, dédup `seen`, réponse). Le tier web (domaines nus) ne s'exécute que si le
  flag avancé `include_web` est vrai (nouveau champ `LeadsDiscoverRequest.include_web: bool`,
  `#[serde(default)]` = false). Par défaut : Maps uniquement.

### 4.3 Limite de couverture
Une requête Maps plafonne (~50–100 POI). `LeadsDiscoverRequest.limit` borne le nombre. Pas de
promesse d'exhaustivité sur une vaste région — documenté côté UI (« N commerces trouvés », pas
« tous »).

## 5. Frontend — refonte `Discover.tsx`

### 5.1 Formulaire épuré
- **Type de commerce** : input texte libre + chips d'exemples cliquables (supermarché, hypermarché,
  cabinet dentaire, restaurant, agence SEO…) qui pré-remplissent le champ.
- **Zone** : input texte (ville / code postal / département / région) + exemples (Lyon, 75011,
  Île-de-France).
- **Nombre** : curseur (10–100, défaut 30).
- **Avancé (replié)** : mots-clés additionnels, langue (FR défaut), Pro/Max (défaut Max), toggle
  « Inclure aussi des résultats web » (→ `include_web`).

### 5.2 Résultats = liste sélectionnable
Tableau/liste de commerces. Par ligne :
- Case à cocher (sélection).
- **Nom** (`google_maps.name`) — en évidence.
- Catégorie, note + nb avis.
- Adresse, téléphone.
- Site web (lien) ou badge « pas de site — enrichi limité ».
- Lien « Voir sur Maps » (`google_maps_url`).
Barre d'actions : « Tout sélectionner (page) », compteur « N sélectionnés » (global, persistant à
travers la pagination 24/page déjà en place), bouton **« Extraire la sélection (N) »**.

### 5.3 Action extraire
« Extraire la sélection » → flux existant (navigation vers Bulk/Extract) avec les **domaines** des
commerces sélectionnés **ayant un site**. Les commerces sans site : exclus de l'extract profond
(message clair), conservés à l'affichage/export Maps.

## 6. Data layer (`ra-api.ts`)

- `LeadGoogleMaps` : ajouter `name?: string`.
- `DiscoverDomain` : `domain?: string` (optionnel) + `google_maps?: LeadGoogleMaps | null`.
- `leadsDiscover(params)` : ajouter `include_web?: boolean`.
- Adapter les usages frontend de `DiscoverDomain.domain` (désormais optionnel : guards
  `domain ?? google_maps?.name` pour la clé d'affichage, et filtrer les sélectionnés-extractables
  sur `domain` présent).

## 7. Tests

- **RA** : test unitaire « propagation nom POI » — un POI avec `title` produit un `GoogleMapsData`
  avec `name = title` (et discover renvoie un `DiscoverDomain` avec ce nom). Vérif `cargo check`.
- **Frontend** : vérif ciblée `bunx tsc --noEmit 2>&1 | grep pages/lead/Discover` VIDE ; sélection
  cross-page préservée ; commerces sans site rendus + non-extractables.
- Aucune donnée fabriquée : champ Maps absent → masqué / « non disponible ».

## 8. Cohérence & invariants

- 4-sources sync sur `/v*/leads/discover` (router + utoipa `GoogleMapsData`/`DiscoverDomain` +
  signature + client `ra-api.ts`) cohérents pour `name`, `domain?`, `include_web`.
- Pas de fuite tech UI (« commerces », « Google Maps » OK ; pas de « ra-pilot/gosom »).
- Pas de stub : refonte livrée bout-en-bout (backend + front).
- `domain` optionnel : vérifier que l'extract/jobs (qui exigent un domaine) gèrent l'absence (un
  commerce sans site n'est pas envoyé à l'extract — filtré côté UI).

## 9. Risques & points d'attention

- **`DiscoverDomain.domain` → Option** : changement de type qui ripple (RA struct + utoipa + front).
  Vérifier tous les usages (dédup `seen`, sélection, navigation extract).
- **Couverture région** : plafond Maps ; ne pas promettre l'exhaustivité (UI honnête).
- **Sans-site** : extract profond impossible ; bien le signaler pour ne pas laisser croire à un échec.
- **utoipa** : `name` ajouté à un schéma déjà enregistré (non-breaking) ; `domain` Option = vérifier
  que le schéma reflète l'optionalité.
