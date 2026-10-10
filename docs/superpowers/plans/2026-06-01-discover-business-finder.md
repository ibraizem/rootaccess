# Refonte Découverte — Annuaire de commerces — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. La couche visuelle est produite par le skill **frontend-design** à l'exécution ; ce plan fixe contrats de données + structure.

**Goal:** Transformer la Découverte en annuaire de commerces Google Maps sélectionnable — chaque résultat porte le NOM + adresse + téléphone + catégorie, y compris les commerces sans site web.

**Architecture:** Backend RA : `GoogleMapsData.name` (propagé depuis `POI.title`), discover Maps-first qui inclut les POI sans site (`DiscoverDomain.domain` optionnel), tier web gaté par `include_web`. Frontend : refonte `Discover.tsx` (form épuré + liste sélectionnable + extraire la sélection).

**Tech Stack:** Rust (RA, sqlx) ; React/Vite/Tailwind (crm-frontend) ; proxy crm-backend pass-through (aucune modif).

**Contraintes :** PAS de git. PAS de `cargo build`/`bun run build`. Autorisés : `cargo check -p neuro-api`, `cd crm-frontend && bunx tsc --noEmit`. Gate frontend = grep ciblé VIDE (le repo a des erreurs TS hors-périmètre — cf. memory crm-frontend-ts-baseline). Données jamais fabriquées.

**Pré-requis vérifiés (2026-06-01) :**
- `discover_inner` (`leads_shared.rs`) tier maps (lignes 758-795) : **gate `if let Some(w) = p.website`** → POI sans site SKIPPÉS ; `GoogleMapsData` construit SANS `name` ; `p.title` (nom) jamais utilisé. Tier web 798-822 pousse des `DiscoverDomain{ domain: host, google_maps: None }`.
- `GoogleMapsData` : pas de champ `name`. `DiscoverDomain { domain: String, google_maps: Option<GoogleMapsData> }`. `LeadsDiscoverRequest` : industry/location/keywords/limit/language (pas de `include_web`).
- `PoiDTO` a `title: String`, `website: Option<String>`, `google_url: String`, address/phone/rating/etc.
- `normalize_host(&str) -> Option<String>` dispo dans le module.
- Proxy crm-backend `/api/allax/*` = pass-through (rien à faire).
- Front : `crm-frontend/src/pages/lead/Discover.tsx` ; types `crm-frontend/src/services/ra-api.ts` (`LeadGoogleMaps`, `DiscoverDomain`, `leadsDiscover`).

---

## Phase 0 — Backend (RA)

### Task 1 : `GoogleMapsData.name` + propagation `POI.title`

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter le champ `name`**

Dans la struct `GoogleMapsData`, ajouter en première position des champs :
```rust
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
```

- [ ] **Step 2: Propager `p.title` dans le tier maps de `discover_inner`**

Remplacer le bloc maps (lignes ~761-792, la boucle `for p in pois`) par :
```rust
                for p in pois {
                    // Clé de dédup : host du site si présent, sinon URL Maps (unique par POI).
                    let domain_host = p.website.as_deref().and_then(normalize_host);
                    let dedup_key = domain_host.clone().unwrap_or_else(|| p.google_url.clone());
                    if !seen.insert(dedup_key) {
                        if domains.len() >= limit as usize { break; }
                        continue;
                    }
                    let maps_data = GoogleMapsData {
                        name: Some(p.title.clone()),
                        rating: p.rating,
                        review_count: p.review_count,
                        google_maps_url: p.google_url.clone(),
                        category: p.category.clone(),
                        categories: Vec::new(),
                        verified_address: p.address.clone(),
                        verified_phone: p.phone.clone(),
                        lat: p.lat,
                        lng: p.lng,
                        hours_text: p.hours_text.clone(),
                        price_range: p.price_range.clone(),
                        thumbnail_url: p.thumbnail_url.clone(),
                        place_id: None,
                        status: None,
                        top_reviews: Vec::new(),
                    };
                    domains.push(DiscoverDomain {
                        domain: domain_host,
                        google_maps: Some(maps_data),
                    });
                    if domains.len() >= limit as usize { break; }
                }
```
(Ce bloc inclut DÉSORMAIS les POI sans site — `domain` devient `Option`, voir Task 2 — et pose `name`.)

- [ ] **Step 3: Propager `name` dans le maps lookup de l'extract**

Dans `leads_extract_inner`, repérer le `GoogleMapsData { ... }` construit depuis le POI matché (`grep -n "GoogleMapsData {" leads_shared.rs` → le site dans extract). Ajouter `name: Some(<poi>.title.clone()),` (le POI matché y est disponible ; sinon `name: None`). Cohérence des 4 sources.

- [ ] **Step 4: Vérifier**

Run: `cargo check -p neuro-api`
Expected: erreurs sur `DiscoverDomain.domain` attendues jusqu'à Task 2 (type pas encore Option). Si Task 2 faite avant compile, OK. Sinon enchaîner Task 2.

---

### Task 2 : `DiscoverDomain.domain` optionnel + `include_web` + tier web gaté

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: `domain` optionnel**

Dans `pub struct DiscoverDomain` :
```rust
pub struct DiscoverDomain {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub google_maps: Option<GoogleMapsData>,
}
```

- [ ] **Step 2: `include_web` sur la requête**

Dans `pub struct LeadsDiscoverRequest`, ajouter :
```rust
    #[serde(default)]
    pub include_web: bool,
```

- [ ] **Step 3: Gater le tier web**

Le bloc tier web (`if domains.len() < limit as usize { ... state.search_client.search ... }`, ~798)
devient conditionné par `req.include_web` :
```rust
    if req.include_web && domains.len() < limit as usize {
```
Et son push :
```rust
                            domains.push(DiscoverDomain {
                                domain: Some(host),
                                google_maps: None,
                            });
```

- [ ] **Step 4: Vérifier la compilation + usages**

Run: `cargo check -p neuro-api`
Expected: 0 erreur. Si d'autres usages de `DiscoverDomain.domain` (ex sérialisation réponse) cassent à cause de l'`Option`, les adapter (`as_deref()`/`unwrap_or_default()`). utoipa : `DiscoverDomain` reste enregistré ; champs Option non-breaking.

- [ ] **Step 5: Test unitaire propagation nom (si testable)**

Si un test d'intégration discover existe, ajouter un cas vérifiant `domains[0].google_maps.unwrap().name == Some(title)`. Sinon, vérification manuelle documentée (discover renvoie `name`). NE PAS inventer de test qui ne compile pas.

---

## Phase 1 — Frontend (crm-frontend)

### Task 3 : Types `ra-api.ts`

**Files:** Modify `crm-frontend/src/services/ra-api.ts`

- [ ] **Step 1: `LeadGoogleMaps.name` + `DiscoverDomain.domain` optionnel + `include_web`**

Dans `LeadGoogleMaps`, ajouter `name?: string;`.
Dans `DiscoverDomain`, rendre `domain` optionnel : `domain?: string;` (garder `google_maps?`).
Dans `leadsDiscover(params: {...})`, ajouter `include_web?: boolean;` au type du paramètre.

- [ ] **Step 2: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep -E "services/ra-api|pages/lead/Discover"`
Expected: peut afficher des erreurs dans `Discover.tsx` (usages de `domain` désormais optionnel) → corrigées en Task 4/5. `ra-api.ts` lui-même = 0 erreur.

---

### Task 4 : Refonte formulaire `Discover.tsx`

**Files:** Modify `crm-frontend/src/pages/lead/Discover.tsx`

- [ ] **Step 1: Form épuré**

Remplacer le formulaire actuel par :
- **Type de commerce** : `<Input>` texte (état `industry`) + une rangée de chips d'exemples cliquables `['supermarché','hypermarché','cabinet dentaire','restaurant','agence SEO']` qui font `setIndustry(chip)`.
- **Zone** : `<Input>` texte (état `location`) + petit hint « Lyon · 75011 · Île-de-France ».
- **Nombre** : curseur `<input type=range min=10 max=100 step=10>` (état `limit`, défaut 30) + valeur affichée.
- **Avancé (collapse)** : mots-clés (`keywords`), langue (select, défaut `fr`), Pro/Max (défaut Max), checkbox « Inclure aussi des résultats web » (état `includeWeb`).
Garder la logique submit `raApi.leadsDiscover(params, isMax)` ; passer `include_web: includeWeb` dans `params`.

- [ ] **Step 2: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep "pages/lead/Discover"`
Expected: VIDE (ou seulement erreurs résiduelles `domain` traitées en Task 5).

---

### Task 5 : Liste de commerces sélectionnable + extraire la sélection

**Files:** Modify `crm-frontend/src/pages/lead/Discover.tsx`

- [ ] **Step 1: Rendu liste « commerce-first »**

Remplacer le rendu des résultats (grille de domaines) par une liste/tableau. Par ligne (`d: DiscoverDomain`) :
- Case à cocher → sélection. **Clé** = `d.domain ?? d.google_maps?.name ?? d.google_maps?.google_maps_url` (gérer `domain` optionnel).
- **Nom** en évidence = `d.google_maps?.name ?? d.domain ?? '(sans nom)'`.
- Catégorie (`d.google_maps?.category`), note + avis (`rating`/`review_count`).
- Adresse (`verified_address`), téléphone (`verified_phone`).
- Site : si `d.domain` → lien ; sinon badge « pas de site — enrichi limité ».
- Lien « Maps » (`d.google_maps?.google_maps_url`).
Conserver la pagination 24/page (déjà en place) + sélection globale cross-page.

- [ ] **Step 2: Extraire la sélection**

Le bouton « Extraire la sélection (N) » ne prend que les sélectionnés **ayant un `domain`** (les sans-site sont exclus de l'extract — afficher un petit avertissement « X commerces sans site non extractibles »). Navigation existante vers Bulk/Extract avec ces domaines.

- [ ] **Step 3: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep "pages/lead/Discover"`
Expected: VIDE.

---

## Phase 2 — Vérification finale

### Task 6 : Revue

- [ ] **Step 1: Backend**

Run: `cargo check -p neuro-api`
Expected: 0 erreur.

- [ ] **Step 2: Frontend (zones)**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep -E "services/ra-api|pages/lead/Discover"`
Expected: VIDE.

- [ ] **Step 3: Checklist**

- [ ] Nom du commerce propagé (POI.title → `GoogleMapsData.name`) en discover ET extract.
- [ ] Commerces SANS site web inclus (Maps), marqués « pas de site ».
- [ ] `domain` optionnel géré partout (RA + front : clé, affichage, extract filtré).
- [ ] Tier web gaté par `include_web` (défaut Maps-only).
- [ ] Form épuré (type + zone + nombre, avancé replié).
- [ ] Liste sélectionnable nom-first, pagination + sélection globale.
- [ ] Pas de fuite tech UI, pas de donnée fabriquée, plafond couverture non sur-promis.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4.1 name → Task 1 ; §4.2 maps-first + domain Option + include_web → Tasks 1-2 ; §4.3 couverture → checklist/UI ; §5 form+liste → Tasks 4-5 ; §6 ra-api → Task 3 ; §7 tests → steps cargo check/grep ; §8 invariants → Task 6.
- **Placeholders :** code backend fourni verbatim (struct + boucle maps réécrite + gate web) ; le rendu liste (Task 5) spécifié par champs + clés (frontend-design produit le JSX poli).
- **Cohérence des types :** `GoogleMapsData.name` (Task 1) ↔ `LeadGoogleMaps.name` (Task 3) ↔ rendu (Task 5) ; `DiscoverDomain.domain: Option` (Task 2) ↔ `domain?` TS (Task 3) ↔ clés/filtre extract (Task 5) ; `include_web` (Task 2 RA) ↔ param (Task 3) ↔ checkbox (Task 4).
- **À valider à l'exécution :** autres usages de `DiscoverDomain.domain` côté RA (sérialisation/réponse) après passage en Option ; emplacement exact du `GoogleMapsData {` dans extract (Task 1 Step 3) ; usages de `d.domain` ailleurs dans Discover.tsx (navigation `?domains=`).
```
