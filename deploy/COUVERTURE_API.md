# Couverture des Tests API — RootAccess v2

**Date:** 2026-08-19 20:11:08
**Serveur:** http://localhost

## Résumé

| Catégorie | Endpoints testés | Prix unitaire |
|-----------|-----------------|---------------|
| Public (health, status, models) | 6 | Gratuit |
| Auth (register, login) | 2 | Gratuit |
| Dashboard (stats, keys, prefs) | 5 | Gratuit |
| Search | 1 | 0.001€/call |
| Scrape | 1 | 0.0005€/page |
| Map | 1 | 0.001€/site |
| Crawl | 1 | 0.0005€/page |
| Batch | 1 | 0.002€/url |
| Brand | 1 | 0.003€/call |
| Diff | 1 | 0.004€/diff |
| Documents | 1 | 0.002€/doc |
| Answer (fast+balanced) | 2 | 0.002-0.0025€/call |
| Chat | 1 | 0.001€/call |
| Translate | 1 | 0.005€/1k chars |
| Rephrase | 1 | 0.005€/1k chars |
| Embed | 1 | 0.0001€/1k tokens |
| Route classify | 1 | Gratuit |
| Transcript | 1 | 0.0015€/video |
| Maps search | 1 | 0.005€/POI |
| Leads discover (v1+v2) | 2 | Gratuit |
| Extract v2 | 2 | 0.001-0.005€/mode |
| Monitor | 2 | 0.0005€/tick |
| Workspaces | 3 | Variable |
| Connectors | 2 | Variable |
| Solar | 2 | Variable |
| SSE Streaming | 3 | Variable |
| Admin | 8 | Gratuit |
| **Total** | **~55** | |

## Détail par Endpoint

### Public

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 1 | GET | `/health` | Non | Non | — |
| 2 | GET | `/v1/status` | Non | Non | — |
| 3 | GET | `/v1/models` | Non | Non | — |
| 4 | GET | `/v1/model/info` | Non | Non | — |
| 5 | GET | `/metrics` | Non | Non | — |
| 6 | GET | `/api-reference` | Non | Non | — |

### Auth

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 7 | POST | `/auth/register` | Non | Non | — |
| 8 | POST | `/auth/login` | Non | Non | — |

### Dashboard

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 9 | GET | `/auth/me` | Oui | Non | — |
| 10 | GET | `/dashboard/stats` | Oui | Non | — |
| 11 | GET | `/dashboard/usage` | Oui | Non | — |
| 12 | GET | `/dashboard/keys` | Oui | Non | — |
| 13 | GET | `/v1/user/preferences` | Oui | Non | — |

### Web Intelligence

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 14 | POST | `/v1/search` | Oui | **Oui** | 0.001€/call |
| 15 | POST | `/v1/scrape` | Oui | **Oui** | 0.0005€/page |
| 16 | POST | `/v1/map` | Oui | **Oui** | 0.001€/site |
| 17 | POST | `/v1/crawl` | Oui | **Oui** | 0.0005€/page |
| 18 | POST | `/v1/batch` | Oui | **Oui** | 0.002€/url |
| 19 | POST | `/v1/brand` | Oui | **Oui** | 0.003€/call |
| 20 | POST | `/v1/diff` | Oui | **Oui** | 0.004€/diff |
| 21 | POST | `/v1/documents/parse` | Oui | **Oui** | 0.002€/doc |

### LLM / AI

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 22 | POST | `/v1/answer` (fast) | Oui | **Oui** | 0.002€/call |
| 23 | POST | `/v1/answer` (balanced) | Oui | **Oui** | 0.0025€/call |
| 24 | POST | `/v1/chat` | Oui | **Oui** | 0.001€/call |
| 25 | POST | `/v1/translate` | Oui | **Oui** | 0.005€/1k chars |
| 26 | POST | `/v1/rephrase` | Oui | **Oui** | 0.005€/1k chars |
| 27 | POST | `/v1/embed` | Oui | **Oui** | 0.0001€/1k tokens |
| 28 | POST | `/v1/route/classify` | Oui | Non | Gratuit |

### Transcript / Audio

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 29 | POST | `/v1/transcript` | Oui | **Oui** | 0.0015€/video |

### Google Maps

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 30 | POST | `/v1/maps/search` | Oui | **Oui** | 0.005€/POI |

### Lead Generation

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 31 | POST | `/v1/leads/discover` | Oui | Non | Gratuit |
| 32 | POST | `/v2/leads/discover` | Oui | Non | Gratuit |

### Web Extraction v2

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 33 | POST | `/v2/extract` (json) | Oui | **Oui** | 0.001-0.005€ |
| 34 | POST | `/v2/extract` (summary) | Oui | **Oui** | 0.005€ |

### Monitor

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 35 | POST | `/v1/monitor` | Oui | **Oui** | 0.0005€/tick |
| 36 | GET | `/v1/monitor` | Oui | Non | — |

### Workspaces

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 37 | POST | `/v1/workspaces` | Oui | **Oui** | Variable |
| 38 | GET | `/v1/workspaces` | Oui | Non | — |
| 39 | POST | `/v1/workspaces/:id/ingest` | Oui | Non | Gratuit |

### Connectors

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 40 | POST | `/v1/connectors` | Oui | **Oui** | Variable |
| 41 | GET | `/v1/connectors` | Oui | Non | — |

### Solar Intelligence

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 42 | POST | `/v1/solar/analyze` | Oui | **Oui** | Variable |
| 43 | POST | `/v1/solar/simulate` | Oui | **Oui** | Variable |

### SSE Streaming

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 44 | POST | `/v1/translate/stream` | Oui | **Oui** | 0.005€/1k chars |
| 45 | POST | `/v1/rephrase/stream` | Oui | **Oui** | 0.005€/1k chars |
| 46 | POST | `/v1/crawl/stream` | Oui | **Oui** | 0.0005€/page |

### Admin

| # | Méthode | Endpoint | Auth | Payant | Prix |
|---|---------|----------|------|--------|------|
| 47 | GET | `/admin/stats` | Admin | Non | — |
| 48 | GET | `/admin/users` | Admin | Non | — |
| 49 | GET | `/admin/orgs` | Admin | Non | — |
| 50 | GET | `/admin/llm/slots` | Admin | Non | — |
| 51 | GET | `/admin/apis` | Admin | Non | — |
| 52 | GET | `/admin/providers` | Admin | Non | — |
| 53 | GET | `/admin/lab/models` | Admin | Non | — |
| 54 | GET | `/admin/system/diagnostics` | Admin | Non | — |

## Grille Tarifaire Complète

| Catégorie | Constante | Prix (EUR HT) |
|-----------|-----------|---------------|
| Search | `SEARCH_EUR` | 0.001 / call |
| Scrape | `SCRAPE_EUR` | 0.0005 / page |
| Map | `MAP_EUR` | 0.001 / site |
| Crawl | `CRAWL_PER_PAGE_EUR` | 0.0005 / page |
| Batch | `BATCH_PER_SUCCESS_EUR` | 0.002 / success |
| Brand | `BRAND_EUR` | 0.003 / call |
| Diff | `DIFF_EUR` | 0.004 / diff |
| Documents | `DOCUMENTS_EUR` | 0.002 / doc |
| Transcript | `TRANSCRIPT_EUR` | 0.0015 / video |
| Route | `ROUTE_EUR` | 0.000 (FREE) |
| Translate | `TRANSLATE_PER_1K_CHARS_EUR` | 0.005 / 1k chars |
| Rephrase | `REPHRASE_PER_1K_CHARS_EUR` | 0.005 / 1k chars |
| Embed | `EMBED_PER_1K_TOKENS_EUR` | 0.0001 / 1k tokens |
| Maps POI | `MAPS_PER_POI_EUR` | 0.005 / POI |
| Maps Review | `MAPS_PER_REVIEW_EUR` | 0.001 / review |
| Maps Photo | `MAPS_PER_PHOTO_EUR` | 0.001 / photo |
| Leads v1 | `LEADS_PER_CONTACT_EUR` | 0.02 / contact |
| Leads v2 Premium | `PREMIUM_LEADS_PER_CONTACT_EUR` | 0.25 / contact |
| Leads v2 Premium+ | `PREMIUM_PLUS_LEADS_PER_CONTACT_EUR` | 0.40 / contact |
| Research Session | `RESEARCH_SESSION_EUR` | 0.20 / session |
| Monitor | `MONITOR_PER_TICK_EUR` | 0.0005 / tick |
| Answer Fast | `ANSWER_RAPIDE_EUR` | 0.002 |
| Answer Balanced | `ANSWER_EQUILIBRE_EUR` | 0.0025 |
| Answer Deep | `ANSWER_PROFONDE_EUR` | 0.003 |
| Answer Max | `ANSWER_MAX_EUR` | 0.005 |
| Chat | `CHAT_EUR` | 0.001 |
| Extract JSON | `EXTRACT_JSON_EUR` | 0.005 |
| Extract Summary | `EXTRACT_SUMMARY_EUR` | 0.005 |
| Extract Q&A | `EXTRACT_QA_EUR` | 0.005 |
| Extract Links | `EXTRACT_LINKS_EUR` | 0.001 |
| Extract Brand | `EXTRACT_BRAND_EUR` | 0.002 |
| Extract Adv. Proxy | `EXTRACT_ADVANCED_PROXY_EUR` | +0.004 |
| Workspace Ingest | `WORKSPACE_INGEST_EUR` | 0.000 (FREE) |
