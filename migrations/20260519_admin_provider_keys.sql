-- Migration : table pour les clés API providers remote chiffrées (admin only).
-- Réutilise BYOK encryption (AES-256-GCM avec `BYOK_ENCRYPTION_KEY`).
-- Distincte de `byok_provider_keys` (user-scoped) : ces clés sont globales,
-- visibles seulement par les admins, utilisées comme fallback quand un user
-- n'a pas configuré sa propre clé BYOK.

CREATE TABLE IF NOT EXISTS admin_provider_keys (
    provider       VARCHAR(32) PRIMARY KEY,  -- 'cerebras' | 'groq' | 'gemini' | 'openai' | 'anthropic'
    ciphertext     BYTEA NOT NULL,
    nonce          BYTEA NOT NULL,
    default_model  VARCHAR(128),             -- ex: 'qwen-3-235b-a22b-thinking-2507'
    last_test_at   TIMESTAMPTZ,
    last_test_ok   BOOLEAN,
    last_ping_ms   INTEGER,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE admin_provider_keys IS
    'Clés API providers remote chiffrées (admin only). Voir /admin/providers.';
