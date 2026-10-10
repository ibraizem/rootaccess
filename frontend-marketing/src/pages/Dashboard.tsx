import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Copy, Check, Play, Loader2, Terminal, Clock, Zap, Globe,
  Brain, MapPin, Code, ChevronDown, ChevronRight,
  Key, CreditCard, BarChart3, Settings, LogOut, Shield
} from 'lucide-react';
import { Logo } from '../components/Logo';

/* ─── Endpoint data (extracted from existing frontend sidebar + tools) ─── */

interface EndpointMeta {
  id: string;
  name: string;
  path: string;
  method: 'POST' | 'GET';
  price: string;
  priceNum: number;
  unit: string;
  category: string;
  description: string;
  p50: number;
  p99: number;
  sla: number;
  rate: number;
  defaultBody: string;
  mockResponse: string;
  mockLatency: number;
}

const ENDPOINTS: EndpointMeta[] = [
  // ── Web Intelligence ──
  {
    id: 'search', name: 'Search', path: '/v1/search', method: 'POST',
    price: '0.001€', priceNum: 0.001, unit: '/call', category: 'Web Intelligence',
    description: 'Multi-engine web search — DDG + Google + Bing + Qwant + Brave',
    p50: 312, p99: 850, sla: 99.9, rate: 60,
    defaultBody: `{\n  "query": "AI agents 2026",\n  "limit": 5,\n  "search_type": "general",\n  "country": "us"\n}`,
    mockResponse: `{\n  "results": [\n    {\n      "title": "AI Agents Go Mainstream in 2026",\n      "url": "https://techcrunch.com/2026/ai-agents",\n      "snippet": "The shift from chatbots to autonomous agents..."\n    },\n    {\n      "title": "Building Reliable AI Agent Frameworks",\n      "url": "https://arxiv.org/2026.12345",\n      "snippet": "We present a novel approach to agent reliability..."\n    },\n    {\n      "title": "Enterprise AI Agent Adoption Report",\n      "url": "https://mckinsey.com/ai-agents-2026",\n      "snippet": "67% of enterprises now deploy AI agents..."\n    }\n  ],\n  "total": 5,\n  "search_engine": "multi",\n  "latency_ms": 312\n}`,
    mockLatency: 312,
  },
  {
    id: 'scrape', name: 'Scrape', path: '/v1/scrape', method: 'POST',
    price: '0.0005€', priceNum: 0.0005, unit: '/page', category: 'Web Intelligence',
    description: 'Single page scrape — HTML → clean Markdown, 3 tiers (stealth/http/static)',
    p50: 420, p99: 1200, sla: 99.9, rate: 120,
    defaultBody: `{\n  "url": "https://example.com",\n  "format": "markdown"\n}`,
    mockResponse: `{\n  "url": "https://example.com",\n  "title": "Example Domain",\n  "content": "# Example Domain\\n\\nThis domain is for use in illustrative examples...",\n  "metadata": {\n    "token_count": 234,\n    "content_type": "text/markdown"\n  },\n  "tier_used": "http",\n  "latency_ms": 420\n}`,
    mockLatency: 420,
  },
  {
    id: 'crawl', name: 'Crawl', path: '/v1/crawl', method: 'POST',
    price: '0.0005€', priceNum: 0.0005, unit: '/page', category: 'Web Intelligence',
    description: 'BFS web crawl with content extraction — depth & limit configurable',
    p50: 800, p99: 2400, sla: 99.5, rate: 30,
    defaultBody: `{\n  "url": "https://docs.example.com",\n  "limit": 20,\n  "depth": 2\n}`,
    mockResponse: `{\n  "start_url": "https://docs.example.com",\n  "pages_crawled": 18,\n  "pages_extracted": 16,\n  "total_tokens": 45200,\n  "urls": [\n    "https://docs.example.com/",\n    "https://docs.example.com/getting-started",\n    "https://docs.example.com/api-reference"\n  ],\n  "depth_reached": 2,\n  "latency_ms": 1847\n}`,
    mockLatency: 1847,
  },
  {
    id: 'map', name: 'Map', path: '/v1/map', method: 'POST',
    price: '0.001€', priceNum: 0.001, unit: '/site', category: 'Web Intelligence',
    description: 'Sitemap discovery — every URL on a site',
    p50: 650, p99: 1800, sla: 99.5, rate: 40,
    defaultBody: `{\n  "url": "https://example.com"\n}`,
    mockResponse: `{\n  "url": "https://example.com",\n  "total_urls": 142,\n  "sitemap_urls": 98,\n  "crawled_urls": 44,\n  "urls": [\n    { "url": "/", "depth": 0, "status": 200 },\n    { "url": "/about", "depth": 1, "status": 200 },\n    { "url": "/blog", "depth": 1, "status": 200 },\n    { "url": "/blog/first-post", "depth": 2, "status": 200 }\n  ]\n}`,
    mockLatency: 650,
  },
  {
    id: 'transcript', name: 'Transcript', path: '/v1/transcript', method: 'POST',
    price: '0.0015€', priceNum: 0.0015, unit: '/video', category: 'Web Intelligence',
    description: 'YouTube/Vimeo transcript extraction — timestamped segments',
    p50: 380, p99: 900, sla: 99.9, rate: 80,
    defaultBody: `{\n  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"\n}`,
    mockResponse: `{\n  "video_id": "dQw4w9WgXcQ",\n  "title": "Never Gonna Give You Up",\n  "duration": "3:33",\n  "language": "en",\n  "segments": [\n    { "start": 0.0, "end": 3.5, "text": "We're no strangers to love..." },\n    { "start": 3.5, "end": 7.2, "text": "You know the rules and so do I..." }\n  ],\n  "total_segments": 24,\n  "total_chars": 1847\n}`,
    mockLatency: 380,
  },
  // ── LLM & AI ──
  {
    id: 'answer', name: 'Answer', path: '/v1/answer', method: 'POST',
    price: '0.0035€', priceNum: 0.0035, unit: '/query', category: 'LLM & AI',
    description: 'RAG Q&A with cited sources from the live web',
    p50: 1240, p99: 3800, sla: 99.9, rate: 30,
    defaultBody: `{\n  "query": "What is Retrieval-Augmented Generation?",\n  "depth": "fast",\n  "format": "markdown"\n}`,
    mockResponse: `{\n  "answer": "## Retrieval-Augmented Generation (RAG)\\n\\nRAG is a technique that combines **information retrieval** with **text generation**. It works by:\\n\\n1. **Retrieving** relevant documents from a knowledge base\\n2. **Augmenting** the LLM prompt with retrieved context\\n3. **Generating** an answer grounded in factual sources\\n\\n### Key Benefits\\n- Reduces hallucinations\\n- Provides verifiable citations\\n- Works with domain-specific knowledge\\n\\n> RAG was introduced by Lewis et al. (2020) and has become the standard approach for knowledge-grounded LLM applications.",\n  "sources": [\n    { "url": "https://arxiv.org/2020.05114", "title": "RAG: Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" },\n    { "url": "https://aws.amazon.com/what-is/rag", "title": "What is RAG? — AWS" }\n  ],\n  "metadata": {\n    "model": "ra_rapide",\n    "sources_count": 4,\n    "format": "markdown"\n  },\n  "latency_ms": 1240\n}`,
    mockLatency: 1240,
  },
  {
    id: 'chat', name: 'Chat', path: '/v1/chat', method: 'POST',
    price: '0.001€', priceNum: 0.001, unit: '/call', category: 'LLM & AI',
    description: 'LLM chat — no RAG, pure completion with SSE streaming',
    p50: 580, p99: 2200, sla: 99.9, rate: 50,
    defaultBody: `{\n  "messages": [\n    { "role": "system", "content": "You are a helpful assistant." },\n    { "role": "user", "content": "Explain quantum computing in one sentence." }\n  ]\n}`,
    mockResponse: `{\n  "id": "chat_cmpl_abc123",\n  "object": "chat.completion",\n  "choices": [\n    {\n      "index": 0,\n      "message": {\n        "role": "assistant",\n        "content": "Quantum computing uses quantum mechanical phenomena like superposition and entanglement to process information in fundamentally new ways that allow certain computations to be exponentially faster than classical computers."\n      },\n      "finish_reason": "stop"\n    }\n  ],\n  "usage": {\n    "prompt_tokens": 28,\n    "completion_tokens": 42,\n    "total_tokens": 70\n  },\n  "model": "rax_alax_v1"\n}`,
    mockLatency: 580,
  },
  {
    id: 'translate', name: 'Translate', path: '/v1/translate', method: 'POST',
    price: '0.005€', priceNum: 0.005, unit: '/1k chars', category: 'LLM & AI',
    description: 'Multi-language translation — 30+ languages, auto-detect source',
    p50: 420, p99: 1100, sla: 99.9, rate: 60,
    defaultBody: `{\n  "text": "Hello world, this is a translation test.",\n  "target_lang": "fr"\n}`,
    mockResponse: `{\n  "translated_text": "Bonjour le monde, ceci est un test de traduction.",\n  "source_lang": "en",\n  "target_lang": "fr",\n  "char_count": 43,\n  "model": "ra_translate"\n}`,
    mockLatency: 420,
  },
  {
    id: 'rephrase', name: 'Rephrase', path: '/v1/rephrase', method: 'POST',
    price: '0.005€', priceNum: 0.005, unit: '/1k chars', category: 'LLM & AI',
    description: 'Text rephrasing — professional, casual, formal, academic styles',
    p50: 480, p99: 1300, sla: 99.9, rate: 50,
    defaultBody: `{\n  "text": "The product is very good and works well.",\n  "style": "professional"\n}`,
    mockResponse: `{\n  "rephrased": "The product demonstrates excellent performance and reliability across all tested use cases.",\n  "style": "professional",\n  "char_count": 42\n}`,
    mockLatency: 480,
  },
  {
    id: 'embed', name: 'Embed', path: '/v1/embed', method: 'POST',
    price: '0.0001€', priceNum: 0.0001, unit: '/1k tokens', category: 'LLM & AI',
    description: 'BGE-m3 multilingual embeddings — 1024 dimensions, batch up to 50',
    p50: 85, p99: 220, sla: 99.99, rate: 200,
    defaultBody: `{\n  "input": "What is the meaning of life?",\n  "model": "bge-m3"\n}`,
    mockResponse: `{\n  "embeddings": [\n    {\n      "index": 0,\n      "embedding": [0.0234, -0.0891, 0.1456, "...", 0.0312],\n      "dimensions": 1024,\n      "token_count": 7\n    }\n  ],\n  "model": "bge-m3",\n  "total_tokens": 7\n}`,
    mockLatency: 85,
  },
  {
    id: 'brand', name: 'Brand', path: '/v1/brand', method: 'POST',
    price: '0.003€', priceNum: 0.003, unit: '/call', category: 'LLM & AI',
    description: 'Brand identity extraction — logo, color palette, fonts, tone',
    p50: 1800, p99: 4200, sla: 99.5, rate: 20,
    defaultBody: `{\n  "url": "https://stripe.com"\n}`,
    mockResponse: `{\n  "brand": {\n    "name": "Stripe",\n    "tagline": "Financial infrastructure for the internet",\n    "colors": {\n      "primary": "#635bff",\n      "secondary": "#0a2540",\n      "accent": "#00d4aa"\n    },\n    "fonts": ["system-ui", "sans-serif"],\n    "tone": "professional, developer-focused, modern"\n  },\n  "logo_url": "https://stripe.com/img/logo.svg",\n  "pages_analyzed": 3\n}`,
    mockLatency: 1800,
  },
  {
    id: 'diff', name: 'Diff', path: '/v1/diff', method: 'POST',
    price: '0.004€', priceNum: 0.004, unit: '/diff', category: 'LLM & AI',
    description: 'Snapshot + diff vs previous version — content change detection',
    p50: 520, p99: 1400, sla: 99.5, rate: 30,
    defaultBody: `{\n  "url": "https://example.com/pricing",\n  "label": "pricing-page"\n}`,
    mockResponse: `{\n  "url": "https://example.com/pricing",\n  "label": "pricing-page",\n  "has_changed": true,\n  "diff": {\n    "added": 3,\n    "removed": 1,\n    "modified": 2\n  },\n  "changes": [\n    { "type": "modified", "preview": "€9 → €12 per month" },\n    { "type": "added", "preview": "Enterprise tier: €49/mo" }\n  ],\n  "snapshot_id": "snap_xyz789",\n  "latency_ms": 520\n}`,
    mockLatency: 520,
  },
  {
    id: 'batch', name: 'Batch', path: '/v1/batch', method: 'POST',
    price: '0.002€', priceNum: 0.002, unit: '/URL', category: 'LLM & AI',
    description: 'Parallel batch scrape of N URLs (1-50) — single API call',
    p50: 2200, p99: 5800, sla: 99.5, rate: 15,
    defaultBody: `{\n  "urls": [\n    "https://example.com",\n    "https://example.org",\n    "https://example.net"\n  ],\n  "format": "markdown"\n}`,
    mockResponse: `{\n  "total": 3,\n  "success": 3,\n  "failed": 0,\n  "results": [\n    { "url": "https://example.com", "status": 200, "tokens": 234 },\n    { "url": "https://example.org", "status": 200, "tokens": 189 },\n    { "url": "https://example.net", "status": 200, "tokens": 312 }\n  ],\n  "total_tokens": 735,\n  "latency_ms": 2200\n}`,
    mockLatency: 2200,
  },
  // ── Maps & Places ──
  {
    id: 'maps', name: 'Maps', path: '/v1/maps/search', method: 'POST',
    price: '0.005€', priceNum: 0.005, unit: '/POI', category: 'Maps & Places',
    description: 'Google Maps POI search — reviews, photos, opening hours',
    p50: 680, p99: 1800, sla: 99.5, rate: 40,
    defaultBody: `{\n  "query": "restaurants near Eiffel Tower",\n  "limit": 5\n}`,
    mockResponse: `{\n  "query": "restaurants near Eiffel Tower",\n  "results": [\n    {\n      "name": "Le Jules Verne",\n      "address": "Avenue Gustave Eiffel, 75007 Paris",\n      "rating": 4.5,\n      "reviews_count": 2340,\n      "price_level": 4,\n      "types": ["restaurant", "french cuisine"]\n    },\n    {\n      "name": "Café de l'Homme",\n      "address": "Place du Trocadéro, 75016 Paris",\n      "rating": 4.2,\n      "reviews_count": 1890,\n      "price_level": 3,\n      "types": ["café", "french cuisine"]\n    }\n  ],\n  "total": 5\n}`,
    mockLatency: 680,
  },
  {
    id: 'route', name: 'Route', path: '/v1/route/classify', method: 'POST',
    price: 'free', priceNum: 0, unit: '/call', category: 'Maps & Places',
    description: 'Zero-shot route classification — categorize user intent',
    p50: 45, p99: 120, sla: 99.99, rate: 500,
    defaultBody: `{\n  "text": "I need to find a plumber in Paris"\n}`,
    mockResponse: `{\n  "classification": "maps_local_search",\n  "confidence": 0.94,\n  "alternatives": [\n    { "label": "maps_local_search", "score": 0.94 },\n    { "label": "search_web", "score": 0.04 },\n    { "label": "answer", "score": 0.02 }\n  ]\n}`,
    mockLatency: 45,
  },
  // ── Developer Tools ──
  {
    id: 'leads', name: 'Leads', path: '/v1/leads/discover', method: 'POST',
    price: 'free', priceNum: 0, unit: '/discover', category: 'Developer Tools',
    description: 'Discover candidate domains from a business query',
    p50: 1200, p99: 3200, sla: 99.5, rate: 20,
    defaultBody: `{\n  "query": "SaaS companies in Berlin"\n}`,
    mockResponse: `{\n  "query": "SaaS companies in Berlin",\n  "candidates": [\n    { "domain": "n26.com", "name": "N26", "confidence": 0.89 },\n    { "domain": "soundcloud.com", "name": "SoundCloud", "confidence": 0.72 },\n    { "domain": "zalando.de", "name": "Zalando", "confidence": 0.65 }\n  ],\n  "total": 10\n}`,
    mockLatency: 1200,
  },
  {
    id: 'monitor', name: 'Monitor', path: '/v1/monitor', method: 'POST',
    price: '0.0005€', priceNum: 0.0005, unit: '/tick', category: 'Developer Tools',
    description: 'Scheduled monitoring with webhook alerts — content change detection',
    p50: 340, p99: 900, sla: 99.9, rate: 100,
    defaultBody: `{\n  "url": "https://example.com/pricing",\n  "interval": "1h",\n  "webhook": "https://your-app.com/webhook"\n}`,
    mockResponse: `{\n  "monitor_id": "mon_abc123",\n  "url": "https://example.com/pricing",\n  "status": "active",\n  "interval": "1h",\n  "next_check": "2026-08-20T15:00:00Z",\n  "checks_performed": 24,\n  "changes_detected": 3\n}`,
    mockLatency: 340,
  },
];

const CATEGORIES = [
  { name: 'Web Intelligence', icon: <Globe size={13} /> },
  { name: 'LLM & AI', icon: <Brain size={13} /> },
  { name: 'Maps & Places', icon: <MapPin size={13} /> },
  { name: 'Developer Tools', icon: <Code size={13} /> },
];

const SIDEBAR_ITEMS = [
  { icon: <Terminal size={14} />, label: 'Playground' },
  { icon: <Key size={14} />, label: 'API Keys' },
  { icon: <BarChart3 size={14} />, label: 'Usage' },
  { icon: <CreditCard size={14} />, label: 'Billing' },
  { icon: <Settings size={14} />, label: 'Settings' },
  { icon: <Shield size={14} />, label: 'Admin', route: '/admin' },
];

/* ─── Main Component ─── */

export function DashboardPage() {
  const [selectedId, setSelectedId] = useState('search');
  const [requestBody, setRequestBody] = useState(ENDPOINTS[0].defaultBody);
  const [response, setResponse] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [activeNav, setActiveNav] = useState('Playground');
  const [credits] = useState(2.00);
  const [clock, setClock] = useState(new Date());
  const [modelStatus] = useState({ loaded: true, name: 'rax_alax_v1' });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({
    'Web Intelligence': true, 'LLM & AI': true, 'Maps & Places': true, 'Developer Tools': true,
  });

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const responseRef = useRef<HTMLPreElement>(null);

  const endpoint = ENDPOINTS.find(e => e.id === selectedId)!;

  // Clock
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Simulate execution
  const handleExecute = useCallback(() => {
    if (loading) return;
    setLoading(true);
    setResponse(null);
    setLatency(null);
    setHistory(prev => [selectedId, ...prev.filter(h => h !== selectedId)].slice(0, 50));

    const start = performance.now();
    const targetLatency = endpoint.mockLatency + (Math.random() - 0.5) * 100;

    // Simulate streaming feel with progressive delay
    setTimeout(() => {
      setLatency(Math.round(performance.now() - start));
      setResponse(endpoint.mockResponse);
      setLoading(false);
    }, Math.max(150, targetLatency * 0.4));
  }, [loading, selectedId, endpoint]);

  // Copy handler
  const handleCopy = useCallback(async (text: string, field: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  }, []);

  // Keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleExecute();
      }
      if (e.key === 'ArrowUp' && e.altKey) {
        e.preventDefault();
        if (historyIdx < history.length - 1) {
          const next = historyIdx + 1;
          setHistoryIdx(next);
          setSelectedId(history[next]);
        }
      }
      if (e.key === 'ArrowDown' && e.altKey) {
        e.preventDefault();
        if (historyIdx > 0) {
          const next = historyIdx - 1;
          setHistoryIdx(next);
          setSelectedId(history[next]);
        } else if (historyIdx === 0) {
          setHistoryIdx(-1);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleExecute, history, historyIdx]);

  // Switch endpoint
  const switchEndpoint = (id: string) => {
    setSelectedId(id);
    setRequestBody(ENDPOINTS.find(e => e.id === id)!.defaultBody);
    setResponse(null);
    setLatency(null);
    setHistoryIdx(-1);
  };

  const toggleCat = (cat: string) => {
    setExpandedCats(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  // Curl command
  const curlCmd = `curl -X ${endpoint.method} https://api.rootaccess.dev${endpoint.path} \\
  -H "Authorization: Bearer ra_your_key" \\
  -H "Content-Type: application/json" \\
  -d '${requestBody}'`;

  const hhmm = clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const yyyymmdd = clock.toISOString().slice(0, 10);

  return (
    <div className="pt-14 flex h-screen overflow-hidden bg-[#09090b] text-[#fafafa] font-mono text-[13px]">
      {/* ═══ LEFT SIDEBAR ═══ */}
      {sidebarOpen && (
        <aside className="w-56 flex-shrink-0 border-r border-[#27272a] flex flex-col bg-[#09090b]">
          {/* Brand header */}
          <header className="px-4 py-3 border-b border-[#27272a]">
            <Link to="/" className="flex items-center gap-2 text-[#fafafa] no-underline">
              <Logo size="sm" />
            </Link>
          </header>

          {/* Status box */}
          <div className="mx-3 mt-3 px-2.5 py-1.5 border border-[#27272a] bg-[#09090b] text-[10px]">
            <div className="flex justify-between"><span className="text-[#71717a]">status</span><span className="text-[#22c55e]">online</span></div>
            <div className="flex justify-between"><span className="text-[#71717a]">model</span><span className="text-[#71717a]">{modelStatus.loaded ? 'rax_alax_v1' : '...'}</span></div>
            <div className="flex justify-between"><span className="text-[#71717a]">uptime</span><span className="text-[#71717a]">99.99%</span></div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-3">
            {/* API Endpoints by category */}
            {CATEGORIES.map(cat => (
              <div key={cat.name} className="mb-1">
                <button
                  onClick={() => toggleCat(cat.name)}
                  className="w-full flex items-center gap-1.5 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-[#71717a] hover:text-[#71717a] transition-colors"
                >
                  {expandedCats[cat.name] ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                  {cat.icon}
                  <span>~/v1/{cat.name.toLowerCase().replace(/ & /g, '_')}</span>
                </button>
                {expandedCats[cat.name] && (
                  <div className="ml-2 mt-0.5">
                    {ENDPOINTS.filter(e => e.category === cat.name).map(ep => (
                      <button
                        key={ep.id}
                        onClick={() => switchEndpoint(ep.id)}
                        className={`w-full flex items-center justify-between px-3 py-1 text-[12px] rounded transition-all ${
                          selectedId === ep.id
                            ? 'bg-[#22c55e]/10 text-[#22c55e] border-l-2 border-[#22c55e]'
                            : 'text-[#71717a] hover:text-[#fafafa] hover:bg-[#18181b] border-l-2 border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${selectedId === ep.id ? 'bg-[#22c55e] shadow-[0_0_6px_#22c55e]' : 'bg-[#71717a]'}`} />
                          {ep.name}
                        </span>
                        <span className="text-[10px] text-[#71717a]">{ep.price}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <div className="border-t border-[#27272a] my-3 mx-3" />

            {/* Management links */}
            {SIDEBAR_ITEMS.map(item => (
              <button
                key={item.label}
                onClick={() => {
                  if ('route' in item && item.route) {
                    window.location.href = item.route;
                  } else {
                    setActiveNav(item.label);
                  }
                }}
                className={`w-full flex items-center gap-2 px-4 py-1.5 text-[12px] transition-colors ${
                  activeNav === item.label
                    ? 'text-[#22c55e] bg-[#22c55e]/5'
                    : 'text-[#71717a] hover:text-[#fafafa] hover:bg-[#18181b]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Footer: credits */}
          <footer className="border-t border-[#27272a] p-3">
            <div className="flex items-center justify-between px-2 py-2 border border-[#27272a] bg-[#09090b]">
              <div>
                <div className="text-[9px] uppercase tracking-[0.18em] text-[#71717a]">credits</div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-[9px] text-[#22c55e]">€</span>
                  <span className="text-[14px] font-bold text-[#fafafa] tabular-nums">{credits.toFixed(2)}</span>
                </div>
              </div>
              <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.14em] text-[#22c55e]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] shadow-[0_0_6px_#22c55e]" />
                live
              </span>
            </div>
            <Link to="/" className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-[#71717a] hover:text-[#71717a] mt-2 transition-colors">
              <LogOut size={12} /> back to site
            </Link>
          </footer>
        </aside>
      )}

      {/* ═══ MAIN CONTENT ═══ */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* ── STATUS BAR (tmux-style) ── */}
        <header className="flex-shrink-0 flex items-center justify-between px-4 h-8 bg-[#09090b] border-b border-[#27272a] text-[10px]">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-[#71717a] hover:text-[#fafafa] transition-colors"
              title="Toggle sidebar"
            >
              {sidebarOpen ? '◀' : '▶'}
            </button>
            <span className="text-[#22c55e]">●</span>
            <span className="font-bold">RootAccess</span>
            <span className="text-[#71717a]">/</span>
            <span className="text-[#71717a]">{activeNav.toLowerCase()}</span>
            {selectedId && activeNav === 'Playground' && (
              <>
                <span className="text-[#71717a]">/</span>
                <span className="text-[#22c55e]">{endpoint.name.toLowerCase()}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 text-[#71717a]">
            <span>llm: <span className="text-[#71717a]">{modelStatus.loaded ? modelStatus.name : '...'}</span></span>
            <span>epoch: <span className="text-[#71717a]">{yyyymmdd}</span></span>
            <span className="tabular-nums text-[#71717a]">{hhmm}</span>
          </div>
        </header>

        {/* ── TOOL HEADER ── */}
        {activeNav === 'Playground' && (
          <div className="px-6 pt-4 pb-3 border-b border-[#27272a]">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-[#71717a]">
              <span>{endpoint.category}</span>
              <span className="flex-1 h-px bg-gradient-to-r from-[#27272a] to-transparent" />
            </div>
            <h1 className="text-[26px] font-medium mt-1 tracking-tight">
              <span className="text-[#71717a]">/v1/</span>
              <span className="text-[#22c55e]">{endpoint.name.toLowerCase()}</span>
            </h1>
            <p className="italic text-[13px] text-[#71717a] mt-1">{endpoint.description}</p>
            <div className="flex flex-wrap gap-5 mt-3 text-[11px] text-[#71717a]">
              <span>cost: <b className="text-[#fafafa]">{endpoint.price}</b>{endpoint.priceNum > 0 ? ` ${endpoint.unit}` : ''}</span>
              <span>p50: <b className="text-[#fafafa]">{endpoint.p50}ms</b></span>
              <span>p99: <b className="text-[#fafafa]">{endpoint.p99}ms</b></span>
              <span>sla: <b className="text-[#fafafa]">{endpoint.sla}%</b></span>
              <span>rate: <b className="text-[#fafafa]">{endpoint.rate}/s</b></span>
            </div>
          </div>
        )}

        {/* ── MAIN WORKSPACE ── */}
        {activeNav === 'Playground' ? (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Terminal window */}
            <div className="flex-1 flex flex-col mx-6 my-4 border border-[#27272a] bg-[#09090b] rounded overflow-hidden min-h-0">
              {/* Terminal header bar */}
              <div className="flex items-center justify-between px-3 h-8 bg-[#09090b] border-b border-[#27272a] flex-shrink-0">
                <div className="flex items-center gap-2">
                  <span className="flex gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#eab308]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" />
                  </span>
                  <span className="text-[10px] text-[#71717a] ml-2">tty/0 · /v1/{endpoint.name.toLowerCase()}</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-[#71717a]">
                  <span>utf-8</span>
                  {latency !== null && <span>{(latency / 1000).toFixed(3)}s</span>}
                  <span className={loading ? 'text-[#eab308]' : 'text-[#22c55e]'}>
                    {loading ? 'streaming' : 'idle'}
                  </span>
                </div>
              </div>

              {/* Terminal body — split into request / response */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                {/* ── REQUEST PANEL ── */}
                <div className="flex-1 flex flex-col min-w-0 border-r border-[#27272a]">
                  {/* Request header */}
                  <div className="flex items-center justify-between px-3 py-1.5 bg-[#09090b] border-b border-[#27272a] flex-shrink-0">
                    <span className="text-[10px] uppercase tracking-[0.15em] text-[#71717a]">request</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#22c55e] font-bold">
                        {endpoint.method} {endpoint.path}
                      </span>
                      <button
                        onClick={() => handleCopy(curlCmd, 'curl')}
                        className="p-1 text-[#71717a] hover:text-[#fafafa] transition-colors"
                        title="Copy as cURL"
                      >
                        {copiedField === 'curl' ? <Check size={11} className="text-[#22c55e]" /> : <Copy size={11} />}
                      </button>
                    </div>
                  </div>

                  {/* Prompt line */}
                  <div className="flex items-center gap-2 px-3 py-2 bg-[#09090b] border-b border-[#27272a] text-[12px] flex-shrink-0">
                    <span className="text-[#71717a]">[</span>
                    <span className="text-[#fafafa] font-bold">software</span>
                    <span className="text-[#ef4444]">@</span>
                    <span className="text-[#fafafa] font-bold">rootaccess</span>
                    <span className="text-[#71717a]">~/v1/{endpoint.name.toLowerCase()}]</span>
                    <span className="text-[#22c55e]">$</span>
                    <button
                      onClick={handleExecute}
                      disabled={loading}
                      className="ml-auto px-2 py-0.5 text-[10px] font-bold bg-[#22c55e]/10 text-[#22c55e] border border-[#22c55e]/30 rounded hover:bg-[#22c55e]/20 transition-colors disabled:opacity-50"
                    >
                      {loading ? <Loader2 size={10} className="animate-spin inline mr-1" /> : <Play size={10} className="inline mr-1" />}
                      {loading ? 'running' : 'run'}
                    </button>
                  </div>

                  {/* Editable JSON body */}
                  <div className="flex-1 overflow-auto p-0 min-h-0">
                    <textarea
                      ref={editorRef}
                      value={requestBody}
                      onChange={(e) => setRequestBody(e.target.value)}
                      className="w-full h-full resize-none bg-transparent p-3 text-[12px] leading-[1.6] text-[#71717a] focus:outline-none focus:text-[#fafafa] transition-colors placeholder:text-[#a1a1aa]"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      spellCheck={false}
                      placeholder="// edit request body..."
                    />
                  </div>
                </div>

                {/* ── RESPONSE PANEL ── */}
                <div className="flex-1 flex flex-col min-w-0">
                  {/* Response header */}
                  <div className="flex items-center justify-between px-3 py-1.5 bg-[#09090b] border-b border-[#27272a] flex-shrink-0">
                    <span className="text-[10px] uppercase tracking-[0.15em] text-[#71717a]">response</span>
                    <div className="flex items-center gap-2">
                      {response && (
                        <>
                          <span className="flex items-center gap-1 text-[10px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                            <span className="text-[#22c55e]">200 OK</span>
                          </span>
                          {latency !== null && (
                            <span className="text-[10px] text-[#71717a]">
                              · {latency}ms · {endpoint.price}
                            </span>
                          )}
                          <button
                            onClick={() => handleCopy(response, 'response')}
                            className="p-1 text-[#71717a] hover:text-[#fafafa] transition-colors"
                            title="Copy response"
                          >
                            {copiedField === 'response' ? <Check size={11} className="text-[#22c55e]" /> : <Copy size={11} />}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Response body */}
                  <div className="flex-1 overflow-auto p-3 min-h-0">
                    {loading && !response ? (
                      <div className="h-full flex flex-col items-center justify-center gap-3 text-[#71717a]">
                        <Loader2 size={24} className="animate-spin text-[#22c55e]" />
                        <span className="text-[11px]">executing request...</span>
                      </div>
                    ) : response ? (
                      <div className="flex flex-col gap-3">
                        <div className="text-[11px] text-[#71717a] pb-2 border-b border-dashed border-[#27272a]">
                          // request {Math.random().toString(36).substring(7).toUpperCase()} — status 200 OK
                        </div>
                        <pre ref={responseRef} className="text-[12px] leading-[1.6] text-[#22c55e]/80 whitespace-pre-wrap break-words">
                          {response}
                        </pre>
                        <div className="text-[11px] text-[#71717a] text-center italic pt-3">
                          // end of stream
                        </div>
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center gap-3 text-[#a1a1aa] select-none">
                        <Terminal size={32} style={{ opacity: 0.3 }} />
                        <span className="text-[11px]">ready :: configure parameters and run</span>
                        <span className="text-[10px] text-[#a1a1aa]">⌘ + Enter to execute</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ── BOTTOM INFO BAR ── */}
            <div className="flex items-center justify-between px-6 pb-4 text-[11px] text-[#71717a]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <Clock size={11} />
                  {latency !== null ? `${latency}ms` : '—'}
                </span>
                <span className="flex items-center gap-1.5">
                  <Zap size={11} />
                  {endpoint.price}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span>18 paid + 2 free endpoints</span>
                <span>·</span>
                <span>no card required · pay-as-you-go</span>
              </div>
            </div>
          </div>
        ) : (
          /* ── NON-PLAYGROUND PAGES ── */
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="text-[#a1a1aa] text-[32px] mb-4">
                {activeNav === 'API Keys' ? <Key size={32} className="mx-auto" /> :
                 activeNav === 'Usage' ? <BarChart3 size={32} className="mx-auto" /> :
                 activeNav === 'Billing' ? <CreditCard size={32} className="mx-auto" /> :
                 <Settings size={32} className="mx-auto" />}
              </div>
              <div className="text-[#71717a] font-mono text-sm">{activeNav}</div>
              <div className="text-[#a1a1aa] text-[11px] mt-1">coming soon</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
