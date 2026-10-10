-- Jobs asynchrones pour /v1/maps/jobs — bulk scrape de N queries.
--
-- Modèle "fire and poll" :
--   1. POST /v1/maps/jobs {queries: [...]} → INSERT row status='pending', renvoie job_id.
--   2. Backend spawn tokio::task qui processe les queries séquentiellement et
--      UPDATE la row (progression, résultats partiels, status final).
--   3. Client polle GET /v1/maps/jobs/:id pour progress + results.
--
-- Pas de queue Redis V1 — la spawn task tokio + persistence Postgres suffit
-- pour des bulks <100 queries. V2 : extraire vers `neuro-worker` Redis Streams
-- pour vrai scaling horizontal multi-instance.

CREATE TABLE IF NOT EXISTS maps_jobs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id   UUID NOT NULL,
    -- Array JSON des queries (1-100 chars chacune, max 100 queries par job).
    queries         JSONB NOT NULL,
    -- Common params réutilisés pour toutes les queries du job.
    language        TEXT NOT NULL DEFAULT 'fr',
    limit_per_query INTEGER NOT NULL DEFAULT 20,
    -- Statut : pending | running | completed | failed | cancelled
    status          TEXT NOT NULL DEFAULT 'pending',
    -- Compteurs progress.
    total           INTEGER NOT NULL,
    completed       INTEGER NOT NULL DEFAULT 0,
    -- Résultats partiels — `results[i]` correspond à `queries[i]`.
    -- `results[i] = { count, pois, error? }`. Mis à jour à chaque query traitée.
    results         JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Coût cumulé en USD (somme des $0.005/POI).
    total_cost      DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_maps_jobs_owner ON maps_jobs(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_maps_jobs_status ON maps_jobs(status) WHERE status IN ('pending', 'running');

COMMENT ON TABLE maps_jobs IS 'Jobs bulk scrape Google Maps — processed via tokio::spawn worker.';
COMMENT ON COLUMN maps_jobs.results IS 'JSON array indexé sur queries[] — { count, pois, error?, latency_ms }.';
