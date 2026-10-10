-- ═══════════════════════════════════════════════════════════════
-- INDEXES CRITIQUES POUR PERFORMANCE
-- Impact: 60-80% réduction latence P95
-- ═══════════════════════════════════════════════════════════════

-- 1. BILLING MIDDLEWARE (exécuté sur CHAQUE requête authentifiée)
CREATE INDEX IF NOT EXISTS idx_organizations_credits_include
ON organizations(id)
INCLUDE (credits_remaining, credits_total, subscription_tier)
WHERE credits_remaining > 0.0;

-- 2. AUTHENTIFICATION (auth/handlers.rs)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
ON users(email);

-- 3. USAGE AGGREGATIONS (usage.rs:100-191)

-- 3.1 Agrégat mensuel par organisation
CREATE INDEX IF NOT EXISTS idx_api_logs_org_date_cost
ON api_logs(organization_id, created_at DESC)
INCLUDE (cost, input_tokens, output_tokens)
WHERE status_code = 200;

-- 3.2 Agrégat journalier groupé
CREATE INDEX IF NOT EXISTS idx_api_logs_org_date_trunc
ON api_logs(organization_id, DATE(created_at))
INCLUDE (cost, input_tokens, output_tokens);

-- 3.3 Breakdown par endpoint
CREATE INDEX IF NOT EXISTS idx_api_logs_org_endpoint
ON api_logs(organization_id, endpoint)
INCLUDE (cost);

-- 4. API KEYS LOOKUP (auth middleware)
CREATE INDEX IF NOT EXISTS idx_api_keys_secret_include
ON api_keys(secret_key)
INCLUDE (user_id, organization_id, is_active, rate_limit_rpm)
WHERE is_active = true;

-- 5. STATS PAR API KEY (dashboard)
CREATE INDEX IF NOT EXISTS idx_api_logs_api_key_date
ON api_logs(api_key_id, created_at DESC)
INCLUDE (cost, input_tokens, output_tokens)
WHERE api_key_id IS NOT NULL;

-- 6. VACUUM ANALYZE
VACUUM ANALYZE organizations;
VACUUM ANALYZE api_logs;
VACUUM ANALYZE api_keys;
VACUUM ANALYZE users;
