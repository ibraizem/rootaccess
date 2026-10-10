# Translate / Rephrase — Streaming SSE

**Date** : 2026-05-21
**Status** : approuvé par l'utilisateur, prêt pour writing-plans
**Endpoints concernés** : `POST /v1/translate`, `POST /v1/rephrase` (existants, blocking) +
nouveaux `POST /v1/translate/stream`, `POST /v1/rephrase/stream`.

## Problème

`/v1/translate` et `/v1/rephrase` retournent en mode bloquant. Avec un tarif facturé
au volume (€0.005 / 1k caractères source) et un cap par texte à 128 k caractères,
l'utilisateur peut soumettre un document de plus de 10 k chars et attendre la
réponse complète sans aucun feedback. DeepL Pro stream les sorties dans son UI —
notre UX est en retard sur ce point alors que toute l'infrastructure SSE existe
déjà côté backend.

## Contexte technique

L'outillage streaming est déjà en place et est utilisé par d'autres endpoints :

- **Local FFI** : `crate::engine::generate_text_stream_auto(engine, prompt, max_tokens, params, cancel)`
  retourne un `mpsc::Receiver<ChunkResult>` qui émet `Token(String) | Done(usize) | Error(String)`.
  Consommé aujourd'hui par `chat.rs`, `neuro_web.rs`, `answer.rs`.
- **Providers distants** : `crate::providers::stream_chat_completion` (+
  `stream_chat_completion_mm` multimodal) gèrent Cerebras / Anthropic / OpenAI /
  Groq / Google via OpenAI-compat ou Anthropic native.
- **Enum partagé** `crate::handlers::neuro_web::SseEvent` avec variants
  `Phase`, `Status`, `Sources`, `AnswerChunk { chunk }`, `Done { total_tokens,
  latency_ms, latency_breakdown }`, `Error { message }`. Sérialisé en JSON flat
  via `serde(tag = "event")` — pas de wrapping SSE `event:` name, le frontend
  discrimine via le champ JSON `event`.
- **Pattern handler** : `chat.rs:65-184` est le template canonique
  (mpsc::channel(1024) + tokio::spawn de la boucle de forward + `ReceiverStream`
  + `Sse::new(stream).keep_alive(KeepAlive::default())`).

Côté infrastructure frontend, `EventSource` n'est pas utilisé (POST + body
JSON non supporté par `EventSource`). Le pattern existant est `fetch` +
`Response.body.getReader()` + `TextDecoderStream` + parsing manuel des lignes
`data: <JSON>\n\n`.

## Décisions tranchées par l'utilisateur

1. **Batch + stream → multiplex parallèle.** Les items d'un batch
   (jusqu'à 50) sont traités en parallèle (préserve le `tokio::spawn` actuel).
   Chaque événement SSE porte un `index: usize` discriminant.
2. **Routes `/stream` dédiées.** `POST /v1/translate/stream` et
   `POST /v1/rephrase/stream` cohabitent avec les routes blocking inchangées.
   Aligné avec le split existant `/v1/crawl` vs `/v1/crawl/stream`. Les
   endpoints blocking restent la cible préférée pour les clients curl / SDK
   minimalistes.

## Architecture

### Routes

```
router.rs (sous /v1/* + jwt_auth + rate_limit_lua + billing::check_credits) :
  POST /v1/translate          → handlers::translate::translate_handler        (inchangé)
  POST /v1/translate/stream   → handlers::translate::translate_stream_handler (nouveau)
  POST /v1/rephrase           → handlers::rephrase::rephrase_handler          (inchangé)
  POST /v1/rephrase/stream    → handlers::rephrase::rephrase_stream_handler   (nouveau)
```

### DTOs

Pas de nouveau DTO de requête. `TranslateRequest` et `RephraseRequest` sont
réutilisés tels quels. Le client distingue blocking vs stream par le path
HTTP uniquement.

### Pattern handler (translate_stream_handler — rephrase_stream_handler identique)

```rust
pub async fn translate_stream_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranslateRequest>,
) -> Result<Response, ApiError> {
    // 1. Validation : identique au handler blocking. Réutiliser les helpers
    //    extraits dans le sous-module `common`.
    // 2. Cache lookup global (clé identique au blocking) :
    //    - HIT → construire un mpsc et émettre :
    //         pour chaque item : ItemStart, AnswerChunk(text complet), ItemEnd(text)
    //         puis Done { cached: true, total_chars, cost: 0.0, latency_ms }
    //      → retourner Sse::new immédiat. UX = apparition instantanée
    //      mais transport reste SSE (frontend logique unique).
    // 3. resolve_backend(&model_choice, &state) → (Provider, model_id, model_label)
    // 4. Créer (tx, rx) = mpsc::channel::<SseEvent>(1024)
    // 5. Pour chaque (index, text) du batch : pousser une future dans un
    //    `tokio::task::JoinSet<()>` qui :
    //    - Émet SseEvent::ItemStart { index, source_chars }
    //    - Branche sur Provider :
    //      * Local → generate_text_stream_auto → boucle sur ChunkResult →
    //                AnswerChunk { index: Some(i), chunk } | Error | Done(n)
    //      * Cerebras/Anthropic → stream_chat_completion → forward tokens →
    //                AnswerChunk { index: Some(i), chunk }
    //    - À la fin :
    //      - texte complet accumulé localement → strip_quotes_and_preface
    //      - SseEvent::ItemEnd { index, text: stripped }
    //    - Erreur → SseEvent::ItemError { index, message }
    //      (les autres items continuent — pas d'abort global)
    // 6. Une task superviseur (tokio::spawn) attend la fin du JoinSet via
    //    `while let Some(_) = join_set.join_next().await {}`, puis émet
    //    le Done global :
    //    SseEvent::Done {
    //       total_tokens: 0,           // pas pertinent pour translate (char-based)
    //       latency_ms: Some(elapsed),
    //       latency_breakdown: None,
    //       total_chars: Some(sum_source_chars),
    //       cost: Some(sum_source_chars / 1000.0 * COST_PER_1K_CHARS),
    //       cached: Some(false),
    //    }
    //    + log_usage identique au handler blocking.
    //    + mise à jour cache Moka si tous les items ont réussi (text non vide).
    // 7. event_stream = ReceiverStream::new(rx).map(serialize en Event::default().data(json))
    //    Ok(Sse::new(event_stream).keep_alive(KeepAlive::default()).into_response())
}
```

### Extension de l'enum SseEvent

Ajouter 3 variants dans `crate::handlers::neuro_web::SseEvent` :

```rust
ItemStart { index: usize, source_chars: usize },
ItemEnd   { index: usize, text: String },
ItemError { index: usize, message: String },
```

Étendre 2 variants existants (champs ajoutés en `Option<T>` pour rétro-compat
des consommateurs chat / answer / neuro_web) :

```rust
AnswerChunk { index: Option<usize>, chunk: String }
Done {
    total_tokens: usize,
    latency_ms: Option<u64>,
    latency_breakdown: Option<LatencyBreakdown>,
    total_chars: Option<usize>,       // nouveau, translate/rephrase only
    cost: Option<f64>,                // nouveau, translate/rephrase only
    cached: Option<bool>,             // nouveau, translate/rephrase only
}
```

Les call sites existants (`chat.rs`, `answer.rs`, `neuro_web.rs`) passent
`index: None` et les champs translate-specific à `None` — `serde` les omet
si `skip_serializing_if = "Option::is_none"` est appliqué.

### Post-processing (strip_quotes_and_preface)

Le LLM peut générer une préface (`Translation: ...`) ou wrapper le résultat
entre guillemets. Le handler blocking appelle `strip_quotes_and_preface(out.text)`
sur le texte complet en fin de génération.

En streaming, ce strip ne peut pas s'appliquer chunk-par-chunk (la décision
dépend du début et de la fin du texte complet). Stratégie retenue :

1. Les `AnswerChunk` émis pendant le stream sont les **tokens bruts du LLM**.
   Côté frontend, on affiche ces chunks en live (UX progressive).
2. À la fin de chaque item, le handler accumule le texte complet localement,
   applique `strip_quotes_and_preface`, et émet `ItemEnd { index, text: stripped }`
   avec le résultat propre.
3. Côté frontend, à la réception de `ItemEnd`, on **remplace** (pas append)
   le buffer live par `ItemEnd.text` — c'est la source de vérité finale.

Ce comportement est documenté dans la doc API et dans les commentaires du
handler. Conséquence : la copie au clipboard et l'export doivent utiliser
`ItemEnd.text`, pas le buffer live.

### Facturation

Le coût est calculé sur les **caractères source** (input), connu dès la
requête. Pas de race condition côté pricing.

Flow actuel des handlers blocking, à respecter aussi côté stream :

1. **Pré-check** middleware `billing::check_credits` (déjà câblé sur `/v1/*`) :
   vérifie que `credits_remaining > 0` dans `organizations`. Si KO → HTTP 402
   avant même d'entrer dans le handler. Ce pré-check ne débite rien.
2. **Débit atomique post-handler** : `ApiLogger::log_usage` exécute
   `UPDATE organizations SET credits_remaining = credits_remaining - $cost
   WHERE id = $org AND credits_remaining >= $cost` (cf. `api_log.rs:40-41`).
   En mode stream, ce log_usage est appelé dans la task superviseur,
   juste avant l'émission de `Done`.
3. **En cas d'erreur mi-stream** sur 1 item : `SseEvent::ItemError` émis,
   l'item est marqué failed côté frontend. Le `log_usage` final calcule
   le coût sur les `source_chars` des items effectivement passés au LLM
   (ou tous, cf. comportement blocking — à confirmer en relisant le code).
   Cohérent avec le comportement blocking actuel (pas de remboursement
   granulaire par item).
4. **Abort utilisateur** (AbortController frontend) : connexion SSE
   fermée → `tx.send` côté handler échoue → les tasks item lâchent leurs
   receivers et terminent. La task superviseur détecte l'abandon via
   `tx.is_closed()` et **n'appelle pas** `log_usage` → pas de débit.

> ⚠️ **Note hors scope** : l'invariant prod-ready #4 du CLAUDE.md
> mentionne que le débit doit être atomique avec `WHERE credits_remaining >= $cost`.
> Le pré-check actuel ne vérifie que `> 0`, donc un user à 0.001€ peut
> consommer une requête à 0.50€ qui sera ensuite `UPDATE WHERE >= 0.50`
> → no-op → service gratuit. Ce bug existe déjà sur les routes blocking
> et n'est **pas** dans le scope de cette spec. À traiter dans une PR
> dédiée "billing tightening".

### Cache hit en mode stream

Si le cache Moka contient déjà la réponse :
- Pour chaque item, émettre `ItemStart` → `AnswerChunk(text complet)` →
  `ItemEnd(text)` immédiatement, sans passer par le LLM.
- `Done { cached: true, cost: 0.0, total_chars: somme, latency_ms: petit }`.
- Le frontend affiche un badge "instantané (cache)" via `Done.cached`.

## Refactoring opportuniste

`translate.rs` (488 LoC) et `rephrase.rs` (403 LoC) deviendraient trop
volumineux avec un second handler. Extraction proposée pour chacun :

```
crates/neuro-api/src/handlers/translate/
  mod.rs               # re-exports + DTOs si pertinent
  blocking.rs          # translate_handler (déplacé)
  stream.rs            # translate_stream_handler (nouveau)
  common.rs            # build_system_prompt, strip_quotes_and_preface,
                       # resolve_backend, normalize_lang, normalize_formality,
                       # build_cache_key, translate_one (signature gardée),
                       # translate_one_stream (nouveau, retourne mpsc::Receiver<String>)
```

Idem pour `rephrase/`. Cette extraction garantit l'invariant prod-ready #6
(sync == async pipeline) : un seul `translate_one` blocking et un
`translate_one_stream` partagent les helpers — pas de divergence possible
sur le prompt, le glossaire, le préservé-formatting, le strip.

## Frontend

### Nouveaux helpers api.ts

```typescript
type StreamCallbacks = {
  onItemStart?: (index: number, sourceChars: number) => void
  onChunk?:     (index: number, chunk: string) => void
  onItemEnd?:   (index: number, text: string) => void
  onItemError?: (index: number, message: string) => void
  onDone?:      (totalChars: number, cost: number, latencyMs: number, cached: boolean) => void
  onError?:     (message: string) => void
}

api.translateStream(body: TranslateRequest, callbacks: StreamCallbacks, signal?: AbortSignal): Promise<void>
api.rephraseStream(body: RephraseRequest,   callbacks: StreamCallbacks, signal?: AbortSignal): Promise<void>
```

Implémentation : `fetch` POST avec body JSON et header `Accept: text/event-stream`,
lecture via `response.body.getReader()` + `TextDecoderStream` + parsing
ligne-à-ligne (un `data: <JSON>` par event). Dispatch sur `event` du JSON
vers le callback adéquat.

Les helpers blocking `api.translate()` et `api.rephrase()` restent disponibles
pour le code SDK / Playgrounds non-streamés (exemples curl, MCP).

### TranslateTool / RephraseTool

État local du panneau résultats par item :

```typescript
type ItemState = {
  liveText: string             // chunks bruts concaténés
  finalText: string | null     // null tant que ItemEnd pas reçu
  error: string | null
  sourceChars: number
}
const [items, setItems] = useState<Map<number, ItemState>>(new Map())
```

Render d'un item :
- `error !== null` → render erreur rouge
- `finalText !== null` → render `finalText` (texte propre, copy-paste OK)
- sinon → render `liveText` avec cursor blinking (cohérent terminal vibe du
  design system : Fraunces / Geist / JetBrains Mono, lime accent)

Bouton "Stop" pendant streaming actif → `AbortController.abort()`.
Bouton "Copier" / "Exporter" sur chaque item utilisent `finalText`.

Mode batch (`text=array`) → un `<ResultCard>` par item, chacun en state
indépendant. Le composant gère N progress bars en parallèle.

### Pages produit

`pages/products/Translate.tsx`, `Rephrase.tsx`, `Write.tsx` :
- Leurs Playgrounds dans `components/products/playgrounds.tsx` (TranslatePlayground,
  RephrasePlayground, WritePlayground si distinct) basculent en streaming
  par défaut, même UX que les Tools dashboard.
- Les exemples curl statiques affichés sur la page restent sur l'endpoint
  blocking `/v1/translate` (plus pédagogique pour découverte API). Un bloc
  séparé "Streaming" ajouté en bas de page documente `/v1/translate/stream`.

### i18n FR + EN

Nouvelles clés dans `frontend/src/i18n/locales/fr/*.json` + `en/*.json` :
- `tools.translate.streaming` ("traduction en cours…" / "translating…")
- `tools.translate.stop` ("Arrêter" / "Stop")
- `tools.translate.cached_instant` ("Instantané (cache)" / "Instant (cached)")
- `tools.translate.copy_when_ready` (tooltip bouton copier désactivé pendant stream)
- Idem `tools.rephrase.*`.

### Pas d'impact frontend public

- `Pricing.tsx`, `ApisPanorama.tsx`, `Navbar.tsx` `productItems` :
  inchangés. `/v1/translate/stream` est un transport, pas un produit
  supplémentaire. Le tarif (€0.005 / 1k chars) reste un seul tarif sur
  l'endpoint Translate / Rephrase global.

## OpenAPI / docs

### utoipa

Annotations sur les 2 nouveaux handlers :

```rust
#[utoipa::path(
    post,
    path = "/v1/translate/stream",
    tag = "translate",
    request_body = TranslateRequest,
    responses(
        (status = 200, description = "Server-Sent Events stream (text/event-stream). \
                                      Émet ItemStart, AnswerChunk, ItemEnd, ItemError, \
                                      Done — cf. enum SseEvent."),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
```

`crate::openapi::ApiDoc` `paths(...)` doit lister les 2 nouveaux handlers
(invariant #5).

### docs/ et Docs.tsx

Section "Streaming endpoints" de `Docs.tsx` étendue avec les 2 nouvelles
entrées (déjà la liste `/v1/answer`, `/v1/crawl/stream`, `/public/neuro-web/chat`).

## Invariants prod-ready (CLAUDE.md, audit mai 2026)

Vérifications avant merge :

- **#5 4-sync endpoint** : router + utoipa + handler signature + api.ts → 4 mis à jour.
- **#6 sync == async pipeline** : `translate_one` et `translate_one_stream`
  partagent build_system_prompt / strip / glossaire / context. Test
  manuel : envoyer la même requête sur blocking et stream → texte final
  identique (à un strip près).
- **#10 vocabulaire user-facing** : aucun `oul-c`, `FFI`, `BoringSSL`, `mtmd`,
  `BGE-m3` dans les error messages SSE ou la doc.
- **#14 fetch direct interdit** : `api.translateStream` / `api.rephraseStream`
  encapsulent le `fetch` SSE. Documenter dans le helper que c'est l'exception
  SSE prévue par la règle.
- **#21 comptage endpoints** : 20 endpoints facturables → reste à 20.
  Les routes `/stream` sont des variantes transport, pas un nouveau produit.

## Tests

### Unit (Rust)

Dans `translate/stream.rs` et `rephrase/stream.rs` :

1. **Single item local** : engine mock qui émet 3 `Token` + 1 `Done`.
   Vérifier la séquence SSE : `ItemStart` → 3× `AnswerChunk{index:Some(0)}` →
   `ItemEnd{index:0, text:"strippé"}` → `Done{total_chars, cost}`.
2. **Batch 3 items parallèle** : 3 engine mocks différents. Vérifier que
   les `AnswerChunk` peuvent arriver entrelacés (par `index` distinct) et
   que `Done` global n'est émis qu'après les 3 `ItemEnd`.
3. **Erreur mi-stream sur 1 item** : engine #1 OK, engine #2 émet `Error`.
   Vérifier `ItemError{index:1}` + les autres items continuent + `Done`
   global émis.
4. **Cache hit** : 2 appels identiques. 2e appel doit émettre
   `Done{cached:true, latency_ms < 50}`.
5. **Validation rejet** : `text=[]` → 400 avant ouverture stream.

### Manuel

```bash
curl -N -X POST http://localhost:3000/v1/translate/stream \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"text": "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ...", "source_lang": "en", "target_lang": "fr", "model": "fast"}'
```

Attendu : flux de lignes `data: {"event":"ItemStart",...}` puis `data:
{"event":"AnswerChunk","index":0,"chunk":"..."}` arrivant par chunks (pas en
bloc), puis `data: {"event":"ItemEnd",...}` puis `data: {"event":"Done",...}`.

Côté frontend :
- TranslateTool : coller un texte de ~20 k chars, voir le texte apparaître
  token-par-token. Cliquer Stop → coupe le stream net.
- Batch (text array de 3 items) : voir 3 cards remplir en parallèle.

### Pas de Vitest

Cohérent avec l'absence d'infra de test frontend automatisé sur le reste
du codebase. Le smoke manuel est la vérification.

## Hors scope

- Streaming sur les variantes `/public/translate` et `/public/rephrase`
  (routes landing-demo non-auth, sans facturation). Si UX cohérente
  souhaitée, ajouter dans une itération ultérieure — pas bloquant.
- Streaming sur la combinaison `/v1/rephrase` + `target_lang ≠ source`
  (rewrite + translate dans le même appel). Le pipeline reste un seul
  LLM call → streamé comme un rephrase normal, pas de cas spécial.
- Speculative decoding sur le stream local : si l'engine est chargé avec
  un draft model, `generate_text_stream_auto` l'utilise déjà transparemment.
  Pas d'API supplémentaire à exposer.
