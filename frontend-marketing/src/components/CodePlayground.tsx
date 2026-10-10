import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

type ApiTab = 'search' | 'scrape' | 'answer';

interface TabConfig {
  label: string;
  curl: string;
  response: string;
  status: string;
  latency: string;
  cost: string;
}

const TABS: Record<ApiTab, TabConfig> = {
  search: {
    label: '/v1/search',
    curl: `curl -X POST https://api.rootaccess.dev/v1/search \\
  -H "Authorization: Bearer ra_your_key" \\
  -d '{"query":"AI news 2026","limit":5}'`,
    response: `{
  "results": [
    { "title": "AI Agents Go Mainstream",
      "url": "https://...",
      "snippet": "..." },
    ...
  ],
  "total": 5,
  "latency_ms": 847
}`,
    status: '200 OK',
    latency: '847ms',
    cost: '0.001€',
  },
  scrape: {
    label: '/v1/scrape',
    curl: `curl -X POST https://api.rootaccess.dev/v1/scrape \\
  -H "Authorization: Bearer ra_your_key" \\
  -d '{"url":"https://example.com","format":"markdown"}'`,
    response: `{
  "url": "https://example.com",
  "title": "Example Domain",
  "content": "# Example Domain\\n\\nThis domain is...",
  "metadata": { "token_count": 234 },
  "tier_used": "http"
}`,
    status: '200 OK',
    latency: '312ms',
    cost: '0.0005€',
  },
  answer: {
    label: '/v1/answer',
    curl: `curl -X POST https://api.rootaccess.dev/v1/answer \\
  -H "Authorization: Bearer ra_your_key" \\
  -d '{"query":"What is RAG?","depth":"fast"}'`,
    response: `{
  "answer": "RAG (Retrieval-Augmented Generation) is...",
  "sources": [
    { "url": "https://...", "title": "..." },
    { "url": "https://...", "title": "..." }
  ],
  "model": "ra_rapide",
  "latency_ms": 1240
}`,
    status: '200 OK',
    latency: '1.2s',
    cost: '0.002€',
  },
};

export function CodePlayground() {
  const [activeTab, setActiveTab] = useState<ApiTab>('search');
  const [copied, setCopied] = useState(false);
  const tab = TABS[activeTab];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(tab.curl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-2xl bg-[#18181b] border border-[#27272a] overflow-hidden shadow-2xl">
      <div className="flex items-center justify-between px-5 py-3 border-b border-[#27272a]">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
          <span className="font-mono text-[11px] text-[#71717a]">
            <span className="text-[#22c55e]">{tab.status}</span> · {tab.latency} · <span className="font-bold">{tab.cost}</span>
          </span>
        </div>
        <button
          onClick={handleCopy}
          className="p-1.5 rounded-lg hover:bg-[#27272a] text-[#71717a] hover:text-[#fafafa] transition-colors"
          title="Copy cURL"
        >
          {copied ? <Check size={13} className="text-[#22c55e]" /> : <Copy size={13} />}
        </button>
      </div>

      <div className="flex border-b border-[#27272a]">
        {(Object.keys(TABS) as ApiTab[]).map((key) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex-1 px-3 py-2.5 text-[12px] font-mono transition-colors ${
              activeTab === key
                ? 'text-[#fafafa] border-b-2 border-[#22c55e] bg-[#22c55e]/5'
                : 'text-[#71717a] hover:text-[#fafafa] hover:bg-[#18181b]'
            }`}
          >
            {TABS[key].label}
          </button>
        ))}
      </div>

      <div className="p-4 overflow-x-auto max-h-[200px] overflow-y-auto">
        <pre className="text-[12px] leading-[1.6] font-mono text-[#a1a1aa]">
          <code>{tab.curl}</code>
        </pre>
      </div>

      <div className="border-t border-[#27272a] bg-[#09090b] p-4 max-h-[240px] overflow-y-auto">
        <div className="text-[10px] font-mono text-[#71717a] mb-2">// response</div>
        <pre className="text-[12px] leading-[1.6] font-mono text-[#a1a1aa] overflow-x-auto">
          <code>{tab.response}</code>
        </pre>
      </div>
    </div>
  );
}
