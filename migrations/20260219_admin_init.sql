-- Migration SOTA V10 : Admin & Logs
-- A exécuter sur la base de données PostgreSQL

-- 1. Ajout du rôle utilisateur (défaut 'user')
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

-- 2. Création de la table de logs API
CREATE TABLE IF NOT EXISTS api_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    org_id UUID REFERENCES organizations(id),
    endpoint TEXT NOT NULL,
    method TEXT NOT NULL,
    status_code INT NOT NULL,
    latency_ms INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Index pour performance dashboard
CREATE INDEX IF NOT EXISTS idx_api_logs_org ON api_logs(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_user ON api_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_created_at ON api_logs(created_at DESC);

-- 4. Admin par défaut (Optionnel - à éditer avec un vrai user_id si besoin)
-- UPDATE users SET role = 'admin' WHERE email = 'votre@email.com';
