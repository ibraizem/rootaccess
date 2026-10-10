-- Migration: ajout des colonnes de configuration avancée sur les clés API
-- Date: 2026-02-20

ALTER TABLE api_keys
    ADD COLUMN IF NOT EXISTS allowed_endpoints TEXT[] DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS ip_whitelist      TEXT[]  DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS expires_at        TIMESTAMPTZ DEFAULT NULL;

-- Commentaires
COMMENT ON COLUMN api_keys.allowed_endpoints IS 'NULL = tous les endpoints autorisés, sinon liste de patterns (scrape, search, crawl, map, answer, transcript, documents)';
COMMENT ON COLUMN api_keys.ip_whitelist      IS 'NULL = toutes les IPs autorisées, sinon liste CIDR/IP';
COMMENT ON COLUMN api_keys.expires_at        IS 'NULL = pas d expiration';
