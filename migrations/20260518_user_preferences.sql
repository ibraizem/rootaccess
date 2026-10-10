-- User preferences — défauts comportementaux par user, lus à chaque requête API
-- (avec cache Moka 60s côté serveur pour éviter le SELECT par appel).
--
-- Premier champ : `answer_depth` (Rapide / Équilibré / Profonde) — détermine le
-- pipeline de /v1/answer si la requête n'override pas via `depth` explicite.
--
-- Extension future : la colonne `extra` JSONB est prévue pour héberger les
-- prefs des autres endpoints (crawl.depth_default, scrape.format_default,
-- embed.model_default, …) sans nouvelle migration à chaque ajout.

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,

    -- /v1/answer — profondeur de recherche par défaut
    answer_depth TEXT NOT NULL DEFAULT 'balanced'
        CHECK (answer_depth IN ('fast', 'balanced', 'deep')),

    -- Préférences additionnelles (futurs endpoints) — clé-valeur libre.
    extra        JSONB NOT NULL DEFAULT '{}',

    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE user_preferences IS
    'Défauts comportementaux par user pour les APIs (answer_depth + extra JSONB extensible).';

COMMENT ON COLUMN user_preferences.answer_depth IS
    'fast (1 query, 3 sources, ~1.5-2s) | balanced (1 query, 5 sources, ~2-3s) | deep (decompose 5-8 sub-queries, 5-10 src/sub, 2 rounds gap-check, ~15-25s).';

COMMENT ON COLUMN user_preferences.extra IS
    'Slot extensible pour les prefs des autres endpoints — ne nécessite pas de migration à chaque ajout.';
