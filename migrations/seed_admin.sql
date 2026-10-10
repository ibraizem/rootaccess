-- 1. Créer la table api_keys si pas encore fait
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

CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_secret ON api_keys(secret_key);

-- 2. Ajouter la colonne role 'admin' si nécessaire
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

-- 3. Insérer un utilisateur Admin de test
-- Note: On fournit organization_id NULL car la colonne est devenue nullable via la commande précédente du user
-- On fournit created_at et updated_at car ils sont NOT NULL
INSERT INTO users (id, email, password_hash, role, credits, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    'admin@neuro.api', 
    '$argon2id$v=19$m=19456,t=2,p=1$C6+... (Hash de "password")', 
    'admin',
    2000.00,
    NOW(),
    NOW()
)
ON CONFLICT (email) DO UPDATE SET 
    role = 'admin', 
    credits = 2000.00,
    updated_at = NOW();

-- 4. Créer une clé API pour cet admin
INSERT INTO api_keys (user_id, name, secret_key, status)
SELECT id, 'Master Key', 'nk_live_' || replace(gen_random_uuid()::text, '-', ''), 'active'
FROM users WHERE email = 'admin@neuro.api'
ON CONFLICT (secret_key) DO NOTHING;
