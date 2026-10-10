-- Migration : table `solar_jobs` — bulk async Solar Intelligence.
--
-- Pattern identique à `leads_jobs` (cf. 20260520_create_leads_tables.sql) : un
-- job parent agrège N items (un par toiture/lead), publiés un par un sur le
-- stream Redis `neuro:solar:estimate`. Le `neuro-worker` consomme ce stream,
-- appelle `neuro_lib::solar::estimate(...)` par item, et patche les compteurs
-- (`completed`, `results[i]`, status final) via jsonb_set.
--
-- Types de colonnes : `organization_id` / `user_id` sont en TEXT (et NON UUID)
-- pour matcher l'état post-migration `20260524_uuid_to_text.sql` qui a converti
-- organizations.id, users.id et tous leurs FK en TEXT (cuid Allax CRM
-- better-auth). Le handler bind `claims.organization_id` (String) ⇒ TEXT.
--
-- Idempotente : CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS solar_jobs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
    -- items[i] = SolarBatchItem { lead_id, lat?, lon?, address?, surface_m2?, peak_kwc? }.
    items             JSONB NOT NULL,
    total             INT NOT NULL,
    completed         INT NOT NULL DEFAULT 0,
    -- results[i] = SolarJobItemResult { lead_id, status, error?, estimate? }.
    results           JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_cost        DOUBLE PRECISION NOT NULL DEFAULT 0,
    status            TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_solar_jobs_org    ON solar_jobs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_solar_jobs_status ON solar_jobs(status) WHERE status IN ('pending', 'running');

COMMENT ON TABLE  solar_jobs         IS 'Jobs bulk Solar Intelligence — XADD vers neuro-worker stream "neuro:solar:estimate".';
COMMENT ON COLUMN solar_jobs.items   IS 'Array SolarBatchItem : { lead_id, lat?, lon?, address?, surface_m2?, peak_kwc? }.';
COMMENT ON COLUMN solar_jobs.results IS 'Array SolarJobItemResult : { lead_id, status, error?, estimate? }.';
