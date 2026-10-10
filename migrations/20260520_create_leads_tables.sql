-- Migration : tables `leads` + `leads_jobs` + enum `lead_status`.
--
-- Comble le trou existant : le worker `neuro-worker` exécute déjà
-- `INSERT INTO leads (...)` (cf. crates/neuro-worker/src/jobs.rs:319) mais la
-- table n'avait jamais été créée par les migrations passées. On la matérialise
-- ici et on ajoute `leads_jobs` (pattern `maps_jobs`) pour le bulk async exposé
-- via `POST /v1/leads/jobs`.

-- Enum `lead_status` mirror de `neuro-models::entities::LeadStatus`
DO $$ BEGIN
    CREATE TYPE lead_status AS ENUM ('new', 'contacted', 'qualified', 'disqualified');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Table `leads` — un contact par row.
-- `search_id` peut référencer `searches.id` (worker batch historique) OU
-- `leads_jobs.id` (nouveau bulk async). Pas de FK stricte pour garder la
-- flexibilité d'origines multiples.
CREATE TABLE IF NOT EXISTS leads (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    search_id         UUID NOT NULL,
    source_url        TEXT NOT NULL,
    -- LeadData JSONB : name, email, phone, siret, siren, address, website,
    -- activity_code, activity_label, social_links, extracted_technologies, ...
    data              JSONB NOT NULL,
    status            lead_status NOT NULL DEFAULT 'new',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_org           ON leads(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_search        ON leads(search_id);
CREATE INDEX IF NOT EXISTS idx_leads_email
    ON leads ((data->>'email'))
    WHERE data->>'email' IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_data_gin      ON leads USING gin(data);

COMMENT ON TABLE  leads             IS 'Contacts extraits par neuro-worker ou /v1/leads/extract. JSONB flexible cf. LeadData.';
COMMENT ON COLUMN leads.search_id   IS 'UUID du job parent (searches.id ou leads_jobs.id) — pas de FK stricte.';
COMMENT ON COLUMN leads.data        IS 'LeadData JSONB — email, phone, siret, siren, address, social_links, technologies, ...';

-- Table `leads_jobs` — bulk async (pattern maps_jobs).
CREATE TABLE IF NOT EXISTS leads_jobs (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id        UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id                UUID REFERENCES users(id) ON DELETE SET NULL,
    -- Array JSON des queries : [{query, city?, activity?}].
    queries                JSONB NOT NULL,
    -- Optionnel : liste de domaines pré-calculée (mode "extract bulk" plutôt que "discover+extract").
    domains                JSONB,
    max_leads_per_query    INTEGER NOT NULL DEFAULT 20,
    language               TEXT NOT NULL DEFAULT 'fr',
    status                 TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    total                  INTEGER NOT NULL,
    completed              INTEGER NOT NULL DEFAULT 0,
    -- results[i] = { query, contacts_count, latency_ms, error? } — aperçu rapide.
    -- Les leads complets sont dans `leads` (JOIN sur leads.search_id = leads_jobs.id).
    results                JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_cost             DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at           TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_leads_jobs_org      ON leads_jobs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_jobs_status   ON leads_jobs(status) WHERE status IN ('pending', 'running');

COMMENT ON TABLE  leads_jobs           IS 'Jobs bulk lead-gen — XADD vers neuro-worker stream "neuro:lead-gen:search".';
COMMENT ON COLUMN leads_jobs.results   IS 'Aperçu par query : { query, contacts_count, latency_ms, error?, started_at?, finished_at? }.';

-- Étendre le CHECK constraint de monitor_jobs pour accepter kind = 'leads'.
-- Permet de réutiliser /v1/monitor avec kind='leads' pour des re-runs périodiques.
ALTER TABLE monitor_jobs DROP CONSTRAINT IF EXISTS monitor_jobs_kind_check;
ALTER TABLE monitor_jobs ADD  CONSTRAINT monitor_jobs_kind_check
    CHECK (kind IN ('search', 'scrape', 'map', 'crawl', 'answer', 'leads'));
