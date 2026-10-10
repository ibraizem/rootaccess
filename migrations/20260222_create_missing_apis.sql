-- Créer les 5 tables APIs manquantes

CREATE TABLE scrape_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    url VARCHAR(2048) NOT NULL,
    title VARCHAR(500),
    description TEXT,
    content JSONB,
    extracted_text TEXT,
    format VARCHAR(50) DEFAULT 'markdown',
    word_count INT DEFAULT 0,
    status VARCHAR(50) DEFAULT 'success',
    processed_at TIMESTAMPTZ,
    credits_consumed FLOAT DEFAULT 0.5,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_scrape_api_org ON scrape_api(organization_id);
CREATE INDEX idx_scrape_api_created ON scrape_api(created_at DESC);

CREATE TABLE crawl_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    url VARCHAR(2048) NOT NULL,
    depth INT DEFAULT 1,
    max_pages INT DEFAULT 100,
    pages_crawled INT DEFAULT 0,
    urls_found INT DEFAULT 0,
    content_index JSONB,
    status VARCHAR(50) DEFAULT 'success',
    processed_at TIMESTAMPTZ,
    credits_consumed FLOAT DEFAULT 5.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_crawl_api_org ON crawl_api(organization_id);
CREATE INDEX idx_crawl_api_created ON crawl_api(created_at DESC);

CREATE TABLE map_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    domain VARCHAR(255) NOT NULL,
    sitemap_url VARCHAR(2048),
    urls_list JSONB,
    robots_txt VARCHAR(4096),
    urls_found INT DEFAULT 0,
    status VARCHAR(50) DEFAULT 'success',
    processed_at TIMESTAMPTZ,
    credits_consumed FLOAT DEFAULT 2.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_map_api_org ON map_api(organization_id);
CREATE INDEX idx_map_api_created ON map_api(created_at DESC);

CREATE TABLE youtube_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    video_url VARCHAR(2048) NOT NULL,
    video_id VARCHAR(20),
    title VARCHAR(500),
    channel VARCHAR(255),
    duration_seconds INT,
    transcript JSONB,
    metadata JSONB,
    status VARCHAR(50) DEFAULT 'success',
    processed_at TIMESTAMPTZ,
    credits_consumed FLOAT DEFAULT 1.5,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_youtube_api_org ON youtube_api(organization_id);
CREATE INDEX idx_youtube_api_created ON youtube_api(created_at DESC);

CREATE TABLE documents_api (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    url VARCHAR(2048) NOT NULL,
    filename VARCHAR(255),
    extracted_text TEXT,
    file_size INT,
    mime_type VARCHAR(100),
    page_count INT,
    metadata JSONB,
    status VARCHAR(50) DEFAULT 'success',
    processed_at TIMESTAMPTZ,
    credits_consumed FLOAT DEFAULT 2.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_documents_api_org ON documents_api(organization_id);
CREATE INDEX idx_documents_api_created ON documents_api(created_at DESC);
