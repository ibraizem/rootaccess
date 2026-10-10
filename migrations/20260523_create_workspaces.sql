-- Migration : table `workspaces` — abstractions "Brain" Allax Research.
--
-- Un workspace est une collection logique :
--   - 0..N documents/vidéos ingérés (chunkés + embeddés dans `corpus_chunks`),
--     attachés à un corpus dédié au workspace (`corpus_id`).
--   - 0..N research_sessions (queries deep search) — voir migration séparée.
--
-- Idempotent : safe à re-run.

CREATE TABLE IF NOT EXISTS workspaces (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    owner_user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    description       TEXT,
    -- Corpus dédié au workspace. Créé lazy à la première ingestion.
    corpus_id         UUID REFERENCES corpora(id) ON DELETE SET NULL,
    settings          JSONB NOT NULL DEFAULT '{}'::jsonb,
    document_count    INTEGER NOT NULL DEFAULT 0,
    search_count      INTEGER NOT NULL DEFAULT 0,
    last_used_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_workspaces_org    ON workspaces(organization_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_owner  ON workspaces(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_workspaces_corpus ON workspaces(corpus_id) WHERE corpus_id IS NOT NULL;

COMMENT ON TABLE  workspaces                IS 'Allax Research — Brain workspaces (collections logiques de documents/vidéos + sessions).';
COMMENT ON COLUMN workspaces.corpus_id      IS 'Corpus RAG dédié, créé lazy à la 1re ingestion. NULL tant que vide.';
COMMENT ON COLUMN workspaces.settings       IS 'JSONB libre : { default_depth: "balanced", auto_include_web: true, ... }.';
COMMENT ON COLUMN workspaces.document_count IS 'Cache du nombre de documents/vidéos ingérés (mis à jour à chaque ingest).';
COMMENT ON COLUMN workspaces.search_count   IS 'Cache du nombre de research_sessions exécutées dans ce workspace.';
