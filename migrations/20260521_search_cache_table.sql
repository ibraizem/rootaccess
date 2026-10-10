-- Cache search persistant pour /v1/search. Remplace Meilisearch (dropped).
--
-- # Pipeline
-- 1. Moka in-memory (100 entries, ~500KB RAM) — hot path < 50ns
-- 2. Postgres `search_cache` (cette table) — cold path persistant, ~10ms
-- 3. websurfx web fetch — miss, ~500ms
--
-- # TTL
-- Lazy via `WHERE created_at > NOW() - INTERVAL '1 hour'` au SELECT.
-- Les vieilles entries restent en table mais ne matchent plus. Cleanup
-- périodique (1 fois par semaine suffit) :
--   DELETE FROM search_cache WHERE created_at < NOW() - INTERVAL '7 days';
--
-- # Coût disque
-- Chaque entrée ~1-3KB selon le nombre de résultats. 10k queries cachées ≈
-- 10-30MB total. Négligeable.

CREATE TABLE IF NOT EXISTS search_cache (
    query_hash TEXT PRIMARY KEY,        -- sha256(normalized query+params)
    response   JSONB NOT NULL,           -- SearchResponse serialisée
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_search_cache_created
    ON search_cache(created_at);

COMMENT ON TABLE search_cache IS
    'Cache persistant /v1/search — tier 2 après Moka in-memory. TTL lazy via created_at filter.';
