-- Migration : table `monitor_jobs` — trigger-based monitoring.
--
-- Un monitor job poll un endpoint RootAccess à intervalle régulier (search /
-- scrape / map / crawl) et déclenche un webhook quand un changement est
-- détecté par rapport à la dernière exécution.
--
-- Le worker scheduler n'est pas livré dans cette migration : seul le schéma
-- + les endpoints CRUD le sont. Le worker tokio sera ajouté dans une session
-- dédiée (cf. handlers/monitor.rs::TODO).

CREATE TABLE IF NOT EXISTS monitor_jobs (
    id                 UUID PRIMARY KEY,
    organization_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Quoi monitorer
    kind               TEXT NOT NULL CHECK (kind IN ('search', 'scrape', 'map', 'crawl', 'answer')),
    query              TEXT NOT NULL,                  -- Query (search/answer) OR URL (scrape/map/crawl)
    params             JSONB NOT NULL DEFAULT '{}'::jsonb, -- Endpoint params (search_type, recency, keywords, etc.)

    -- Cadence
    frequency_minutes  INTEGER NOT NULL CHECK (frequency_minutes >= 5 AND frequency_minutes <= 1440),
    -- 5 minutes minimum, 24 h maximum

    -- Webhook delivery
    webhook_url        TEXT NOT NULL,
    webhook_secret     TEXT,                            -- Optional HMAC secret for X-RootAccess-Signature

    -- Detection condition (JSONLogic-style expression, evaluated against the
    -- diff between this run and last_state). Empty/null = fire on ANY change.
    condition          TEXT,

    -- État opérationnel
    status             TEXT NOT NULL DEFAULT 'active'   -- 'active' | 'paused' | 'errored'
        CHECK (status IN ('active', 'paused', 'errored')),
    last_check_at      TIMESTAMPTZ,
    last_fired_at      TIMESTAMPTZ,
    last_error         TEXT,
    last_state         JSONB,                           -- Snapshot of the most recent result (used for diff)
    fire_count         INTEGER NOT NULL DEFAULT 0,

    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_monitor_jobs_org      ON monitor_jobs(organization_id);
CREATE INDEX IF NOT EXISTS idx_monitor_jobs_user     ON monitor_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_monitor_jobs_status   ON monitor_jobs(status);
-- Index pour le worker scheduler : prochain job à faire tourner.
CREATE INDEX IF NOT EXISTS idx_monitor_jobs_next_check
    ON monitor_jobs(last_check_at NULLS FIRST)
    WHERE status = 'active';
