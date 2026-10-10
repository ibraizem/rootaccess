# Cluster D — Signaux d'intention datés (Allax Lead V2)

- **Date** : 2026-05-31
- **Produit** : Allax Lead — pipeline premium `/v2/leads/*` (plan Max)
- **Périmètre** : Cluster D de la roadmap d'enrichissement. Fait suite à A (enrichissement INSEE), B (vérification email), C (décideurs), déjà livrés.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Aujourd'hui les signaux d'intention viennent du **LLM lisant les pages du prospect**
(`accumulated_content` ~12KB) : `intent_signals: Vec<String>` (taxonomie `IntentSignal` :
hiring/funding/expanding/replatforming/partnership/media_buzz/acquisition/other),
`signals_evidence`, `intent_score`. `is_hiring` est en plus une heuristique mot-clé sur les pages.

Limite : ces signaux sont **non datés** et **non corroborés** — une homepage ne dit pas « on a levé
une série A la semaine dernière ». Or les vrais signaux de *timing* (levée de fonds, acquisition,
pic d'embauche, nomination) sont **externes et datés**. C'est le « quand appeler » qui fait le
premium : passer de « voici 100 entreprises » à « voici les 12 à appeler cette semaine ».

Cluster D ajoute des **signaux d'intention réels et datés** via fan-out de recherche web + une
classification LLM qui extrait la date, et fait **remonter les prospects chauds** via un boost de
fraîcheur borné sur `intent_score`.

## 2. Décisions de design (validées)

| # | Décision | Choix retenu |
|---|----------|--------------|
| Détection | Mécanique | **Fan-out recherche web (ra-pilot→DDG, `time_range`) + classification LLM datée** |
| Impact score | Priorisation | **Boost de fraîcheur borné sur `intent_score`**, pondéré par récence |
| Cache | TTL | **Redis `intent:{domain}`, TTL ~7 jours** (court : la fraîcheur prime) |
| Gating | Où | **V2 premium uniquement** |
| Sources | Axes | **News/triggers** (presse) + **embauche** (job boards FR : HelloWork, Welcome to the Jungle) |

## 3. Périmètre

**Dans le périmètre :**
- Module `leads_intent` : fan-out de recherche, construction de requêtes, classification LLM datée,
  mapping récence, calcul du boost.
- Modèle `TimedSignal` + enum `Recency`, champs `LeadSignals.timed_signals` + `signal_freshness`.
- Cache Redis `intent:{domain}` (TTL ~7j).
- Câblage V2 sync (`leads_extract_inner`) + async (`sweeper`), boost de `intent_score`.
- Surface publique : utoipa, frontend (signaux datés + récence), i18n FR/EN, page produit.
- Tests unitaires + classification LLM mockée.

**Hors périmètre :**
- V1 (inchangé).
- Fournisseur d'intent-data tiers.
- Détection externe de `replatforming`/`partnership` au-delà de ce que la recherche news remonte
  (laissés à la classification LLM des snippets, pas de requête dédiée).
- Monitoring continu / alerting sur nouveaux signaux (one-shot à l'extraction ; pas de veille).

## 4. Détection — fan-out + classification LLM datée

Nouveau module `crates/neuro-api/src/handlers/leads_intent.rs` :
`detect_timed_signals(state, company_name, domain) -> Vec<TimedSignal>`.

### 4.1 Requêtes (cap 2-3, via `WebSearchClient`)
- **News/triggers** : `"<entreprise>" (levée de fonds OR acquisition OR ouverture OR partenariat
  OR nomination)`, avec `SearchQuery.time_range` orienté récence (ex « year »/« month » selon
  support).
- **Embauche** : `(site:hellowork.com OR site:welcometothejungle.com) "<entreprise>"` → la présence
  d'offres récentes = signal d'embauche.

### 4.2 Classification
Les snippets agrégés (titre + description + url) → `scoring::classify_timed_signals(backend,
snippets) -> Vec<TimedSignal>` : le LLM classe chaque item pertinent en `IntentSignal` (enum
existant), produit un `snippet` justificatif, l'`source_url`, et **extrait une date** si présente.
Backend = `resolve_local_or_cerebras` (même résolution que le scoring existant).

## 5. Modèle de signal daté & récence

```rust
pub enum Recency { Hot, Warm, Aging, RecentUnknown, Cold }   // serde snake_case

pub struct TimedSignal {
    pub signal: IntentSignal,      // enum existant (scoring::schema)
    pub snippet: String,           // justification (max ~200 chars)
    pub source_url: String,
    pub date: Option<String>,      // ISO si extraite, sinon None
    pub recency: Recency,
}
```

Mapping date → récence (par rapport à « maintenant », passé via paramètre pour testabilité) :
`Hot` < 30 j, `Warm` < 90 j, `Aging` < 180 j, plus ancien → `Cold`. Date absente sur un résultat
issu d'une recherche récente → `RecentUnknown`. Extraction de date = **best-effort**, documentée.

`LeadSignals` gagne : `timed_signals: Vec<TimedSignal>` et `signal_freshness: Option<Recency>`
(meilleure récence parmi les signaux à forte valeur).

## 6. Boost de fraîcheur sur `intent_score`

Après détection, boost **borné** appliqué à `intent_score` selon le meilleur signal récent à forte
valeur (`Funding`, `Acquisition`, `Hiring`, `Expanding`), pondéré par la récence :

| Récence | Boost |
|---|---|
| Hot (<30j) | +0.20 |
| Warm (<90j) | +0.10 |
| Aging (<180j) | +0.05 |
| RecentUnknown | +0.05 |
| Cold / aucun | 0 |

`intent_score = (base_intent_score + boost).min(1.0)`. Déterministe, post-scoring. Les signaux à
faible valeur (`MediaBuzz`, `Partnership`, `Other`) sont surfacés mais ne boostent pas.
`signal_freshness` = la récence du signal ayant déclenché le boost (pour le tri côté client).

## 7. Cache Redis — TTL court

`intent:{domain}` → `Vec<TimedSignal>` (JSON), **TTL ~7 jours**. Volontairement plus court que les
caches firmographique/email (30j) : un signal de timing doit rester frais — un cache de 30j servirait
des « signaux récents » périmés. Erreurs Redis tolérées (miss → re-détection). Partagé sync + async.
Idiome SETEX/GET identique aux caches existants (`leads_enrich`).

## 8. Câblage V2 (sync + async, parité)

- **Sync** : dans `leads_extract_inner` (bloc premium), APRÈS le scoring LLM existant et la
  détection décideurs (C) : appel `detect_timed_signals` (caché) → remplit `signals.timed_signals`
  + `signals.signal_freshness` → applique le boost à `signals.intent_score`.
- **Async** : même détection + boost dans `leads_export_sweeper` (invariant sync == async).
- Fan-out borné (2-3 requêtes) + cache 7j → coût/latence maîtrisés ; exécution surtout amortie en
  async pour le volume.

## 9. Surface publique

- **utoipa** : nouveaux schémas `TimedSignal`, `Recency` ; champs `LeadSignals`. 4-sources sync.
- **Frontend** `LeadResultBody.tsx` : section signaux datés (badge par signal + pastille de récence
  colorée Hot/Warm/Aging + lien source), et mise en avant du `signal_freshness`. Types TS étendus.
- **i18n FR + EN** : libellés des signaux + récences. Aucun texte hardcodé ([[i18n-fr-en-mandatory]]).
- **Page produit** : argument « sachez quand appeler » — ton directeurs commerciaux
  ([[allax-audience-ceo-sales-director]]), sans fuite tech ([[no-internal-tech-leaks]]).

## 10. Tests

- **Unitaires purs** : mapping date → `Recency` (buckets, avec « maintenant » injecté) ; calcul du
  boost (barème + cap 0.20 + `.min(1.0)`) ; sélection du `signal_freshness` ; construction des
  requêtes (news + jobs).
- **Intégration** : `classify_timed_signals` avec backend LLM mocké → `TimedSignal`s → boost
  appliqué sur un `intent_score` de base.

## 11. Cohérence avec les invariants prod-ready

- 4-sources sync sur `/v2/leads/extract` (nouveaux champs `LeadSignals`).
- sync == async : `detect_timed_signals` + boost dans `leads_extract_inner` ET le sweeper.
- 4 lieux frontend : type TS + rendu `LeadResultBody` + i18n FR + i18n EN.
- Jamais de retour vide silencieux : evidence (snippet + source_url) toujours exposée.
- Pas de stub : détection + classification + boost livrés d'un bloc ([[no-stubs-disguised-as-features]],
  [[no-deferred-work]]).
- Cache : TTL court assumé et documenté (différent des autres clusters).

## 12. Risques & points d'attention

- **Coût/latence du fan-out** : cap 2-3 requêtes/prospect + cache 7j + exécution surtout async.
- **Fiabilité des dates** : extraction best-effort → `RecentUnknown` plutôt que fausses dates ;
  boost moindre pour l'indaté.
- **Faux positifs de classification** : evidence (snippet + source_url) systématiquement exposée
  pour contrôle humain ; les signaux faible valeur ne boostent pas.
- **Homonymie d'entreprise** : la requête inclut le nom exact entre guillemets ; les résultats hors
  sujet sont écartés par le LLM (snippet incohérent) — best-effort, documenté.
