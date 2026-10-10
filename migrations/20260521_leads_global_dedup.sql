-- Migration : table `leads_global` — dedup cross-org.
--
-- Avant un INSERT dans `leads` (intra-org), `dedup::check_or_insert()`
-- consulte `leads_global` (indexée sur `domain_hash`). Si le domaine a déjà
-- été scrapé/extrait par n'importe quelle org → on JOIN la payload existante
-- au lieu de re-scraper. Avantages :
--   - cache cross-tenant : 1 scrape sert N orgs (économie infra)
--   - dedup business : une org qui re-scrape le même domaine que la veille
--     ne re-facture pas le contact, on retourne ce qu'on a (avec `from_cache=true`)
--   - traçabilité : `hit_count` montre combien d'orgs ont vu ce domaine
--
-- IMPORTANT : `leads_global` est ORTHOGONAL à `leads` :
--   - `leads` (intra-org)  : 1 row par contact par org (peut dupliquer un même
--                            email si 2 orgs l'ont extrait — pour le scoping)
--   - `leads_global` (global) : 1 row par DOMAINE (pas par email), payload
--                              = snapshot du dernier scrape réussi
--
-- Le hash `sha256(domain_normalized)` garde l'identification déterministe
-- (pas de full-text/fuzzy) et permet une PK courte.

CREATE TABLE IF NOT EXISTS leads_global (
    domain_hash       BYTEA PRIMARY KEY,                  -- sha256(normalized_domain), 32 bytes
    domain            TEXT NOT NULL,                       -- domaine normalisé en clair pour debug/JOIN ad-hoc
    payload           JSONB NOT NULL,                      -- LeadData (snapshot du dernier scrape réussi)
    source_url        TEXT NOT NULL,                       -- URL exact du scrape source
    -- Méta-traçabilité dedup
    first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hit_count         INTEGER NOT NULL DEFAULT 1,          -- nb de fois qu'une org a hit ce domaine
    distinct_orgs     INTEGER NOT NULL DEFAULT 1,          -- nb d'organizations distinctes qui ont demandé
    -- Quality stamp : permet un refresh si le payload est trop ancien.
    -- Le caller décide du TTL : si `NOW() - last_seen_at > max_age` → re-scrape.
    refresh_after     TIMESTAMPTZ                          -- NULL = jamais d'expiration auto
);

CREATE INDEX IF NOT EXISTS idx_leads_global_domain      ON leads_global(domain);
CREATE INDEX IF NOT EXISTS idx_leads_global_last_seen   ON leads_global(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_global_refresh
    ON leads_global(refresh_after)
    WHERE refresh_after IS NOT NULL;

COMMENT ON TABLE  leads_global               IS 'Cache cross-org du scrape de leads — clé domain_hash. Voir crate `dedup`.';
COMMENT ON COLUMN leads_global.domain_hash   IS 'sha256(domain normalisé : lowercase, sans www, sans trailing slash, sans path).';
COMMENT ON COLUMN leads_global.payload       IS 'Snapshot LeadData du dernier scrape réussi pour ce domaine, toutes orgs confondues.';
COMMENT ON COLUMN leads_global.hit_count     IS 'Compteur total de check_or_insert() qui ont hit ce domaine.';
COMMENT ON COLUMN leads_global.distinct_orgs IS 'Approximation : incrémenté quand un nouvel org_id hit ce domaine. Pas de table de jonction stricte (overkill).';
COMMENT ON COLUMN leads_global.refresh_after IS 'Si NOW() > refresh_after, le caller force un re-scrape. NULL = pas d''expiration auto.';

-- Table auxiliaire `leads_global_org_seen` — track les orgs qui ont vu ce domaine.
-- Nécessaire pour incrémenter `distinct_orgs` proprement (sinon on perdrait la
-- déduplication par org). Composite PK pour éviter les doublons (domain, org).
CREATE TABLE IF NOT EXISTS leads_global_org_seen (
    domain_hash       BYTEA NOT NULL REFERENCES leads_global(domain_hash) ON DELETE CASCADE,
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (domain_hash, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_leads_global_org_seen_org ON leads_global_org_seen(organization_id);

COMMENT ON TABLE leads_global_org_seen IS 'Track (domain, org) seen — utilisé pour distinct_orgs counter sans race condition.';
