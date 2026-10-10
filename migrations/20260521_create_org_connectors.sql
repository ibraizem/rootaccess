-- Migration : table `org_connectors` — destinations d'export configurables
-- par l'organisation pour les endpoints async (`/v1/leads/jobs`, `/v1/maps/jobs`,
-- `/v1/crawl/stream`, etc.).
--
-- Une fois un job terminé, le worker pousse les résultats (CSV, JSON, JSONL)
-- vers le connector désigné via `connectors::push(...)`. Le user n'a plus
-- besoin de poller `/v1/leads/jobs/:id/leads` puis de scripter `curl → S3`.
--
-- Types supportés :
--   - s3        : AWS S3 (region, bucket, prefix, access_key, secret_key)
--   - gcs       : Google Cloud Storage (bucket, prefix, service_account_json)
--   - sheets    : Google Sheets (spreadsheet_id, sheet_name, service_account_json)
--   - supabase  : Supabase Storage (project_url, service_role_key, bucket, prefix)
--   - webhook   : POST HTTP simple (url, optional Authorization header)
--
-- Les credentials sont CHIFFRÉS via la `BYOK_ENCRYPTION_KEY` master (AES-256-GCM)
-- avant insertion. Le caller ne décrypte qu'au moment du push. Cf. crate
-- `byok::encryption` pour le pattern (réutilisé tel quel).

DO $$ BEGIN
    CREATE TYPE connector_kind AS ENUM ('s3', 'gcs', 'sheets', 'supabase', 'webhook');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS org_connectors (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    -- Nom user-friendly (ex: "Production S3 bucket", "Sales team Sheets").
    name                TEXT NOT NULL,
    kind                connector_kind NOT NULL,

    -- Config NON-secrète (bucket, region, prefix, url, sheet_name, etc.).
    -- JSONB pour rester souple selon kind.
    config              JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Credentials CHIFFRÉS (AES-256-GCM via BYOK_ENCRYPTION_KEY). Format :
    -- base64(nonce_12bytes || ciphertext || tag_16bytes). Décrypté uniquement
    -- au moment du push. NULL si kind=webhook sans auth.
    credentials_cipher  TEXT,

    -- Format de sortie par défaut quand un job pousse vers ce connector.
    default_format      TEXT NOT NULL DEFAULT 'jsonl'
        CHECK (default_format IN ('csv', 'json', 'jsonl', 'parquet')),

    -- Activé / désactivé (le user peut pause sans supprimer).
    enabled             BOOLEAN NOT NULL DEFAULT true,

    -- Dernier test de connexion (succès) + dernier push (peut être en erreur).
    last_test_at        TIMESTAMPTZ,
    last_test_ok        BOOLEAN,
    last_test_error     TEXT,
    last_push_at        TIMESTAMPTZ,
    push_count          INTEGER NOT NULL DEFAULT 0,

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Unique (org, name) pour éviter les doublons "S3 prod" × 2.
    CONSTRAINT uq_org_connector_name UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_org_connectors_org      ON org_connectors(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_connectors_kind     ON org_connectors(kind);
CREATE INDEX IF NOT EXISTS idx_org_connectors_enabled  ON org_connectors(enabled) WHERE enabled = true;

COMMENT ON TABLE  org_connectors                   IS 'Destinations d''export config par org. Réutilisé par /v1/leads/jobs, /v1/maps/jobs, /v1/crawl/stream.';
COMMENT ON COLUMN org_connectors.config            IS 'Config non-secrète JSONB. Schéma dépend de kind. Cf. crate `connectors`.';
COMMENT ON COLUMN org_connectors.credentials_cipher IS 'AES-256-GCM avec BYOK master key. base64(nonce || ct || tag). NULL si pas de creds.';

-- Table d'historique des pushes — utile pour debug + retry idempotent.
CREATE TABLE IF NOT EXISTS connector_push_log (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connector_id        UUID NOT NULL REFERENCES org_connectors(id) ON DELETE CASCADE,
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    -- Job qui a déclenché le push (leads_jobs.id, maps_jobs.id, ...). Pas de FK
    -- stricte car peut référencer plusieurs tables.
    job_id              UUID,
    job_kind            TEXT NOT NULL, -- 'leads', 'maps', 'crawl', 'manual_test', ...
    bytes_written       BIGINT NOT NULL DEFAULT 0,
    record_count        INTEGER NOT NULL DEFAULT 0,
    format              TEXT NOT NULL,
    success             BOOLEAN NOT NULL,
    error               TEXT,
    latency_ms          INTEGER NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_log_connector ON connector_push_log(connector_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_log_job       ON connector_push_log(job_id) WHERE job_id IS NOT NULL;

COMMENT ON TABLE connector_push_log IS 'Historique des pushes (success ET failed) — debug + métriques.';
