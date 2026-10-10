-- Conversations multi-tours persistantes pour le playground WebSocket.
--
-- Modèle : 1 conversation = 1 session de questions/réponses successives.
-- Le premier `start` crée la conversation, chaque `follow_up` append un turn.
-- La table `answers` (permalinks individuels /r/:slug) reste pour la
-- compatibilité ; les nouveaux turns y sont aussi insérés via store_answer
-- pour conserver les permalinks unitaires. La table `conversation_turns`
-- ajoute la dimension thread (turn_index ordonné, FK vers conversations).

CREATE TABLE IF NOT EXISTS conversations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE,
    owner_user_id   UUID,
    -- Titre auto-généré depuis la première query (tronqué à 120 chars).
    title           TEXT NOT NULL,
    -- Snapshot du modèle initial pour cohérence display dans les listings.
    initial_model   TEXT,
    privacy         TEXT NOT NULL DEFAULT 'public',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    turn_count      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS conversation_turns (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    -- Ordinal du tour dans la conversation (0 = premier).
    turn_index      INTEGER NOT NULL,
    query           TEXT NOT NULL,
    answer_md       TEXT NOT NULL,
    sources         JSONB NOT NULL DEFAULT '[]'::jsonb,
    model           TEXT,
    provider        TEXT,
    latency_ms      INTEGER,
    -- `is_follow_up` = true si le tour vient d'un `follow_up` WS, false sinon.
    is_follow_up    BOOLEAN NOT NULL DEFAULT false,
    reused_sources  BOOLEAN NOT NULL DEFAULT false,
    -- Slug du permalink unitaire associé (référence vers `answers.slug`).
    -- Permet de naviguer Conversation ↔ Permalink individuel.
    answer_slug     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (conversation_id, turn_index)
);

CREATE INDEX IF NOT EXISTS idx_conversations_slug ON conversations(slug);
CREATE INDEX IF NOT EXISTS idx_conversations_owner_updated ON conversations(owner_user_id, updated_at DESC) WHERE owner_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_conv_turns_conv_idx ON conversation_turns(conversation_id, turn_index);

COMMENT ON TABLE conversations IS 'Thread multi-tours du WebSocket /v1/answer/ws — rendu par GET /c/:slug.';
COMMENT ON TABLE conversation_turns IS 'Chaque tour user/answer d''une conversation. Ordonné par turn_index.';
