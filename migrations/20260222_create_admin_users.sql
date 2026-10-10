-- Migration: Créer table admin_users pour gestion flexible des administrateurs
-- Date: 2026-02-22

CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index pour recherche rapide
CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);

-- Seed initial: ajouter l'admin par défaut
INSERT INTO admin_users (email) VALUES ('ibrahim@devlink-call.com')
ON CONFLICT (email) DO NOTHING;
