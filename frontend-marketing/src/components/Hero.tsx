import { Badge } from './Badge';
import { CodePlayground } from './CodePlayground';
import { motion } from 'framer-motion';

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-24">
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(34,197,94,0.08), transparent)',
      }} />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16">
        <div className="grid lg:grid-cols-[1fr_420px] gap-12 lg:gap-16 items-start">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Badge variant="accent" shimmer className="mb-6">
              &gt; the web infrastructure for ai agents
            </Badge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-normal tracking-tight leading-[1.08] text-[#fafafa] mb-6">
              One API.{' '}
              <span className="text-[#22c55e]">Search.</span>{' '}
              <span className="text-[#3b82f6]">Scrape.</span>{' '}
              <span className="text-[#fafafa]">Answer.</span>
              <br />
              <span className="text-[#71717a]">Extract.</span>{' '}
              <span className="text-[#fafafa]">Translate.</span>{' '}
              <em className="text-[#22c55e] italic">Ship faster.</em>
            </h1>

            <p className="text-base md:text-lg text-[#a1a1aa] max-w-xl mb-8 leading-relaxed">
              Pay-as-you-go, no subscription. Free endpoints to get started.
              <br />
              18 APIs. One token. Zero vendor lock-in.
            </p>

            <div className="flex flex-wrap gap-3 mb-8">
              <a href="/signup" className="px-6 py-2.5 text-[15px] font-medium bg-[#22c55e] text-[#000] rounded-full hover:bg-[#16a34a] transition-colors no-underline">
                Get API key
              </a>
              <a href="/playground" className="px-6 py-2.5 text-[15px] font-medium bg-[#18181b] border border-[#27272a] text-[#fafafa] rounded-full hover:bg-[#27272a] transition-colors no-underline">
                Try playground
              </a>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: '€0.001/search', color: 'text-[#3b82f6]' },
                { label: '€0.0005/scrape', color: 'text-[#22c55e]' },
                { label: '€0.002/answer', color: 'text-[#a855f7]' },
                { label: 'FREE route', color: 'text-[#22c55e]' },
              ].map((item) => (
                <span
                  key={item.label}
                  className={`font-mono text-[11px] px-2.5 py-1 bg-[#18181b] border border-[#27272a] rounded-full ${item.color}`}
                >
                  {item.label}
                </span>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="lg:sticky lg:top-20"
          >
            <CodePlayground />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
