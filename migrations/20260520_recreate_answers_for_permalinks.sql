-- Aligne la table `answers` sur le schéma attendu par handlers::permalink +
-- handlers::answer (mode stream qui call store_answer).
--
-- Contexte : `000_safe_init.sql` (legacy) crée une table `answers` avec un
-- schéma incompatible (organization_id NOT NULL, response/model_used/status/...)
-- et `20260515_create_answers_permalinks.sql` est un CREATE TABLE IF NOT EXISTS
-- → silencieusement skip car la table existait déjà avec le mauvais schéma.
-- D'où le bug runtime "column slug of relation answers does not exist".
--
-- Solution : DROP + recreate. Safe en dev (table vide). En prod, faudra
-- migrer les données via un script séparé si applicable.

DROP TABLE IF EXISTS answers CASCADE;

CREATE TABLE answers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE,
    query           TEXT NOT NULL,
    answer_md       TEXT NOT NULL,
    sources         JSONB NOT NULL DEFAULT '[]'::jsonb,
    model           TEXT,
    provider        TEXT,
    latency_ms      INTEGER,
    owner_user_id   UUID,
    privacy         TEXT NOT NULL DEFAULT 'public',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_answers_slug ON answers(slug);
CREATE INDEX idx_answers_created ON answers(created_at DESC);
CREATE INDEX idx_answers_owner ON answers(owner_user_id)
    WHERE owner_user_id IS NOT NULL;

COMMENT ON TABLE answers IS
    'Permalinks publics des réponses /v1/answer — rendus par GET /r/:slug.';
COMMENT ON COLUMN answers.privacy IS
    'public = indexé/partageable ; unlisted = URL seule ; private = owner_user_id requis.';
