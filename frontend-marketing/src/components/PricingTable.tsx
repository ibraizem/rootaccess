import { motion } from 'framer-motion';
import { PRICING, PACKS } from '../data/pricing';
import { Star } from 'lucide-react';

export function PricingTable() {
  return (
    <section id="pricing" className="py-20 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <span className="font-mono text-xs uppercase tracking-wider text-[#22c55e] mb-3 block">
            // pricing
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#fafafa] mb-3">
            Transparent. No hidden fees.
          </h2>
          <p className="text-[#a1a1aa] max-w-lg mx-auto">
            Pay-as-you-go. No subscription. Credits never expire. Zero markup on model tokens.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 mb-12">
          {PACKS.map((pack, i) => (
            <motion.div
              key={pack.amount}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: i * 0.1 }}
              className={`relative p-6 rounded-2xl border text-center ${
                pack.best
                  ? 'bg-[#22c55e]/5 border-[#22c55e]/30'
                  : 'bg-[#18181b] border-[#27272a]'
              }`}
            >
              {pack.best && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-[#22c55e] text-[#000] rounded-full flex items-center gap-1">
                    <Star size={10} /> Best Value
                  </span>
                </div>
              )}
              <div className="font-mono text-[11px] text-[#71717a] mb-2 uppercase tracking-wider">{pack.label}</div>
              <div className={`font-display text-4xl font-bold mb-1 ${pack.best ? 'text-[#22c55e]' : 'text-[#fafafa]'}`}>
                €{pack.amount}
              </div>
              {pack.bonus && (
                <div className="font-mono text-xs text-[#22c55e] font-bold mb-3">
                  + {pack.bonus} bonus credits
                </div>
              )}
              {!pack.bonus && <div className="h-5 mb-3" />}
              <button className={`w-full py-2.5 rounded-full font-mono text-sm font-semibold transition-colors ${
                pack.best
                  ? 'bg-[#22c55e] text-[#000] hover:bg-[#16a34a]'
                  : 'bg-[#18181b] border border-[#27272a] text-[#a1a1aa] hover:text-[#fafafa] hover:border-[#3f3f46]'
              }`}>
                Buy €{pack.amount}
              </button>
            </motion.div>
          ))}
        </div>

        <div className="bg-[#18181b] border border-[#27272a] rounded-2xl overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-6 py-3 border-b border-[#27272a] bg-[#09090b] font-mono text-[11px] text-[#71717a] uppercase tracking-wider">
            <span>Endpoint</span>
            <span className="text-right">Price</span>
            <span className="text-right w-24">Unit</span>
          </div>

          {PRICING.map((item) => (
            <div
              key={item.id}
              className={`grid grid-cols-[1fr_auto_auto] gap-4 px-6 py-3 border-b border-[#27272a]/50 last:border-0 font-mono text-[13px] hover:bg-[#22c55e]/5 transition-colors ${
                item.free ? 'bg-[#22c55e]/5' : ''
              }`}
            >
              <div className="flex items-center gap-3">
                {item.free ? (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#22c55e]/20 text-[#22c55e] rounded">FREE</span>
                ) : (
                  <span className="text-[#a1a1aa]">POST</span>
                )}
                <span className={item.free ? 'text-[#22c55e] font-bold' : 'text-[#fafafa]'}>/{item.id}</span>
                <span className="text-[#71717a] text-[11px] hidden sm:inline">{item.description}</span>
              </div>
              <span className={`text-right ${item.free ? 'text-[#22c55e] font-bold' : 'text-[#fafafa]'}`}>
                {item.free ? '€0.00' : `€${item.price}`}
              </span>
              <span className="text-right text-[#71717a] w-24 text-[11px]">{item.unit}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 text-center font-mono text-[11px] text-[#71717a]">
          // all prices in EUR excl. tax · Stripe billing · min top-up €2
        </div>
      </div>
    </section>
  );
}
