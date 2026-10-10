-- SOTA Init Script (100% SQLx Native)
-- Remplacement intégral de Prisma
-- Date: 2026-02-22

-- PURGE INTEGRALE DE L'HERITAGE PRISMA
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;

-- Extensions essentielles pour UUID et performance DB
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Table des Organisations (Racine relationnelle SOTA)
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    subscription_tier VARCHAR(50) DEFAULT 'free',
    credits_remaining FLOAT DEFAULT 100.0,
    credits_total FLOAT DEFAULT 100.0,
    stripe_customer_id VARCHAR(255) UNIQUE,
    api_calls_month INT DEFAULT 0,
    last_api_call TIMESTAMPTZ,
    rate_limit_rpm INT DEFAULT 60,
    webhook_url VARCHAR(2048),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Table des Utilisateurs
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'user',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Table des Clés d'API
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    secret_key VARCHAR(255) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    rate_limit_rpm INT,
    allowed_endpoints TEXT[],
    ip_whitelist TEXT[],
    expires_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_secret ON api_keys(secret_key);

-- 4. Table des Logs API (Métriques avancées)
CREATE TABLE IF NOT EXISTS api_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    api_key_id UUID REFERENCES api_keys(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    endpoint VARCHAR(255) NOT NULL,
    request_method VARCHAR(10),
    request_params JSONB,
    status_code INT NOT NULL,
    response_status VARCHAR(50),
    error_message TEXT,
    input_tokens INT NOT NULL DEFAULT 0,
    output_tokens INT NOT NULL DEFAULT 0,
    cost FLOAT NOT NULL DEFAULT 0.0,
    latency_ms INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_logs_org_date ON api_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_endpoint_date ON api_logs(endpoint, created_at DESC);

-- 5. RootAccess APIs

-- Search API
CREATE TABLE IF NOT EXISTS searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    query TEXT NOT NULL,
    search_type VARCHAR(50) DEFAULT 'general',
    city VARCHAR(100),
    activity VARCHAR(100),
    country VARCHAR(10) DEFAULT 'us',
    language VARCHAR(10),
    status VARCHAR(50) DEFAULT 'success',
    total_results INT DEFAULT 0,
    results_json JSONB,
    credits_consumed FLOAT DEFAULT 1.0,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_searches_org_type ON searches(organization_id, search_type);

-- Scrape API
CREATE TABLE IF NOT EXISTS scrapes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    title VARCHAR(255),
    description TEXT,
    status VARCHAR(50) DEFAULT 'success',
    format VARCHAR(50) DEFAULT 'markdown',
    content JSONB,
    extracted_text TEXT,
    word_count INT DEFAULT 0,
    credits_consumed FLOAT DEFAULT 0.5,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scrapes_org_url ON scrapes(organization_id, url);

-- Crawl API
CREATE TABLE IF NOT EXISTS crawls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    depth INT DEFAULT 1,
    status VARCHAR(50) DEFAULT 'success',
    pages_found INT DEFAULT 0,
    pages_crawled INT DEFAULT 0,
    content_index JSONB,
    credits_consumed FLOAT DEFAULT 5.0,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Map API
CREATE TABLE IF NOT EXISTS domain_maps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    domain TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'success',
    urls_found INT DEFAULT 0,
    sitemap_url VARCHAR(2048),
    urls_list JSONB,
    robots_txt VARCHAR(4096),
    credits_consumed FLOAT DEFAULT 2.0,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Answer API
CREATE TABLE IF NOT EXISTS answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    query TEXT NOT NULL,
    response TEXT,
    sources JSONB,
    model_used VARCHAR(50) DEFAULT 'neuro-sota-v10',
    status VARCHAR(20) DEFAULT 'success',
    input_tokens INT DEFAULT 0,
    output_tokens INT DEFAULT 0,
    latency_ms INT DEFAULT 0,
    cost FLOAT DEFAULT 0.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- YouTube API
CREATE TABLE IF NOT EXISTS youtubes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    video_id VARCHAR(50) NOT NULL,
    title VARCHAR(255),
    channel VARCHAR(255),
    duration_seconds INT,
    transcript JSONB,
    metadata JSONB,
    credits_consumed FLOAT DEFAULT 1.5,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document API
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    filename VARCHAR(255),
    file_size INT,
    mime_type VARCHAR(100),
    extracted_text TEXT,
    metadata JSONB,
    page_count INT,
    credits_consumed FLOAT DEFAULT 2.0,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Admin Users
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);
INSERT INTO admin_users (email) VALUES ('ibrahim@devlink-call.com') ON CONFLICT (email) DO NOTHING;

-- Usage Summaries
CREATE TABLE IF NOT EXISTS usage_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    month DATE NOT NULL,
    search_count INT DEFAULT 0,
    scrape_count INT DEFAULT 0,
    crawl_count INT DEFAULT 0,
    map_count INT DEFAULT 0,
    youtube_count INT DEFAULT 0,
    document_count INT DEFAULT 0,
    answer_count INT DEFAULT 0,
    total_requests INT DEFAULT 0,
    total_tokens_input INT DEFAULT 0,
    total_tokens_output INT DEFAULT 0,
    total_cost FLOAT DEFAULT 0.0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, month)
);
CREATE INDEX IF NOT EXISTS idx_usage_summaries_org_month ON usage_summaries(organization_id, month DESC);
