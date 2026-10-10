/**
 * Navigation Constants - Single source of truth for all navigation items
 * 
 * Utilisé par : Navbar, Footer, et autres composants de navigation
 * Centralise les produits, use cases, et liens pour éviter la duplication
 */

// ============================================================================
// PRODUCTS
// ============================================================================

export interface NavItem {
    key: string;
    label: string;
    desc: string;
    path: string;
    badge?: string; // Optional badge text (e.g., "SSE", "V2", "NEW")
}

// Liste complète des produits RootAccess
// Ordre : Alphabétique par catégorie pour une meilleure organisation

export const PRODUCTS: NavItem[] = [
    // Core Search & Scrape
    {
        key: 'answer',
        label: 'answer',
        desc: 'RAG + streaming + citations',
        path: '/product/answer',
        badge: 'SSE'
    },
    {
        key: 'batch',
        label: 'batch',
        desc: 'fetch parallèle N URLs',
        path: '/product/batch',
    },
    {
        key: 'brand',
        label: 'brand',
        desc: 'palette + logo + fonts depuis URL',
        path: '/product/brand',
    },
    {
        key: 'corpus',
        label: 'corpus',
        desc: 'corpus vectorisés pour IA',
        path: '/product/corpus',
    },
    {
        key: 'connectors',
        label: 'connectors',
        desc: 'export automatique S3/Sheets/Webhook',
        path: '/product/connectors',
    },
    {
        key: 'crawl',
        label: 'crawl',
        desc: 'deep crawl + sitemap',
        path: '/product/crawl',
        badge: 'STREAMING'
    },
    {
        key: 'diff',
        label: 'diff',
        desc: 'détection changements web',
        path: '/product/diff',
    },
    {
        key: 'documents',
        label: 'documents',
        desc: 'PDF/Office → markdown RAG-ready',
        path: '/product/documents',
    },
    {
        key: 'embed',
        label: 'embed',
        desc: 'embeddings multilingues, 1024-dim',
        path: '/product/embed',
    },
    {
        key: 'map',
        label: 'map',
        desc: 'tree map en quelques secondes',
        path: '/product/map',
    },
    {
        key: 'maps',
        label: 'maps',
        desc: 'fiches google maps + reviews + bulk + photos',
        path: '/product/maps',
        badge: 'PHOTOS'
    },
    {
        key: 'mcp',
        label: 'mcp',
        desc: 'connecteur tous clients MCP',
        path: '/product/mcp',
    },
    {
        key: 'monitor',
        label: 'monitor',
        desc: 'surveillance pages + alertes',
        path: '/product/monitor',
    },
    {
        key: 'rephrase',
        label: 'write_rephrase',
        desc: 'grammar + style + tone + paraphrase',
        path: '/product/write',
        badge: 'SSE'
    },
    {
        key: 'route',
        label: 'route',
        desc: 'intent classifier sub-100ms',
        path: '/product/route',
    },
    {
        key: 'scrape',
        label: 'scrape',
        desc: 'markdown/text/html, anti-bot inclus',
        path: '/product/scrape',
    },
    {
        key: 'search',
        label: 'web_search',
        desc: 'general/news/images/videos',
        path: '/product/web-search',
    },
    {
        key: 'transcript',
        label: 'transcript',
        desc: 'youtube + audio/vidéo, transcripts multi-langues',
        path: '/product/transcript',
        badge: 'SSE'
    },
    {
        key: 'translate',
        label: 'translate',
        desc: 'traduction 30 langues, 4× < DeepL',
        path: '/product/translate',
        badge: 'SSE'
    },
];

// ============================================================================
// USE CASES
// ============================================================================

export interface UseCaseItem {
    key: string;
    label: string;
    desc: string;
    path: string;
}

export const USE_CASES: UseCaseItem[] = [
    {
        key: 'agent_stack',
        label: 'agent_stack',
        desc: 'routing intelligent + MCP',
        path: '/use-cases/agent-stack'
    },
    {
        key: 'ai_writing_assistant',
        label: 'rephrase_assistant',
        desc: 'Grammarly-like, 4× < DeepL Write',
        path: '/use-cases/rephrase-assistant'
    },
    {
        key: 'competitor_intel',
        label: 'competitor_intel',
        desc: 'tracking produits/prix',
        path: '/use-cases/competitor-intelligence'
    },
    {
        key: 'document_ai',
        label: 'document_ai',
        desc: 'PDF/Office → RAG-ready',
        path: '/use-cases/document-ai'
    },
    {
        key: 'global_localization',
        label: 'global_localization',
        desc: 'SaaS 30 langues, 4× < DeepL',
        path: '/use-cases/global-localization'
    },
    {
        key: 'lead_generation_uc',
        label: 'lead_generation',
        desc: 'enrichissement prospects B2B',
        path: '/use-cases/lead-generation'
    },
    {
        key: 'local_intelligence',
        label: 'local_intelligence',
        desc: 'cartographie marché local',
        path: '/use-cases/local-intelligence'
    },
    {
        key: 'market_monitoring',
        label: 'market_monitoring',
        desc: 'page tracking temps réel',
        path: '/use-cases/market-monitoring'
    },
    {
        key: 'news_digest',
        label: 'news_digest',
        desc: 'monitoring marché',
        path: '/use-cases/news-digest'
    },
    {
        key: 'sales_research',
        label: 'sales_research',
        desc: 'enrichissement leads',
        path: '/use-cases/sales-research'
    },
    {
        key: 'seo_teams',
        label: 'seo_teams',
        desc: 'audits + exports',
        path: '/use-cases/seo-teams'
    },
    {
        key: 'video_intelligence',
        label: 'video_intelligence',
        desc: 'transcripts vidéo à l\'échelle',
        path: '/use-cases/video-intelligence'
    },
    {
        key: 'web_data_rag',
        label: 'web_data_rag',
        desc: 'contexte live pour agents',
        path: '/use-cases/web-data-rag'
    },
];

// ============================================================================
// MAIN NAVIGATION
// ============================================================================

export interface MainNavItem {
    key: string;
    label: string;
    path: string;
    index: string;
}

export const MAIN_NAV_ITEMS: MainNavItem[] = [
    {
        key: 'pricing',
        label: 'pricing',
        path: '/pricing',
        index: '03'
    },
    {
        key: 'company',
        label: 'company',
        path: '/company',
        index: '04'
    },
    {
        key: 'docs',
        label: 'docs',
        path: '/docs',
        index: '05'
    },
];

// ============================================================================
// FOOTER LINKS
// ============================================================================

export interface FooterColItem {
    key: string;
    label: string;
    path: string;
}

export interface FooterCol {
    title: string;
    items: FooterColItem[];
}

export const FOOTER_COLS: FooterCol[] = [
    {
        title: 'resources',
        items: [
            { key: 'docs', label: 'docs', path: '/docs' },
            { key: 'status', label: 'status', path: '/status' },
            { key: 'github', label: 'github', path: 'https://github.com/rootaccessai' },
            { key: 'assets', label: 'brand_assets', path: '/assets' },
        ]
    },
    {
        title: 'compare',
        items: [
            { key: 'firecrawl', label: 'vs firecrawl', path: '/vs/firecrawl' },
            { key: 'tavily', label: 'vs tavily', path: '/vs/tavily' },
            { key: 'perplexity', label: 'vs perplexity', path: '/vs/perplexity' },
            { key: 'benchmarks', label: 'benchmarks', path: '/benchmarks' },
        ]
    },
    {
        title: 'legal',
        items: [
            { key: 'terms', label: 'terms', path: '/terms' },
            { key: 'privacy', label: 'privacy', path: '/privacy' },
            { key: 'sla', label: 'sla', path: '/sla' },
        ]
    },
];

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Filtre les produits pour le dropdown Navbar
 * Exclut certains produits si nécessaire
 */
export function getProductNavItems(): NavItem[] {
    return PRODUCTS;
}

/**
 * Filtre les use cases pour le dropdown Navbar
 */
export function getUseCaseNavItems(): UseCaseItem[] {
    return USE_CASES;
}

/**
 * Obtient tous les produits pour le Footer
 */
export function getProductFooterItems(): FooterColItem[] {
    return PRODUCTS.map(p => ({
        key: p.key,
        label: p.label.replace('_', ' '),
        path: p.path
    }));
}

/**
 * Vérifie si un produit existe
 */
export function productExists(key: string): boolean {
    return PRODUCTS.some(p => p.key === key);
}

/**
 * Vérifie si un use case existe
 */
export function useCaseExists(key: string): boolean {
    return USE_CASES.some(uc => uc.key === key);
}
