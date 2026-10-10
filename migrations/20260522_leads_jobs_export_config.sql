-- Migration : `leads_jobs` reçoit 3 colonnes nullables pour push connector
-- post-traitement (sweeper neuro-api).
--
-- Quand un user crée un job via POST /v1/leads/jobs avec `export_to: { ... }`,
-- on persiste la config ici. Une fois `status='completed'`, le sweeper background
-- détecte `export_config IS NOT NULL AND export_pushed_at IS NULL`,
-- exécute `connectors::push(...)` avec les leads collectés, et update
-- `export_pushed_at` (ou `export_error` si KO).

ALTER TABLE leads_jobs
    ADD COLUMN IF NOT EXISTS export_config   JSONB,
    ADD COLUMN IF NOT EXISTS export_pushed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS export_error    TEXT;

-- Index partiel pour le sweeper : trouve rapidement les jobs à pousser.
CREATE INDEX IF NOT EXISTS idx_leads_jobs_export_pending
    ON leads_jobs(updated_at DESC)
    WHERE status = 'completed'
      AND export_config IS NOT NULL
      AND export_pushed_at IS NULL;

COMMENT ON COLUMN leads_jobs.export_config    IS 'JSONB { connector_id: UUID, format?: Format, filename?: String } — push automatique à la fin du job.';
COMMENT ON COLUMN leads_jobs.export_pushed_at IS 'Timestamp du push réussi (NULL = en attente ou KO).';
COMMENT ON COLUMN leads_jobs.export_error     IS 'Message erreur si le dernier push a échoué. NULL = jamais essayé OU succès.';
