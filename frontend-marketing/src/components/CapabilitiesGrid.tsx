import { motion } from 'framer-motion';
import { Globe, FileText, Code2, MapPin } from 'lucide-react';

const CAPABILITIES = [
  {
    title: 'Web Extraction',
    subtitle: '/v1/scrape',
    description: 'Any URL to clean Markdown. Anti-bot proxy, stealth mode, RA-pilot browser engine.',
    price: '€0.0005/page',
    icon: <Globe size={20} />,
    color: 'text-[#22c55e]',
    preview: (
      <div className="mt-3 p-3 bg-[#09090b] rounded-lg border border-[#27272a] font-mono text-[11px] leading-relaxed">
        <div className="text-[#71717a] mb-1">// input</div>
        <div className="text-[#a1a1aa]">https://example.com</div>
        <div className="text-[#71717a] mt-2 mb-1">// output (markdown)</div>
        <div className="text-[#22c55e]"># Example Domain</div>
        <div className="text-[#a1a1aa]">This domain is for use in...</div>
      </div>
    ),
  },
  {
    title: 'Cited Answer Engine',
    subtitle: '/v1/answer',
    description: 'RAG Q&A with cited sources from the live web. Fast, balanced, or deep research depth.',
    price: '€0.002/query',
    icon: <FileText size={20} />,
    color: 'text-[#a855f7]',
    preview: (
      <div className="mt-3 p-3 bg-[#09090b] rounded-lg border border-[#27272a] font-mono text-[11px] leading-relaxed">
        <div className="text-[#a1a1aa] mb-1">RAG (Retrieval-Augmented Generation) is...</div>
        <div className="flex gap-2 mt-2">
          <span className="text-[#3b82f6]">[1]</span>
          <span className="text-[#a1a1aa]">arxiv.org</span>
          <span className="text-[#3b82f6]">[2]</span>
          <span className="text-[#a1a1aa]">openai.com</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Structured Extract',
    subtitle: '/v2/extract',
    description: 'URL to schema-typed JSON. Modes: json, summary, qa, links, brand.',
    price: '€0.005/mode',
    icon: <Code2 size={20} />,
    color: 'text-[#3b82f6]',
    preview: (
      <div className="mt-3 p-3 bg-[#09090b] rounded-lg border border-[#27272a] font-mono text-[11px] leading-relaxed">
        <div className="text-[#71717a] mb-1">// mode: "json"</div>
        <div className="text-[#a1a1aa]">{'{'}</div>
        <div className="text-[#a1a1aa] pl-2">"name": "Acme Corp",</div>
        <div className="text-[#a1a1aa] pl-2">"industry": "SaaS",</div>
        <div className="text-[#a1a1aa] pl-2">"employees": "50-200"</div>
        <div className="text-[#a1a1aa]">{'}'}</div>
      </div>
    ),
  },
  {
    title: 'Brand + Maps Intelligence',
    subtitle: '/v1/maps',
    description: 'Google Maps POI search, reviews, photos. Brand identity extraction.',
    price: '€0.005/POI',
    icon: <MapPin size={20} />,
    color: 'text-[#eab308]',
    preview: (
      <div className="mt-3 p-3 bg-[#09090b] rounded-lg border border-[#27272a] font-mono text-[11px] leading-relaxed">
        <div className="text-[#71717a] mb-1">// POI result</div>
        <div className="text-[#a1a1aa]">Blue Bottle Coffee</div>
        <div className="text-[#a1a1aa]">315 Linden St, San Francisco</div>
        <div className="text-[#a1a1aa]">4.6 · 1,247 reviews</div>
      </div>
    ),
  },
];

export function CapabilitiesGrid() {
  return (
    <section id="capabilities" className="py-20 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <span className="font-mono text-xs uppercase tracking-wider text-[#22c55e] mb-3 block">
            // capabilities
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#fafafa] mb-3">
            Everything your agent needs.
          </h2>
          <p className="text-[#a1a1aa] max-w-lg mx-auto">
            One token. 18 endpoints. From search to structured extraction, cited answers to brand intelligence.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {CAPABILITIES.map((cap, i) => (
            <motion.div
              key={cap.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="p-6 rounded-2xl border border-[#27272a] bg-[#18181b] hover:border-[#3f3f46] transition-colors"
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`p-2 rounded-lg bg-[#09090b] border border-[#27272a] ${cap.color}`}>
                  {cap.icon}
                </div>
                <span className="font-mono text-[11px] text-[#71717a]">{cap.subtitle}</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-[#fafafa] mb-1">{cap.title}</h3>
              <p className="text-[13px] text-[#a1a1aa] mb-2 leading-relaxed">{cap.description}</p>
              <span className={`font-mono text-xs font-bold ${cap.color}`}>{cap.price}</span>
              {cap.preview}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
