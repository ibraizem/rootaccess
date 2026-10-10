export interface PricingItem {
  id: string;
  name: string;
  price: number;
  unit: string;
  free?: boolean;
  description?: string;
}

export const PRICING: PricingItem[] = [
  { id: 'search',     name: 'Search',      price: 0.001,  unit: '/call',      description: 'Multi-engine web search (DDG + Google + Bing)' },
  { id: 'scrape',     name: 'Scrape',      price: 0.0005, unit: '/page',      description: 'Single page scrape, HTML → clean Markdown' },
  { id: 'crawl',      name: 'Crawl',       price: 0.0005, unit: '/page',      description: 'BFS web crawl with content extraction' },
  { id: 'map',        name: 'Map',         price: 0.001,  unit: '/site',      description: 'Sitemap discovery — every URL on a site' },
  { id: 'answer',     name: 'Answer',      price: 0.002,  unit: '/query',     description: 'RAG Q&A with cited sources from the live web' },
  { id: 'chat',       name: 'Chat',        price: 0.001,  unit: '/call',      description: 'LLM chat (no RAG, SSE streaming)' },
  { id: 'translate',  name: 'Translate',   price: 0.005,  unit: '/1k chars',  description: 'Multi-language translation (30+ languages)' },
  { id: 'rephrase',   name: 'Rephrase',    price: 0.005,  unit: '/1k chars',  description: 'Text rephrasing (professional, casual, formal)' },
  { id: 'embed',      name: 'Embed',       price: 0.0001, unit: '/1k tokens', description: 'BGE-m3 multilingual embeddings (1024-dim)' },
  { id: 'brand',      name: 'Brand',       price: 0.003,  unit: '/call',      description: 'Brand identity extraction (logo, palette, fonts)' },
  { id: 'diff',       name: 'Diff',        price: 0.004,  unit: '/diff',      description: 'Snapshot + diff vs previous version' },
  { id: 'batch',      name: 'Batch',       price: 0.002,  unit: '/URL',       description: 'Parallel batch scrape of N URLs (1-50)' },
  { id: 'transcript', name: 'Transcript',  price: 0.0015, unit: '/video',     description: 'YouTube/Vimeo transcript extraction' },
  { id: 'maps',       name: 'Maps',        price: 0.005,  unit: '/POI',       description: 'Google Maps POI search + reviews + photos' },
  { id: 'monitor',    name: 'Monitor',     price: 0.0005, unit: '/tick',      description: 'Scheduled monitoring with webhook alerts' },
  { id: 'route',      name: 'Route',       price: 0,      unit: '/call',      description: 'Zero-shot route classification', free: true },
  { id: 'leads',      name: 'Leads Discover', price: 0,   unit: '/discover',  description: 'Discover candidate domains from query', free: true },
];

export const PACKS = [
  { amount: 20,  label: 'Starter',  bonus: null },
  { amount: 50,  label: 'Growth',   bonus: '+5%' },
  { amount: 200, label: 'Scale',    bonus: '+15%', best: true },
];

export const COMPETITORS = {
  scrape: {
    name: 'Firecrawl',
    price: 0.003,
    unit: '/page',
    plan: '$99/mo for 100k pages',
  },
  search: {
    name: 'SerpApi',
    price: 0.005,
    unit: '/query',
    plan: '$50/mo for 10k queries',
  },
  translate: {
    name: 'DeepL',
    price: 0.02,
    unit: '/1k chars',
    plan: '€5.49/mo for 500k chars',
  },
  answer: {
    name: 'OpenAI',
    price: 0.01,
    unit: '/query (GPT-4o)',
    plan: 'Pay-per-token',
  },
};
