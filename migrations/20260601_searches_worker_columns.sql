-- Migration : colonnes manquantes sur `searches` attendues par neuro-worker.
--
-- Le worker (`crates/neuro-worker/src/jobs.rs`) écrit :
--   UPDATE searches SET status='completed', total_leads_found=$1, completed_at=NOW() ...
--   UPDATE searches SET status='retrying', retry_count=$1 ...
-- Ces colonnes n'existaient pas dans le schéma déployé (dérive migration↔code) →
-- chaque job bulk échouait à la persistance APRÈS l'insert des leads, donc
-- `leads_jobs.completed` n'était jamais incrémenté (UI figée à 0/N).
--
-- Idempotent : safe à re-run.

ALTER TABLE searches ADD COLUMN IF NOT EXISTS total_leads_found INTEGER DEFAULT 0;
ALTER TABLE searches ADD COLUMN IF NOT EXISTS completed_at      TIMESTAMPTZ;
ALTER TABLE searches ADD COLUMN IF NOT EXISTS retry_count       INTEGER DEFAULT 0;

COMMENT ON COLUMN searches.total_leads_found IS 'Nb de leads extraits par le worker pour cette recherche (bulk job).';
COMMENT ON COLUMN searches.completed_at       IS 'Horodatage de complétion du traitement worker.';
COMMENT ON COLUMN searches.retry_count        IS 'Nb de tentatives worker (cap 3) en cas d''échec transitoire.';
