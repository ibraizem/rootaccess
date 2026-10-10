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

COMMENT ON TABLE  sirene_unite_legale                   IS 'Registre INSEE Stock Unité Légale — enrichissement Allax Lead V2 (premium).';
COMMENT ON COLUMN sirene_unite_legale.denomination_norm IS 'Dénomination normalisée (lower + unaccent + sans ponctuation/forme juridique) pour match trigram.';
COMMENT ON COLUMN sirene_unite_legale.etat_administratif IS 'A = entreprise active (seules les actives sont importées).';
