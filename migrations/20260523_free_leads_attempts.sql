-- Migration : table `free_leads_attempts` — audit du free tool LP (3 leads gratuits).
--
-- Le endpoint POST /public/leads/sample applique 3 gates Redis :
--   - free_leads:fp:{sha256(fingerprint)}       TTL 24h, max 1 hit
--   - free_leads:email:{sha256(email)}          TTL 7d, max 1 hit
--   - free_leads:ip:{ip}                        TTL 2h, max 3 hits
--
-- Cette table garde un audit persistant pour analytics (conversion rate, abus
-- détection, geo distribution). Redis = enforcement runtime, Postgres = histoire.

CREATE TABLE IF NOT EXISTS free_leads_attempts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_hash      BYTEA NOT NULL,                              -- sha256(email_lowercase), 32 bytes
    fp_hash         BYTEA NOT NULL,                              -- sha256(fingerprint), 32 bytes
    ip              TEXT,
    cookie_id       UUID,
    industry        TEXT NOT NULL,
    location        TEXT,
    status          TEXT NOT NULL,                               -- 'ok' | 'fp_exhausted' | 'email_exhausted' | 'ip_exhausted' | 'pipeline_failed'
    leads_returned  INTEGER NOT NULL DEFAULT 0,
    welcome_sent    BOOLEAN NOT NULL DEFAULT FALSE,
    user_agent      TEXT,
    referer         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_free_leads_email  ON free_leads_attempts(email_hash);
CREATE INDEX IF NOT EXISTS idx_free_leads_fp     ON free_leads_attempts(fp_hash);
CREATE INDEX IF NOT EXISTS idx_free_leads_ip     ON free_leads_attempts(ip) WHERE ip IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_free_leads_created ON free_leads_attempts(created_at DESC);

COMMENT ON TABLE  free_leads_attempts            IS 'Audit du free tool LP Allax (3 leads gratuits). Redis = runtime gate, Postgres = histoire pour analytics.';
COMMENT ON COLUMN free_leads_attempts.status     IS 'ok / fp_exhausted / email_exhausted / ip_exhausted / pipeline_failed.';
