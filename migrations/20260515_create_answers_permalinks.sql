-- Permalinks publics pour les réponses /v1/answer (Perplexity-style /r/:slug).
--
-- Chaque réponse mode JSON est persistée avec un slug court (uuid raccourci).
-- Le endpoint GET /r/:slug rend la page HTML côté serveur — utile pour SEO,
-- viralité (partage social), et debug / inspection d'usage.
--
-- Pas de relation FK vers users : les permalinks sont publics par défaut.
-- Une colonne owner_user_id existe pour future privatisation (privacy=private).

CREATE TABLE IF NOT EXISTS answers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE,
    query           TEXT NOT NULL,
    answer_md       TEXT NOT NULL,
    sources         JSONB NOT NULL DEFAULT '[]'::jsonb,
    model           TEXT,
    provider        TEXT,
    latency_ms      INTEGER,
    owner_user_id   UUID,
    privacy         TEXT NOT NULL DEFAULT 'public',  -- 'public' | 'unlisted' | 'private'
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_answers_slug ON answers(slug);
CREATE INDEX IF NOT EXISTS idx_answers_created ON answers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_answers_owner ON answers(owner_user_id) WHERE owner_user_id IS NOT NULL;

COMMENT ON TABLE answers IS 'Permalinks publics des réponses /v1/answer — rendus par GET /r/:slug.';
COMMENT ON COLUMN answers.privacy IS 'public = indexé/partageable ; unlisted = accessible URL seulement ; private = owner_user_id requis.';
