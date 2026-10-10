import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Terminal, Clock, DollarSign, FileText } from 'lucide-react';

interface AgentViewProps {
  isOpen: boolean;
  onClose: () => void;
}

const MARKDOWN_CONTENT = `# RootAccess v2 — the web infrastructure for ai agents

One API. Search. Scrape. Answer. Extract. Translate. Ship faster.

Pay-as-you-go, no subscription. Free endpoints to get started.
18 APIs. One token. Zero vendor lock-in.

## Capabilities

| endpoint        | returns                          | price         |
| --------------- | -------------------------------- | ------------- |
| /v1/search      | multi-engine web search          | €0.001/call   |
| /v1/scrape      | any URL → clean markdown         | €0.0005/page  |
| /v1/answer      | cited answer from the live web   | €0.002/query  |
| /v1/translate   | 30+ language translation         | €0.005/1k chars |
| /v1/crawl       | whole sites, streamed            | €0.0005/page  |
| /v1/map         | every URL on a site              | €0.001/site   |
| /v1/brand       | brand identity extraction        | €0.003/call   |
| /v1/embed       | BGE-m3 multilingual embeddings   | €0.0001/1k tokens |

## Pricing

Pay-as-you-go. No subscription. Credits never expire.
Zero markup on model tokens.

> 1,000 scrapes → €0.50 · zero scrapes → €0.00

## Free Endpoints

- /v1/route/classify — zero-shot route classification (FREE)
- /v1/leads/discover — discover candidate domains (FREE)

## Models

- ra_rapide — local LLM, fastest
- ra_equilibre — local LLM, balanced
- ra_profonde — local LLM, deep RAG
- ra_max — local LLM, max quality
- Cerebras fallback — cloud, automatic

## Begin

Free credits on signup, no card → https://app.rootaccess.dev

---
{ "this_page": { "scraped_for": "€0.001", "format": "markdown" } }`;

export function AgentView({ isOpen, onClose }: AgentViewProps) {
  const [typedContent, setTypedContent] = useState('');
  const [showMeta, setShowMeta] = useState(false);

  useEffect(() => {
    if (!isOpen) { setTypedContent(''); setShowMeta(false); return; }
    let i = 0;
    const chars = MARKDOWN_CONTENT;
    const interval = setInterval(() => {
      i += 2;
      if (i >= chars.length) { setTypedContent(chars); setShowMeta(true); clearInterval(interval); }
      else { setTypedContent(chars.slice(0, i)); }
    }, 10);
    return () => clearInterval(interval);
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] bg-[#09090b]/95 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-4 sm:inset-8 lg:inset-16 bg-[#18181b] border border-[#27272a] rounded-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#27272a] bg-[#09090b]/50">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#ef4444]/60" />
                  <span className="w-3 h-3 rounded-full bg-[#eab308]/60" />
                  <span className="w-3 h-3 rounded-full bg-[#22c55e]/60" />
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-[#a1a1aa]">
                  <Terminal size={13} className="text-[#22c55e]" />
                  <span>Agent view</span>
                  <span className="text-[#71717a]">·</span>
                  <span>llmlayer.ai</span>
                </div>
              </div>
              <button onClick={onClose} className="p-1.5 rounded hover:bg-[#27272a] text-[#a1a1aa] hover:text-[#fafafa] transition-colors" title="Close (Esc)">
                <X size={16} />
              </button>
            </div>

            <div className="px-4 py-2 border-b border-[#27272a] bg-[#09090b]/30 font-mono text-xs flex flex-wrap items-center gap-4 text-[#a1a1aa]">
              <span className="text-[#22c55e] font-bold">GET</span>
              <span>https://rootaccess.dev</span>
              <span className="text-[#71717a]">└─</span>
              <span className="text-[#22c55e]">200 OK</span>
              <span className="text-[#71717a]">·</span>
              <span>text/html 412 KB → markdown 6.1 KB</span>
              <span className="text-[#71717a]">·</span>
              <span className="flex items-center gap-1"><Clock size={11} /> 0.42s</span>
              <span className="text-[#71717a]">·</span>
              <span className="flex items-center gap-1 text-[#22c55e]"><DollarSign size={11} /> €0.001</span>
            </div>

            <div className="flex-1 overflow-auto p-6 sm:p-8">
              <div className="max-w-3xl">
                <div className="font-mono text-sm leading-relaxed text-[#a1a1aa] whitespace-pre-wrap">
                  {typedContent.split('\n').map((line, i) => {
                    if (line.startsWith('# ')) return <h1 key={i} className="text-2xl font-bold text-[#fafafa] mt-6 mb-3 font-display">{line.slice(2)}</h1>;
                    if (line.startsWith('## ')) return <h2 key={i} className="text-lg font-semibold text-[#fafafa] mt-5 mb-2 font-display">{line.slice(3)}</h2>;
                    if (line.startsWith('| ') && !line.startsWith('| --')) {
                      const cells = line.split('|').filter(c => c.trim()).map(c => c.trim());
                      const isHeader = i + 1 < MARKDOWN_CONTENT.split('\n').length && MARKDOWN_CONTENT.split('\n')[i + 1]?.startsWith('| --');
                      if (isHeader) return <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-4 py-1.5 border-b border-[#27272a] text-xs text-[#71717a] font-mono">{cells.map((cell, j) => <span key={j}>{cell}</span>)}</div>;
                      return <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-4 py-1.5 border-b border-[#27272a]/50 font-mono text-xs"><span className="text-[#22c55e]">{cells[0]}</span><span className="text-[#a1a1aa]">{cells[1]}</span><span className="text-[#fafafa]">{cells[2]}</span></div>;
                    }
                    if (line.startsWith('| --')) return null;
                    if (line.startsWith('- ')) return <div key={i} className="ml-4 py-0.5"><span className="text-[#22c55e] mr-2">·</span>{line.slice(2)}</div>;
                    if (line.startsWith('> ')) return <div key={i} className="ml-4 py-1 text-[#fafafa] italic border-l-2 border-[#22c55e]/30 pl-3">{line.slice(2)}</div>;
                    if (line.startsWith('---')) return <hr key={i} className="my-4 border-[#27272a]" />;
                    if (line.startsWith('{')) return <div key={i} className="mt-2 p-3 bg-[#09090b] rounded border border-[#27272a] font-mono text-xs text-[#22c55e]">{line}</div>;
                    if (!line.trim()) return <div key={i} className="h-2" />;
                    return <div key={i} className="py-0.5">{line}</div>;
                  })}
                </div>

                {showMeta && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="mt-8 p-4 bg-[#09090b] border border-[#27272a] rounded-lg">
                    <div className="flex items-center gap-2 text-xs font-mono text-[#a1a1aa] mb-2">
                      <FileText size={13} className="text-[#22c55e]" />
                      <span>You're seeing what your agent sees.</span>
                    </div>
                    <p className="text-xs text-[#71717a] leading-relaxed">This page collapsed into 6 KB of meaning for a tenth of a cent.</p>
                    <p className="text-xs text-[#22c55e] mt-2">Scrape your own site → POST /v1/scrape {"{"}"url":"..."{"}"}</p>
                  </motion.div>
                )}
              </div>
            </div>

            <div className="px-4 py-2 border-t border-[#27272a] bg-[#09090b]/50 font-mono text-xs text-[#71717a] flex items-center gap-2">
              <span className="text-[#22c55e]">back to human</span>
              <span className="text-[#71717a]">·</span>
              <kbd className="px-1.5 py-0.5 bg-[#18181b] border border-[#27272a] rounded text-[10px]">esc</kbd>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
