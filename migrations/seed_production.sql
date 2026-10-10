-- SOTA V10 PRODUCTION SEED
-- Ce script initialise les tables et un utilisateur admin de test.

-- 1. Table api_keys
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Default Key',
    secret_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ,
    rate_limit_rpm INT DEFAULT 60
);

-- 2. Organisation par défaut
-- On inclut TOUTES les colonnes NOT NULL détectées
INSERT INTO organizations (
    id, name, slug, subscription_tier, 
    credits_remaining, credits_total, 
    created_at, updated_at
)
VALUES (
    '00000000-0000-0000-0000-000000000001', 
    'Default Org', 
    'default-org', 
    'free', 
    1000, 
    1000, 
    NOW(), 
    NOW()
)
ON CONFLICT (id) DO UPDATE SET 
    updated_at = NOW();

-- 3. Admin User
-- On s'assure que toutes les colonnes NOT NULL sont remplies
INSERT INTO users (
    id, email, password_hash, 
    organization_id, 
    created_at, updated_at, 
    role, credits
)
VALUES (
    gen_random_uuid(),
    'admin@neuro.api', 
    '$argon2id$v=19$m=19456,t=2,p=1$C6+UfPqG6E6WvB7v7Wk...', -- Hash de "password"
    '00000000-0000-0000-0000-000000000001',
    NOW(),
    NOW(),
    'admin',
    2000.00
)
ON CONFLICT (email) DO UPDATE SET 
    role = 'admin', 
    credits = 2000.00,
    updated_at = NOW(),
    organization_id = EXCLUDED.organization_id;

-- 4. Clé API pour cet admin
INSERT INTO api_keys (user_id, name, secret_key, status)
SELECT id, 'Master Key', 'nk_live_' || replace(gen_random_uuid()::text, '-', ''), 'active'
FROM users WHERE email = 'admin@neuro.api'
ON CONFLICT (secret_key) DO NOTHING;

-- 5. Permissions (si nécessaire)
GRANT ALL PRIVILEGES ON TABLE api_keys TO public;
