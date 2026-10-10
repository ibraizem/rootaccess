-- Migration: Corriger table api_logs pour aligner avec le code SQLx
-- Date: 2026-02-22

-- Renommer org_id → organization_id pour cohérence avec le code
ALTER TABLE api_logs
    RENAME COLUMN org_id TO organization_id;

-- Ajouter colonnes manquantes
ALTER TABLE api_logs
    ADD COLUMN IF NOT EXISTS input_tokens INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS output_tokens INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cost FLOAT DEFAULT 0.0;

-- Supprimer colonne inutile (method n'est pas utilisée)
ALTER TABLE api_logs
    DROP COLUMN IF EXISTS method;

-- Ajouter contrainte de clé étrangère vers api_keys si absent
ALTER TABLE api_logs
    ADD CONSTRAINT IF NOT EXISTS fk_api_logs_api_key
    FOREIGN KEY (api_key_id) REFERENCES api_keys(id) ON DELETE SET NULL;

-- Ajouter contrainte vers organizations
ALTER TABLE api_logs
    ADD CONSTRAINT IF NOT EXISTS fk_api_logs_organization
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;
