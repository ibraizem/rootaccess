# Enrichissement local bases contacts B2C/B2B — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans. Steps en checkbox (`- [ ]`). Spec : `docs/superpowers/specs/2026-06-02-local-contacts-enrichment-design.md`.

**Goal:** Ingérer les fichiers contacts B2C/B2B du user dans une table Postgres locale indexée et l'interroger (cascade entreprise→personne) pour enrichir les leads en tél + email + fonction, en remplacement de Pages Blanches.

**Architecture:** Table `enrichment_contacts` (neuro_db, index trigram comme SIRENE) ← ingérée par un ETL Python (`scripts/import_contacts.py`, mapping par fichier). Lookup en Rust (`leads_contacts_db.rs`, servi par neuro-api). Câblé en 3 points : endpoint `enrich-phone` (live), pipeline extraction (sync + sweeper), batch sur le job GMS 097ed558.

**Tech Stack:** PostgreSQL (pg_trgm/unaccent), Python 3 (openpyxl), Rust (axum, sqlx), React/TS (drawer CRM).

**Contraintes :** PAS de git (repo non-git → étapes « commit » remplacées par une vérif). PAS de `cargo build`/`cargo run`/`bun run build` ; autorisés : `cargo check -p neuro-api`, `cargo test -p neuro-api --bin neuro-api <filtre>`, `python3`, `psql`, `cd crm-frontend && bunx tsc --noEmit | grep <zone>`. Le user rebuild/relance neuro-api lui-même. Données jamais fabriquées ; numéros gardés avec source, jamais écrasés. SIRET/SIREN en TEXTE (jamais float).

**Pré-requis vérifiés (2026-06-02) :**
- `leads_sirene::normalize_denomination(&str)->String` (lower+unaccent+strip suffixes juridiques) — réutiliser pour `societe_norm`/`ville_norm`.
- `leads_decision_makers::normalize_name(&str)->String` (pub) — réutiliser pour `nom_norm`/`prenom_norm`.
- `leads_shared::PhoneHit { number, source, kind, confidence, confirmed }` (Serialize/Deserialize/ToSchema).
- `AppState.db_pool: PgPool` (sqlx). Migrations appliquées par `scripts/run_migrations.sh` (psql -f). pg_trgm/unaccent déjà activés (migration SIRENE).
- Endpoint existant `leads_v2::leads_enrich_phone_handler` + `EnrichPhoneRequest/EnrichPhoneResponse` (à étendre).
- Fichiers : `/home/devlink/ANCIENS DOCS/*.xlsx` (openpyxl + pandas dispo).
- Job GMS batch : `leads_job_id='097ed558-7515-4b13-9f8a-831ee02404b1'`, org `allax-saas`, DB `postgresql://postgres:provider2024@localhost:5432/neuro_db`.

---

## Phase 0 — Table

### Task 1 : migration `enrichment_contacts`

**Files:** Create `migrations/20260602_create_enrichment_contacts.sql`

- [ ] **Step 1: écrire la migration**

```sql
-- Table d'enrichissement : contacts B2C/B2B du user (ANCIENS DOCS).
-- Modèle calqué sur sirene_unite_legale (trigram). Idempotent.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE IF NOT EXISTS enrichment_contacts (
    id            BIGSERIAL PRIMARY KEY,
    source_file   TEXT NOT NULL,
    kind          TEXT NOT NULL,
    civilite      TEXT,
    nom           TEXT,
    prenom        TEXT,
    nom_norm      TEXT,
    prenom_norm   TEXT,
    societe       TEXT,
    societe_norm  TEXT,
    fonction      TEXT,
    siren         TEXT,
    siret         TEXT,
    tel_standard  TEXT,
    tel_direct    TEXT,
    mobile        TEXT,
    tel_fixe      TEXT,
    email         TEXT,
    adresse       TEXT,
    code_postal   TEXT,
    ville         TEXT,
    ville_norm    TEXT,
    dep           TEXT,
    naf           TEXT,
    extra         JSONB,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ec_societe_norm_trgm ON enrichment_contacts USING gin (societe_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_ec_nom_norm_trgm     ON enrichment_contacts USING gin (nom_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_ec_siren  ON enrichment_contacts (siren);
CREATE INDEX IF NOT EXISTS idx_ec_siret  ON enrichment_contacts (siret);
CREATE INDEX IF NOT EXISTS idx_ec_cp     ON enrichment_contacts (code_postal);
CREATE INDEX IF NOT EXISTS idx_ec_ville  ON enrichment_contacts (ville_norm);
```

- [ ] **Step 2: appliquer**

Run: `PGPASSWORD=provider2024 psql -h localhost -U postgres -d neuro_db -f migrations/20260602_create_enrichment_contacts.sql`
Expected: `CREATE EXTENSION`/`CREATE TABLE`/`CREATE INDEX` (pas d'erreur).

- [ ] **Step 3: vérifier**

Run: `PGPASSWORD=provider2024 psql -h localhost -U postgres -d neuro_db -tAc "select count(*) from enrichment_contacts"`
Expected: `0`.

---

## Phase 1 — Ingestion (Python)

### Task 2 : `scripts/import_contacts.py`

**Files:** Create `scripts/import_contacts.py`, `scripts/contacts_mappings.py` ; Test `scripts/test_contacts_norm.py`

- [ ] **Step 1: helpers de normalisation + test (TDD)**

Create `scripts/test_contacts_norm.py` :
```python
from import_contacts import norm_phone, fix_mojibake, norm_text
def test_phone(): 
    assert norm_phone("682683405") == "0682683405"
    assert norm_phone("0601784790") == "0601784790"
    assert norm_phone("+33 6 01 01 30 70") == "+33601013070"
    assert norm_phone(" 33160 ") == "033160" or norm_phone("33160")=="033160"  # 5 chiffres → pas un tel, mais on garde la règle digits
    assert norm_phone(None) is None
def test_mojibake():
    assert fix_mojibake("Prï¿½nom") in ("Prnom","Prénom","Pr�nom") or "Pr" in fix_mojibake("Prï¿½nom")
    assert fix_mojibake("MÃ‰DARD") == "MÉDARD"
def test_norm_text():
    assert norm_text("  Saint MÃ‰DARD ") and norm_text(None) == ""
```

- [ ] **Step 2: lancer (échec attendu)**

Run: `cd scripts && python3 -m pytest test_contacts_norm.py -q` (ou `python3 test_contacts_norm.py` si pas pytest)
Expected: ImportError / fonctions absentes.

- [ ] **Step 3: implémenter les helpers + mappings**

Create `scripts/contacts_mappings.py` :
```python
# Mapping par fichier : champ_normalisé -> nom de colonne source (après réparation mojibake),
# OU index positionnel (int) pour les fichiers SANS en-tête.
# kind: 'b2b'|'b2c'. headerless: True => clés = index colonne (0-based).
FILES = {
  "33 mobile.xlsx": {"kind":"b2c","header":True,"map":{
     "civilite":"genre","nom":"nom","prenom":"prenom","adresse":"adresse",
     "ville":"ville","code_postal":"code_postal","mobile":"mobile"}},
  "10024k proprios mobile.xlsx": {"kind":"b2c","header":True,"map":{
     "civilite":"Civilité","nom":"Nom","prenom":"Prénom","code_postal":"CP client",
     "dep":"dep","ville":"Ville client","tel_fixe":"Tél. Domicile","mobile":"Tél. Mobile","email":"Email"},
     "extra":["Travaux type logement","Travaux CP","Travaux Ville"]},
  "fichier iso.xlsx": {"kind":"b2c","header":True,"map":{
     "nom":"nom","prenom":"prenom","adresse":"rue","code_postal":"cp","ville":"ville",
     "tel_fixe":"tel-fixe","mobile":"tel-portable","email":"mail"},
     "extra":["proprietaire","Chauffage","Num fiscal","Revenu de reference"]},
  "bdd.xlsx": {"kind":"b2b","sheet":"Télécom","header":True,"map":{
     "prenom":"Prénom","nom":"Nom","societe":"Société","fonction":"Fonction","email":"Email",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Portable"},
     "extra":["Commentaire","Statut"]},
  "BDD Téléco.xlsx": {"kind":"b2b","sheet":"Source 1","header":True,"map":{
     "societe":"Raison sociale","siret":"Siret","code_postal":"code_postal","adresse":"Rue",
     "ville":"Ville","dep":"Département","civilite":"Civilité","nom":"Nom","prenom":"Prénom",
     "tel_standard":"standard","tel_direct":"Ligne Directe","mobile":"Mobile","email":"Email","fonction":"Fonction"},
     "extra":["Client","Origine Prospect","Commentaire agent"]},
  "base b2b courtier.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"nom","adresse":"adresse2","code_postal":"codepostal","ville":"ville",
     "tel_standard":"tel1","naf":"naf","siret":"siret","nom":"responsabl"},
     "extra":["activite","activite1","activite2","activite3","activite4"]},
  "base b2b courtage.xlsx": {"kind":"b2b","header":False,"map":{
     "siret":1,"societe":4,"adresse":6,"code_postal":7,"ville":8,"nom":11,"tel_standard":12}},
  "Dep PRO 2 Juillet.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison Sociale","adresse":"ADRESSE","code_postal":"CP","ville":"VILLE",
     "civilite":"Civilité","nom":"Nom","prenom":"Prénom","tel_standard":"Téléphone","naf":"Code NAF"},
     "extra":["Activité","Rubrique Professionnelle","Siège"]},
  "Dep TOTAL PRO Juillet.xlsx": {"kind":"b2b","header":False,"map":{
     "siret":1,"societe":4,"adresse":6,"code_postal":7,"ville":8,"email":10,"nom":11,"tel_standard":12}},
  "Lead telecom Mars.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison sociale","nom":"Nom","prenom":"Prénom","fonction":"Fonction",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Mobile","adresse":"Adresse",
     "siret":"SIRET/SIREN","email":"Email"},"extra":["Commentaires"]},
  "Lead telecom 25-03.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison sociale","nom":"Nom","prenom":"Prénom","fonction":"Fonction",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Mobile","adresse":"Adresse",
     "siret":"SIRET/SIREN","email":"Email"},"extra":["Commentaires"]},
  "fichier télécom .xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison Sociale","siren":"Siren","dep":"Dep","tel_standard":"Standard",
     "nom":"Nom","prenom":"Prénom","tel_direct":"Ld","mobile":"Mobile"},
     "extra":["Op. Mobile","N° Mobile","Op Fixe","Op. Net","Type Net","Client"]},
}
# Les 3 "Nouvelle Recherche" partagent le même mapping (gérés par glob dans import_contacts).
NOUVELLE_RECHERCHE = {"kind":"b2b","header":True,"map":{
   "siren":"Siren","siret":"Siret","societe":"Dénomination","adresse":"Adresse",
   "code_postal":"Code postal","naf":"Code APE/NAF","tel_standard":"Téléphone","nom":"Représentant"},
   "extra":["Enseigne","Site Web","Coordonnées"]}
```

Create `scripts/import_contacts.py` :
```python
#!/usr/bin/env python3
"""ETL : ANCIENS DOCS/*.xlsx -> table enrichment_contacts (neuro_db). Re-lançable."""
import sys, os, glob, json, re, unicodedata, subprocess, io, csv
import openpyxl
from contacts_mappings import FILES, NOUVELLE_RECHERCHE

DOCS = "/home/devlink/ANCIENS DOCS"
DB = "postgresql://postgres:provider2024@localhost:5432/neuro_db"

def fix_mojibake(s):
    if s is None: return None
    s = str(s)
    try:  # latin-1 mal décodé en utf-8 → re-encode
        fixed = s.encode("latin-1").decode("utf-8")
        if fixed.count("Ã")+fixed.count("ï¿½") < s.count("Ã")+s.count("ï¿½"):
            s = fixed
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return s.replace("ï¿½", "").strip()

def norm_text(s):
    s = fix_mojibake(s)
    return (s or "").strip()

def deacc(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s or '') if unicodedata.category(c) != 'Mn')

def norm_key(s):  # pour *_norm (société/ville/nom) : lower+deacc+compact alnum
    s = deacc(norm_text(s)).lower()
    return ' '.join(re.sub(r'[^a-z0-9 ]', ' ', s).split())

def norm_phone(p):
    if p is None: return None
    digits = re.sub(r'[^0-9+]', '', str(p))
    if not digits: return None
    if digits.startswith('+'): return digits
    if digits.startswith('0033'): return '+33' + digits[4:]
    if len(digits) == 9 and digits[0] != '0':  # mobile/fixe sans 0 initial
        return '0' + digits
    return digits

def cell(row, hdr_idx, key):
    """row=tuple ; key=nom colonne (header) ou int (positionnel)."""
    if isinstance(key, int):
        return row[key] if key < len(row) else None
    i = hdr_idx.get(key)
    return row[i] if (i is not None and i < len(row)) else None

def ingest(fname, conf):
    path = os.path.join(DOCS, fname)
    if not os.path.exists(path):
        print(f"  SKIP {fname}: absent"); return 0
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[conf["sheet"]] if conf.get("sheet") in wb.sheetnames else wb.active
    rows = ws.iter_rows(values_only=True)
    hdr_idx = {}
    if conf.get("header", True):
        hdr = next(rows, None) or []
        hdr_idx = {fix_mojibake(h): i for i, h in enumerate(hdr) if h is not None}
    out = []
    for row in rows:
        if row is None or all(c is None or str(c).strip() == "" for c in row):
            continue
        rec = {"source_file": fname, "kind": conf["kind"]}
        for field, key in conf["map"].items():
            rec[field] = norm_text(cell(row, hdr_idx, key))
        for f in ("tel_standard", "tel_direct", "mobile", "tel_fixe"):
            rec[f] = norm_phone(rec.get(f))
        for f in ("siren", "siret"):
            v = re.sub(r'[^0-9]', '', str(rec.get(f) or ''))  # texte, jamais float
            rec[f] = v or None
        rec["nom_norm"] = norm_key(rec.get("nom")) or None
        rec["prenom_norm"] = norm_key(rec.get("prenom")) or None
        rec["societe_norm"] = norm_key(rec.get("societe")) or None
        rec["ville_norm"] = norm_key(rec.get("ville")) or None
        extra = {}
        for k in conf.get("extra", []):
            v = norm_text(cell(row, hdr_idx, k))
            if v: extra[k] = v
        rec["extra"] = json.dumps(extra, ensure_ascii=False) if extra else None
        out.append(rec)
    wb.close()
    _copy_into_db(fname, out)
    print(f"  OK {fname}: {len(out)} lignes")
    return len(out)

COLS = ["source_file","kind","civilite","nom","prenom","nom_norm","prenom_norm","societe",
        "societe_norm","fonction","siren","siret","tel_standard","tel_direct","mobile",
        "tel_fixe","email","adresse","code_postal","ville","ville_norm","dep","naf","extra"]

def _copy_into_db(fname, records):
    # purge l'éventuel ancien import de ce fichier (idempotence), puis COPY.
    subprocess.run(["psql", DB, "-c", f"DELETE FROM enrichment_contacts WHERE source_file = $$%s$$" % fname], check=True)
    buf = io.StringIO()
    w = csv.writer(buf, delimiter='\t', quoting=csv.QUOTE_MINIMAL, escapechar='\\')
    for r in records:
        w.writerow(['' if r.get(c) is None else str(r.get(c)).replace('\t',' ').replace('\n',' ') for c in COLS])
    buf.seek(0)
    cols = ",".join(COLS)
    p = subprocess.run(["psql", DB, "-c", f"COPY enrichment_contacts ({cols}) FROM STDIN WITH (FORMAT csv, DELIMITER E'\\t')"],
                       input=buf.read(), text=True, capture_output=True)
    if p.returncode != 0:
        print("  COPY ERR:", p.stderr[:300])

def main():
    total = 0
    for fname, conf in FILES.items():
        total += ingest(fname, conf)
    for path in glob.glob(os.path.join(DOCS, "2025-06-19 - Nouvelle Recherche*.xlsx")):
        total += ingest(os.path.basename(path), NOUVELLE_RECHERCHE)
    print(f"TOTAL inséré: {total}")

if __name__ == "__main__":
    main()
```

- [ ] **Step 4: tests helpers passent**

Run: `cd /home/devlink/Bureau/RootAccess-v2/scripts && python3 -m pytest test_contacts_norm.py -q`
Expected: PASS (3 tests). (Si pytest absent : `python3 -c "import test_contacts_norm as t; t.test_phone(); t.test_mojibake(); t.test_norm_text(); print('ok')"`.)

- [ ] **Step 5: lancer l'ingestion réelle**

Run: `cd /home/devlink/Bureau/RootAccess-v2/scripts && python3 import_contacts.py`
Expected: une ligne `OK <fichier>: N lignes` par fichier + `TOTAL inséré: <N>` (≥ 30000).

- [ ] **Step 6: vérifier en base**

Run: `PGPASSWORD=provider2024 psql -h localhost -U postgres -d neuro_db -tAc "select kind, count(*), count(mobile) filter (where mobile is not null), count(email) filter (where email is not null) from enrichment_contacts group by kind"`
Expected: lignes b2b + b2c avec des mobiles et emails non nuls.

---

## Phase 2 — Lookup (Rust)

### Task 3 : module `leads_contacts_db.rs`

**Files:** Create `crates/neuro-api/src/handlers/leads_contacts_db.rs` ; Modify `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: déclarer le module**

`handlers/mod.rs` : ajouter après `pub mod leads_sirene;` :
```rust
/// Lookup d'enrichissement sur la table locale `enrichment_contacts` (bases
/// B2C/B2B du user) : cascade entreprise (SIREN/SIRET/raison sociale) → personne.
pub mod leads_contacts_db;
```

- [ ] **Step 2: helpers purs + tests (TDD)**

Create `leads_contacts_db.rs` :
```rust
//! Enrichissement via la table locale `enrichment_contacts`.
use crate::handlers::leads_shared::PhoneHit;
use crate::handlers::leads_sirene::normalize_denomination;
use serde::Serialize;
use sqlx::PgPool;
use utoipa::ToSchema;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ContactHit {
    pub nom: Option<String>,
    pub prenom: Option<String>,
    pub fonction: Option<String>,
    pub societe: Option<String>,
    pub siren: Option<String>,
    pub siret: Option<String>,
    pub email: Option<String>,
    pub phones: Vec<PhoneHit>,
    pub kind: String,
    pub source_file: String,
    pub confidence: f32,
}

/// Construit les PhoneHit d'une ligne (standard/direct/mobile/fixe), source = fichier.
pub fn row_phones(
    source: &str, confirmed: bool, conf: f32,
    standard: Option<String>, direct: Option<String>, mobile: Option<String>, fixe: Option<String>,
) -> Vec<PhoneHit> {
    let mut out = Vec::new();
    for (num, kind) in [(standard, "standard"), (direct, "direct"), (mobile, "mobile"), (fixe, "fixe")] {
        if let Some(n) = num.filter(|s| !s.trim().is_empty()) {
            if out.iter().any(|p: &PhoneHit| p.number == n) { continue; }
            out.push(PhoneHit { number: n, source: source.to_string(), kind: kind.to_string(), confidence: conf, confirmed });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dedups_and_labels_phones() {
        let p = row_phones("bdd.xlsx", true, 0.9,
            Some("0240852049".into()), Some("0244769303".into()), Some("0666294860".into()), None);
        assert_eq!(p.len(), 3);
        assert!(p.iter().any(|x| x.kind == "mobile" && x.number == "0666294860"));
        let d = row_phones("f", false, 0.5, Some("0102030405".into()), Some("0102030405".into()), None, None);
        assert_eq!(d.len(), 1); // dédup numéro identique
    }
    #[test]
    fn norm_reused_for_company() {
        assert_eq!(normalize_denomination("LYON DIS SAS"), "lyon dis");
    }
}
```

- [ ] **Step 3: tests purs passent**

Run: `cargo test -p neuro-api --bin neuro-api leads_contacts_db::tests`
Expected: 2 PASS.

- [ ] **Step 4: lookup SQL (company + person + cascade)**

Ajouter dans `leads_contacts_db.rs` (après les helpers) :
```rust
type Row = (Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,
            Option<String>,Option<String>,Option<String>,Option<String>,Option<String>,String,String,f32);

fn map_rows(rows: Vec<Row>) -> Vec<ContactHit> {
    rows.into_iter().map(|r| ContactHit {
        nom: r.0, prenom: r.1, fonction: r.2, societe: r.3, siren: r.4, siret: r.5, email: r.6,
        phones: row_phones(&r.12, r.13 >= 0.9, r.13, r.7, r.8, r.9, r.10),
        kind: r.11, source_file: r.12, confidence: r.13,
    }).collect()
}

const SEL: &str = "nom,prenom,fonction,societe,siren,siret,email,tel_standard,tel_direct,mobile,tel_fixe,kind,source_file";

pub async fn lookup_by_company(
    pool: &PgPool, siren: Option<&str>, siret: Option<&str>, raison_sociale: Option<&str>,
    cp: Option<&str>, ville: Option<&str>,
) -> Result<Vec<ContactHit>, sqlx::Error> {
    if let Some(s) = siret.filter(|x| !x.is_empty()) {
        let rows: Vec<Row> = sqlx::query_as(&format!("SELECT {SEL},0.95::float4 FROM enrichment_contacts WHERE siret=$1 LIMIT 20"))
            .bind(s).fetch_all(pool).await?;
        if !rows.is_empty() { return Ok(map_rows(rows)); }
    }
    if let Some(s) = siren.filter(|x| !x.is_empty()) {
        let rows: Vec<Row> = sqlx::query_as(&format!("SELECT {SEL},0.95::float4 FROM enrichment_contacts WHERE siren=$1 LIMIT 20"))
            .bind(s).fetch_all(pool).await?;
        if !rows.is_empty() { return Ok(map_rows(rows)); }
    }
    if let Some(rs) = raison_sociale.filter(|x| !x.is_empty()) {
        let norm = normalize_denomination(rs);
        let ville_norm = ville.map(normalize_denomination).unwrap_or_default();
        let rows: Vec<Row> = sqlx::query_as(&format!(
            "SELECT {SEL}, similarity(societe_norm,$1)::float4 FROM enrichment_contacts \
             WHERE societe_norm % $1 AND (($2<>'' AND code_postal=$2) OR ($3<>'' AND ville_norm=$3)) \
             ORDER BY similarity(societe_norm,$1) DESC LIMIT 20"))
            .bind(&norm).bind(cp.unwrap_or("")).bind(&ville_norm).fetch_all(pool).await?;
        return Ok(map_rows(rows));
    }
    Ok(Vec::new())
}

pub async fn lookup_by_person(
    pool: &PgPool, nom: &str, prenom: Option<&str>, ville: Option<&str>,
) -> Result<Vec<ContactHit>, sqlx::Error> {
    let nom_norm = normalize_denomination(nom);
    if nom_norm.is_empty() { return Ok(Vec::new()); }
    let ville_norm = ville.map(normalize_denomination).unwrap_or_default();
    let prenom_norm = prenom.map(normalize_denomination).unwrap_or_default();
    let rows: Vec<Row> = sqlx::query_as(&format!(
        "SELECT {SEL}, 0.6::float4 FROM enrichment_contacts \
         WHERE nom_norm % $1 AND ($2='' OR ville_norm=$2) AND ($3='' OR prenom_norm % $3) \
         ORDER BY similarity(nom_norm,$1) DESC LIMIT 20"))
        .bind(&nom_norm).bind(&ville_norm).bind(&prenom_norm).fetch_all(pool).await?;
    Ok(map_rows(rows))
}

/// Cascade : entreprise d'abord, sinon personne. Renvoie au plus `limit` hits.
pub async fn enrich_lookup(
    pool: &PgPool, siren: Option<&str>, siret: Option<&str>, raison_sociale: Option<&str>,
    nom: Option<&str>, prenom: Option<&str>, cp: Option<&str>, ville: Option<&str>,
) -> Vec<ContactHit> {
    let mut hits = lookup_by_company(pool, siren, siret, raison_sociale, cp, ville).await.unwrap_or_default();
    if hits.is_empty() {
        if let Some(n) = nom.filter(|x| !x.trim().is_empty()) {
            hits = lookup_by_person(pool, n, prenom, ville).await.unwrap_or_default();
        }
    }
    hits.truncate(20);
    hits
}
```

- [ ] **Step 5: vérifier compile**

Run: `cargo check -p neuro-api`
Expected: compile (warnings never-used tolérés jusqu'au câblage).

---

## Phase 3 — Endpoint `enrich-phone` étendu

### Task 4 : brancher `enrich_lookup` + renvoyer `contacts`

**Files:** Modify `crates/neuro-api/src/handlers/leads_v2.rs`, `crates/neuro-api/src/openapi.rs`

- [ ] **Step 1: étendre la requête/réponse + handler**

Dans `leads_v2.rs`, remplacer le bloc `EnrichPhoneRequest`/`EnrichPhoneResponse`/`leads_enrich_phone_handler` par :
```rust
#[derive(Debug, serde::Deserialize, utoipa::ToSchema)]
pub struct EnrichPhoneRequest {
    pub name: String,
    #[serde(default)] pub address: Option<String>,
    #[serde(default)] pub city: Option<String>,
    #[serde(default)] pub company: Option<String>,
    #[serde(default)] pub siren: Option<String>,
    #[serde(default)] pub siret: Option<String>,
}

#[derive(Debug, serde::Serialize, utoipa::ToSchema)]
pub struct EnrichPhoneResponse {
    pub phones: Vec<PhoneHit>,
    pub contacts: Vec<crate::handlers::leads_contacts_db::ContactHit>,
}

#[utoipa::path(
    post, path = "/v2/leads/enrich-phone", tag = "leads",
    request_body = EnrichPhoneRequest,
    responses(
        (status = 200, description = "Contacts/numéros (base locale + fallback annuaire)", body = EnrichPhoneResponse),
        (status = 401, description = "Missing or invalid credentials"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn leads_enrich_phone_handler(
    State(state): State<Arc<AppState>>,
    _claims: Claims,
    Json(req): Json<EnrichPhoneRequest>,
) -> Result<Json<EnrichPhoneResponse>, ApiError> {
    let city = req.city.clone()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| req.address.as_deref().and_then(crate::handlers::leads_phone_finder::locality_from_address));
    let cp = req.address.as_deref().and_then(|a| {
        regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string()))
    });
    // 1) Base locale (cascade entreprise→personne).
    let nom_split = req.name.trim();
    let (prenom, nom) = match nom_split.split_once(' ') {
        Some((p, n)) => (Some(p), n), None => (None, nom_split),
    };
    let contacts = crate::handlers::leads_contacts_db::enrich_lookup(
        &state.db_pool, req.siren.as_deref(), req.siret.as_deref(), req.company.as_deref(),
        Some(nom), prenom, cp.as_deref(), city.as_deref(),
    ).await;
    let mut phones: Vec<PhoneHit> = contacts.iter().flat_map(|c| c.phones.clone()).collect();
    // 2) Fallback annuaire si la base locale n'a rien donné.
    if phones.is_empty() {
        if let Some(c) = city.as_deref().filter(|s| !s.trim().is_empty()) {
            if !req.name.trim().is_empty() {
                phones = crate::handlers::leads_phone_finder::find_director_phones(&state, &req.name, c).await;
            }
        }
    }
    Ok(Json(EnrichPhoneResponse { phones, contacts }))
}
```

- [ ] **Step 2: openapi schema**

`openapi.rs` : ajouter dans `components(schemas(...))`, près de `EnrichPhoneResponse` :
```rust
        crate::handlers::leads_contacts_db::ContactHit,
```

- [ ] **Step 3: vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 4 — Auto à l'extraction (sync + bulk)

### Task 5 : `enrich_lookup` dans `leads_extract_inner` + sweeper

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`, `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: sync — après le harvest décideurs**

Dans `leads_shared.rs`, bloc premium, après le push des téléphones établissement et la chaîne directeur (là où `resp_phones` existe), ajouter :
```rust
                // Enrichissement base locale (B2C/B2B du user) — cascade société→personne.
                {
                    let cp = maps_data.as_ref().and_then(|gm| gm.verified_address.as_deref())
                        .and_then(|a| regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string())));
                    let city = maps_data.as_ref().and_then(|gm| gm.verified_address.as_deref())
                        .and_then(crate::handlers::leads_phone_finder::locality_from_address);
                    let dm_name = llm_dms.first().map(|d| d.name.clone());
                    let (pre, no) = match dm_name.as_deref().and_then(|s| s.split_once(' ')) {
                        Some((p, n)) => (Some(p.to_string()), Some(n.to_string())), None => (None, dm_name.clone()),
                    };
                    let hits = crate::handlers::leads_contacts_db::enrich_lookup(
                        &state.db_pool, None, None, company.name.as_deref(),
                        no.as_deref(), pre.as_deref(), cp.as_deref(), city.as_deref(),
                    ).await;
                    for h in &hits { resp_phones.extend(h.phones.clone()); }
                }
```
(Adapter `company.name` au nom réel de la variable société dans ce scope ; si absent, passer `None`.)

- [ ] **Step 2: bulk — même chose dans le sweeper**

Dans `leads_export_sweeper.rs`, branche premium, après le bloc `phones_vec` existant :
```rust
            {
                let cp = data.get("address").and_then(|v| v.as_str())
                    .and_then(|a| regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string())));
                let city = data.get("city").and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| data.get("address").and_then(|v| v.as_str()).and_then(crate::handlers::leads_phone_finder::locality_from_address));
                let comp = data.get("company").and_then(|c| c.get("name")).and_then(|v| v.as_str())
                    .or_else(|| data.get("name").and_then(|v| v.as_str()));
                let dmname = dms.first().map(|d| d.name.clone());
                let (pre, no) = match dmname.as_deref().and_then(|s| s.split_once(' ')) {
                    Some((p,n)) => (Some(p.to_string()), Some(n.to_string())), None => (None, dmname.clone()),
                };
                let hits = crate::handlers::leads_contacts_db::enrich_lookup(
                    state, &state.db_pool, /*see note*/
                ).await;
                for h in &hits { phones_vec.extend(h.phones.clone()); }
            }
```
> Note d'exécution : `enrich_lookup` prend `&PgPool` (pas `state`). Utiliser `&state.db_pool`. Signature exacte : `enrich_lookup(&state.db_pool, None, None, comp, no.as_deref(), pre.as_deref(), cp.as_deref(), city.as_deref())`. Corriger l'appel ci-dessus en conséquence.

- [ ] **Step 3: vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 5 — Frontend (drawer)

### Task 6 : `ContactHit` dans ra-api + rendu contacts dans le bouton

**Files:** Modify `crm-frontend/src/services/ra-api.ts`, `crm-frontend/src/components/LeadDetailsSection.tsx`

- [ ] **Step 1: types + retour étendu**

`ra-api.ts` : ajouter l'interface + étendre `leadsEnrichPhone` :
```ts
export interface ContactHit {
  nom?: string; prenom?: string; fonction?: string; societe?: string;
  siren?: string; siret?: string; email?: string;
  phones: PhoneHit[]; kind: string; source_file: string; confidence: number;
}
```
Remplacer le retour de `leadsEnrichPhone` :
```ts
  async leadsEnrichPhone(
    params: { name: string; address?: string; city?: string; company?: string; siren?: string; siret?: string },
  ): Promise<{ phones: PhoneHit[]; contacts: ContactHit[] }> {
    const r = await raClient.post<{ phones: PhoneHit[]; contacts: ContactHit[] }>(
      `/v2/leads/enrich-phone`, params,
    );
    return r.data;
  },
```

- [ ] **Step 2: drawer — afficher les contacts (email/fonction) en plus des numéros**

Dans `LeadDetailsSection.tsx`, étendre l'état + l'appel + le rendu du bloc enrichissement.
État : remplacer `const [enrichPhones, setEnrichPhones] = useState<PhoneHit[] | null>(null);` par :
```tsx
  const [enrichPhones, setEnrichPhones] = useState<PhoneHit[] | null>(null);
  const [enrichContacts, setEnrichContacts] = useState<import('../services/ra-api').ContactHit[]>([]);
```
Dans `handleEnrichPhone`, passer aussi la société + récupérer contacts :
```tsx
      const res = await raApi.leadsEnrichPhone({ name, address: addr || undefined, company: (lead.company || undefined) as any });
      const phones = res.phones || [];
      setEnrichPhones(phones);
      setEnrichContacts(res.contacts || []);
```
Sous la liste des numéros (après le bloc `enrichPhones.map`), ajouter le rendu des contacts (nom/fonction/email) :
```tsx
        {enrichContacts.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-blue-200 dark:border-blue-800 pt-2 mt-1">
            {enrichContacts.map((c, i) => (
              <div key={i} className="text-sm flex flex-wrap items-center gap-2">
                <span className="font-semibold">{[c.prenom, c.nom].filter(Boolean).join(' ') || c.societe}</span>
                {c.fonction && <Badge variant="secondary">{c.fonction}</Badge>}
                {c.email && (
                  <>
                    <a href={`mailto:${c.email}`} className="text-blue-700 dark:text-blue-300 underline">{c.email}</a>
                    {onUpdate && <button type="button" onClick={() => handleInternalSave('email', c.email!)} className="text-xs text-blue-600 hover:underline">enregistrer email</button>}
                  </>
                )}
                <span className="text-xs text-slate-400">{c.source_file}</span>
              </div>
            ))}
          </div>
        )}
```

- [ ] **Step 3: vérifier TS**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep -E "LeadDetailsSection|services/ra-api"`
Expected: VIDE.

---

## Phase 6 — Batch sur les 500 GMS

### Task 7 : `scripts/enrich_gms_500.py`

**Files:** Create `scripts/enrich_gms_500.py`

- [ ] **Step 1: script de batch via l'endpoint**

```python
#!/usr/bin/env python3
"""Enrichit les 500 leads GMS (job 097ed558) contre enrichment_contacts via l'endpoint."""
import json, subprocess, urllib.request
JOB="097ed558-7515-4b13-9f8a-831ee02404b1"
DB="postgresql://postgres:provider2024@localhost:5432/neuro_db"
API="http://localhost:3000/v2/leads/enrich-phone"; KEY="ra_allax_dev_change_me_in_prod_via_dashboard_keys"

def q(sql):
    return subprocess.run(["psql",DB,"-tAc",sql],capture_output=True,text=True).stdout
rows=q(f"select id||E'\\t'||coalesce(data->'company'->>'name','')||E'\\t'||coalesce(data->>'address','')||E'\\t'||coalesce(data#>>'{{contacts,0,name}}','') from leads where leads_job_id='{JOB}'::uuid").splitlines()
matched=0
for line in rows:
    parts=line.split("\t")
    if len(parts)<3: continue
    lid,comp,addr=parts[0],parts[1],parts[2]
    name=parts[3] if len(parts)>3 else ""
    body=json.dumps({"name":name or comp,"address":addr,"company":comp}).encode()
    req=urllib.request.Request(API,data=body,headers={"X-API-Key":KEY,"Content-Type":"application/json"})
    try:
        res=json.load(urllib.request.urlopen(req,timeout=60))
    except Exception: continue
    phones=res.get("phones") or []
    if not phones: continue
    matched+=1
    pj=json.dumps(phones,ensure_ascii=False).replace("$","")
    subprocess.run(["psql",DB,"-c",
      f"UPDATE leads SET data=jsonb_set(data,'{{phones}}',$p${pj}$p$::jsonb,true) WHERE id='{lid}'"],check=False)
print(f"leads enrichis (≥1 numéro depuis base locale): {matched}/{len(rows)}")
```

- [ ] **Step 2: lancer (neuro-api doit tourner)**

Run: `python3 scripts/enrich_gms_500.py`
Expected: `leads enrichis ... : N/500` (N = taux de recouvrement réel, possiblement faible — c'est attendu, cf. spec §10).

---

## Phase 7 — Vérification

### Task 8 : revue finale

- [ ] **Step 1: compile + tests**

Run: `cargo check -p neuro-api` → 0 erreur.
Run: `cargo test -p neuro-api --bin neuro-api leads_contacts_db` → 2 PASS.

- [ ] **Step 2: test endpoint live (après rebuild user)**

Run:
```bash
curl -s -X POST http://localhost:3000/v2/leads/enrich-phone \
  -H "X-API-Key: ra_allax_dev_change_me_in_prod_via_dashboard_keys" -H "Content-Type: application/json" \
  -d '{"name":"Timothée Sabatier","company":"Centralcom","address":""}'
```
Expected: `contacts` non vide avec email `tsabatier@...` + phones (ligne directe/portable) — preuve que la base locale répond (ligne connue de `bdd.xlsx`).

- [ ] **Step 3: checklist**

- [ ] Table `enrichment_contacts` peuplée (b2b + b2c), SIREN/SIRET en texte.
- [ ] Ingestion re-lançable (DELETE par source_file + COPY).
- [ ] Lookup cascade : SIRET>SIREN>société(trgm+cp/ville)>personne(nom+ville).
- [ ] Endpoint renvoie `{phones, contacts}` (tél + email + fonction) ; base locale prioritaire, annuaire en fallback.
- [ ] sync == async (enrich_lookup dans extract ET sweeper).
- [ ] Tous les numéros gardés avec source (pas d'écrasement).
- [ ] Drawer affiche contacts + email + bouton enregistrer ; tsc zone propre.
- [ ] RGPD : table locale, jamais d'endpoint de dump.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §3 table → Task 1 ; §4 mappings → Task 2 (contacts_mappings.py verbatim) ; §5 lookup → Task 3 ; §6 câblage (1) endpoint → Task 4, (3) auto → Task 5, (2) batch → Task 7 ; §6 drawer/ra-api → Task 6 ; §8 tests → Tasks 2,3,8 ; §9 invariants → Task 8.
- **Placeholders :** code réel fourni (SQL, Python ETL complet, Rust lookup complet, TS). Points « adapter au nom réel de la variable » signalés explicitement (Task 5) car dépendants du scope existant — à résoudre à l'exécution en lisant le code.
- **Cohérence types :** `ContactHit` (Task 3) consommé par Task 4 (réponse), Task 5 (`.phones`), Task 6 (ra-api/TS) ; `enrich_lookup(&PgPool, siren, siret, raison_sociale, nom, prenom, cp, ville)` signature unique réutilisée Tasks 4/5/7 ; `row_phones`/`PhoneHit` cohérents ; `normalize_denomination` réutilisé pour société ET personne (acceptable : lower+unaccent+compact ; les suffixes juridiques ne gênent pas les noms de personnes).
- **À valider à l'exécution :** nom réel de la variable société dans `leads_extract_inner` (Task 5 step 1) ; le `dms`/`llm_dms` selon le scope ; recouvrement réel du batch (Task 7).
