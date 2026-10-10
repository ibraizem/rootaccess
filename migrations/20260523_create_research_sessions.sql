-- Migration : table `research_sessions` — historique deep search dans un workspace.
--
-- Chaque appel à `POST /v1/workspaces/:id/search` produit une row ici.
-- Persiste : query, depth, answer (markdown), sources (JSONB), coût, durée.
--
-- Cascade DELETE depuis workspaces.

CREATE TABLE IF NOT EXISTS research_sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id      UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query             TEXT NOT NULL,
    depth             TEXT NOT NULL DEFAULT 'balanced',  -- fast | balanced | deep
    answer            TEXT,                              -- markdown produit, NULL si pending
    sources           JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{ url?, chunk_id?, title, snippet, source: 'web'|'corpus' }, ...]
    include_web       BOOLEAN NOT NULL DEFAULT TRUE,
    cost              DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    duration_ms       INTEGER,
    status            TEXT NOT NULL DEFAULT 'completed', -- pending | completed | failed
    error             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_sessions_workspace  ON research_sessions(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_research_sessions_org_user   ON research_sessions(organization_id, user_id);

COMMENT ON TABLE  research_sessions          IS 'Historique des deep searches dans un workspace Allax Research.';
COMMENT ON COLUMN research_sessions.depth    IS 'Niveau de fan-out : fast / balanced / deep. Détermine le coût et la latence.';
COMMENT ON COLUMN research_sessions.sources  IS 'Sources citées : array d''objets { kind, url?, chunk_id?, title, snippet, score }.';
