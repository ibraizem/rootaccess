# Frontend API Consistency Audit — Correction Plan

> Découvert le 2026-05-25. 7 catégories d'incohérences entre les pages frontend
> (Landing, Navbar, Footer, Pricing, MCP Page, Sidebar, i18n FR/EN).
>
> Source canonique déterminée par analyse du backend :
> - **19 API products** (Navbar) = search, scrape, crawl, map, answer, transcript,
>   youtube, documents, maps, route, translate, rephrase, embed, brand, diff,
>   batch, monitor, lead_generation, mcp
> - **17 MCP tools** (backend registry) = sans monitor (CRUD) ni maps_photos
> - **18 pricing rates** (backend pricing.rs) = 19 sans MCP (facturé à l'usage sous-jacent)

---

## Liste canonique (backend-vérifiée)

### 19 API Products (navbar / frontend grand public)
1. search
2. scrape
3. crawl
4. map
5. answer
6. transcript
7. youtube (même endpoint que transcript, vitrine YouTube)
8. documents
9. maps
10. route
11. translate
12. rephrase (write)
13. embed
14. brand
15. diff
16. batch
17. monitor
18. lead_generation
19. mcp

### 17 MCP Tools (backend registry = MCP-comptabilisés)
Comme ci-dessus, sauf lead_generation → leads_extract, sans monitor, sans youtube (fusionné transcript), sans maps_photos

### 18 Pricing Rates (backend pricing.rs)
Tous les endpoints facturables individuels, y compris maps_reviews et maps_photos séparés.

---

## Correction 1: Nombres fantaisistes sur la Landing

**Fichiers:** `frontend/src/i18n/locales/fr.json`, `frontend/src/i18n/locales/en.json`

| Clé | FR (avant) | EN (avant) | → Correction |
|-----|-----------|-----------|-------------|
| `landing.hero.toolkit.subtitle` | "13 APIs composables" | "13 composable APIs" | **19 APIs** |
| `landing.hero.toolkit.mcp.features` | "15 tools natifs" | "15 native tools" | **17 tools natifs** |
| `landing.why.point1` | "10 APIs unifiées" | "10 unified APIs" | **19 APIs unifiées** |
| `landing.pricing.subtitle` | "13 APIs, un bearer token" | "13 APIs, one bearer token" | **19 APIs** |
| `landing.hero.search_card.latency` | "< 200ms" | "< 400ms" | **< 200ms** (FR et EN cohérents) |
| `landing.features.transcript.latency` | (déjà correct FR) | "< 200ms" dans EN à vérifier | **< 200ms** |
| `use_cases.agent_stack.desc` | "10 APIs production-ready" | "10 production-ready APIs" | **19 APIs** |
| `use_cases.agent_stack.mcp_note` | "expose les 10 APIs" | "expose the 10 APIs" | **19 APIs** |
| `landing.mcp_card.desc` | "les 10 APIs RootAccess" | "the 10 RootAccess APIs" | **19 APIs** |
| `landing.mcp_page.desc` | "10 APIs comme tools MCP" | "10 APIs as MCP tools" | **19 APIs** |
| `landing.flow_tagline` | "10 APIs composables" | (check en.json) | **19 APIs** |

**Action:** Remplacer TOUTES les occurrences de "10 APIs" par "19 APIs", "13 APIs" par "19 APIs", "15 tools" par "17 tools" dans les deux fichiers.

---

## Correction 2: Lead Generation absent du Navbar et Footer

**Fichier:** `frontend/src/components/layout/Navbar.tsx`

- Ajouter `lead_generation` dans `productItems[]` (entre monitor et mcp)
- Ajouter `lead_generation` dans `usecaseItems[]` (dans l'ordre alphabétique/existant)

**Fichier:** `frontend/src/components/layout/Footer.tsx`

- Ajouter le lien `/product/lead-generation` dans la colonne Products

---

## Correction 3: Footer — 7 produits manquants

**Fichier:** `frontend/src/components/layout/Footer.tsx`

Ajouter dans la colonne Products :
- transcript
- embed
- brand
- diff
- batch
- monitor
- lead_generation

---

## Correction 4: Sidebar Dashboard — 8 tools seulement

**Fichier:** `frontend/src/i18n/locales/fr.json` + `en.json` (clés `sidebar.tools.*`)

Actuellement 8 : search, answer, scraper, crawler, map, transcript, documents, lead_generation

Ajouter les 11 manquants :
- maps
- youtube
- translate
- rephrase (write)
- route
- embed
- brand
- diff
- batch
- monitor
- mcp

---

## Correction 5: Doublon Transcript / YouTube

**Constat:** Deux pages produit (`/product/transcript` + `/product/youtube`) qui utilisent
le même endpoint `POST /v1/transcript` et le même composant `TranscriptPlayground`.

**Décision:** Garder les DEUX pages (vitrine différente : YouTube = marque forte, Transcript =
générique audio/vidéo) mais clarifier sur chaque page la différence.

**Fichier:** `frontend/src/pages/products/Transcript.tsx`
- Ajouter mention claire : supporte YouTube + autres sources audio/vidéo
- Changer l'icône/subtitle pour montrer la différence

**Fichier:** `frontend/src/pages/products/YouTube.tsx`
- Garder focus YouTube, ajouter mention que Transcript couvre aussi d'autres formats

---

## Correction 6: MCP Page — description "13 APIs"

**Fichier:** `frontend/src/pages/products/MCP.tsx`
- Ligne ~41 : remplacer "13 APIs" par "17 APIs" dans la parens/liste

---

## Correction 7: i18n FR/EN — latence Search incohérente

**Fichiers:** `frontend/src/i18n/locales/fr.json` + `en.json`

**FR:** `< 200ms` ✅ (correct)
**EN:** `< 400ms` → `< 200ms`

Trouver tous les écarts de latence et les uniformiser à 200ms.

---

## Fichiers touchés (résumé)

| # | Fichier | Modifications |
|---|---------|--------------|
| 1 | `frontend/src/i18n/locales/fr.json` | ~15 clés de nombre + sidebar.tools + latences |
| 2 | `frontend/src/i18n/locales/en.json` | ~15 clés de nombre + sidebar.tools + latences |
| 3 | `frontend/src/components/layout/Navbar.tsx` | +lead_gen dans products + usecases |
| 4 | `frontend/src/components/layout/Footer.tsx` | +7 liens produits |
| 5 | `frontend/src/pages/products/MCP.tsx` | description 13→17 |
| 6 | `frontend/src/pages/products/Transcript.tsx` | clarifier scope multi-source |
| 7 | `frontend/src/pages/products/YouTube.tsx` | clarifier focus YouTube |
