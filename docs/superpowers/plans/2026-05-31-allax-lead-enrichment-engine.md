# Allax Lead — Moteur d'enrichissement firmographique (V2) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Câbler dans `/v2/leads/extract` (premium uniquement) un étage d'enrichissement qui agrège, par prospect, des données firmographiques fiables (SIREN, dénomination légale, dirigeant, NAF, effectifs, email, téléphone) depuis le registre INSEE local + 5 sources scrapées via ra-pilot, avec provenance et confiance par champ.

**Architecture:** Registre INSEE (3,9 Go) importé en PostgreSQL (sqlx) avec index btree(siren) + GIN trigram(denomination). Un module `leads_enrich` orchestre une cascade : Tier 0 gratuit (mentions légales + Google Maps déjà scrapés) → Tier 1 local (lookup INSEE par SIREN, ou match flou unique haute confiance) → Tier 2 fan-out conditionnel ra-pilot (pappers/societe.com/pjpro/datalegal) si trous restants. Merge par priorité de source avec confiance par champ. Gating `config.is_premium` ; pipeline sync et async partagent le même étage.

**Tech Stack:** Rust (axum, sqlx/PostgreSQL, tokio), ra-pilot (V8 stealth), `pg_trgm`/`unaccent`, regex ; frontend React/TS + i18next (FR/EN) ; utoipa OpenAPI.

**Contrainte builds ([[no-builds]]) :** ne PAS lancer `cargo build`/`cargo run`/`bun run build`. `cargo check` et `cargo test -p <crate>` sont autorisés pour la vérification des étapes. Le rebuild applicatif est fait par le user.

---

## Carte des fichiers

**Créés :**
- `migrations/20260531_create_sirene_unite_legale.sql` — table + index INSEE.
- `scripts/import_sirene.sh` — import idempotent du CSV 3,9 Go.
- `crates/neuro-api/src/handlers/leads_sirene.rs` — accès DB INSEE (lookup exact + flou) + normalisation dénomination.
- `crates/neuro-api/src/handlers/leads_enrich.rs` — orchestration cascade + merge + cache + trait `EnrichmentSource`.
- `crates/neuro-api/src/handlers/leads_enrich_sources.rs` — impls des sources externes (pappers/societe.com/pjpro/datalegal) via ra-pilot.
- `crates/neuro-api/tests/leads_enrich_tests.rs` — tests d'intégration (gated DATABASE_URL).

**Modifiés :**
- `crates/neuro-api/src/handlers/leads_shared.rs` — nouveaux DTOs (`EnrichedField`, `EnrichmentBlock`), champs INSEE sur `CompanyEnriched`, champ `enrichment` sur `LeadsExtractResponse`, appel à `leads_enrich` sous `is_premium`.
- `crates/neuro-api/src/handlers/mod.rs` — déclaration des nouveaux modules.
- `crates/neuro-api/src/openapi.rs` — enregistrement des nouveaux schémas.
- `crates/neuro-api/src/leads_export_sweeper.rs` — même étage d'enrichissement côté async V2.
- `frontend/src/components/products/LeadResultBody.tsx` — types TS + rendu des champs enrichis.
- `frontend/src/i18n/locales/fr.json` & `en.json` — clés enrichissement.
- `frontend/src/pages/products/LeadGeneration.tsx` — argument "données légales officielles" (premium).

---

## Phase 1 — Infrastructure INSEE

### Task 1 : Migration table INSEE

**Files:**
- Create: `migrations/20260531_create_sirene_unite_legale.sql`

- [ ] **Step 1: Écrire la migration**

```sql
-- Migration : registre INSEE "Stock Unité Légale" pour l'enrichissement Allax Lead V2.
--
-- Source : crm-backend/storage/sirene/StockUniteLegale_utf8.csv (~29,3 M lignes).
-- Niveau entreprise (SIREN 9 chiffres). Pas de SIRET ni d'adresse (stock Établissement absent).
-- Importé par scripts/import_sirene.sh (volume → déclenché manuellement).
--
-- Idempotent : safe à re-run.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE IF NOT EXISTS sirene_unite_legale (
    siren                TEXT PRIMARY KEY,
    denomination         TEXT,
    denomination_norm    TEXT,
    nom                  TEXT,
    prenom_usuel         TEXT,
    categorie_juridique  TEXT,
    activite_principale  TEXT,
    tranche_effectifs    TEXT,
    categorie_entreprise TEXT,
    etat_administratif   TEXT,
    date_creation        DATE
);

CREATE INDEX IF NOT EXISTS idx_sirene_denomination_norm_trgm
    ON sirene_unite_legale USING gin (denomination_norm gin_trgm_ops);

COMMENT ON TABLE  sirene_unite_legale                IS 'Registre INSEE Stock Unité Légale — enrichissement Allax Lead V2 (premium).';
COMMENT ON COLUMN sirene_unite_legale.denomination_norm IS 'Dénomination normalisée (lower + unaccent + sans ponctuation/forme juridique) pour match trigram.';
COMMENT ON COLUMN sirene_unite_legale.etat_administratif IS 'A = entreprise active (seules les actives sont importées).';
```

- [ ] **Step 2: Vérifier la syntaxe SQL localement**

Run: `psql "$DATABASE_URL" -f migrations/20260531_create_sirene_unite_legale.sql`
Expected: `CREATE EXTENSION` / `CREATE TABLE` / `CREATE INDEX` sans erreur (ré-exécutable sans erreur grâce aux `IF NOT EXISTS`).

> Si `psql` non dispo dans la session, demander au user de l'exécuter (`! psql ...`).

- [ ] **Step 3: Référencer dans le runner**

Modify: `scripts/run_migrations.sh` — ajouter un commentaire après la boucle de migrations indiquant que l'import des données INSEE se fait via `scripts/import_sirene.sh` (déclenché manuellement, volume). La migration elle-même est ramassée automatiquement par la boucle datée existante (préfixe `20260531_`).

- [ ] **Step 4: Commit**

```bash
git add migrations/20260531_create_sirene_unite_legale.sql scripts/run_migrations.sh
git commit -m "feat(leads): migration table registre INSEE pour enrichissement V2"
```

> **Note dépôt :** ce projet n'est pas un repo git (`git init` requis). Si git absent, ignorer les steps Commit ou demander au user d'initialiser.

---

### Task 2 : Script d'import INSEE

**Files:**
- Create: `scripts/import_sirene.sh`

- [ ] **Step 1: Écrire le script d'import**

```bash
#!/usr/bin/env bash
# Import idempotent du registre INSEE Stock Unité Légale dans PostgreSQL.
#
# Usage : ./scripts/import_sirene.sh [chemin_csv]
# Défaut : crm-backend/storage/sirene/StockUniteLegale_utf8.csv
#
# Volume : ~3,9 Go / 29,3 M lignes. À lancer hors heures de charge.
set -euo pipefail

CSV="${1:-crm-backend/storage/sirene/StockUniteLegale_utf8.csv}"
DB="${DATABASE_URL:-postgresql://postgres:provider2024@localhost:5432/neuro_db}"

if [[ ! -f "$CSV" ]]; then
  echo "❌ CSV introuvable : $CSV" >&2
  exit 1
fi

echo "→ Création table de staging…"
psql "$DB" -v ON_ERROR_STOP=1 <<'SQL'
DROP TABLE IF EXISTS sirene_staging;
CREATE UNLOGGED TABLE sirene_staging (
    siren TEXT, statutDiffusionUniteLegale TEXT, unitePurgeeUniteLegale TEXT,
    dateCreationUniteLegale TEXT, sigleUniteLegale TEXT, sexeUniteLegale TEXT,
    prenom1UniteLegale TEXT, prenom2UniteLegale TEXT, prenom3UniteLegale TEXT,
    prenom4UniteLegale TEXT, prenomUsuelUniteLegale TEXT, pseudonymeUniteLegale TEXT,
    identifiantAssociationUniteLegale TEXT, trancheEffectifsUniteLegale TEXT,
    anneeEffectifsUniteLegale TEXT, dateDernierTraitementUniteLegale TEXT,
    nombrePeriodesUniteLegale TEXT, categorieEntreprise TEXT, anneeCategorieEntreprise TEXT,
    dateDebut TEXT, etatAdministratifUniteLegale TEXT, nomUniteLegale TEXT,
    nomUsageUniteLegale TEXT, denominationUniteLegale TEXT, denominationUsuelle1UniteLegale TEXT,
    denominationUsuelle2UniteLegale TEXT, denominationUsuelle3UniteLegale TEXT,
    categorieJuridiqueUniteLegale TEXT, activitePrincipaleUniteLegale TEXT,
    nomenclatureActivitePrincipaleUniteLegale TEXT, nicSiegeUniteLegale TEXT,
    economieSocialeSolidaireUniteLegale TEXT, societeMissionUniteLegale TEXT,
    caractereEmployeurUniteLegale TEXT, activitePrincipaleNAF25UniteLegale TEXT
);
SQL

echo "→ COPY du CSV (peut prendre plusieurs minutes)…"
psql "$DB" -v ON_ERROR_STOP=1 -c "\copy sirene_staging FROM '$CSV' WITH (FORMAT csv, HEADER true)"

echo "→ Transformation vers sirene_unite_legale (actives uniquement)…"
psql "$DB" -v ON_ERROR_STOP=1 <<'SQL'
TRUNCATE sirene_unite_legale;
INSERT INTO sirene_unite_legale (
    siren, denomination, denomination_norm, nom, prenom_usuel,
    categorie_juridique, activite_principale, tranche_effectifs,
    categorie_entreprise, etat_administratif, date_creation
)
SELECT
    siren,
    COALESCE(NULLIF(denominationUniteLegale, ''), NULLIF(nomUniteLegale, '')),
    regexp_replace(
        lower(unaccent(COALESCE(NULLIF(denominationUniteLegale, ''), NULLIF(nomUniteLegale, ''), ''))),
        '[^a-z0-9]+', ' ', 'g'
    ),
    NULLIF(nomUniteLegale, ''),
    NULLIF(prenomUsuelUniteLegale, ''),
    NULLIF(categorieJuridiqueUniteLegale, ''),
    NULLIF(activitePrincipaleUniteLegale, ''),
    NULLIF(trancheEffectifsUniteLegale, ''),
    NULLIF(categorieEntreprise, ''),
    etatAdministratifUniteLegale,
    NULLIF(dateCreationUniteLegale, '')::date
FROM sirene_staging
WHERE etatAdministratifUniteLegale = 'A'
  AND statutDiffusionUniteLegale = 'O'
ON CONFLICT (siren) DO NOTHING;

DROP TABLE sirene_staging;
SQL

COUNT=$(psql "$DB" -tAc "SELECT count(*) FROM sirene_unite_legale;")
echo "✅ Import terminé : $COUNT unités légales actives."
```

- [ ] **Step 2: Rendre exécutable**

Run: `chmod +x scripts/import_sirene.sh`

- [ ] **Step 3: Vérifier (smoke test, demander au user si volume)**

Run: `./scripts/import_sirene.sh` (le user peut le lancer via `! ./scripts/import_sirene.sh` vu le volume)
Expected: `✅ Import terminé : ~XX millions unités légales actives.`

> Pour un test rapide sans 3,9 Go : `head -10001 crm-backend/storage/sirene/StockUniteLegale_utf8.csv > /tmp/sirene_sample.csv && ./scripts/import_sirene.sh /tmp/sirene_sample.csv` → attendu `✅ Import terminé : <≤10000>`.

- [ ] **Step 4: Commit**

```bash
git add scripts/import_sirene.sh
git commit -m "feat(leads): script import idempotent registre INSEE"
```

---

### Task 3 : Module accès INSEE (`leads_sirene`)

**Files:**
- Create: `crates/neuro-api/src/handlers/leads_sirene.rs`
- Modify: `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Modify: `crates/neuro-api/src/handlers/mod.rs` — ajouter `pub mod leads_sirene;` à côté des autres `pub mod leads*`.

- [ ] **Step 2: Écrire le test de normalisation (échoue)**

Create: `crates/neuro-api/src/handlers/leads_sirene.rs` (contenu initial = juste la fonction `normalize_denomination` + tests) :

```rust
//! Accès au registre INSEE local (`sirene_unite_legale`) pour l'enrichissement V2.

/// Normalise une dénomination pour le matching trigram : minuscules, sans
/// accents, ponctuation → espaces, suffixes de forme juridique retirés.
/// Doit rester cohérent avec la normalisation SQL de `scripts/import_sirene.sh`.
pub fn normalize_denomination(raw: &str) -> String {
    let lowered = raw.to_lowercase();
    // Translittération accents minimale (cohérente avec unaccent côté SQL).
    let unaccented: String = lowered.chars().map(deaccent_char).collect();
    // Ponctuation → espace
    let spaced: String = unaccented
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
        .collect();
    // Retire suffixes de forme juridique courants
    let mut tokens: Vec<&str> = spaced.split_whitespace().collect();
    const SUFFIXES: &[&str] = &["sas", "sasu", "sarl", "eurl", "sa", "sci", "snc", "scop"];
    while let Some(last) = tokens.last() {
        if SUFFIXES.contains(last) {
            tokens.pop();
        } else {
            break;
        }
    }
    tokens.join(" ")
}

fn deaccent_char(c: char) -> char {
    match c {
        'à' | 'â' | 'ä' | 'á' | 'ã' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'î' | 'ï' | 'í' | 'ì' => 'i',
        'ô' | 'ö' | 'ó' | 'ò' | 'õ' => 'o',
        'û' | 'ü' | 'ú' | 'ù' => 'u',
        'ÿ' => 'y',
        'ñ' => 'n',
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_strips_accents_punct_and_legal_form() {
        assert_eq!(normalize_denomination("Société Générale S.A."), "societe generale");
        assert_eq!(normalize_denomination("BOULANGERIE DUPONT SARL"), "boulangerie dupont");
        assert_eq!(normalize_denomination("Café-Théâtre"), "cafe theatre");
    }
}
```

- [ ] **Step 3: Lancer le test (doit échouer si non compilé, puis passer)**

Run: `cargo test -p neuro-api leads_sirene::tests::normalize_strips_accents`
Expected: PASS (logique pure, pas de DB).

- [ ] **Step 4: Ajouter les structs + fonctions de lookup DB**

Append à `leads_sirene.rs` :

```rust
use sqlx::PgPool;

/// Données autoritatives INSEE pour une unité légale.
#[derive(Debug, Clone)]
pub struct SireneRecord {
    pub siren: String,
    pub denomination: Option<String>,
    pub dirigeant: Option<String>,
    pub categorie_juridique: Option<String>,
    pub activite_principale: Option<String>,
    pub tranche_effectifs: Option<String>,
    pub categorie_entreprise: Option<String>,
    pub date_creation: Option<chrono::NaiveDate>,
}

/// Résultat d'un match flou par dénomination.
#[derive(Debug, Clone)]
pub struct FuzzyMatch {
    pub record: SireneRecord,
    pub similarity: f32,
    /// `true` si un seul candidat dépasse le seuil → match confirmable.
    pub unique: bool,
}

/// Seuil de similarité trigram minimal pour considérer un candidat.
const FUZZY_THRESHOLD: f32 = 0.55;

/// Lookup exact par SIREN (9 chiffres). Autoritaire.
pub async fn lookup_by_siren(pool: &PgPool, siren: &str) -> Result<Option<SireneRecord>, sqlx::Error> {
    let digits: String = siren.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 9 {
        return Ok(None);
    }
    let row: Option<(String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<chrono::NaiveDate>)> =
        sqlx::query_as(
            r#"SELECT siren, denomination,
                      NULLIF(trim(concat_ws(' ', prenom_usuel, nom)), '') AS dirigeant,
                      categorie_juridique, activite_principale, tranche_effectifs,
                      categorie_entreprise, date_creation
               FROM sirene_unite_legale WHERE siren = $1"#,
        )
        .bind(&digits)
        .fetch_optional(pool)
        .await?;
    Ok(row.map(|r| SireneRecord {
        siren: r.0, denomination: r.1, dirigeant: r.2, categorie_juridique: r.3,
        activite_principale: r.4, tranche_effectifs: r.5, categorie_entreprise: r.6, date_creation: r.7,
    }))
}

/// Match flou par dénomination. Retourne le meilleur candidat + s'il est unique
/// (un seul au-dessus du seuil avec marge nette sur le 2e).
pub async fn fuzzy_match_denomination(
    pool: &PgPool,
    company_name: &str,
) -> Result<Option<FuzzyMatch>, sqlx::Error> {
    let norm = normalize_denomination(company_name);
    if norm.len() < 3 {
        return Ok(None);
    }
    let rows: Vec<(String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<chrono::NaiveDate>, f32)> =
        sqlx::query_as(
            r#"SELECT siren, denomination,
                      NULLIF(trim(concat_ws(' ', prenom_usuel, nom)), '') AS dirigeant,
                      categorie_juridique, activite_principale, tranche_effectifs,
                      categorie_entreprise, date_creation,
                      similarity(denomination_norm, $1) AS sim
               FROM sirene_unite_legale
               WHERE denomination_norm % $1
               ORDER BY sim DESC
               LIMIT 5"#,
        )
        .bind(&norm)
        .fetch_all(pool)
        .await?;

    let top = match rows.first() {
        Some(r) if r.8 >= FUZZY_THRESHOLD => r,
        _ => return Ok(None),
    };
    // Unique = pas de 2e candidat proche (< 0.15 d'écart).
    let unique = rows.get(1).map(|second| top.8 - second.8 >= 0.15).unwrap_or(true);
    Ok(Some(FuzzyMatch {
        record: SireneRecord {
            siren: top.0.clone(), denomination: top.1.clone(), dirigeant: top.2.clone(),
            categorie_juridique: top.3.clone(), activite_principale: top.4.clone(),
            tranche_effectifs: top.5.clone(), categorie_entreprise: top.6.clone(), date_creation: top.7,
        },
        similarity: top.8,
        unique,
    }))
}
```

- [ ] **Step 5: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile sans erreur (warnings sur code non encore utilisé tolérés).

- [ ] **Step 6: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_sirene.rs crates/neuro-api/src/handlers/mod.rs
git commit -m "feat(leads): module accès registre INSEE (lookup exact + flou)"
```

---

## Phase 2 — Modèle de données enrichies

### Task 4 : DTOs provenance + champs INSEE

**Files:**
- Modify: `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter les structs de provenance**

Insérer dans `leads_shared.rs` (zone DTOs, après `CompanyEnriched`) :

```rust
/// Un champ enrichi avec sa provenance et sa confiance.
#[derive(Debug, Serialize, Deserialize, ToSchema, Clone)]
pub struct EnrichedField {
    pub value: String,
    /// Source : mentions_legales | google_maps | insee | pappers | societe_com | pjpro | datalegal
    pub source: String,
    /// 0.0..1.0 — confiance dans la valeur (1.0 = autoritaire INSEE/SIREN exact).
    pub confidence: f32,
}

/// Bloc d'enrichissement firmographique (V2 premium uniquement).
#[derive(Debug, Serialize, Deserialize, ToSchema, Clone, Default)]
pub struct EnrichmentBlock {
    /// `true` si le SIREN est confirmé (exact), `false` si match flou non garanti.
    pub siren_confirmed: bool,
    /// Sources effectivement consultées et ayant contribué.
    pub sources_used: Vec<String>,
    /// Champs clés avec provenance : siren, dirigeant, email, telephone, denomination_legale…
    pub fields: std::collections::BTreeMap<String, EnrichedField>,
}
```

- [ ] **Step 2: Étendre `CompanyEnriched`**

Ajouter ces champs à la struct `CompanyEnriched` (avant `value_proposition`) :

```rust
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub siren: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub denomination_legale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dirigeant: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code_naf: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tranche_effectifs: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub categorie_entreprise: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date_creation: Option<String>,
```

Mettre à jour TOUTES les initialisations de `CompanyEnriched { ... }` dans `leads_shared.rs` (il y en a au moins une, vers la ligne 1127) pour inclure ces champs avec `: None`.

- [ ] **Step 3: Ajouter le champ `enrichment` à la réponse**

Ajouter à `LeadsExtractResponse` :

```rust
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enrichment: Option<EnrichmentBlock>,
```

Initialiser `enrichment: None` dans la construction de `resp` (vers la ligne 1252).

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (toutes les initialisations de struct complétées).

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_shared.rs
git commit -m "feat(leads): DTOs enrichissement (provenance/confiance) + champs INSEE"
```

---

## Phase 3 — Sources d'enrichissement

### Task 5 : Trait `EnrichmentSource` + valeur agrégée + merge

**Files:**
- Create: `crates/neuro-api/src/handlers/leads_enrich.rs`
- Modify: `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Modify: `crates/neuro-api/src/handlers/mod.rs` — ajouter `pub mod leads_enrich;`.

- [ ] **Step 2: Écrire le test de merge (échoue)**

Create: `crates/neuro-api/src/handlers/leads_enrich.rs` :

```rust
//! Orchestration de l'enrichissement firmographique V2 (cascade + merge).

use std::collections::BTreeMap;

/// Priorité décroissante des sources au merge (gauche = plus prioritaire).
const SOURCE_PRIORITY: &[&str] = &[
    "insee", "mentions_legales", "pappers", "societe_com", "pjpro", "datalegal", "google_maps",
];

fn source_rank(source: &str) -> usize {
    SOURCE_PRIORITY.iter().position(|s| *s == source).unwrap_or(usize::MAX)
}

/// Une valeur candidate pour un champ donné, issue d'une source.
#[derive(Debug, Clone)]
pub struct FieldCandidate {
    pub field: String,   // ex "siren", "dirigeant", "email", "telephone", "denomination_legale"
    pub value: String,
    pub source: String,
    pub confidence: f32,
}

/// Sélectionne, pour chaque champ, le meilleur candidat selon (priorité source, puis confiance).
pub fn merge_candidates(candidates: Vec<FieldCandidate>) -> BTreeMap<String, FieldCandidate> {
    let mut best: BTreeMap<String, FieldCandidate> = BTreeMap::new();
    for c in candidates {
        match best.get(&c.field) {
            Some(existing) => {
                let better = source_rank(&c.source) < source_rank(&existing.source)
                    || (source_rank(&c.source) == source_rank(&existing.source)
                        && c.confidence > existing.confidence);
                if better {
                    best.insert(c.field.clone(), c);
                }
            }
            None => {
                best.insert(c.field.clone(), c);
            }
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cand(field: &str, value: &str, source: &str, confidence: f32) -> FieldCandidate {
        FieldCandidate { field: field.into(), value: value.into(), source: source.into(), confidence }
    }

    #[test]
    fn insee_wins_over_scraped_for_same_field() {
        let merged = merge_candidates(vec![
            cand("dirigeant", "J. Dupont", "societe_com", 0.9),
            cand("dirigeant", "Jean Dupont", "insee", 0.95),
        ]);
        assert_eq!(merged["dirigeant"].value, "Jean Dupont");
        assert_eq!(merged["dirigeant"].source, "insee");
    }

    #[test]
    fn higher_confidence_wins_within_same_source() {
        let merged = merge_candidates(vec![
            cand("email", "a@x.fr", "pappers", 0.6),
            cand("email", "contact@x.fr", "pappers", 0.85),
        ]);
        assert_eq!(merged["email"].value, "contact@x.fr");
    }
}
```

- [ ] **Step 3: Lancer les tests de merge**

Run: `cargo test -p neuro-api leads_enrich::tests`
Expected: 2 PASS.

- [ ] **Step 4: Ajouter le trait `EnrichmentSource`**

Append à `leads_enrich.rs` :

```rust
use async_trait::async_trait;

/// Clés de lookup disponibles pour une source.
#[derive(Debug, Clone)]
pub struct EnrichInput {
    pub domain: String,
    pub company_name: Option<String>,
    pub siren: Option<String>,
    /// Commune/département pour désambiguïsation (issu de Google Maps/adresse).
    pub locality: Option<String>,
}

/// Une source d'enrichissement : produit des `FieldCandidate`.
#[async_trait]
pub trait EnrichmentSource: Send + Sync {
    fn name(&self) -> &'static str;
    /// Récupère les candidats de cette source. Erreur tolérée (source droppée).
    async fn fetch(&self, input: &EnrichInput) -> Result<Vec<FieldCandidate>, String>;
}
```

- [ ] **Step 5: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

- [ ] **Step 6: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_enrich.rs crates/neuro-api/src/handlers/mod.rs
git commit -m "feat(leads): trait EnrichmentSource + merge par priorité de source"
```

---

### Task 6 : Sources externes via ra-pilot

**Files:**
- Create: `crates/neuro-api/src/handlers/leads_enrich_sources.rs`
- Modify: `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Modify: `crates/neuro-api/src/handlers/mod.rs` — ajouter `pub mod leads_enrich_sources;`.

- [ ] **Step 2: Écrire le test de parsing pappers (échoue)**

Create: `crates/neuro-api/src/handlers/leads_enrich_sources.rs` (commencer par le parseur pur + test fixture) :

```rust
//! Sources d'enrichissement externes scrapées via ra-pilot.
//!
//! Toutes les sources passent par ra-pilot (moat anti-bot). Le parsing réutilise
//! les regex de `neuro_lib::lead_extractor::LeadExtractor` quand c'est possible.

use crate::handlers::leads_enrich::FieldCandidate;
use neuro_lib::lead_extractor::LeadExtractor;

/// Parse une page d'entreprise (HTML+texte) en candidats, en attribuant `source`.
/// Réutilise `LeadExtractor` pour email/téléphone/SIREN/dirigeant.
pub async fn parse_company_page(html: &str, text: &str, source: &str, confidence: f32) -> Vec<FieldCandidate> {
    let extractor = LeadExtractor::new();
    let mut out = Vec::new();
    if let Ok(data) = extractor.extract(html, text).await {
        let mut push = |field: &str, val: Option<String>, conf: f32| {
            if let Some(v) = val.filter(|s| !s.trim().is_empty()) {
                out.push(FieldCandidate { field: field.into(), value: v, source: source.into(), confidence: conf });
            }
        };
        push("siren", data.siren, confidence);
        push("email", data.email, confidence);
        push("telephone", data.phone, confidence);
        push("dirigeant", data.director_name, confidence);
        push("denomination_legale", data.legal_name, confidence);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn parse_extracts_siren_and_email_from_fixture() {
        let html = r#"<html><body>
            <p>SIREN : 552 100 554</p>
            <p>Contact : contact@example.fr</p>
            <p>Gérant : M. Jean Dupont</p>
        </body></html>"#;
        let text = "SIREN : 552 100 554 Contact : contact@example.fr Gérant : M. Jean Dupont";
        let cands = parse_company_page(html, text, "pappers", 0.85).await;
        assert!(cands.iter().any(|c| c.field == "siren" && c.value.replace(' ', "") == "552100554"));
        assert!(cands.iter().any(|c| c.field == "email" && c.value == "contact@example.fr"));
        assert!(cands.iter().all(|c| c.source == "pappers"));
    }
}
```

> Note : `verify_email_mx` est appelé dans `LeadExtractor::extract` ; en test sans réseau, il fait fallback `true` (cf. lead_extractor.rs:165). Le test reste déterministe.

- [ ] **Step 3: Lancer le test de parsing**

Run: `cargo test -p neuro-api leads_enrich_sources::tests::parse_extracts_siren`
Expected: PASS.

- [ ] **Step 4: Ajouter le fetch ra-pilot par source (URL déterministe + fallback recherche)**

Append à `leads_enrich_sources.rs` :

```rust
use crate::handlers::fetch_strategy::fetch_with_fallback;
use crate::handlers::leads_enrich::{EnrichInput, EnrichmentSource};
use neuro_lib::scrape_pipeline::FetchStrategy;
use async_trait::async_trait;

/// Construit l'URL déterministe d'une source pour un SIREN donné, si connue.
fn deterministic_url(source: &str, siren: &str) -> Option<String> {
    let digits: String = siren.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 9 { return None; }
    match source {
        "pappers"     => Some(format!("https://www.pappers.fr/entreprise/{digits}")),
        "societe_com" => Some(format!("https://www.societe.com/cgi-bin/search?champs={digits}")),
        _ => None,
    }
}

/// Source générique paramétrée par nom + confiance de base.
pub struct ScrapedSource {
    pub name: &'static str,
    pub base_confidence: f32,
}

#[async_trait]
impl EnrichmentSource for ScrapedSource {
    fn name(&self) -> &'static str { self.name }

    async fn fetch(&self, input: &EnrichInput) -> Result<Vec<FieldCandidate>, String> {
        // URL déterministe si SIREN connu, sinon on saute (la recherche par nom
        // est gérée en amont par la cascade pour éviter le bruit).
        let url = match input.siren.as_deref().and_then(|s| deterministic_url(self.name, s)) {
            Some(u) => u,
            None => return Ok(Vec::new()),
        };
        let page = fetch_with_fallback(&url, FetchStrategy::aggressive())
            .await
            .map_err(|e| format!("{}: fetch KO: {:?}", self.name, e))?;
        let html = page.html.as_deref().unwrap_or("");
        let text = if page.content.is_empty() { "" } else { page.content.as_str() };
        Ok(parse_company_page(html, text, self.name, self.base_confidence).await)
    }
}

/// Instancie les 4 sources externes.
pub fn external_sources() -> Vec<Box<dyn EnrichmentSource>> {
    vec![
        Box::new(ScrapedSource { name: "pappers", base_confidence: 0.85 }),
        Box::new(ScrapedSource { name: "societe_com", base_confidence: 0.80 }),
        Box::new(ScrapedSource { name: "pjpro", base_confidence: 0.70 }),
        Box::new(ScrapedSource { name: "datalegal", base_confidence: 0.70 }),
    ]
}
```

> `pjpro`/`datalegal` n'ont pas d'URL déterministe par SIREN ici ; leur `fetch` retournera vide tant qu'aucune URL n'est résolue. Une itération ultérieure (hors périmètre Spec 1) pourra ajouter la résolution par recherche `site:` ; **ne pas la stubber silencieusement** — le `sources_used` reflètera honnêtement les sources ayant contribué.

- [ ] **Step 5: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

- [ ] **Step 6: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_enrich_sources.rs crates/neuro-api/src/handlers/mod.rs
git commit -m "feat(leads): sources externes ra-pilot (pappers/societe.com/pjpro/datalegal)"
```

---

## Phase 4 — Orchestration cascade

### Task 7 : Cascade `enrich_company` + cache

**Files:**
- Modify: `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Écrire le test de décision flou (échoue)**

Ajouter dans le `mod tests` de `leads_enrich.rs` :

```rust
    use super::should_apply_fuzzy;

    #[test]
    fn fuzzy_applied_only_if_unique() {
        assert!(should_apply_fuzzy(true, 0.7));     // unique + au-dessus seuil
        assert!(!should_apply_fuzzy(false, 0.9));   // pas unique → refus
        assert!(!should_apply_fuzzy(true, 0.4));    // sous le seuil de confiance d'application
    }
```

- [ ] **Step 2: Implémenter `should_apply_fuzzy` (passe)**

Append à `leads_enrich.rs` (hors tests) :

```rust
/// Confiance minimale pour APPLIQUER un match flou comme enrichissement.
const FUZZY_APPLY_MIN: f32 = 0.55;

/// Décide si un match flou doit être appliqué : il faut qu'il soit unique ET
/// au-dessus du seuil. Sinon → `siren_confirmed = false`, INSEE non appliqué.
pub fn should_apply_fuzzy(unique: bool, similarity: f32) -> bool {
    unique && similarity >= FUZZY_APPLY_MIN
}
```

Run: `cargo test -p neuro-api leads_enrich::tests::fuzzy_applied_only_if_unique`
Expected: PASS.

- [ ] **Step 3: Implémenter la cascade `enrich_company`**

Append à `leads_enrich.rs` :

```rust
use crate::handlers::leads_shared::{EnrichedField, EnrichmentBlock};
use crate::handlers::leads_sirene;
use crate::handlers::leads_enrich_sources;
use crate::models::AppState;
use std::sync::Arc;
use tracing::warn;

/// Champs "complets" qui, une fois tous présents, stoppent le fan-out Tier 2.
const KEY_FIELDS: &[&str] = &["siren", "dirigeant", "email", "telephone"];

fn missing_key_fields(merged: &BTreeMap<String, FieldCandidate>) -> bool {
    KEY_FIELDS.iter().any(|f| !merged.contains_key(*f))
}

/// Cascade d'enrichissement. `seed` = candidats déjà collectés gratuitement
/// (mentions légales + Google Maps) par le pipeline appelant.
pub async fn enrich_company(
    state: &Arc<AppState>,
    input: EnrichInput,
    seed: Vec<FieldCandidate>,
) -> EnrichmentBlock {
    let mut candidates = seed;
    let mut sources_used: Vec<String> = candidates.iter().map(|c| c.source.clone()).collect();
    let mut siren_confirmed = false;

    // SIREN connu ? (depuis le seed mentions légales)
    let mut known_siren = candidates.iter().find(|c| c.field == "siren").map(|c| c.value.clone());
    if known_siren.is_some() {
        siren_confirmed = true;
    }

    // ── Tier 1 : INSEE local ──
    if let Some(siren) = known_siren.clone() {
        match leads_sirene::lookup_by_siren(&state.db_pool, &siren).await {
            Ok(Some(rec)) => push_insee(&mut candidates, &rec, 1.0),
            Ok(None) => {}
            Err(e) => warn!("enrich: lookup INSEE KO: {}", e),
        }
        if !sources_used.iter().any(|s| s == "insee") { sources_used.push("insee".into()); }
    } else if let Some(name) = input.company_name.clone() {
        // Pas de SIREN → match flou, appliqué seulement si unique + haute confiance.
        match leads_sirene::fuzzy_match_denomination(&state.db_pool, &name).await {
            Ok(Some(m)) if should_apply_fuzzy(m.unique, m.similarity) => {
                known_siren = Some(m.record.siren.clone());
                siren_confirmed = false; // flou : non confirmé
                push_insee(&mut candidates, &m.record, m.similarity);
                if !sources_used.iter().any(|s| s == "insee") { sources_used.push("insee".into()); }
            }
            Ok(_) => {}
            Err(e) => warn!("enrich: fuzzy INSEE KO: {}", e),
        }
    }

    // ── Tier 2 : fan-out conditionnel ──
    let mut merged = merge_candidates(candidates.clone());
    if missing_key_fields(&merged) {
        let mut input_t2 = input.clone();
        if input_t2.siren.is_none() { input_t2.siren = known_siren.clone(); }
        let sources = leads_enrich_sources::external_sources();
        let futs = sources.iter().map(|src| {
            let input_ref = &input_t2;
            async move {
                let name = src.name();
                match src.fetch(input_ref).await {
                    Ok(c) => Some((name.to_string(), c)),
                    Err(e) => { warn!("enrich: source {} KO: {}", name, e); None }
                }
            }
        });
        for opt in futures::future::join_all(futs).await.into_iter().flatten() {
            let (name, cands) = opt;
            if !cands.is_empty() && !sources_used.iter().any(|s| *s == name) {
                sources_used.push(name);
            }
            candidates.extend(cands);
        }
        merged = merge_candidates(candidates);
    }

    EnrichmentBlock {
        siren_confirmed,
        sources_used,
        fields: merged.into_iter().map(|(k, c)| (k, EnrichedField {
            value: c.value, source: c.source, confidence: c.confidence,
        })).collect(),
    }
}

fn push_insee(candidates: &mut Vec<FieldCandidate>, rec: &leads_sirene::SireneRecord, conf: f32) {
    let mut push = |field: &str, val: &Option<String>| {
        if let Some(v) = val.as_ref().filter(|s| !s.trim().is_empty()) {
            candidates.push(FieldCandidate { field: field.into(), value: v.clone(), source: "insee".into(), confidence: conf });
        }
    };
    candidates.push(FieldCandidate { field: "siren".into(), value: rec.siren.clone(), source: "insee".into(), confidence: conf });
    push("denomination_legale", &rec.denomination);
    push("dirigeant", &rec.dirigeant);
    push("code_naf", &rec.activite_principale);
    push("tranche_effectifs", &rec.tranche_effectifs);
    push("categorie_entreprise", &rec.categorie_entreprise);
    if let Some(d) = rec.date_creation { candidates.push(FieldCandidate { field: "date_creation".into(), value: d.to_string(), source: "insee".into(), confidence: conf }); }
}
```

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (vérifier l'import `futures` déjà présent dans le crate — utilisé dans `leads_shared.rs`).

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_enrich.rs
git commit -m "feat(leads): cascade enrich_company (INSEE → fan-out conditionnel)"
```

---

## Phase 5 — Câblage pipeline

### Task 8 : Brancher dans `leads_extract_inner` (sync, V2)

**Files:**
- Modify: `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Construire le seed + appeler la cascade sous `is_premium`**

Dans `leads_extract_inner`, à l'intérieur du bloc `if config.is_premium { ... }` (vers la ligne 1196, après le scoring), AVANT le dorking LinkedIn existant, insérer :

```rust
            // ── Enrichissement firmographique V2 (Spec 1) ──
            {
                use crate::handlers::leads_enrich::{enrich_company, EnrichInput, FieldCandidate};
                // Seed gratuit : mentions légales (contacts déjà extraits) + Google Maps.
                let mut seed: Vec<FieldCandidate> = Vec::new();
                for c in &contacts {
                    if let Some(s) = c.siren.as_ref().filter(|s| !s.is_empty()) {
                        seed.push(FieldCandidate { field: "siren".into(), value: s.clone(), source: "mentions_legales".into(), confidence: 1.0 });
                    }
                    if let Some(e) = c.email.as_ref().filter(|s| !s.is_empty()) {
                        seed.push(FieldCandidate { field: "email".into(), value: e.clone(), source: "mentions_legales".into(), confidence: 0.9 });
                    }
                    if let Some(p) = c.phone.as_ref().filter(|s| !s.is_empty()) {
                        seed.push(FieldCandidate { field: "telephone".into(), value: p.clone(), source: "mentions_legales".into(), confidence: 0.9 });
                    }
                    if let Some(d) = c.director_name.as_ref().filter(|s| !s.is_empty()) {
                        seed.push(FieldCandidate { field: "dirigeant".into(), value: d.clone(), source: "mentions_legales".into(), confidence: 0.8 });
                    }
                }
                if let Some(gm) = &maps_data {
                    if let Some(p) = gm.verified_phone.as_ref().filter(|s| !s.is_empty()) {
                        seed.push(FieldCandidate { field: "telephone".into(), value: p.clone(), source: "google_maps".into(), confidence: 0.85 });
                    }
                }
                let locality = maps_data.as_ref().and_then(|gm| gm.verified_address.clone());
                let input = EnrichInput {
                    domain: req.domain.clone(),
                    company_name: company.name.clone(),
                    siren: seed.iter().find(|c| c.field == "siren").map(|c| c.value.clone()),
                    locality,
                };
                let block = enrich_company(&state, input, seed).await;

                // Reporter les valeurs autoritatives sur `company`.
                if let Some(f) = block.fields.get("siren")               { company.siren = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("denomination_legale") { company.denomination_legale = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("dirigeant")           { company.dirigeant = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("code_naf")            { company.code_naf = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("tranche_effectifs")   { company.tranche_effectifs = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("categorie_entreprise"){ company.categorie_entreprise = Some(f.value.clone()); }
                if let Some(f) = block.fields.get("date_creation")       { company.date_creation = Some(f.value.clone()); }

                enrichment_block = Some(block);
            }
```

- [ ] **Step 2: Déclarer la variable `enrichment_block` et l'attacher à la réponse**

Avant le bloc scoring, déclarer : `let mut enrichment_block: Option<EnrichmentBlock> = None;` (importer `EnrichmentBlock` via `use` en tête de fonction ou chemin complet).
Dans la construction de `resp`, remplacer `enrichment: None,` par `enrichment: enrichment_block,`.

> ⚠️ `company` doit être `mut` (il l'est déjà : `let mut company = ...`).

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile. Si erreur sur `verified_phone`/`verified_address` : vérifier les noms exacts dans `GoogleMapsData` (`leads_shared.rs` ~ligne 232) et ajuster.

- [ ] **Step 4: Test d'intégration cascade (gated DATABASE_URL)**

Create: `crates/neuro-api/tests/leads_enrich_tests.rs` :

```rust
//! Tests d'intégration enrichissement — nécessitent une DB de test avec
//! `sirene_unite_legale` peuplée d'au moins une ligne connue.
//! Skippés si DATABASE_URL absent.

#[tokio::test]
async fn lookup_by_siren_returns_known_company() {
    let Ok(url) = std::env::var("DATABASE_URL") else {
        eprintln!("DATABASE_URL absent — test skippé");
        return;
    };
    let pool = sqlx::PgPool::connect(&url).await.expect("connexion DB");
    // Insère une ligne de test idempotente.
    sqlx::query(
        "INSERT INTO sirene_unite_legale (siren, denomination, denomination_norm, nom, prenom_usuel, etat_administratif)
         VALUES ('552100554','RENAULT','renault','DUPONT','Jean','A')
         ON CONFLICT (siren) DO NOTHING",
    ).execute(&pool).await.unwrap();

    let rec = neuro_api::handlers::leads_sirene::lookup_by_siren(&pool, "552 100 554")
        .await.unwrap();
    assert!(rec.is_some());
    assert_eq!(rec.unwrap().denomination.as_deref(), Some("RENAULT"));
}
```

Run: `DATABASE_URL=... cargo test -p neuro-api --test leads_enrich_tests`
Expected: PASS (ou skip propre si pas de DB).

> Vérifier que `neuro_api` expose `pub mod handlers;` et `pub use` requis pour le test externe ; sinon déplacer le test en `#[cfg(test)]` interne au module `leads_sirene`.

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/handlers/leads_shared.rs crates/neuro-api/tests/leads_enrich_tests.rs
git commit -m "feat(leads): câblage enrichissement V2 dans extract sync + test intégration"
```

---

### Task 9 : Parité pipeline async (sweeper V2)

**Files:**
- Modify: `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: Localiser le bloc `if is_premium` du sweeper**

Lire `leads_export_sweeper.rs` autour de la ligne 169 (`let merge_patch = if is_premium { ... }`). C'est là que le pipeline async V2 enrichit déjà (value_proposition + dorking).

- [ ] **Step 2: Appeler la cascade et fusionner dans `merge_patch`**

Dans la branche `is_premium`, après le dorking existant, construire un `EnrichInput` depuis `data`/`result` (SIREN, nom légal, etc. déjà présents dans le lead), appeler `crate::handlers::leads_enrich::enrich_company(&state, input, seed)`, et injecter les champs résultants dans le `serde_json::json!({...})` du `merge_patch` (clés : `siren`, `denomination_legale`, `dirigeant`, `code_naf`, `tranche_effectifs`, `categorie_entreprise`, `enrichment`).

```rust
// (dans la branche is_premium, après dorking)
use crate::handlers::leads_enrich::{enrich_company, EnrichInput, FieldCandidate};
let mut seed: Vec<FieldCandidate> = Vec::new();
if let Some(s) = data.get("siren").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
    seed.push(FieldCandidate { field: "siren".into(), value: s.into(), source: "mentions_legales".into(), confidence: 1.0 });
}
let input = EnrichInput {
    domain: source_url.clone(),
    company_name: data.get("legal_name").or_else(|| data.get("name")).and_then(|v| v.as_str()).map(String::from),
    siren: seed.iter().find(|c| c.field == "siren").map(|c| c.value.clone()),
    locality: data.get("address").and_then(|v| v.as_str()).map(String::from),
};
let enrichment = enrich_company(&state, input, seed).await;
let enrich_json = serde_json::to_value(&enrichment).unwrap_or(serde_json::Value::Null);
// → ajouter "enrichment": enrich_json et les champs autoritatifs au merge_patch JSON
```

> Vérifier la disponibilité de `state` (`&Arc<AppState>`) dans `scan_and_score` ; sinon le threader depuis l'appelant. **Invariant sync==async** : le contrat de sortie V2 doit être identique entre `/v2/leads/extract` et le job async.

- [ ] **Step 3: Corriger le commentaire de pricing obsolète**

Dans `leads_export_sweeper.rs`, le commentaire dit `7.5× (€0.15 vs €0.02)` mais `pricing.rs` définit `0.25` (×12,5). Corriger le commentaire pour refléter `pricing::PREMIUM_LEADS_PER_CONTACT_EUR` (×12,5), invariant 4-sources.

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/leads_export_sweeper.rs
git commit -m "feat(leads): parité enrichissement V2 côté async + fix commentaire pricing"
```

---

## Phase 6 — Surface publique

### Task 10 : OpenAPI (utoipa)

**Files:**
- Modify: `crates/neuro-api/src/openapi.rs`
- Modify: `crates/neuro-api/src/handlers/leads.rs` & `leads_v2.rs` (ré-exports)

- [ ] **Step 1: Ré-exporter les nouveaux DTOs**

Dans `leads.rs` ET `leads_v2.rs`, ajouter `EnrichedField, EnrichmentBlock` à la liste `pub use crate::handlers::leads_shared::{ ... }`.

- [ ] **Step 2: Enregistrer les schémas**

Dans `openapi.rs`, sous `components(schemas( ... ))`, ajouter :

```rust
        crate::handlers::leads::EnrichedField,
        crate::handlers::leads::EnrichmentBlock,
```

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (les `#[derive(ToSchema)]` sont déjà sur les structs — Task 4).

- [ ] **Step 4: Commit**

```bash
git add crates/neuro-api/src/openapi.rs crates/neuro-api/src/handlers/leads.rs crates/neuro-api/src/handlers/leads_v2.rs
git commit -m "feat(leads): enregistrement OpenAPI des schémas enrichissement"
```

---

### Task 11 : Frontend types + rendu + i18n

**Files:**
- Modify: `frontend/src/components/products/LeadResultBody.tsx`
- Modify: `frontend/src/i18n/locales/fr.json` & `en.json`

- [ ] **Step 1: Mettre à jour les types TS**

Dans `LeadResultBody.tsx`, étendre `LeadCompany` et ajouter les types d'enrichissement :

```typescript
export interface EnrichedField {
    value: string;
    source: string;
    confidence: number;
}

export interface EnrichmentBlock {
    siren_confirmed: boolean;
    sources_used: string[];
    fields: Record<string, EnrichedField>;
}

export interface LeadCompany {
    name?: string;
    website?: string;
    industry?: string;
    size_hint?: string;
    logo_url?: string;
    favicon_url?: string;
    og_image?: string;
    brand_colors: string[];
    fonts: string[];
    // Enrichissement V2 (premium)
    siren?: string;
    denomination_legale?: string;
    dirigeant?: string;
    code_naf?: string;
    tranche_effectifs?: string;
    categorie_entreprise?: string;
    date_creation?: string;
}
```

Ajouter `enrichment?: EnrichmentBlock;` à `LeadExtractData`.

- [ ] **Step 2: Rendre le bloc enrichissement**

Dans le composant `LeadResultBody`, ajouter une section (sous la company card) listant les champs autoritatifs présents (`denomination_legale`, `dirigeant`, `code_naf`, `tranche_effectifs`, `categorie_entreprise`) avec un badge de source/confiance, et un badge "SIREN confirmé" / "SIREN non confirmé" selon `enrichment.siren_confirmed`. Utiliser `useTranslation()` pour tous les libellés (clés ci-dessous). **Aucun texte hardcodé** ([[i18n-fr-en-mandatory]]).

- [ ] **Step 3: Ajouter les clés i18n FR**

Dans `fr.json`, sous `products.lead_generation`, ajouter :

```json
"enrichment": {
  "title": "Données légales officielles",
  "siren_confirmed": "SIREN confirmé",
  "siren_unconfirmed": "SIREN non confirmé",
  "fields": {
    "denomination_legale": "Dénomination légale",
    "dirigeant": "Dirigeant",
    "code_naf": "Code NAF",
    "tranche_effectifs": "Effectifs",
    "categorie_entreprise": "Catégorie"
  },
  "source_label": "Source : {{source}}"
}
```

- [ ] **Step 4: Ajouter les clés i18n EN (miroir)**

Dans `en.json`, sous `products.lead_generation`, ajouter :

```json
"enrichment": {
  "title": "Official legal data",
  "siren_confirmed": "SIREN confirmed",
  "siren_unconfirmed": "SIREN unconfirmed",
  "fields": {
    "denomination_legale": "Legal name",
    "dirigeant": "Director",
    "code_naf": "Industry code",
    "tranche_effectifs": "Headcount",
    "categorie_entreprise": "Category"
  },
  "source_label": "Source: {{source}}"
}
```

- [ ] **Step 5: Vérifier le typage TS**

Run: `cd frontend && bunx tsc --noEmit` (vérif typage seule, PAS un build — conforme [[no-builds]])
Expected: aucune erreur de type.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/products/LeadResultBody.tsx frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
git commit -m "feat(leads): frontend types + rendu enrichissement + i18n FR/EN"
```

---

### Task 12 : Page produit publique (argument premium)

**Files:**
- Modify: `frontend/src/pages/products/LeadGeneration.tsx`
- Modify: `frontend/src/i18n/locales/fr.json` & `en.json`

- [ ] **Step 1: Ajouter un bloc "Données légales officielles" à la page**

Dans `LeadGeneration.tsx`, ajouter une section présentant l'enrichissement firmographique premium : SIREN, dénomination légale, dirigeant, NAF, effectifs — formulé pour la cible directeurs commerciaux ([[allax-audience-ceo-sales-director]]), ton ROI/pipeline. **Sans fuite tech** ([[no-internal-tech-leaks]]) : dire "données légales officielles françaises", JAMAIS "INSEE CSV", "ra-pilot", "scraping societe.com". Tous libellés via `t(...)`.

- [ ] **Step 2: Clés i18n FR + EN pour la section**

Ajouter sous `products.lead_generation` (FR et EN) un objet `premium_enrichment` avec `section`, `title`, `description`, `bullets` (dénomination légale, dirigeant, NAF, effectifs, SIREN vérifié). Miroir exact FR↔EN.

- [ ] **Step 3: Vérifier le typage**

Run: `cd frontend && bunx tsc --noEmit`
Expected: aucune erreur.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/products/LeadGeneration.tsx frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
git commit -m "feat(leads): page produit — argument données légales officielles (premium)"
```

---

## Phase 7 — Vérification finale

### Task 13 : Revue de cohérence end-to-end

- [ ] **Step 1: Compilation complète du crate**

Run: `cargo check -p neuro-api`
Expected: 0 erreur.

- [ ] **Step 2: Suite de tests unitaires du module**

Run: `cargo test -p neuro-api leads_enrich && cargo test -p neuro-api leads_sirene && cargo test -p neuro-api leads_enrich_sources`
Expected: tous PASS.

- [ ] **Step 3: Checklist invariants prod-ready**

Vérifier manuellement ([[prod-ready-invariants]]) :
- [ ] Migration `20260531_*` ramassée par `run_migrations.sh` ; import documenté.
- [ ] `IF NOT EXISTS` sur table/index/extensions.
- [ ] 4-sources sync sur `/v2/leads/extract` : router + utoipa + signature handler + client frontend cohérents pour `enrichment`.
- [ ] sync == async : `enrich_company` appelé dans `leads_extract_inner` ET dans le sweeper.
- [ ] 4 lieux frontend : type TS + rendu `LeadResultBody` + i18n FR + i18n EN.
- [ ] Liste noire tech respectée côté public (pas de fuite INSEE/ra-pilot/societe.com).
- [ ] `validate_url_not_internal` toujours appliqué (les URLs sources externes sont des domaines publics fixes).
- [ ] Pas de stub silencieux : `sources_used` reflète honnêtement les sources ayant contribué ; `pjpro`/`datalegal` sans URL déterministe sont déclarés tels quels, pas maquillés.

- [ ] **Step 4: Commit final (si besoin)**

```bash
git add -A && git commit -m "chore(leads): revue cohérence enrichissement V2"
```

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 INSEE → Tasks 1-3 ; §5 modèle données → Task 4 ; §6 cascade → Tasks 5,7 ; §7 sources → Task 6 ; §8 câblage sync/async → Tasks 8,9 ; §9 surface publique → Tasks 10-12 ; §10 tests → Tasks 3,5,6,7,8,13 ; §11 invariants → Task 13.
- **Cohérence des types :** `FieldCandidate`/`EnrichInput`/`EnrichmentSource` définis Task 5, utilisés Tasks 6-9 ; `EnrichedField`/`EnrichmentBlock` définis Task 4 (Rust) + Task 11 (TS) ; `SireneRecord`/`FuzzyMatch` Task 3 utilisés Task 7 ; `enrich_company` signature stable Tasks 7→8→9.
- **Points à valider à l'exécution (signalés inline) :** noms exacts des champs de `GoogleMapsData` (`verified_phone`/`verified_address`), disponibilité de `state` dans `scan_and_score`, exposition publique pour le test d'intégration externe, présence de la crate `async-trait` dans `neuro-api/Cargo.toml` (sinon l'ajouter — elle est déjà utilisée par `fetch_strategy.rs` via `V8Fetcher`).
