# Analyse Complète du Pipeline `/v1/answer`

## 1. Route HTTP & Format Request/Response

**Route:** `POST /v1/answer` — Auth: JWT Bearer ou API key

### Request Body
| Champ | Type | Défaut | Description |
|-------|------|--------|-------------|
| `query` | String | requis | 1-2000 caractères |
| `model` | String | `""` | Slot LLM (ex: `ra_rapide`) |
| `depth` | Option | `balanced` | `fast` / `balanced` / `deep` |
| `stream` | Option | `false` | SSE ou JSON |
| `search_type` | String | `"general"` | `general`/`news`/`finance`/`academic` |
| `language` | String | `"auto"` | Langue des résultats |
| `max_output_tokens` | u32 | 2000 | Budget tokens sortie |
| `skip_search` | Option | `false` | Désactive le web search |
| `images` | Option | `None` | Data URIs base64 |

### Response
- **Non-streaming:** `AnswerResponse { answer, sources, latency_ms, metadata }`
- **Streaming SSE:** Événements `Phase` → `Sources` → `AnswerStart` → `Chunk*` → `Done`

---

## 2. Pipeline Complet : HTTP → LLM

```
Request HTTP
  │
  ▼
┌─────────────────────────────────────────┐
│ 1. VALIDATION & SÉLECTION MODÈLE        │
│  - Whitelist slot (ra_*, rootaccess-fast)│
│  - Provider::detect() → Local/Cerebras/…│
│  - acquire_engine_for(model)            │
│  - Fallback Cerebras si slot indispo    │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 2. MODE D'EXÉCUTION                     │
│  stream=true  → SSE live                │
│  stream=false → Collecte background     │
│  Remote provider → Aussi background     │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 3. PIPELINE (run_streaming_pipeline)    │
│                                         │
│  Phase: Planning → Search → Sources     │
│         → Drafting → Chunk → Done       │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 4. SEARCH CASCADE (WebSearchClient)     │
│  Tier1: Race V8(6s) vs DDG-fetch(5s)   │
│  Tier2: Google Lite(8s)                 │
│  Tier3: Bing(8s)                        │
│  → Formate sources pour le prompt       │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 5. CONSTRUCTION DU PROMPT               │
│  - System prompt (adapté par depth)     │
│  - Sources injectées en contexte        │
│  - Conversation history (si chat)       │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 6. INFÉRENCE LLM                         │
│  - CB Scheduler (thread blocking FFI)   │
│  - Prefill: chunks de n_batch/4 tokens  │
│  - Decode: 1 token/seq par tick         │
│  - Speculative decode si draft dispo    │
│  - Streaming UTF-8 byte assembly        │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│ 7. POST-PROCESSING                      │
│  - ThinkStripper (<> blocks)    │
│  - ScratchpadStripper (CoT preamble)    │
│  - Citations [N] formatées              │
│  - Cache réponse (Moka 10min)           │
│  - Permalink stocké                     │
│  - Billing (credits débités)            │
└─────────────────────────────────────────┘
```

---

## 3. Détails du Search Pipeline

### Construction de la query
- `SearchQuery::new(query)` → ajoute `search_type` suffix (ex: `"actualités"` pour news)
- `depth` ajuste le nombre de résultats: fast=3, balanced=5, deep=8

### Cascade 3-Tier
| Tier | Moteur | Timeout | Méthode |
|------|--------|---------|---------|
| **Tier 1** | V8 (ra-pilot-fetch) | 6s | `client.search_ddg()` — Chrome TLS fingerprint |
| **Tier 1** | DDG-fetch | 5s | `fetch_post_form(html.duckduckgo.com)` — Chrome TLS |
| **Tier 2** | Google Lite | 8s | Scraping HTML `google.com/search?gbv=1` |
| **Tier 3** | Bing | 8s | Scraping HTML `bing.com/search` |

- **Race:** V8 et DDG lancés en parallèle, premier qui a des résultats gagne
- **Route memory:** Redis TTL 1h enregistre quel tier fonctionne par domaine

### Sources enrichissement (Balanced/Deep)
- Batch fetch des URLs via `V8Client::fetch_batch`
- Concurrence: 3 (balanced) / 5 (deep)
- Extraction du contenu textuel pour injection dans le prompt

---

## 4. Construction du Prompt par Depth

| Depth | System Prompt | Max Output | Budget Sources |
|-------|--------------|------------|----------------|
| **Fast** | ~20 tokens: "Réponds court en 2-4 phrases. Cite [N]." | **150 tokens** | ~450 tokens (3×150) |
| **Balanced** | ~150 tokens: instructions RAG complètes | 4096 | ~6000 tokens (3×2000) |
| **Deep** | ~200 tokens: RAG + analyse approfondie | 4096 | ~12500 tokens (5×2500) + notes |

### Injection des sources
```
[System Prompt]
[Sources:]
[1] Titre snippet 1...
[2] Titre snippet 2...
...
[User Query]
```

---

## 5. Pipeline d'Inférence (CB Scheduler)

### Architecture
- **Thread unique** `std::thread` (FFI llama.cpp synchrone)
- Communication via `mpsc::UnboundedSender<SchedulerCmd>`
- Sert **K séquences simultanées** sur 1 `llama_context` (continuous batching)

### Boucle principale (par tick)
```
1. Drain commands (try_recv non-bloquant)
2. Dispatch CB: assigne slots libres aux séquences en attente
3. Prefill: splitte le prompt en chunks de min(prompt_len, n_batch/4)
4. Batch construction: 1 token par séquence active
5. llama_decode(): forward pass unique pour toutes les séquences
6. Sampling: temperature, repetition penalty par séquence
7. Token streaming: assemblage UTF-8 via byte_carry + drain_utf8
8. Envoi chunk via chunk_tx.try_send()
9. Terminaison: EOG, max_tokens, ou context full → libère slot
```

### Speculative Decoding (si draft engine disponible)
- Draft engine propose K tokens (greedy, temp=0)
- Main engine vérifie en 1 forward pass
- Accepte les tokens identiques, prend le premier écart comme bonus
- **Speedup: 1.5-3x** selon taux d'acceptation
- K_draft = 4 tokens

### Paramètres clés
| Paramètre | Valeur |
|-----------|--------|
| `n_batch` | 2048 (hardcodé) |
| Prefill chunk | `n_batch/4 = 512` tokens/tick |
| `n_ctx` (ra_rapide) | 8192 |
| `n_seq_max` (ra_rapide) | 4 séquences simultanées |
| Chunk channel buffer | 256 |

---

## 6. Post-Processing

### ThinkStripper
- Détecte les balises `` (modèles reasoning: Qwen3, DeepSeek-R1)
- Mode **stateful**: buffer de 7 chars maximum pour gérer les splits
- Hors think: émet le contenu, bufferise le préfixe `<think`
- Dans think: drop le contenu, bufferise le suffixe `</think`
- Si tronqué: drop tout le bloc

### ScratchpadStripper
- Supprime le préambule CoT des modèles reasoning (même après ``)
- **Gardes** (déclenchent le flush):
  - Heading markdown (`## `, `### `)
  - Buffer ≥ 400 chars AND pas de CoT détecté
  - Buffer ≥ 1600 chars (hard cap)
  - Timeout: 1s après premier token
- **Passthrough mode:** Pour les SLMs non-thinking (`ra_rapide`), `started=true` dès le départ → 0 latence buffering
- **Blacklist patterns:** `Let me...`, `Now...`, `I will...`, `Based on the provided sources:`

---

## 7. Performance & Caches

### Timeouts
| Composant | Timeout |
|-----------|---------|
| V8 search | 6s |
| DDG-fetch | 5s |
| Google Lite | 8s |
| Bing | 8s |
| Batch source fetch | 10-15s |

### Caches
| Cache | TTL | Taille |
|-------|-----|--------|
| Réponse (Moka) | 10min | 200 entries |
| Search (Moka) | 5min | partagé |
| Search (Postgres) | 10min-4h adaptatif | illimité |

### Budgets tokens (Fast mode)
- **System prompt:** ~20 tokens
- **Max output:** 150 tokens
- **Sources:** ~450 tokens (3 snippets × 150)
- **Total context:** ~620 tokens

---

## 8. Gestion d'Erreurs & Fallbacks

| Erreur | Action |
|--------|--------|
| Slot modèle introuvable | Fallback Cerebras `rootaccess-fast` |
| Cerebras indispo | 503 `engine_unavailable` |
| Search échoue | Pipeline continue avec connaissances LLM |
| Decompose échoue | Requête originale utilisée telle quelle |
| Spec decode échoue | Fallback CB standard |
| LLM decode error | `AnswerSseEvent::Error` émis |
| Client disconnect | `try_send` échoue → slot libéré au prochain tick |
| Cache store error | Warn, pas d'impact sur réponse |
