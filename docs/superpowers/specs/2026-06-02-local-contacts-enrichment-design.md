# Enrichissement local sur bases contacts B2C/B2B (Allax Lead)

- **Date** : 2026-06-02
- **Produit** : Allax Lead — enrichissement des leads (téléphone, email, dirigeant/fonction)
- **Objectif** : ingérer les fichiers contacts du user (`/home/devlink/ANCIENS DOCS/`) dans une table Postgres locale indexée (sur le modèle de `sirene_unite_legale`) et l'interroger pour enrichir les leads, **en remplacement de Pages Blanches qui ne rend rien**.
- **Statut** : design validé (matching cascade entreprise→personne ; câblage live + batch 500 + auto-extraction ; ingestion de tous les fichiers contacts).

---

## 1. Contexte & problème

L'endpoint `/v2/leads/enrich-phone` (Pages Blanches/PagesJaunes via SERP `site:`) renvoie systématiquement `[]` (anti-bot + mauvais index + listes rouges). Le user possède des bases B2C/B2B contenant exactement les champs voulus (**tél, email, fonction, société, SIREN/SIRET**). On les stocke en local, indexées, et on les interroge — même pattern que la base SIRENE (14,7 M lignes, `denomination_norm` + index trigram GIN, lookup exact + flou).

## 2. Décisions validées

| # | Décision | Choix |
|---|----------|-------|
| Matching | Clé | **Cascade entreprise → personne** : SIREN/SIRET exact → raison sociale + CP/ville (trigram) → puis nom+prénom + ville (trigram) |
| Câblage | Points | **3** : (a) bouton/endpoint enrich live, (b) batch sur les 500 GMS (job `097ed558`), (c) auto dans le pipeline extraction (sync `leads_extract_inner` + sweeper bulk) |
| Périmètre | Fichiers | **Tous les fichiers contacts** `.xlsx` (B2C + B2B). Exclus : cadastre, scripts, contrats, factures, images |
| Numéros | Multi-valeur | **Garder tous les numéros** (standard / ligne directe / mobile / fixe) avec libellé + source ; jamais d'écrasement |
| Stockage | Lieu | Table `enrichment_contacts` dans `neuro_db` (à côté de SIRENE). Données du user, il est responsable de traitement |
| Ingestion | Techno | **Python** (`scripts/import_contacts.py`) — xlsx + encodages cassés + en-têtes variables. ETL offline, re-lançable |
| Lookup | Techno | **Rust** (`leads_contacts_db.rs` dans neuro-api), servi par l'API comme `leads_sirene.rs` |

## 3. Schéma — table `enrichment_contacts`

```sql
CREATE TABLE IF NOT EXISTS enrichment_contacts (
    id            BIGSERIAL PRIMARY KEY,
    source_file   TEXT NOT NULL,
    kind          TEXT NOT NULL,            -- 'b2b' | 'b2c'
    civilite      TEXT,
    nom           TEXT,
    prenom        TEXT,
    nom_norm      TEXT,                      -- lower+déaccent+compact (matching personne)
    prenom_norm   TEXT,
    societe       TEXT,
    societe_norm  TEXT,                      -- idem (matching entreprise, trigram)
    fonction      TEXT,
    siren         TEXT,                      -- 9 chiffres (texte, jamais float)
    siret         TEXT,                      -- 14 chiffres (texte, jamais float)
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
    extra         JSONB,                     -- colonnes spécifiques (travaux, chauffage, statut, op. télécom…)
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ec_societe_norm_trgm ON enrichment_contacts USING gin (societe_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_ec_nom_norm_trgm     ON enrichment_contacts USING gin (nom_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_ec_siren  ON enrichment_contacts (siren);
CREATE INDEX IF NOT EXISTS idx_ec_siret  ON enrichment_contacts (siret);
CREATE INDEX IF NOT EXISTS idx_ec_cp     ON enrichment_contacts (code_postal);
CREATE INDEX IF NOT EXISTS idx_ec_ville  ON enrichment_contacts (ville_norm);
```

Normalisation (réutiliser `leads_sirene::normalize_denomination` pour `*_norm` ; `leads_decision_makers::normalize_name` pour les noms). Téléphone : ne garder que les chiffres, **re-préfixer `0`** si 9 chiffres (les fichiers stockent souvent `682683405` = `0682683405`), gérer `+33`. **SIRET/SIREN : lire en TEXTE** (jamais float — `4,92375E+13` = perte de précision ; certaines valeurs source sont déjà corrompues, on les garde telles quelles et on flagge).

## 4. Mapping par fichier (ingestion)

Chaque fichier déclare un mapping `colonne_source → champ_normalisé`. Notes : `(mojibake)` = réparer l'encodage (latin-1↔utf-8) ; `(sans en-tête)` = mapping **positionnel** (1ʳᵉ ligne = données).

| Fichier | kind | Mapping |
|---|---|---|
| `33 mobile.xlsx` | b2c | genre→civilite, nom, prenom, adresse, ville, code_postal, mobile |
| `10024k proprios mobile.xlsx` (mojibake) | b2c | Civilité, Nom, Prénom, CP client→code_postal, dep, Ville client→ville, Tél. Domicile→tel_fixe, Tél. Mobile→mobile, Email, Travaux *→extra |
| `fichier iso.xlsx` (mojibake) | b2c | nom, prenom, rue→adresse, cp→code_postal, ville, tel-fixe→tel_fixe, tel-portable→mobile, mail→email, proprietaire/Chauffage/Surf */fiscal→extra |
| `bdd.xlsx` (feuille Télécom) | b2b | Prénom, Nom, Société→societe, Fonction, Email, Standard→tel_standard, Ligne directe→tel_direct, Portable→mobile, Commentaire/Statut→extra |
| `BDD Téléco.xlsx` (feuille Source 1) | b2b | Raison sociale→societe, Siret, code_postal, Rue→adresse, Ville, Département→dep, Civilité, Nom, Prénom, standard→tel_standard, Ligne Directe→tel_direct, Mobile→mobile, Email, Fonction, Client/Origine/Commentaire→extra |
| `base b2b courtier.xlsx` | b2b | nom→societe, adresse2→adresse, codepostal→code_postal, ville, tel1→tel_standard, naf, siret, responsabl→`responsable`(extra)+split nom/prenom, activite*→extra |
| `base b2b courtage.xlsx` (sans en-tête) | b2b | positionnel : c2→siret, c5→societe, c6+c7→adresse, c8→code_postal, c9→ville, c12→nom, c13→tel_standard ; **assert sur 1 ligne avant ingestion** |
| `Dep PRO 2 Juillet.xlsx` | b2b | Raison Sociale→societe, ADRESSE→adresse, CP→code_postal, VILLE→ville, Civilité, Nom, Prénom, Téléphone→tel_standard, Code NAF→naf, Activité/Rubrique/Siège→extra |
| `Dep TOTAL PRO Juillet.xlsx` (sans en-tête) | b2b | positionnel comme `base b2b courtage` (c2 siret, c5 societe, c6+c7 adresse, c8 cp, c9 ville, c11 email, c12 nom, c13 tel) |
| `Lead telecom Mars.xlsx` / `Lead telecom 25-03.xlsx` | b2b | Raison sociale→societe, Nom, Prénom, Fonction, Standard→tel_standard, Ligne directe→tel_direct, Mobile→mobile, Adresse, SIRET/SIREN→siret|siren, Email, Commentaires→extra |
| `fichier télécom .xlsx` | b2b | Raison Sociale→societe, Siren, Dep, Standard→tel_standard, Nom, Prénom, Ld→tel_direct, Mobile, N° Mobile/Op.*/Type Net→extra, Client→extra |
| `2025-06-19 - Nouvelle Recherche - …` (×3) | b2b | Siren, Siret, Dénomination→societe, Adresse, Code postal→code_postal, Code APE/NAF→naf, Téléphone→tel_standard, Représentant→nom, Enseigne/Site Web/Coordonnées→extra |

Le script logge par fichier : lignes lues, insérées, ignorées (vides), et **affiche un échantillon** pour valider les mappings positionnels.

## 5. Lookup (`leads_contacts_db.rs`)

```rust
pub struct ContactHit {
    pub nom: Option<String>, pub prenom: Option<String>,
    pub fonction: Option<String>, pub societe: Option<String>,
    pub siren: Option<String>, pub siret: Option<String>,
    pub phones: Vec<PhoneHit>,   // standard|direct|mobile|fixe, source = source_file
    pub email: Option<String>,
    pub kind: String, pub source_file: String, pub confidence: f32,
}
pub async fn lookup_by_company(pool, siren, siret, raison_sociale, cp, ville) -> Vec<ContactHit>;
pub async fn lookup_by_person(pool, nom, prenom, ville) -> Vec<ContactHit>;
pub async fn enrich_lookup(pool, lead) -> Vec<ContactHit>; // cascade company→person, dédup
```

- **Entreprise** : SIRET exact → SIREN exact → `societe_norm % $1 AND (code_postal=$cp OR ville_norm=$ville)` (trigram, `ORDER BY similarity DESC`, seuil ≥ 0.45).
- **Personne** : `nom_norm % $nom AND ville_norm=$ville` (+ prénom si présent).
- **Confiance** : SIRET/SIREN exact = 0.95 ; société trigram+CP/ville = 0.8 ; personne nom+ville = 0.6.
- **Multi-numéros** : un `PhoneHit` par numéro non vide (kind = `standard|direct_annuaire→direct|mobile|fixe`, source = `source_file`, confirmed = (exact match)). Dédup par numéro.
- Email rattaché au hit.

## 6. Câblage

1. **Endpoint/bouton** `POST /v2/leads/enrich-phone` : interroge `enrich_lookup` **d'abord** ; si vide, fallback annuaire existant (`find_director_phones`). Réponse étendue : `{ phones: PhoneHit[], contacts: ContactHit[] }` (tél **+ email + fonction**). Le drawer affiche les contacts trouvés + bouton « enregistrer » par numéro/email.
2. **Batch 500** : `scripts/enrich_gms_500.py` (ou requête SQL) — pour chaque lead du job `097ed558`, `enrich_lookup` → merge phones/email/contacts dans `leads.data` (mêmes règles, pas d'écrasement). Visible après ré-inject CRM.
3. **Auto-extraction** : appel `enrich_lookup` dans le bloc premium de `leads_extract_inner` (sync) et du `leads_export_sweeper` (bulk), mergé dans `contacts`/`phones` à côté du harvester existant.

## 7. RGPD & sécurité

Données du user (responsable de traitement). Table locale, **jamais exposée publiquement** (pas d'endpoint de dump). Provenance (`source_file`) conservée par enregistrement. Cf. [[linkedin-no-direct-scraping]] (enrichissement = données du user).

## 8. Tests

- Unitaires (Rust) : normalisation tél (`682683405`→`0682683405`, `+33…`), `enrich_lookup` cascade (mock pool) : SIRET exact > société trigram > personne ; dédup numéros.
- Ingestion (Python) : test sur 1 fichier à en-tête + 1 sans en-tête (assert colonnes), réparation mojibake (`Prï¿½nom`→`Prénom`).
- Intégration : insérer 2-3 lignes connues → lookup d'un lead correspondant renvoie tél+email attendus.

## 9. Cohérence & invariants

- 4-sources sync pour la réponse étendue (`contacts`) : router + utoipa + handler + `ra-api.ts` + rendu drawer.
- sync == async : `enrich_lookup` dans extract ET sweeper.
- Jamais d'écrasement de numéro ; tous gardés avec source.
- SIRET/SIREN toujours en texte (pas float).
- Ingestion re-lançable (idempotente ou TRUNCATE+reload par `source_file`).
- Pas de stub : ingestion + lookup + 3 câblages livrés ensemble.

## 10. Risques

- **Recouvrement faible** : tes bases (télécom/courtage/proprios) peuvent peu recouper les GMS du job 097ed558 → le batch 500 remplira peu, mais le moteur servira tous les futurs leads de tes verticaux. À mesurer (taux de match réel).
- **Qualité source** : SIRET en notation scientifique (corrompus), mobiles sans `0`, doublons inter-fichiers → normalisation + dédup obligatoires ; flagger les SIRET non-14-chiffres.
- **Fichiers sans en-tête** : mapping positionnel fragile → assert sur échantillon avant insertion.
