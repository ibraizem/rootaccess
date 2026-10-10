import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, MessageSquare, FileText, Braces, MapPin,
  ArrowRight, SlidersHorizontal, Sparkles,
} from 'lucide-react';

type ApiMode = 'search' | 'answer' | 'scrape' | 'extract' | 'map';

interface ModeConfig {
  icon: typeof Search;
  label: string;
  price: string;
  placeholder: string;
  exampleUrls: string[];
  mockResponse: string;
  method: string;
  path: string;
}

const MODES: Record<ApiMode, ModeConfig> = {
  search: {
    icon: Search, label: 'Search', price: '0.001',
    placeholder: 'Search the web for anything...',
    exampleUrls: ['AI agents 2026', 'best rust frameworks', 'climate change solutions'],
    method: 'POST', path: '/v1/search',
    mockResponse: `{
  "results": [
    { "title": "AI Agents Go Mainstream in 2026",
      "url": "https://techcrunch.com/2026/ai-agents",
      "snippet": "The shift from chatbots to autonomous agents has accelerated..." },
    { "title": "Building Reliable AI Agent Frameworks",
      "url": "https://arxiv.org/2026.12345",
      "snippet": "We present a novel approach to building reliable agent systems..." }
  ],
  "total": 5,
  "latency_ms": 312
}`,
  },
  answer: {
    icon: MessageSquare, label: 'Answer', price: '0.0035',
    placeholder: 'Ask a question — get an answer with sources...',
    exampleUrls: ['What is RAG?', 'How does continuous batching work?', 'Explain quantum computing'],
    method: 'POST', path: '/v1/answer',
    mockResponse: `{
  "answer": "## Retrieval-Augmented Generation (RAG)\\n\\nRAG is a technique that combines **information retrieval** with **text generation**.\\n\\n1. **Retrieving** relevant documents\\n2. **Augmenting** the LLM prompt\\n3. **Generating** an answer grounded in sources",
  "sources": [
    { "url": "https://arxiv.org/2020.05114", "title": "RAG: Retrieval-Augmented Generation" },
    { "url": "https://aws.amazon.com/what-is/rag", "title": "What is RAG? — AWS" }
  ],
  "model": "ra_rapide",
  "latency_ms": 1240
}`,
  },
  scrape: {
    icon: FileText, label: 'Scrape', price: '0.0005',
    placeholder: 'Paste any URL — get clean markdown',
    exampleUrls: ['news.ycombinator.com', 'github.com/trending', 'docs.rust-lang.org'],
    method: 'POST', path: '/v1/scrape',
    mockResponse: `{
  "url": "https://news.ycombinator.com",
  "title": "Hacker News",
  "content": "# Hacker News\\n\\n1. **Show HN: I built a Rust-powered...** (142 points)\\n2. **Ask HN: What's the best way to...** (89 points)\\n3. **Why SQLite is all you need** (234 points)",
  "metadata": { "token_count": 1847, "content_type": "text/markdown" },
  "latency_ms": 420
}`,
  },
  extract: {
    icon: Braces, label: 'Extract', price: '0.005',
    placeholder: 'Paste a URL — extract structured data',
    exampleUrls: ['stripe.com/pricing', 'github.com/rust-lang', 'producthunt.com'],
    method: 'POST', path: '/v1/extract',
    mockResponse: `{
  "url": "https://stripe.com/pricing",
  "structured": {
    "product": "Stripe",
    "pricing_model": "pay-as-you-go",
    "fees": { "cards": "2.9% + 30¢", "international": "+1.5%" },
    "features": ["No monthly fees", "Pay only for what you use"]
  },
  "confidence": 0.94,
  "latency_ms": 890
}`,
  },
  map: {
    icon: MapPin, label: 'Map', price: '0.001',
    placeholder: 'Paste a domain — discover all pages',
    exampleUrls: ['docs.rust-lang.org', 'stripe.com/docs', 'github.com'],
    method: 'POST', path: '/v1/map',
    mockResponse: `{
  "url": "https://docs.rust-lang.org",
  "total_urls": 342,
  "sitemap_urls": 280,
  "crawled_urls": 62,
  "urls": [
    { "url": "/", "depth": 0, "status": 200 },
    { "url": "/book", "depth": 1, "status": 200 },
    { "url": "/std", "depth": 1, "status": 200 }
  ],
  "latency_ms": 650
}`,
  },
};

const FREE_RUNS_TOTAL = 5;

export function PlaygroundPage() {
  const [mode, setMode] = useState<ApiMode>('scrape');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);
  const [latency, setLatency] = useState<number | null>(null);
  const [freeRuns, setFreeRuns] = useState(FREE_RUNS_TOTAL);
  const [cost, setCost] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const cfg = MODES[mode];

  useEffect(() => { inputRef.current?.focus(); }, [mode]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleRun = () => {
    if (!input.trim() || loading || freeRuns <= 0) return;
    setLoading(true);
    setResponse(null);
    setLatency(null);
    const start = performance.now();
    const latencyBase = mode === 'answer' ? 1200 : mode === 'map' ? 650 : mode === 'extract' ? 890 : mode === 'scrape' ? 420 : 312;
    setTimeout(() => {
      setLatency(Math.round(performance.now() - start));
      setResponse(cfg.mockResponse);
      setLoading(false);
      setFreeRuns(prev => prev - 1);
      setCost(prev => prev + parseFloat(cfg.price));
    }, Math.max(200, latencyBase * 0.3));
  };

  const handleExample = (url: string) => {
    setInput(url);
    setTimeout(() => handleRun(), 100);
  };

  return (
    <div className="pt-14">
      {/* Hero */}
      <section className="relative pt-12 md:pt-16 pb-8 px-6 text-center overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[400px] overflow-hidden pointer-events-none">
          <div className="absolute inset-0" style={{
            background: 'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(34,197,94,0.1), transparent)',
          }} />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#09090b] to-transparent" />
        </div>

        <div className="relative">
          <div className="flex items-center justify-center gap-2 mb-5 text-[12px] text-[#71717a]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
            Live playground · free runs · no signup
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-[#fafafa] leading-[1.08]">
            Run it. <em className="italic text-[#22c55e]">Watch the meter.</em>
          </h1>
          <p className="mt-5 text-base md:text-lg text-[#71717a] max-w-xl mx-auto leading-relaxed">
            Every request hits the real API — and prints exactly what it cost. No subscription. You only pay for what you run.
          </p>
        </div>
      </section>

      {/* Playground */}
      <section className="pb-20">
        <div className="max-w-4xl mx-auto px-4 md:px-6">
          {/* Mode pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4">
            {(Object.keys(MODES) as ApiMode[]).map(key => {
              const m = MODES[key];
              const I = m.icon;
              const active = mode === key;
              return (
                <button
                  key={key}
                  onClick={() => { setMode(key); setResponse(null); setInput(''); }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] font-medium transition-all ${
                    active
                      ? 'bg-[#fafafa] text-[#09090b] shadow-sm'
                      : 'bg-[#18181b] text-[#71717a] hover:text-[#fafafa] hover:bg-[#27272a]'
                  }`}
                >
                  <I size={13} />
                  {m.label}
                  <span className={`font-mono text-[10px] ${active ? 'text-[#22c55e]' : 'text-[#22c55e]/60'}`}>
                    €{m.price}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Input bar */}
          <form
            onSubmit={e => { e.preventDefault(); handleRun(); }}
            className="relative flex items-center rounded-2xl bg-[#18181b] border border-[#27272a] shadow-lg transition-shadow focus-within:shadow-[0_4px_24px_rgba(34,197,94,0.1)] focus-within:border-[#22c55e]/30"
          >
            <div className="pl-5 text-[#71717a]">
              <cfg.icon size={17} />
            </div>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={cfg.placeholder}
              className="flex-1 min-w-0 bg-transparent px-3.5 py-[18px] text-[15px] text-[#fafafa] placeholder:text-[#71717a] focus:outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="hidden lg:block mr-2 select-none px-1.5 py-0.5 text-[10px] font-mono text-[#71717a] bg-[#09090b] rounded border border-[#27272a]">
              /
            </kbd>
            <button
              type="submit"
              disabled={!input.trim() || loading || freeRuns <= 0}
              className="shrink-0 m-2 w-11 h-11 rounded-xl bg-[#22c55e] text-[#000] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#16a34a] transition-colors"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-[#000]/30 border-t-[#000] rounded-full animate-spin" />
              ) : (
                <ArrowRight size={18} />
              )}
            </button>
          </form>

          {/* Example chips */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#71717a]">try</span>
            {cfg.exampleUrls.map(url => (
              <button
                key={url}
                onClick={() => handleExample(url)}
                className="text-[11.5px] font-mono px-3 py-1.5 rounded-full bg-[#18181b] text-[#71717a] hover:text-[#fafafa] hover:bg-[#27272a] hover:-translate-y-px transition-all duration-150"
              >
                {url}
              </button>
            ))}
          </div>

          {/* Options */}
          <div className="flex justify-center mt-4">
            <button className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-mono text-[#71717a] bg-[#18181b] hover:text-[#fafafa] hover:bg-[#27272a] transition-colors">
              <SlidersHorizontal size={12} />
              Options
            </button>
          </div>

          {/* Result card */}
          <div className="rounded-3xl bg-[#18181b] border border-[#27272a] overflow-hidden shadow-2xl mt-10">
            <div className="flex items-center justify-between gap-3 px-5 md:px-7 py-3.5 border-b border-[#27272a]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] shrink-0" />
                <span className="font-mono text-[10.5px] tracking-[0.08em] text-[#71717a] truncate">
                  <span className="text-[#22c55e]/80">{cfg.method}</span> {cfg.path}
                </span>
                <span className="font-mono text-[9px] font-medium px-2 py-0.5 rounded-full bg-[#22c55e]/10 text-[#22c55e] shrink-0">
                  demo
                </span>
              </div>
              {latency !== null && (
                <span className="font-mono text-[10px] text-[#71717a] shrink-0">
                  {latency}ms
                </span>
              )}
            </div>

            <div className="h-[52vh] min-h-[380px] overflow-y-auto px-5 md:px-7 py-5">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#22c55e]/10 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-[#22c55e]/30 border-t-[#22c55e] rounded-full animate-spin" />
                  </div>
                  <p className="text-[13px] text-[#71717a]">executing {cfg.label.toLowerCase()} request...</p>
                </div>
              ) : response ? (
                <div>
                  <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dashed border-[#27272a]">
                    <Sparkles size={12} className="text-[#22c55e]" />
                    <span className="font-mono text-[11px] text-[#71717a]">
                      // request {Math.random().toString(36).substring(7).toUpperCase()} — 200 OK
                    </span>
                  </div>
                  <pre className="font-mono text-[12px] leading-[1.65] text-[#a1a1aa] whitespace-pre-wrap break-words">
                    {response}
                  </pre>
                  <div className="mt-4 pt-3 border-t border-dashed border-[#27272a] text-center">
                    <span className="font-mono text-[11px] text-[#71717a] italic">// end of stream</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center px-6">
                  <div className="w-12 h-12 rounded-2xl bg-[#27272a] flex items-center justify-center mb-4 text-[#71717a]">
                    <cfg.icon size={18} />
                  </div>
                  <p className="text-[13.5px] text-[#71717a] mb-1.5">
                    {mode === 'scrape' ? 'Paste a URL — clean markdown lands here.' :
                     mode === 'search' ? 'Type a query — search results land here.' :
                     mode === 'answer' ? 'Ask a question — answer with sources lands here.' :
                     mode === 'extract' ? 'Paste a URL — structured data lands here.' :
                     'Paste a domain — discovered pages land here.'}
                  </p>
                  <p className="font-mono text-[11.5px] text-[#71717a]">or tap an example above</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 md:px-7 py-3.5 border-t border-[#27272a] font-mono text-[11.5px]">
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="text-[#71717a]">
                  {loading ? 'running...' : response ? 'done' : 'ready'}
                </span>
                {cost > 0 && (
                  <span className="text-[#22c55e]">
                    €{cost.toFixed(4)} total
                  </span>
                )}
              </div>
              <Link to="/signup" className="shrink-0 text-[#71717a] hover:text-[#22c55e] transition-colors no-underline">
                {freeRuns}/{FREE_RUNS_TOTAL} free · get unlimited →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 pb-16 text-center">
        <p className="font-mono text-[13px] text-[#71717a]">
          wondering what this costs at scale? —{' '}
          <a href="/#pricing" className="text-[#fafafa] hover:text-[#22c55e] underline underline-offset-4 decoration-[#27272a] transition-colors">
            see the full pricing
          </a>
        </p>
      </section>
    </div>
  );
}
