// Data files for /vs/* comparison pages — bilingue FR/EN.
// All RootAccess prices match frontend/src/pages/Pricing.tsx (single source).
// Competitor prices snapshot as of May 2026 — published public pricing pages.
// IMPORTANT: per memory `never-name-early-stage-competitors`, only Firecrawl,
// Tavily, Perplexity ici — pas LLMLayer/openperplex/autres.

/** Chaîne bilingue : `string` fallback EN, ou `{ fr, en }` pour différenciation. */
export type BiText = string | { fr: string; en: string };

export interface PricingRow {
    feature: BiText;
    rootaccess: BiText;
    competitor: BiText;
    winner: 'ra' | 'competitor' | 'tie';
}

export interface FeatureRow {
    feature: BiText;
    rootaccess: boolean | BiText;
    competitor: boolean | BiText;
}

export interface VsData {
    slug: 'firecrawl' | 'tavily' | 'perplexity';
    competitorName: string;
    competitorTagline: BiText;
    hero: { headline: BiText; sub: BiText };
    pricing: PricingRow[];
    features: FeatureRow[];
    closing: { title: BiText; body: BiText };
    sourceNote: BiText;
}

/** Helper : retourne la version FR ou EN d'une `BiText`. */
export function pickLang(v: BiText, lang: string): string {
    if (typeof v === 'string') return v;
    return lang.startsWith('fr') ? v.fr : v.en;
}

// ─── FIRECRAWL ────────────────────────────────────────────────────────────
export const firecrawlData: VsData = {
    slug: 'firecrawl',
    competitorName: 'Firecrawl',
    competitorTagline: {
        en: 'Web scraping & crawling for LLM apps',
        fr: 'Scraping et crawling web pour applications LLM',
    },
    hero: {
        headline: {
            en: 'RootAccess vs Firecrawl',
            fr: 'RootAccess vs Firecrawl',
        },
        sub: {
            en: 'Same scrape, crawl, and map primitives — at 30 to 80% lower per-page cost, plus Google Maps POIs, MCP, and a smart router that Firecrawl does not have.',
            fr: 'Mêmes primitives scrape, crawl et map — à 30 à 80 % de moins par page, plus les fiches Google Maps, MCP, et un smart router que Firecrawl n\'a pas.',
        },
    },
    pricing: [
        {
            feature: { en: 'Scrape (per successful page)', fr: 'Scrape (par page réussie)' },
            rootaccess: '€0.0005',
            competitor: { en: '~$0.0008–$0.0063 (varies by plan)', fr: '~$0.0008 à $0.0063 (selon le plan)' },
            winner: 'ra',
        },
        {
            feature: { en: 'Crawl (per successful page)', fr: 'Crawl (par page réussie)' },
            rootaccess: '€0.0005',
            competitor: { en: '~$0.0008–$0.0063 (per credit)', fr: '~$0.0008 à $0.0063 (par crédit)' },
            winner: 'ra',
        },
        {
            feature: { en: 'Map (site URL discovery)', fr: 'Map (découverte des URLs)' },
            rootaccess: '€0.001 / site',
            competitor: { en: 'Free (1 credit / request)', fr: 'Gratuit (1 crédit / requête)' },
            winner: 'competitor',
        },
        {
            feature: { en: 'Subscription required', fr: 'Abonnement requis' },
            rootaccess: { en: 'No — pay-as-you-go', fr: 'Non — paiement à l\'usage' },
            competitor: { en: 'Monthly plans + credits', fr: 'Plans mensuels + crédits' },
            winner: 'ra',
        },
        {
            feature: { en: 'Free credits at signup', fr: 'Crédits offerts à l\'inscription' },
            rootaccess: { en: '€2 (no card)', fr: '2 € (sans carte)' },
            competitor: { en: '500 credits (no card)', fr: '500 crédits (sans carte)' },
            winner: 'tie',
        },
        {
            feature: { en: 'Lead generation (B2B contacts extraction)', fr: 'Lead generation (extraction contacts B2B)' },
            rootaccess: '€0.02 / contact',
            competitor: { en: 'Not offered (DIY via Extract + custom prompt)', fr: 'Non proposé (à faire via Extract + prompt custom)' },
            winner: 'ra',
        },
    ],
    features: [
        { feature: { en: 'Markdown / HTML / screenshot in one call', fr: 'Markdown / HTML / capture d\'écran en un seul appel' }, rootaccess: true, competitor: true },
        { feature: { en: 'Multi-page crawler with streaming (SSE)', fr: 'Crawler multi-pages avec streaming SSE' }, rootaccess: true, competitor: true },
        { feature: { en: 'Site URL discovery (Map)', fr: 'Découverte des URLs d\'un site (Map)' }, rootaccess: true, competitor: true },
        { feature: { en: 'Rotating residential proxies on demand', fr: 'Proxies résidentiels rotatifs à la demande' }, rootaccess: true, competitor: true },
        { feature: { en: 'Web answer API (LLM + sources)', fr: 'API answer web (LLM + sources)' }, rootaccess: true, competitor: { en: 'Limited (Extract)', fr: 'Limité (Extract)' } },
        { feature: { en: 'Google Maps POIs + reviews + bulk jobs', fr: 'Fiches Google Maps + avis + jobs en masse' }, rootaccess: true, competitor: false },
        { feature: { en: 'MCP server (any MCP client)', fr: 'Serveur MCP (tous clients MCP)' }, rootaccess: { en: 'Free', fr: 'Gratuit' }, competitor: false },
        { feature: { en: 'Smart Router (intent classifier)', fr: 'Smart Router (classificateur d\'intention)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Public shareable answer permalinks', fr: 'Permalinks publics partageables pour les réponses' }, rootaccess: true, competitor: false },
        { feature: { en: 'Multi-turn conversations with fork', fr: 'Conversations multi-tours avec fork' }, rootaccess: true, competitor: false },
        { feature: { en: 'Private RAG corpus (auth, persisted)', fr: 'Corpus RAG privé (auth, persisté)' }, rootaccess: true, competitor: false },
        { feature: { en: 'WebSocket answer endpoint', fr: 'Endpoint answer en WebSocket' }, rootaccess: true, competitor: false },
        { feature: { en: 'Idempotency-Key (Stripe-style replay safety)', fr: 'Idempotency-Key (sécurité de retry à la Stripe)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Bilingual docs (EN + FR)', fr: 'Documentation bilingue (EN + FR)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Lead generation pipeline (discover + extract + bulk async)', fr: 'Pipeline lead-gen (discover + extract + bulk async)' }, rootaccess: true, competitor: false },
    ],
    closing: {
        title: { en: 'When to pick RootAccess', fr: 'Quand choisir RootAccess' },
        body: {
            en: 'You crawl thousands of pages a month and the per-page price actually matters. You also want Google Maps POIs, MCP, and answer endpoints in the same SDK — without juggling subscriptions or stitching APIs together.',
            fr: 'Tu crawles des milliers de pages par mois et le prix par page compte vraiment. Tu veux aussi les fiches Google Maps, MCP, et les endpoints answer dans le même SDK — sans jongler avec des abonnements ou recoller plusieurs APIs.',
        },
    },
    sourceNote: {
        en: 'Competitor pricing observed on firecrawl.dev/pricing — May 2026. Hobby $19/mo for 3k credits ≈ $0.0063/credit, Standard $99/mo for 100k credits ≈ $0.00099/credit. Pricing may evolve — always verify before contractual commitments.',
        fr: 'Tarifs concurrent observés sur firecrawl.dev/pricing — mai 2026. Hobby 19 $/mois pour 3k crédits ≈ 0,0063 $/crédit, Standard 99 $/mois pour 100k crédits ≈ 0,00099 $/crédit. Les tarifs peuvent évoluer — toujours vérifier avant tout engagement contractuel.',
    },
};

// ─── TAVILY ───────────────────────────────────────────────────────────────
export const tavilyData: VsData = {
    slug: 'tavily',
    competitorName: 'Tavily',
    competitorTagline: { en: 'Search API for AI agents', fr: 'API de recherche pour agents IA' },
    hero: {
        headline: { en: 'RootAccess vs Tavily', fr: 'RootAccess vs Tavily' },
        sub: {
            en: 'Tavily does search only. RootAccess gives you the same real-time search at a lower per-query price, plus scraping, crawling, mapping, Google Maps, documents, YouTube, MCP — and you choose your own LLM for answers.',
            fr: 'Tavily ne fait que de la recherche. RootAccess te donne la même recherche temps réel à un prix par requête plus bas, plus scraping, crawling, mapping, Google Maps, documents, YouTube, MCP — et tu choisis ton propre LLM pour les réponses.',
        },
    },
    pricing: [
        {
            feature: { en: 'Web search (per query)', fr: 'Recherche web (par requête)' },
            rootaccess: '€0.001',
            competitor: { en: '$0.005 (basic) / $0.008 (advanced)', fr: '0,005 $ (basic) / 0,008 $ (advanced)' },
            winner: 'ra',
        },
        {
            feature: { en: 'Web-grounded answer (search + LLM)', fr: 'Réponse ancrée web (search + LLM)' },
            rootaccess: { en: 'from €0.0025 / query (Standard)', fr: 'dès 0,0025 € / requête (Standard)' },
            competitor: { en: 'Bundled in search response (no separate answer endpoint)', fr: 'Inclus dans la réponse de recherche (pas d\'endpoint answer séparé)' },
            winner: 'ra',
        },
        {
            feature: { en: 'Free tier', fr: 'Offre gratuite' },
            rootaccess: { en: '€2 free credits', fr: '2 € de crédits offerts' },
            competitor: { en: '1 000 queries / month', fr: '1 000 requêtes / mois' },
            winner: 'tie',
        },
        {
            feature: { en: 'LLM choice for answers', fr: 'Choix du LLM pour les réponses' },
            rootaccess: { en: 'Standard / Pro (Cerebras) / BYOK (your provider key)', fr: 'Standard / Pro (Cerebras) / BYOK (ta clé fournisseur)' },
            competitor: { en: 'Fixed model behind the API', fr: 'Modèle fixe derrière l\'API' },
            winner: 'ra',
        },
        {
            feature: { en: 'Per-request transparent pricing', fr: 'Tarification transparente par requête' },
            rootaccess: { en: 'Yes (see Pricing page)', fr: 'Oui (voir la page Tarifs)' },
            competitor: { en: 'Yes', fr: 'Oui' },
            winner: 'tie',
        },
    ],
    features: [
        { feature: { en: 'Real-time web search', fr: 'Recherche web temps réel' }, rootaccess: true, competitor: true },
        { feature: { en: 'Search verticals (news, images, videos, scholar)', fr: 'Verticales de recherche (news, images, vidéos, scholar)' }, rootaccess: true, competitor: { en: 'Limited', fr: 'Limité' } },
        { feature: { en: 'Domain include/exclude filters', fr: 'Filtres inclusion / exclusion de domaines' }, rootaccess: true, competitor: true },
        { feature: { en: 'Scrape / Crawl / Site map APIs', fr: 'APIs Scrape / Crawl / Site map' }, rootaccess: true, competitor: false },
        { feature: { en: 'Google Maps POIs + reviews', fr: 'Fiches Google Maps + avis' }, rootaccess: true, competitor: false },
        { feature: { en: 'YouTube transcripts API', fr: 'API transcripts YouTube' }, rootaccess: true, competitor: false },
        { feature: { en: 'PDF / Office document parser', fr: 'Parser PDF / Office' }, rootaccess: true, competitor: false },
        { feature: { en: 'MCP server (any MCP client)', fr: 'Serveur MCP (tous clients MCP)' }, rootaccess: { en: 'Free', fr: 'Gratuit' }, competitor: false },
        { feature: { en: 'Bring-your-own-key (BYOK)', fr: 'Bring-your-own-key (BYOK)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Smart Router (intent classifier)', fr: 'Smart Router (classificateur d\'intention)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Multi-turn conversations + fork', fr: 'Conversations multi-tours + fork' }, rootaccess: true, competitor: false },
        { feature: { en: 'WebSocket answer endpoint', fr: 'Endpoint answer en WebSocket' }, rootaccess: true, competitor: false },
        { feature: { en: 'Idempotency-Key (Stripe-style replay safety)', fr: 'Idempotency-Key (sécurité de retry à la Stripe)' }, rootaccess: true, competitor: false },
    ],
    closing: {
        title: { en: 'When to pick RootAccess', fr: 'Quand choisir RootAccess' },
        body: {
            en: 'You need web search AND the rest of the agent toolkit (scrape, crawl, maps, docs, YouTube, MCP) under one bill and one SDK — without paying premium search prices for queries that could be served at €0.001.',
            fr: 'Tu as besoin de la recherche web ET du reste du toolkit agent (scrape, crawl, maps, docs, YouTube, MCP) sous une seule facture et un seul SDK — sans payer le prix premium pour des requêtes qui peuvent être servies à 0,001 €.',
        },
    },
    sourceNote: {
        en: 'Competitor pricing observed on tavily.com/pricing — May 2026. Free tier 1k queries/month, then $0.005/query basic or $0.008/query advanced. Pricing may evolve — always verify before contractual commitments.',
        fr: 'Tarifs concurrent observés sur tavily.com/pricing — mai 2026. Offre gratuite 1k requêtes/mois, puis 0,005 $/requête basic ou 0,008 $/requête advanced. Les tarifs peuvent évoluer — toujours vérifier avant tout engagement contractuel.',
    },
};

// ─── PERPLEXITY ───────────────────────────────────────────────────────────
export const perplexityData: VsData = {
    slug: 'perplexity',
    competitorName: 'Perplexity Sonar',
    competitorTagline: { en: 'Search-grounded chat completions API', fr: 'API de chat complétions ancrée sur la recherche' },
    hero: {
        headline: { en: 'RootAccess vs Perplexity Sonar', fr: 'RootAccess vs Perplexity Sonar' },
        sub: {
            en: 'Same web-grounded answers with citations, at a transparent per-query price — and with a full agent toolkit on top (scrape, crawl, maps, documents, MCP) that Perplexity Sonar does not include.',
            fr: 'Mêmes réponses ancrées web avec citations, à un tarif transparent par requête — avec en plus un toolkit agent complet (scrape, crawl, maps, documents, MCP) que Perplexity Sonar n\'inclut pas.',
        },
    },
    pricing: [
        {
            feature: { en: 'Web answer (search + LLM, with citations)', fr: 'Réponse web (search + LLM, avec citations)' },
            rootaccess: { en: 'from €0.0025 / query (Standard)', fr: 'dès 0,0025 € / requête (Standard)' },
            competitor: { en: '$0.005–$0.015 / 1k tokens + per-search fee', fr: '0,005 à 0,015 $ / 1k tokens + frais par recherche' },
            winner: 'ra',
        },
        {
            feature: { en: 'Per-request fixed pricing', fr: 'Tarification fixe par requête' },
            rootaccess: { en: 'Yes — from €0.0025 flat per query', fr: 'Oui — dès 0,0025 € forfait par requête' },
            competitor: { en: 'No — tokens + searches counted separately', fr: 'Non — tokens + recherches comptés séparément' },
            winner: 'ra',
        },
        {
            feature: { en: 'Free tier', fr: 'Offre gratuite' },
            rootaccess: { en: '€2 free credits at signup', fr: '2 € de crédits offerts à l\'inscription' },
            competitor: { en: 'No persistent free tier', fr: 'Pas d\'offre gratuite persistante' },
            winner: 'ra',
        },
        {
            feature: { en: 'LLM choice', fr: 'Choix du LLM' },
            rootaccess: { en: 'Standard / Pro / BYOK (your provider key)', fr: 'Standard / Pro / BYOK (ta clé fournisseur)' },
            competitor: { en: 'Sonar small/large/huge (fixed)', fr: 'Sonar small/large/huge (fixe)' },
            winner: 'ra',
        },
        {
            feature: { en: 'Per-call rate limit headroom', fr: 'Headroom rate limit par appel' },
            rootaccess: { en: '4 000 RPM (Tier 5)', fr: '4 000 RPM (Tier 5)' },
            competitor: { en: '~2 000 RPM (Sonar Tier 5)', fr: '~2 000 RPM (Sonar Tier 5)' },
            winner: 'ra',
        },
    ],
    features: [
        { feature: { en: 'Web-grounded answers with [N] citations', fr: 'Réponses ancrées web avec citations [N]' }, rootaccess: true, competitor: true },
        { feature: { en: 'Streaming (SSE)', fr: 'Streaming (SSE)' }, rootaccess: true, competitor: true },
        { feature: { en: 'JSON output / schema validation', fr: 'Sortie JSON / validation par schéma' }, rootaccess: true, competitor: { en: 'Partial', fr: 'Partiel' } },
        { feature: { en: 'Scrape / Crawl / Site map APIs', fr: 'APIs Scrape / Crawl / Site map' }, rootaccess: true, competitor: false },
        { feature: { en: 'Google Maps POIs + reviews', fr: 'Fiches Google Maps + avis' }, rootaccess: true, competitor: false },
        { feature: { en: 'YouTube transcripts API', fr: 'API transcripts YouTube' }, rootaccess: true, competitor: false },
        { feature: { en: 'PDF / Office document parser', fr: 'Parser PDF / Office' }, rootaccess: true, competitor: false },
        { feature: { en: 'MCP server (any MCP client)', fr: 'Serveur MCP (tous clients MCP)' }, rootaccess: { en: 'Free', fr: 'Gratuit' }, competitor: false },
        { feature: { en: 'Smart Router (intent classifier)', fr: 'Smart Router (classificateur d\'intention)' }, rootaccess: true, competitor: false },
        { feature: { en: 'BYOK (bring your own provider key)', fr: 'BYOK (apporte ta propre clé fournisseur)' }, rootaccess: true, competitor: false },
        { feature: { en: 'Public shareable answer permalinks', fr: 'Permalinks publics partageables pour les réponses' }, rootaccess: true, competitor: false },
        { feature: { en: 'Multi-turn conversations with fork', fr: 'Conversations multi-tours avec fork' }, rootaccess: true, competitor: false },
        { feature: { en: 'WebSocket answer endpoint', fr: 'Endpoint answer en WebSocket' }, rootaccess: true, competitor: false },
        { feature: { en: 'Idempotency-Key (Stripe-style replay safety)', fr: 'Idempotency-Key (sécurité de retry à la Stripe)' }, rootaccess: true, competitor: false },
    ],
    closing: {
        title: { en: 'When to pick RootAccess', fr: 'Quand choisir RootAccess' },
        body: {
            en: 'You want predictable per-query pricing for grounded answers AND the rest of the agent toolkit (scrape, crawl, maps, docs, MCP, BYOK) without rewriting your stack across three vendors.',
            fr: 'Tu veux une tarification prévisible par requête pour des réponses ancrées ET le reste du toolkit agent (scrape, crawl, maps, docs, MCP, BYOK) sans réécrire ta stack à travers trois fournisseurs.',
        },
    },
    sourceNote: {
        en: 'Competitor pricing observed on docs.perplexity.ai/guides/pricing — May 2026. Sonar models priced per 1k input/output tokens + per-search fee. Pricing may evolve — always verify before contractual commitments.',
        fr: 'Tarifs concurrent observés sur docs.perplexity.ai/guides/pricing — mai 2026. Modèles Sonar facturés par 1k tokens entrée/sortie + frais par recherche. Les tarifs peuvent évoluer — toujours vérifier avant tout engagement contractuel.',
    },
};

export function getVsData(slug: string): VsData | null {
    if (slug === 'firecrawl') return firecrawlData;
    if (slug === 'tavily') return tavilyData;
    if (slug === 'perplexity') return perplexityData;
    return null;
}
