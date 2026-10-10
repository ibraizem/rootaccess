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
