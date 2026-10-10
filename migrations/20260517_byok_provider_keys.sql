-- BYOK (Bring Your Own Key) — stockage des clés fournisseur tierces.
--
-- Permet aux users du tier BYOK d'apporter leur propre clé API (OpenAI,
-- Anthropic, Cerebras...) — RootAccess l'utilise pour router la requête,
-- ne facture que le routing fee (0,001 €/req au lieu du tarif Standard 0,0035 €
-- ou Pro 0,0045 €).
--
-- Sécurité :
--   - Clé chiffrée AES-256-GCM (cf. crates/neuro-api/src/byok/encryption.rs)
--   - Nonce 12 bytes random par clé (jamais réutilisé)
--   - Master encryption key chargée via env BYOK_ENCRYPTION_KEY (32 bytes hex)
--   - Si master key absente au boot : feature désactivée (pas d'INSERT possible)
--
-- Format colonnes chiffrement :
--   ciphertext  = clé API chiffrée (bytea)
--   nonce       = nonce AES-GCM 12 bytes (bytea)
--   algorithm   = 'AES-256-GCM' (text, pour futures rotations)
--   key_version = 1 (i32, pour rotation master key)

CREATE TABLE IF NOT EXISTS byok_provider_keys (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        TEXT NOT NULL,  -- 'cerebras' | 'openai' | 'anthropic'
    label           TEXT,           -- nom user-friendly optionnel (ex: "Mon compte perso")

    -- Chiffrement
    ciphertext      BYTEA NOT NULL,
    nonce           BYTEA NOT NULL,
    algorithm       TEXT NOT NULL DEFAULT 'AES-256-GCM',
    key_version     INTEGER NOT NULL DEFAULT 1,

    -- Métadonnées
    last_used_at    TIMESTAMPTZ,
    use_count       BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ,
    revoke_reason   TEXT
);

-- Lookup principal : per-user, per-provider — récupère la clé active la plus récente.
CREATE INDEX IF NOT EXISTS idx_byok_keys_user_provider
    ON byok_provider_keys (user_id, provider, revoked_at)
    WHERE revoked_at IS NULL;

-- Index pour la révocation par UUID.
CREATE INDEX IF NOT EXISTS idx_byok_keys_user_id
    ON byok_provider_keys (user_id);

-- Contrainte : un user ne peut avoir qu'UNE clé active par provider à la fois.
-- Les anciennes clés restent dans la table (audit trail) mais sont marquées revoked_at.
CREATE UNIQUE INDEX IF NOT EXISTS idx_byok_keys_user_provider_active
    ON byok_provider_keys (user_id, provider)
    WHERE revoked_at IS NULL;

COMMENT ON TABLE byok_provider_keys IS
    'Clés API tierces (BYOK) — chiffrées AES-256-GCM. Une seule clé active par (user, provider).';

COMMENT ON COLUMN byok_provider_keys.provider IS
    'Nom du provider en minuscules : cerebras, openai, anthropic.';

COMMENT ON COLUMN byok_provider_keys.ciphertext IS
    'Clé API user chiffrée avec BYOK_ENCRYPTION_KEY (env var, 32 bytes).';

COMMENT ON COLUMN byok_provider_keys.nonce IS
    'Nonce AES-GCM 12 bytes — généré random à chaque INSERT, jamais réutilisé.';

COMMENT ON COLUMN byok_provider_keys.revoked_at IS
    'NULL = clé active. Set au moment du DELETE (soft delete pour audit).';
