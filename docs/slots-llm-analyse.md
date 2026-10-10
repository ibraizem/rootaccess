# Analyse des slots LLM — RootAccess API

**Fichier :** `crates/neuro-api/src/llm_slots.rs` (350 lignes)
**Fichiers liés :** `engine/scheduler.rs`, `engine/inference.rs`, `handlers/admin_slots.rs`, `handlers/admin.rs`

---

## Architecture générale

L'API expose **14 slots** (10 publics + 4 internes). Chaque slot est un **nom logique** (`ra_*`) qui masque le vrai modèle GGUF derrière. Le user ne voit jamais le nom du fichier.

Quand un slot est configuré via l'admin API (`POST /admin/llm/slots/:name`), le code **écrase** les paramètres fournis par le preset hardcodé dans `get_slot_preset()` (lignes 251-268). L'admin ne peut pas les surcharger — ils sont forcés en dur.

### Fallback chain

```
Slot demandé → si chargé → utilisation directe
             → sinon → fallback vers autre slot local (ordre canonique)
             → sinon → Cerebras (si clé admin configurée)
             → sinon → 503
```

### Speculative decoding

Chaque slot qui a un `recommended_draft` utilise le **speculative decoding** : un petit modèle draft propose `K=4` tokens par step, le main modèle les accepte ou rejette. L'auto-draft path cherche le fichier draft dans `/models/<recommended_draft>` (lignes 200-208 de `admin_slots.rs`).

---

## Les 14 slots hardcodés

### Légende des colonnes

| Champ | Description |
|-------|-------------|
| `n_ctx` | Taille du contexte en tokens |
| `kv_mode` | Quantization du KV cache |
| `n_seq_max` | Nombre max de séquences concurrentes (continuous batching) |
| `threads` | Threads CPU dédiés (`None` = `available_parallelism()`) |
| Draft | Modèle draft recommandé pour speculative decoding |
| Type | Public (user-selectable) ou Interne |

---

### 1. `ra_rapide` — Answer Fast

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **4** |
| `threads` | `None` (= tous les cœurs) |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | Réponses rapides ~1.5-2s |
| Type | **Public** |

**Note :** `n_seq_max=4` permet 4 séquences concurrentes. C'est le slot par défaut (utilisé quand `model` est omis).

---

### 2. `ra_equilibre` — Answer Balanced

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **16 384** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **4** |
| `threads` | **8** |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | Réponses équilibrées ~2-3s |
| Type | **Public** |

**Note :** Contexte 2× plus grand que `ra_rapide`, threads fixés à 8.

---

### 3. `ra_profonde` — Answer Deep

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **32 768** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **2** |
| `threads` | **8** |
| Draft | `LFM2.5-1.2B-Instruct-Q4_K_M.gguf` |
| Usage | Réponses profondes ~15-25s |
| Type | **Public** |

**Note :** Contexte 32K tokens, seulement 2 séquences concurrentes (plus de mémoire par seq). Draft = 1.2B (plus gros, meilleur acceptance rate).

---

### 4. `ra_max` — Answer Max Quality

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **32 768** |
| `kv_mode` | **`f16`** (pas de quantization) |
| `n_seq_max` | **1** |
| `threads` | **8** |
| Draft | `LFM2.5-1.2B-Instruct-Q4_K_M.gguf` |
| Usage | Qualité maximale |
| Type | **Public** |

**Note :** **Seul slot avec `kv_mode=f16`** — pas de déquantization, meilleure qualité mais plus de RAM. `n_seq_max=1` = mono-séquence, pas de contention.

---

### 5. `ra_rephrase` — Reformulation

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **8** |
| `threads` | `None` |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | `POST /v1/rephrase` |
| Type | **Public** |

**Note :** 8 séquences concurrentes — adapté pour des micro-tâches rapides.

---

### 6. `ra_translate` — Traduction

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **8** |
| `threads` | `None` |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | `POST /v1/translate` |
| Type | **Public** |

**Note :** Mêmes params que `ra_rephrase`.

---

### 7. `ra_transcript` — Transcription audio

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **16 384** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **4** |
| `threads` | **8** |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | `POST /v1/transcript` |
| Type | **Public** |

**Note :** Contexte 16K pour les entrées audio longues.

---

### 8. `ra_extract` — Extraction structurée

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **16 384** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **4** |
| `threads` | **8** |
| Draft | **Aucun** |
| Usage | `POST /v2/extract` |
| Type | **Public** |

**Note :** Pas de speculative decoding — l'extraction JSON nécessite une précision maximale, un draft trop petit dégraderait la qualité.

---

### 9. `ra_chat` — Chat général

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **16** |
| `threads` | `None` |
| Draft | `LFM2.5-350M-Q8_0.gguf` |
| Usage | `POST /v1/chat` |
| Type | **Public** |

**⚠️ Impact perf :** `n_seq_max=16` alloue 16 slots KV-cache dans le continuous batching. Même avec 1 seule séquence active, le scheduler tickle les 16 slots à chaque step (allocation mémoire + overhead d'attention mask). C'est la cause principale du ralentissement observé (~10 tok/s vs 22 tok/s en direct).

---

### 10. `ra_classify` — Classification rapide

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **4 096** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **32** |
| `threads` | `None` |
| Draft | **Aucun** |
| Usage | `POST /v1/route` (gratuit) |
| Type | **Public** |

**Note :** `n_seq_max=32` — le plus haut de tous les slots. Contexte minimal (4K), pas de draft. Conçu pour du routage haute concurrence.

---

### 11. `ra_expand` — Query expansion (interne)

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **4 096** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **32** |
| `threads` | `None` |
| Draft | **Aucun** |
| Usage | Expansion de requêtes search |
| Type | **Interne** |

---

### 12. `ra_colbert` — Reranking search (interne)

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **16** |
| `threads` | `None` |
| Draft | **Aucun** |
| Usage | Reranking des résultats search + answer |
| Type | **Interne** |

---

### 13. `ra_scoring` — Lead scoring (interne)

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **8 192** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **8** |
| `threads` | `None` |
| Draft | **Aucun** |
| Usage | Scoring async leads |
| Type | **Interne** |

---

### 14. `ra_documents` — OCR documents (interne)

| Paramètre | Valeur |
|-----------|--------|
| `n_ctx` | **16 384** |
| `kv_mode` | `q8_0` |
| `n_seq_max` | **4** |
| `threads` | **8** |
| Draft | **Aucun** |
| Usage | OCR / parsing documents |
| Type | **Interne** |

---

## Tableau récapitulatif

| Slot | Public | `n_ctx` | `kv_mode` | `n_seq_max` | Threads | Draft | Endpoint |
|------|--------|---------|-----------|-------------|---------|-------|----------|
| `ra_rapide` | ✅ | 8K | q8_0 | 4 | auto | 350M | /v1/answer (fast) |
| `ra_equilibre` | ✅ | 16K | q8_0 | 4 | 8 | 350M | /v1/answer (balanced) |
| `ra_profonde` | ✅ | 32K | q8_0 | 2 | 8 | 1.2B | /v1/answer (deep) |
| `ra_max` | ✅ | 32K | **f16** | 1 | 8 | 1.2B | /v1/answer (max) |
| `ra_rephrase` | ✅ | 8K | q8_0 | 8 | auto | 350M | /v1/rephrase |
| `ra_translate` | ✅ | 8K | q8_0 | 8 | auto | 350M | /v1/translate |
| `ra_transcript` | ✅ | 16K | q8_0 | 4 | 8 | 350M | /v1/transcript |
| `ra_extract` | ✅ | 16K | q8_0 | 4 | 8 | — | /v2/extract |
| `ra_chat` | ✅ | 8K | q8_0 | **16** | auto | 350M | /v1/chat |
| `ra_classify` | ✅ | 4K | q8_0 | **32** | auto | — | /v1/route |
| `ra_expand` | ❌ | 4K | q8_0 | **32** | auto | — | Interne search |
| `ra_colbert` | ❌ | 8K | q8_0 | 16 | auto | — | Interne reranking |
| `ra_scoring` | ❌ | 8K | q8_0 | 8 | auto | — | Interne scoring |
| `ra_documents` | ❌ | 16K | q8_0 | 4 | 8 | — | Interne OCR |

---

## Impact performance

### Modèle LFM2.5-350M-Q8_0 sur `ra_chat`

| Métrique | Direct `llama-bench` | Via API `ra_chat` | Ratio |
|----------|---------------------|-------------------|-------|
| Text generation | **22.4 tok/s** | ~10.3 tok/s | **2.2×** |
| Prompt processing 512 tok | **75.6 tok/s** | ~40 tok/s estimé | ~1.9× |

### Causes identifiées dans le code

1. **`n_seq_max=16` sur `ra_chat`** (`scheduler.rs:501-503`) :
   ```rust
   let mut slots: Vec<Option<SeqState>> = (0..n_seq_max).map(|_| None).collect();
   let mut free_slots: VecDeque<usize> = (0..n_seq_max).collect();
   ```
   Le KV cache est partitionné en 16 slots. Même à 1 séquence active, le batch alloue 16 x `n_ctx` x KV cell size en RAM et le scheduler itère sur tous les slots libres à chaque tick.

2. **Speculative decoding `K=4`** (`inference.rs:94`) : avec un draft 350M sur un main 350M, le draft est aussi lent que le main → l'acceptance rate est élevé mais le double appel (draft + vérification) ajoute un overhead sans gain.

3. **Threads non contraints** (`threads: None`) : llama.cpp détecte tous les cœurs CPU disponibles. Sur un petit modèle 350M, trop de threads = sync cache L2/L3 qui domine le compute.

### Recommandations pour la perf locale

```
Slot `ra_chat` ideal pour du 350M isolé :
  n_seq_max = 2     (pas de contention mono-user)
  threads   = 4     (coller à la perf llama-bench)
  kv_mode   = f16   (pas de déquantization overhead)
  draft     = none  (pas de speculative sur un petit modèle seul)
```

---

## Modèles GGUF disponibles sur disque

| Fichier | Taille | Usage potentiel |
|---------|--------|-----------------|
| `LFM2.5-350M-Q8_0.gguf` | 362M | Draft / petits slots |
| `LFM2-350M-Extract-Q8_0.gguf` | 362M | Extraction |
| `LFM2-ColBERT-350M-Q8_0.gguf` | 361M | Reranking |
| `LFM2.5-230M-F16.gguf` | 441M | Draft ultraléger |
| `LFM2-1.2B-RAG-Q5_K_M.gguf` | 805M | Main model RAG |
| `LFM2.5-1.2B-Instruct-Q4_K_M.gguf` | 698M | Main model instruct (draft recommandé pour slots profonds) |
| `LFM2-2.6B-Transcript-Q4_K_M.gguf` | 1.5G | Transcription |
| `LFM2.5-8B-A1B-Q4_K_M.gguf` | 4.9G | Modèle principal haute qualité |

---

## Code clé : application du preset (hardcodé)

`admin_slots.rs:192-209` — lors de la configuration d'un slot :

```rust
if let Some(preset) = crate::llm_slots::get_slot_preset(&slot_name) {
    body.n_ctx = preset.n_ctx;           // forcé
    body.kv_mode = preset.kv_mode.map(|s| s.to_string());  // forcé
    body.n_seq_max = preset.n_seq_max;   // forcé
    body.threads = preset.threads;        // forcé

    if body.draft_gguf_path.is_none() {
        if let Some(draft_name) = preset.recommended_draft {
            let draft_path = format!("/models/{}", draft_name);
            if std::path::Path::new(&draft_path).exists() {
                body.draft_gguf_path = Some(draft_path);  // auto-fill draft
            }
        }
    }
}
```

**Les 4 paramètres (`n_ctx`, `kv_mode`, `n_seq_max`, `threads`) sont écrasés** même si l'admin en fournit d'autres via l'API. Le draft est auto-rempli si absent.
