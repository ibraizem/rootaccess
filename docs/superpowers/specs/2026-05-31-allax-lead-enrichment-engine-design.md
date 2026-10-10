# Spec 1 — Moteur d'enrichissement firmographique (Allax Lead V2)

- **Date** : 2026-05-31
- **Produit** : Allax Lead — pipeline premium `/v2/leads/*` (plan Max)
- **Périmètre** : Cluster A (fondation). B/C/D/E = specs ultérieurs.
- **Statut** : design validé, prêt pour plan d'implémentation.

---

## 1. Contexte & problème

Aujourd'hui `/v1/leads/*` (`leads.rs`) et `/v2/leads/*` (`leads_v2.rs`) sont des **clones exacts** : même
`leads_shared`, même `discover` (Google Maps + recherche DDG), même `extract` (ra-pilot →
`LeadExtractor` → brand + emails + tech-stack), mêmes signaux LLM, mêmes jobs async.

La **seule** différence comportementale est le bloc `if config.is_premium` dans
`leads_shared.rs:1196-1247` : `value_proposition`, `key_decision_makers`, dorking LinkedIn.
Le prix V2 = **0,25 €/contact vs 0,02 € (V1) = ×12,5**.

Conséquence : la différenciation premium est trop mince pour la cible (CEO / directeurs commerciaux,
marché FR). Ce spec construit la **fondation** qui justifie le premium : un étage d'enrichissement
qui agrège, pour chaque prospect, un maximum de données **fiables et autoritatives** (SIREN,
dénomination légale, dirigeant, forme juridique, NAF, effectifs, email, téléphone, adresse) avec
**provenance + confiance par champ**.

Deux atouts existants exploités :
1. **Registre INSEE** `crm-backend/storage/sirene/StockUniteLegale_utf8.csv` — 3,9 Go, 29,3 M unités
   légales, **non exploité** à ce jour. Niveau entreprise : `siren` (9 chiffres, **pas** de SIRET ni
   d'adresse — ceux-ci relèvent du stock Établissement, absent), `denomination`, `nom`/`prenomUsuel`
   dirigeant, `categorieJuridique`, `activitePrincipale` (NAF), `trancheEffectifs`,
   `categorieEntreprise`, `etatAdministratif`, `dateCreation`.
2. **5 sources de recherche** non implémentées, riches en données légales/contact FR :
   `pjpro`, `datalegal`, `societe.com`, `pappers`, + **mentions légales du prospect** (où l'on trouve
   quasi toujours SIREN/SIREN + nom gérant + email + téléphone).

## 2. Décisions de design (validées)

| # | Décision | Choix retenu |
|---|----------|--------------|
| Séquencement | Découpe en specs | **A d'abord** (ce spec) ; B/C/D/E séparés |
| Stockage INSEE | Moteur de requête | **PostgreSQL RA (sqlx)** — COPY + btree(siren) + pg_trgm(denomination) |
| Matching sans SIREN | Politique | **Flou seulement si match unique haute confiance** (denomination normalisée + désambiguïsation géo), sinon flag `siren_confirmed=false` |
| Orchestration | Schéma | **Hybride en cascade priorité** (local d'abord, fan-out conditionnel ensuite) |
| Acquisition sources | Méthode | **Tout via ra-pilot** (scraping pur, pappers compris) |
| Gating | Où | **V2 uniquement** (`config.is_premium`) — V1 inchangé |

## 3. Périmètre

**Dans le périmètre :**
- Import + indexation du registre INSEE en PostgreSQL RA.
- Module d'enrichissement en cascade câblé dans `/v2/leads/extract` (et le pipeline async V2
  équivalent via `leads_export_sweeper`/`neuro-worker`).
- 5 sources d'enrichissement via ra-pilot.
- Modèle de données enrichies (DTO + provenance/confiance) exposé en réponse + persisté.
- Surface publique : utoipa, docs Allax Lead, page produit, i18n FR+EN.
- Tests unitaires + intégration.

**Hors périmètre (specs ultérieurs) :**
- B — Vérification de contactabilité réelle des emails (au-delà du MX existant).
- C — Décideurs nommés garantis (extension de `key_decision_makers` + dorking).
- D — Signaux d'intention / timing (funding, recrutement, tech-stack changes).
- E — Dédup contre le CRM client + priorisation ICP pilotée par l'acheteur.

## 4. Stockage & import INSEE

### 4.1 Schéma

Migration `migrations/20260531_create_sirene_unite_legale.sql` (convention `YYYYMMDD_nom.sql`) :

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS sirene_unite_legale (
    siren               TEXT PRIMARY KEY,
    denomination        TEXT,
    denomination_norm   TEXT,                 -- normalisée (lower, sans accents/forme juridique)
    nom                 TEXT,
    prenom_usuel        TEXT,
    categorie_juridique TEXT,
    activite_principale TEXT,                  -- code NAF
    tranche_effectifs   TEXT,
    categorie_entreprise TEXT,                 -- PME / ETI / GE
    etat_administratif  TEXT,                  -- 'A' actif
    date_creation       DATE
);

CREATE INDEX IF NOT EXISTS idx_sirene_denomination_norm_trgm
    ON sirene_unite_legale USING gin (denomination_norm gin_trgm_ops);
```

- `siren` PK → index btree implicite (lookup exact instantané).
- GIN trigram sur `denomination_norm` → matching flou par nom.

### 4.2 Import

Script `scripts/import_sirene.sh` :
1. `\COPY` du CSV 3,9 Go → table de staging `sirene_staging` (toutes colonnes brutes INSEE).
2. INSERT filtré → `sirene_unite_legale` : `WHERE etatAdministratif = 'A'` et diffusables ;
   `denomination_norm` calculée (lower + unaccent + suppression suffixes forme juridique).
3. DROP staging.
- **Idempotent** : `TRUNCATE sirene_unite_legale` en tête → permet le refresh mensuel INSEE.
- Chemin du CSV via variable d'environnement existante / argument positionnel — **aucun nouveau
  fichier de config** ([[no-invented-config-files]]).
- Référencé depuis `scripts/run_migrations.sh` (commentaire + appel optionnel) pour respecter
  l'invariant migration↔runner, mais **déclenché manuellement** (volume).

## 5. Modèle de données enrichies

### 5.1 `CompanyEnriched` (champs autoritatifs ajoutés)

`siren`, `denomination_legale`, `dirigeant`, `code_naf`, `libelle_naf`, `tranche_effectifs`,
`categorie_entreprise`, `date_creation`, `etat_administratif`.

### 5.2 Bloc `enrichment` dans `LeadsExtractResponse`

```jsonc
"enrichment": {
  "siren_confirmed": true,
  "sources_used": ["mentions_legales", "insee", "pappers"],
  "fields": {
    "siren":        { "value": "552100554", "source": "mentions_legales", "confidence": 1.0 },
    "dirigeant":    { "value": "…",         "source": "insee",            "confidence": 0.95 },
    "email":        { "value": "…",         "source": "societe_com",      "confidence": 0.8 },
    "telephone":    { "value": "…",         "source": "pjpro",            "confidence": 0.7 }
  }
}
```

- `source` ∈ `mentions_legales | google_maps | insee | pappers | societe_com | pjpro | datalegal`.
- `siren_confirmed=false` quand le SIREN provient d'un match flou non garanti.
- Provenance également **persistée** (colonne JSON sur la ligne lead) pour audit + affichage CRM.

## 6. Moteur d'enrichissement — orchestration

Nouveau module `crates/neuro-api/src/handlers/leads_enrich.rs`, appelé depuis
`leads_extract_inner` derrière `if config.is_premium`. Cascade :

1. **Tier 0 — gratuit (déjà scrapé)** : mentions légales prospect + Google Maps → SIREN, email, tél,
   adresse, dirigeant si présents. (Réutilise `LeadExtractor` + `maps`.)
2. **Tier 1 — local, instantané** :
   - SIREN connu → lookup INSEE exact (autoritaire, `confidence=1.0` sur les champs INSEE).
   - Pas de SIREN → match flou `denomination_norm` + désambiguïsation géo (commune/département via
     Google Maps/adresse). Rempli **seulement si candidat unique haute confiance** ; sinon
     `siren_confirmed=false` et INSEE non appliqué.
3. **Tier 2 — fan-out parallèle, conditionnel** : déclenché **uniquement si trous** dans
   `{SIREN, dirigeant, email, telephone}`. ra-pilot sur les sources externes :
   - **URL déterministe si SIREN connu** (`pappers.fr/entreprise/{siren}`,
     `societe.com/societe/…-{siren}.html`, etc.).
   - Sinon requête `site:` ciblée par source.
   - `parallel()` borné + sémaphore (réutilise le pattern de `leads_dorking`).
4. **Merge** — priorité par champ : `insee > mentions_legales > pappers > societe_com > pjpro >
   datalegal`. Conserve `source` + `confidence` du gagnant.

**Cache** : résultats d'enrichissement mis en cache **par SIREN** (réutilise l'infra `dedup`) pour
ne pas refetch la même entreprise entre prospects/jobs.

## 7. Les 5 sources

Trait `EnrichmentSource` (async) + une impl par source :
- `mentions_legales` — réutilise `LeadExtractor` sur les pages déjà scrapées.
- `pappers`, `societe_com`, `pjpro`, `datalegal` — fetch ra-pilot ([[ra-pilot-is-core]],
  [[scraping-is-the-moat]]) + parseur dédié réutilisant les regex/extracteurs de `LeadExtractor`.

Chaque source expose : clés de lookup acceptées (SIREN / nom+géo), champs produits, parseur HTML→
champs normalisés. Cap de fan-out + cache partagés.

## 8. Câblage pipeline

- **Sync** : `leads_extract_inner` (`leads_shared.rs`) — appel `leads_enrich` sous `is_premium`,
  après extraction de base, avant scoring LLM (le scoring bénéficie ainsi des données enrichies).
- **Async** : pipeline V2 dans `neuro-worker` + `leads_export_sweeper.rs` — même étage d'enrichissement
  (invariant sync==async pipeline, [[prod-ready-invariants]]). Pas de divergence de contrat entre
  sync et async.

## 9. Surface publique (obligatoire — [[no-half-measures]])

- **utoipa** : MAJ schémas `CompanyEnriched` + `LeadsExtractResponse` (bloc `enrichment`). 4-sources
  sync : router + utoipa + signature handler + client frontend cohérents.
- **docs/** : section Allax Lead — données légales officielles FR enrichies.
- **Page produit publique** Allax Lead : le "registre-grade FR" devient un argument premium (ton
  ROI/pipeline, cible directeurs commerciaux — [[allax-audience-ceo-sales-director]]).
- **i18n FR + EN** ([[i18n-fr-en-mandatory]]) : clés dans `i18n/locales`, aucun texte hardcodé.
- **Pas de fuite tech** ([[no-internal-tech-leaks]]) : on communique "données légales officielles",
  "enrichissement firmographique" — jamais "ra-pilot", "INSEE CSV", "scraping societe.com".

## 10. Tests

- **Unitaires** : parseurs par source (fixtures HTML pappers/societe.com/pjpro/datalegal),
  normalisation `denomination_norm`, matching flou (cas homonymes → doit **refuser** et flaguer),
  merge/priorité par champ, calcul de confiance.
- **Intégration** : lookup INSEE exact par SIREN + flou par nom sur un échantillon importé en base de
  test ; cascade complète avec sources mockées.

## 11. Cohérence avec les invariants prod-ready

- Migration ↔ runner : table créée par migration, import par script référencé dans `run_migrations.sh`.
- `IF NOT EXISTS` sur table/index/extension.
- 4-sources sync sur l'endpoint modifié.
- sync == async (même étage d'enrichissement).
- 4 lieux frontend par endpoint touché.
- Liste noire tech stack respectée côté public.
- Pas de stub / pas de travail différé : toutes les sources et la cascade livrées dans la même
  itération ([[no-stubs-disguised-as-features]], [[no-deferred-work]]).

## 12. Risques & points d'attention

- **Volume INSEE** : import 3,9 Go → faire en staging + COPY, hors heures de charge ; index créés
  après chargement.
- **ToS / robustesse sources** : societe.com / pappers bloquent les bots → ra-pilot stealth ; cap +
  cache pour limiter le volume de requêtes sortantes.
- **Matching flou** : risque de faux positifs → seuil strict + désambiguïsation géo obligatoire ;
  préférer `siren_confirmed=false` à une fausse attribution.
- **Latence/coût V2** : fan-out conditionnel (seulement si trous) pour borner les fetchs ra-pilot.
