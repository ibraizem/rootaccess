-- Migration: Adapter la base de données pour RootAccess (7 APIs principales)
-- Date: 2026-02-22
--
-- RootAccess est une plateforme d'infrastructure web pour agents IA:
-- 1. Answer API : Réponses génératives (combiner web + LLMs)
-- 2. Search API : Recherche Web (Google/Bing temps réel)
-- 3. Scrape API : Extraction de contenu (URL → Markdown/JSON)
-- 4. Crawl API : Exploration Web (sites entiers avec profondeur)
-- 5. Map API : Cartographie (découvrir toutes pages d'un domaine)
-- 6. YouTube API : Transcriptions (métadonnées + sous-titres)
-- 7. Documents API : PDFs & Docs (extraction texte haute fidélité)

-- 1. Corriger table searches pour API Search
ALTER TABLE searches
    ADD COLUMN IF NOT EXISTS search_type VARCHAR(50) DEFAULT 'general',  -- 'general'|'news'|'images'|'videos'|'shopping'|'academic'
    ADD COLUMN IF NOT EXISTS country VARCHAR(10) DEFAULT 'us',
    ADD COLUMN IF NOT EXISTS language VARCHAR(10),
    ADD COLUMN IF NOT EXISTS results_json JSONB,  -- Résultats sérialisés (Google/Bing)
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 1.0;  -- Coût en crédits

CREATE INDEX IF NOT EXISTS idx_searches_org_type ON searches(organization_id, search_type);
CREATE INDEX IF NOT EXISTS idx_searches_created ON searches(created_at DESC);

-- 2. Corriger table scrapes pour API Scrape
ALTER TABLE scrapes
    ADD COLUMN IF NOT EXISTS title VARCHAR(255),
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS content JSONB,  -- Contenu extrait (markdown, html, json, screenshot base64)
    ADD COLUMN IF NOT EXISTS extracted_text TEXT,
    ADD COLUMN IF NOT EXISTS word_count INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 0.5;

CREATE INDEX IF NOT EXISTS idx_scrapes_org_url ON scrapes(organization_id, url);

-- 3. Corriger table crawls pour API Crawl
ALTER TABLE crawls
    ADD COLUMN IF NOT EXISTS depth INT DEFAULT 1,  -- Profondeur de crawling
    ADD COLUMN IF NOT EXISTS pages_crawled INT DEFAULT 0,  -- Pages effectivement crawlées
    ADD COLUMN IF NOT EXISTS content_index JSONB,  -- Index des pages trouvées
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 5.0;

CREATE INDEX IF NOT EXISTS idx_crawls_org_domain ON crawls(organization_id, url);

-- 4. Corriger table map_scopes pour API Map
ALTER TABLE map_scopes
    RENAME TO domain_maps;

ALTER TABLE domain_maps
    ADD COLUMN IF NOT EXISTS sitemap_url VARCHAR(2048),
    ADD COLUMN IF NOT EXISTS urls_list JSONB,  -- Array JSON des URLs trouvées
    ADD COLUMN IF NOT EXISTS robots_txt VARCHAR(4096),
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 2.0;

CREATE INDEX IF NOT EXISTS idx_domain_maps_org ON domain_maps(organization_id);

-- 5. Corriger table youtubes pour API YouTube
ALTER TABLE youtubes
    ADD COLUMN IF NOT EXISTS video_id VARCHAR(20),
    ADD COLUMN IF NOT EXISTS title VARCHAR(255),
    ADD COLUMN IF NOT EXISTS channel VARCHAR(255),
    ADD COLUMN IF NOT EXISTS duration_seconds INT,
    ADD COLUMN IF NOT EXISTS transcript JSONB,  -- Transcription + timestamps
    ADD COLUMN IF NOT EXISTS metadata JSONB,  -- Métadonnées complètes
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 1.5;

CREATE INDEX IF NOT EXISTS idx_youtubes_org_video ON youtubes(organization_id, video_id);

-- 6. Corriger table documents pour API Documents
ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS filename VARCHAR(255),
    ADD COLUMN IF NOT EXISTS file_size INT,
    ADD COLUMN IF NOT EXISTS mime_type VARCHAR(100),
    ADD COLUMN IF NOT EXISTS extracted_text TEXT,
    ADD COLUMN IF NOT EXISTS metadata JSONB,  -- Métadonnées PDF/Doc
    ADD COLUMN IF NOT EXISTS page_count INT,
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS credits_consumed FLOAT DEFAULT 2.0;

CREATE INDEX IF NOT EXISTS idx_documents_org ON documents(organization_id);

-- 7. Créer table pour Answer API (réponses génératives)
CREATE TABLE IF NOT EXISTS answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    query TEXT NOT NULL,
    response TEXT,  -- Réponse générée par LLM
    sources JSONB,  -- Sources web utilisées pour générer la réponse
    model_used VARCHAR(50) DEFAULT 'neuro-sota-v10',  -- Quel modèle LLM utilisé
    status VARCHAR(20) DEFAULT 'success',  -- 'success'|'error'|'pending'
    input_tokens INT DEFAULT 0,
    output_tokens INT DEFAULT 0,
    latency_ms INT DEFAULT 0,
    cost FLOAT DEFAULT 0.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_answers_org ON answers(organization_id);
CREATE INDEX IF NOT EXISTS idx_answers_model ON answers(model_used);

-- 8. Améliorer table organizations pour billing RootAccess
ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS api_calls_month INT DEFAULT 0,  -- Compteur appels API mensuel
    ADD COLUMN IF NOT EXISTS last_api_call TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rate_limit_rpm INT DEFAULT 60,  -- Requêtes par minute
    ADD COLUMN IF NOT EXISTS webhook_url VARCHAR(2048);  -- Pour webhooks async

-- 9. Améliorer table api_logs pour analyser usage par endpoint
ALTER TABLE api_logs
    ADD COLUMN IF NOT EXISTS request_method VARCHAR(10),  -- GET, POST, etc.
    ADD COLUMN IF NOT EXISTS request_params JSONB,  -- Paramètres requête
    ADD COLUMN IF NOT EXISTS response_status VARCHAR(50),  -- 'success'|'error'|'rate_limited'
    ADD COLUMN IF NOT EXISTS error_message TEXT,  -- Si erreur
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_api_logs_endpoint_date ON api_logs(endpoint, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_logs_user ON api_logs(user_id, created_at DESC);

-- 10. Créer table pour usage mensuel (cache pour dashboard)
CREATE TABLE IF NOT EXISTS usage_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    month DATE NOT NULL,  -- Première jour du mois

    -- Par endpoint
    search_count INT DEFAULT 0,
    scrape_count INT DEFAULT 0,
    crawl_count INT DEFAULT 0,
    map_count INT DEFAULT 0,
    youtube_count INT DEFAULT 0,
    document_count INT DEFAULT 0,
    answer_count INT DEFAULT 0,

    -- Agrégés
    total_requests INT DEFAULT 0,
    total_tokens_input INT DEFAULT 0,
    total_tokens_output INT DEFAULT 0,
    total_cost FLOAT DEFAULT 0.0,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(organization_id, month)
);

CREATE INDEX IF NOT EXISTS idx_usage_summaries_org_month ON usage_summaries(organization_id, month DESC);
