import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Do credits expire?',
    answer: 'No, your credits never expire. Buy once, use whenever you want. No expiration date, no hidden conditions.',
  },
  {
    question: 'Which AI models are supported?',
    answer: 'RootAccess uses local LLMs (ra_rapide, ra_equilibre, ra_profonde, ra_max) for minimal latency. A Cerebras cloud fallback is automatically triggered if the local model is overloaded. You can also use your own API keys (BYOK) with OpenAI, Anthropic, or any other provider.',
  },
  {
    question: 'Is there a rate limit?',
    answer: 'Default: 100 requests/minute per API key. Enterprise plans can negotiate higher limits. Free endpoints (/v1/route/classify, /v1/leads/discover) are limited to 10 req/min.',
  },
  {
    question: 'How does pay-as-you-go work?',
    answer: 'Top up your credits via Stripe (min €2). Each API call deducts the corresponding price from your balance. No subscription, no monthly fees. You only pay for what you consume.',
  },
  {
    question: 'Can I use my own API keys?',
    answer: 'Yes! BYOK (Bring Your Own Key) is free. Register your OpenAI, Anthropic, Cohere, etc. keys via /v1/byok/keys. RootAccess automatically routes to your key when available, with zero markup.',
  },
  {
    question: 'How is this different from Firecrawl / SerpApi / DeepL?',
    answer: 'Firecrawl does scraping, SerpApi does search, DeepL does translation, OpenAI does LLM. RootAccess combines everything (18 endpoints) into a single API, with lower prices and a free tier. One token, one dashboard, one invoice.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="py-20 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-12">
          <span className="font-mono text-xs uppercase tracking-wider text-[#22c55e] mb-3 block">
            // faq
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#fafafa] mb-3">
            Frequently Asked Questions.
          </h2>
        </div>

        <div className="space-y-2">
          {FAQ_ITEMS.map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: i * 0.05 }}
              className="border border-[#27272a] rounded-xl overflow-hidden bg-[#18181b]"
            >
              <button
                onClick={() => setOpenIndex(openIndex === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left text-[14px] font-medium text-[#fafafa] hover:bg-[#09090b] transition-colors"
              >
                <span>{item.question}</span>
                <ChevronDown
                  size={16}
                  className={`text-[#71717a] transition-transform duration-200 shrink-0 ml-4 ${
                    openIndex === i ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <AnimatePresence>
                {openIndex === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 pb-4 text-[13px] text-[#a1a1aa] leading-relaxed border-t border-[#27272a]/50 pt-3">
                      {item.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
