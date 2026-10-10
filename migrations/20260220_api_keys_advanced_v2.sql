-- Migration v2 : owner transfer + colonnes avancées
-- À exécuter en tant que superuser postgres ou owner de la table.
-- Si psql échoue avec user devlink, exécute via: sudo -u postgres psql neuro_db -f ...

ALTER TABLE api_keys OWNER TO devlink;

ALTER TABLE api_keys
    ADD COLUMN IF NOT EXISTS allowed_endpoints TEXT[] DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS ip_whitelist      TEXT[]  DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS expires_at        TIMESTAMPTZ DEFAULT NULL;

COMMENT ON COLUMN api_keys.allowed_endpoints IS 'NULL = tous les endpoints autorisés';
COMMENT ON COLUMN api_keys.ip_whitelist      IS 'NULL = toutes les IPs';
COMMENT ON COLUMN api_keys.expires_at        IS 'NULL = jamais';
