-- Migration: Create models table for persistent storage
-- 20260223_create_models_table.sql

CREATE TYPE model_status AS ENUM ('importing', 'converting', 'ready', 'failed');

CREATE TABLE IF NOT EXISTS models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    target TEXT NOT NULL, -- 'main' | 'draft'
    quantization TEXT NOT NULL,
    base_path TEXT NOT NULL,
    aic_path TEXT NOT NULL,
    config_path TEXT NOT NULL,
    tokenizer_path TEXT NOT NULL,
    status model_status NOT NULL DEFAULT 'importing',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index pour recherche rapide par nom/status
CREATE INDEX IF NOT EXISTS idx_models_name ON models(name);
CREATE INDEX IF NOT EXISTS idx_models_status ON models(status);

-- Trigger pour updated_at (supposant que la fonction existe déjà dans le schema init)
-- Si elle n'existe pas, on l'ajoute.
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_models_updated_at
    BEFORE UPDATE ON models
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
