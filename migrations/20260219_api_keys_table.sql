CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT 'Default Key',
    secret_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'revoked'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ,
    rate_limit_rpm INT DEFAULT 60
);

CREATE INDEX idx_api_keys_user ON api_keys(user_id);
CREATE INDEX idx_api_keys_secret ON api_keys(secret_key);

-- Migration "Best Effort" des clés existantes
INSERT INTO api_keys (user_id, secret_key, name)
SELECT id, api_key, 'Legacy Key' FROM users WHERE api_key IS NOT NULL AND api_key != '';
