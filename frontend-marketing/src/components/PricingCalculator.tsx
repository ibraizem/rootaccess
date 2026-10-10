import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { TrendingDown, Zap } from 'lucide-react';

type ComparisonKey = 'scrape' | 'search' | 'answer' | 'translate';

interface ComparisonConfig {
  label: string;
  unit: string;
  raPrice: number;
  competitor: { name: string; price: number; plan: string };
  sliderMin: number;
  sliderMax: number;
  sliderStep: number;
  defaultVolume: number;
}

const COMPARISONS: Record<ComparisonKey, ComparisonConfig> = {
  scrape: {
    label: 'Scraping', unit: 'pages', raPrice: 0.0005,
    competitor: { name: 'Firecrawl', price: 0.003, plan: '$99/mo for 100k pages' },
    sliderMin: 1000, sliderMax: 200000, sliderStep: 1000, defaultVolume: 25000,
  },
  search: {
    label: 'Web Search', unit: 'queries', raPrice: 0.001,
    competitor: { name: 'SerpApi', price: 0.005, plan: '$50/mo for 10k queries' },
    sliderMin: 500, sliderMax: 50000, sliderStep: 500, defaultVolume: 10000,
  },
  answer: {
    label: 'LLM Answer', unit: 'queries', raPrice: 0.002,
    competitor: { name: 'OpenAI', price: 0.01, plan: 'GPT-4o pay-per-token' },
    sliderMin: 500, sliderMax: 20000, sliderStep: 500, defaultVolume: 5000,
  },
  translate: {
    label: 'Translation', unit: '1k chars', raPrice: 0.005,
    competitor: { name: 'DeepL', price: 0.02, plan: '€5.49/mo for 500k chars' },
    sliderMin: 100, sliderMax: 10000, sliderStep: 100, defaultVolume: 2000,
  },
};

export function PricingCalculator() {
  const [activeTab, setActiveTab] = useState<ComparisonKey>('scrape');
  const [volume, setVolume] = useState(COMPARISONS.scrape.defaultVolume);
  const config = COMPARISONS[activeTab];

  const handleTabChange = (key: ComparisonKey) => {
    setActiveTab(key);
    setVolume(COMPARISONS[key].defaultVolume);
  };

  const costs = useMemo(() => {
    const ra = volume * config.raPrice;
    const competitor = volume * config.competitor.price;
    const savings = competitor - ra;
    const savingsPercent = competitor > 0 ? Math.round((savings / competitor) * 100) : 0;
    return { ra, competitor, savings, savingsPercent };
  }, [volume, config]);

  return (
    <section className="py-20 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <span className="font-mono text-xs uppercase tracking-wider text-[#22c55e] mb-3 block">
            // pricing calculator
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#fafafa] mb-3">
            Compare your costs.
          </h2>
          <p className="text-[#a1a1aa] max-w-lg mx-auto">
            Pay-as-you-go vs subscription. Slide the volume to see the savings.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {(Object.keys(COMPARISONS) as ComparisonKey[]).map((key) => (
            <button
              key={key}
              onClick={() => handleTabChange(key)}
              className={`px-4 py-2 text-[12px] font-mono rounded-full border transition-all ${
                activeTab === key
                  ? 'bg-[#fafafa] text-[#09090b] border-[#fafafa]'
                  : 'bg-[#18181b] border-[#27272a] text-[#a1a1aa] hover:text-[#fafafa] hover:border-[#3f3f46]'
              }`}
            >
              {COMPARISONS[key].label}
            </button>
          ))}
        </div>

        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="p-6 sm:p-8 bg-[#18181b] border border-[#27272a] rounded-2xl"
        >
          <div className="mb-8">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[13px] text-[#a1a1aa]">Monthly volume</span>
              <span className="font-mono text-lg font-bold text-[#fafafa]">
                {volume.toLocaleString()} <span className="text-[12px] text-[#71717a]">{config.unit}</span>
              </span>
            </div>
            <input
              type="range"
              min={config.sliderMin}
              max={config.sliderMax}
              step={config.sliderStep}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between mt-1 text-[10px] font-mono text-[#71717a]">
              <span>{config.sliderMin.toLocaleString()}</span>
              <span>{config.sliderMax.toLocaleString()}</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mb-6">
            <div className="p-5 bg-[#09090b] rounded-xl border border-[#22c55e]/20">
              <div className="flex items-center gap-2 mb-2">
                <Zap size={14} className="text-[#22c55e]" />
                <span className="text-[11px] text-[#71717a] font-mono">RootAccess v2</span>
              </div>
              <div className="font-mono text-3xl font-bold text-[#22c55e]">€{costs.ra.toFixed(2)}</div>
              <div className="text-[11px] text-[#71717a] mt-1 font-mono">pay-as-you-go · no subscription</div>
            </div>
            <div className="p-5 bg-[#09090b] rounded-xl border border-[#27272a]">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown size={14} className="text-[#71717a]" />
                <span className="text-[11px] text-[#71717a] font-mono">{config.competitor.name}</span>
              </div>
              <div className="font-mono text-3xl font-bold text-[#71717a]">€{costs.competitor.toFixed(2)}</div>
              <div className="text-[11px] text-[#71717a] mt-1 font-mono">{config.competitor.plan}</div>
            </div>
          </div>

          <div className="text-center p-4 bg-[#22c55e]/5 rounded-xl border border-[#22c55e]/20">
            <span className="font-mono text-[13px] text-[#22c55e]">
              You save{' '}
              <span className="font-bold text-lg">€{costs.savings.toFixed(2)}</span>
              {' '}/ month{' '}
              <span className="text-[11px] text-[#71717a]">({costs.savingsPercent}%)</span>
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
