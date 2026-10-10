-- Migration : `leads.leads_job_id UUID NULL` — lien direct vers `leads_jobs.id`.
--
-- BUG fixé : le sweeper export et `leads_jobs_drill_handler` cherchaient
-- les leads via `leads.search_id = leads_jobs.id`. Mais le handler crée
-- un `search_id = Uuid::new_v4()` DISTINCT par sub-query (jamais égal à
-- `leads_jobs.id`). Le sweeper retournait toujours "aucun lead pour ce job"
-- → export auto cassé. Le drill retournait tous les leads de l'org créés
-- après le timestamp du job → fuite de leads entre jobs.
--
-- Fix : ajout d'une FK explicite `leads.leads_job_id`. Le worker l'écrit
-- depuis `SearchJob.leads_job_id` (déjà propagé via Redis Streams). Le
-- sweeper et le drill filtrent dessus.

ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS leads_job_id UUID
        REFERENCES leads_jobs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_leads_job_id
    ON leads(leads_job_id, created_at DESC)
    WHERE leads_job_id IS NOT NULL;

COMMENT ON COLUMN leads.leads_job_id IS 'FK vers leads_jobs.id pour les leads issus d''un job bulk async. NULL pour /v1/leads/extract sync.';
