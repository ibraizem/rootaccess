import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Sparkles, Shield, Users, TrendingUp, ChevronDown, Check, ArrowRight, Quote, Building2 } from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';

interface Feature { eyebrow: string; title: string; body: string; bullets: readonly string[] }
interface SimpleItem { v: string; l: string }
interface UseCase { persona: string; scenario: string; outcome: string }
interface SecurityItem { name: string; body: string }
interface FaqItem { q: string; a: string }
interface Testimonial { quote: string; author: string; role: string }

export default function LeadMaxPage() {
  const { t } = useTranslation();
  const features = t('productPages.leadMax.features', { returnObjects: true }) as readonly Feature[];
  const statsItems = t('productPages.leadMax.stats.items', { returnObjects: true }) as readonly SimpleItem[];
  const useCases = t('productPages.leadMax.useCases.items', { returnObjects: true }) as readonly UseCase[];
  const securityItems = t('productPages.leadMax.security.items', { returnObjects: true }) as readonly SecurityItem[];
  const faqItems = t('productPages.leadMax.faq.items', { returnObjects: true }) as readonly FaqItem[];
  const references = t('productPages.leadMax.references.items', { returnObjects: true }) as readonly string[];
  const testimonials = t('productPages.leadMax.testimonials.items', { returnObjects: true }) as readonly Testimonial[];

  const title = `${t('productPages.leadMax.hero.eyebrow')} | Allax CRM`;
  const description = t('productPages.leadMax.metaDescription') || 'Lead Max par Allax CRM - Prospection B2B illimitée avec enrichment IA avancé';
  const canonical = 'https://allax.ai/product/lead-max';

  return (
    <MarketingPageShell
      title={title}
      description={description}
      canonical={canonical}
    >
      {/* Hero */}
      <section className="relative px-4 pt-8 pb-16 md:pt-12 md:pb-24 overflow-hidden">
        <div aria-hidden className="absolute top-[-120px] left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-purple-400/10 rounded-full blur-[100px]" />
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-20 items-center relative z-10">
          {/* Text */}
          <motion.div
            className="space-y-8 text-center lg:text-left"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <motion.div
              initial={{ y: -10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"
            >
              <Sparkles className="w-4 h-4 mr-2 text-blue-600" />
              <span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.hero.eyebrow')}</span>
            </motion.div>

            <motion.h1
              className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-linear-to-r from-purple-600 via-purple-950 to-pink-500"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              {t('productPages.leadMax.hero.headline_pre')}
              {t('productPages.leadMax.hero.headline_emph')}
              {t('productPages.leadMax.hero.headline_post')}
            </motion.h1>

            <motion.p
              className="text-lg md:text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto lg:mx-0"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
            >
              {t('productPages.leadMax.hero.sub')}
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <Link
                to="/signin"
                className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-purple-500/25 transition-all duration-300"
              >
                <Sparkles className="w-5 h-5" />
                <span>{t('productPages.leadMax.hero.cta_primary')}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#"
                className="inline-flex items-center justify-center gap-2 border-2 border-gray-200 text-gray-700 hover:border-purple-200 hover:bg-purple-50/50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
              >
                {t('productPages.leadMax.hero.cta_secondary')}
              </a>
            </motion.div>

            <motion.div
              className="pt-8 border-t border-gray-100 flex flex-wrap gap-8 justify-center lg:justify-start"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
            >
              {statsItems.map((s) => (
                <div key={s.l} className="flex flex-col items-center lg:items-start">
                  <div className="text-2xl font-bold text-gray-900">{s.v}</div>
                  <div className="text-sm text-gray-500 font-medium">{s.l}</div>
                </div>
              ))}
            </motion.div>
          </motion.div>

          {/* Visual */}
          <motion.div
            className="relative lg:h-[500px] flex items-center justify-center"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.8 }}
          >
            <MaxHeroVisual />
          </motion.div>
        </div>
      </section>

      {/* References / logos band */}
      <section className="relative px-4 py-10 border-y border-purple-200/50 bg-purple-50/30 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-6">{t('productPages.leadMax.references.title')}</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            {references.map((r) => (
              <div key={r} className="h-11 px-6 rounded-xl bg-white border border-purple-200/60 shadow-sm flex items-center text-sm font-semibold text-slate-400">{r}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="relative px-4 py-12 bg-white/40 backdrop-blur-sm border-y border-slate-200/60">
        <div className="max-w-6xl mx-auto">
          <p className="text-center text-sm font-semibold text-slate-500 uppercase tracking-wider mb-8">{t('productPages.leadMax.stats.title')}</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {statsItems.map((s) => (
              <div key={s.l} className="text-center">
                <div className="text-3xl md:text-4xl font-black text-blue-600">{s.v}</div>
                <div className="text-sm text-slate-500 mt-1">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature rows */}
      {features.map((f, i) => (
        <section key={f.title} id={i === 0 ? 'features' : undefined} className="relative px-4 py-16 md:py-24">
          <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
            {i % 2 === 0 ? (
              <>
                <FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} />
                <MockupSlot index={i} />
              </>
            ) : (
              <>
                <MockupSlot index={i} />
                <FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} />
              </>
            )}
          </div>
        </section>
      ))}

      {/* Use cases */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.useCases.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadMax.useCases.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.leadMax.useCases.sub')}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {useCases.map((u) => (
              <div key={u.persona} className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 hover:shadow-lg hover:shadow-blue-500/5 transition-shadow">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center mb-4">
                  <Users size={20} />
                </div>
                <h3 className="font-bold text-lg text-slate-900 mb-2">{u.persona}</h3>
                <p className="text-sm text-slate-500 mb-3">{u.scenario}</p>
                <p className="text-sm font-medium text-blue-600">{u.outcome}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Integrations */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto text-center">
          <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.integrations.eyebrow')}</span></span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadMax.integrations.title')}</h2>
          <p className="text-slate-500 mt-3 max-w-2xl mx-auto">{t('productPages.leadMax.integrations.sub')}</p>
          <div className="flex flex-wrap justify-center gap-6 mt-10 opacity-40">
            {['HubSpot', 'Salesforce', 'Pipedrive', 'LinkedIn', 'Google Sheets', 'Zapier'].map((name) => (
              <div key={name} className="h-10 px-6 bg-white/60 border border-slate-200/60 rounded-xl flex items-center text-sm font-semibold text-slate-400">
                {name}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.security.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadMax.security.title')}</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {securityItems.map((s) => (
              <div key={s.name} className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6">
                <Shield size={24} className="text-blue-600 mb-4" />
                <h3 className="font-bold text-slate-900 mb-2">{s.name}</h3>
                <p className="text-sm text-slate-500">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.testimonials.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadMax.testimonials.title')}</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((tm, i) => (
              <motion.div
                key={tm.author}
                className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 flex flex-col"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1, duration: 0.5 }}
              >
                <Quote className="w-8 h-8 text-purple-200 mb-4" />
                <p className="text-slate-700 leading-relaxed flex-1">{tm.quote}</p>
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="font-bold text-slate-900 text-sm">{tm.author}</div>
                  <div className="text-xs text-slate-500">{tm.role}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadMax.faq.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadMax.faq.title')}</h2>
          </div>
          <div className="space-y-3">
            {faqItems.map((item) => (
              <FaqItem key={item.q} question={item.q} answer={item.a} />
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative px-4 py-20 md:py-28 bg-linear-to-br from-blue-600 via-blue-700 to-purple-800 text-white overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t('productPages.leadMax.finalCta.title')}</h2>
          <p className="mt-4 text-lg text-blue-200">{t('productPages.leadMax.finalCta.sub')}</p>
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            <Link to="/signin" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-colors shadow-xl">
              <Sparkles size={18} />
              {t('productPages.leadMax.finalCta.cta_primary')}
            </Link>
            <a href="#" className="inline-flex items-center gap-2 px-8 py-3 border border-white/30 text-white hover:bg-white/10 font-semibold rounded-xl transition-colors">
              {t('productPages.leadMax.finalCta.cta_secondary')}
            </a>
          </div>
        </div>
      </section>
    </MarketingPageShell>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function FeatureCopy({ eyebrow, title, body, bullets }: { eyebrow: string; title: string; body: string; bullets: readonly string[] }) {
  return (
    <div className="space-y-4">
      <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200">
        <span className="text-xs font-semibold text-blue-600">{eyebrow}</span>
      </span>
      <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">{title}</h2>
      <p className="text-slate-600 leading-relaxed">{body}</p>
      <ul className="space-y-2">
        {bullets.map((b) => (
          <li key={b} className="flex items-start gap-2 text-sm text-slate-600">
            <Check size={16} className="text-blue-600 mt-0.5 shrink-0" />
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MockupSlot({ index }: { index: number }) {
  const mockups = [<MaxScoringMockup />, <MaxLinkedInMockup />, <MaxSignalsMockup />, <MaxBulkMockup />];
  return (
    <div className="relative">
      <div className="absolute inset-0 bg-linear-to-br from-blue-500/10 to-purple-500/10 rounded-3xl blur-3xl" />
      <div className="relative bg-white/70 backdrop-blur-sm border border-slate-200/60 rounded-2xl shadow-xl overflow-hidden">
        {mockups[index] || mockups[0]}
      </div>
    </div>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  return (
    <details className="group bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-xl [&[open]]:shadow-md transition-shadow">
      <summary className="flex items-center justify-between px-5 py-4 cursor-pointer text-sm font-semibold text-slate-900 hover:text-blue-600 transition-colors">
        {question}
        <ChevronDown size={16} className="text-slate-400 group-open:rotate-180 transition-transform" />
      </summary>
      <div className="px-5 pb-4 text-sm text-slate-500 leading-relaxed">{answer}</div>
    </details>
  );
}

function MockShell({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 overflow-hidden">
      <div className="flex items-center gap-1.5 px-4 py-3 bg-slate-50 border-b border-slate-100">
        <span className="w-3 h-3 rounded-full bg-red-400 ring-2 ring-red-200" />
        <span className="w-3 h-3 rounded-full bg-yellow-400 ring-2 ring-yellow-200" />
        <span className="w-3 h-3 rounded-full bg-green-400 ring-2 ring-green-200" />
        <span className="ml-auto text-[11px] font-mono text-slate-400 tracking-tight">{url}</span>
      </div>
      <div className="p-6 bg-linear-to-br from-white to-slate-50/50">{children}</div>
    </div>
  );
}

/* ---------- Hero glassmorphism visual ---------- */

function MaxHeroVisual() {
  const decisionMakers = [
    { initials: 'CR', name: 'Claire Rouvier', role: 'CEO', tag: 'Champion' },
    { initials: 'JM', name: 'Jules Martin', role: 'Head of Sales', tag: 'Buyer' },
    { initials: 'SB', name: 'Sophie Bardin', role: 'COO', tag: 'Influencer' },
  ];
  return (
    <div className="relative w-full max-w-lg mx-auto">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-purple-500/20 filter blur-[100px] rounded-full pointer-events-none" />

      <motion.div
        className="relative z-10 bg-white/80 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/60 p-6 overflow-hidden"
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, type: 'spring' }}
      >
        {/* Shimmer */}
        <div className="absolute inset-0 bg-linear-to-tr from-white/0 via-white/40 to-white/0 animate-shimmer-slow pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-linear-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white shadow-lg shadow-purple-500/20">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-gray-900">acmecloud.io</div>
              <div className="text-xs text-gray-500 font-mono">SaaS B2B · 120 employés</div>
            </div>
          </div>
          {/* AI score ring badge */}
          <div className="relative w-14 h-14 shrink-0">
            <svg className="w-14 h-14 -rotate-90" viewBox="0 0 36 36" aria-hidden>
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f3e8ff" strokeWidth="4" />
              <motion.circle
                cx="18" cy="18" r="15.5" fill="none" stroke="url(#leadmax-score-ring)" strokeWidth="4" strokeLinecap="round"
                strokeDasharray="97.4"
                initial={{ strokeDashoffset: 97.4 }}
                animate={{ strokeDashoffset: 97.4 * (1 - 0.92) }}
                transition={{ duration: 1.4, delay: 0.4 }}
              />
              <defs>
                <linearGradient id="leadmax-score-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#9333ea" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-sm font-black text-purple-700">92</span>
              <span className="text-[8px] font-bold text-pink-500">/100</span>
            </div>
          </div>
        </div>

        {/* Score label + signals */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100">
            <div className="flex justify-between items-start mb-2">
              <Sparkles className="w-5 h-5 text-purple-600" />
              <span className="text-[10px] font-bold text-purple-600 bg-purple-100 px-1.5 py-0.5 rounded">HOT</span>
            </div>
            <div className="text-base font-bold text-gray-900">Score IA 92</div>
            <div className="text-xs text-gray-600 font-medium">intent élevé</div>
          </div>
          <div className="p-4 rounded-2xl bg-pink-50/60 border border-pink-100">
            <div className="flex justify-between items-start mb-2">
              <TrendingUp className="w-5 h-5 text-pink-600" />
              <Check className="w-4 h-4 text-pink-600" />
            </div>
            <div className="text-base font-bold text-gray-900">3 signaux</div>
            <div className="text-xs text-gray-600 font-medium">détectés</div>
          </div>
        </div>

        {/* Signal chips */}
        <div className="flex flex-wrap gap-2 mb-6">
          {['Levée de fonds · 12 M$', 'Recrute · 4 AEs', 'Stack → HubSpot'].map((sig) => (
            <span key={sig} className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-linear-to-r from-purple-50 to-pink-50 text-purple-700 border border-purple-100">
              {sig}
            </span>
          ))}
        </div>

        {/* Decision-makers */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">Décideurs identifiés</div>
          {decisionMakers.map((d, i) => (
            <div
              key={d.name}
              className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100"
            >
              <div className="w-9 h-9 rounded-full bg-linear-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                {d.initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-gray-900 truncate">{d.name}</div>
                <div className="text-[11px] text-gray-400 truncate">{d.role}</div>
              </div>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border shrink-0 ${i === 0 ? 'bg-purple-50 text-purple-600 border-purple-200/60' : 'bg-gray-50 text-gray-500 border-gray-200/60'}`}>
                {d.tag}
              </span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Floating cards */}
      <HeroFloatingCard
        icon={Sparkles}
        text="Score IA · 92/100"
        subtext="intent élevé"
        position="-top-6 -right-6"
        delay={1}
      />
      <HeroFloatingCard
        icon={Users}
        text="3 décideurs identifiés"
        subtext="rôles confirmés"
        position="-bottom-6 -left-6"
        delay={1.5}
      />

      {/* Gradient line */}
      <svg className="absolute inset-0 pointer-events-none -z-10 overflow-visible">
        <motion.path
          d="M 100 100 Q 150 50 200 100"
          fill="none"
          stroke="url(#leadmax-gradient-line)"
          strokeWidth="2"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.2 }}
          transition={{ duration: 2, delay: 0.5 }}
        />
        <defs>
          <linearGradient id="leadmax-gradient-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9333ea" stopOpacity="0" />
            <stop offset="50%" stopColor="#ec4899" stopOpacity="1" />
            <stop offset="100%" stopColor="#9333ea" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

interface HeroFloatingCardProps {
  icon: LucideIcon;
  text: string;
  subtext: string;
  position: string;
  delay: number;
}

function HeroFloatingCard({ icon: Icon, text, subtext, position, delay }: HeroFloatingCardProps) {
  return (
    <motion.div
      className={`absolute ${position} z-20 bg-white rounded-2xl shadow-xl border border-white/50 p-3 flex items-center gap-3 pr-6`}
      initial={{ opacity: 0, y: 20, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: 'spring', stiffness: 200 }}
      whileHover={{ scale: 1.05, y: -5 }}
    >
      <div className="w-10 h-10 rounded-full bg-linear-to-br from-purple-500 to-pink-600 flex items-center justify-center text-white shadow-lg">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs font-bold text-gray-900">{text}</div>
        <div className="text-[10px] text-gray-500 font-medium">{subtext}</div>
      </div>
    </motion.div>
  );
}

function MaxScoringMockup() {
  return (
    <MockShell url="app.allax.ai / lead / max / score-9f2c">
      <div className="flex justify-between items-start mb-5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Intent score · last 24h</div>
          <div className="text-4xl font-black text-emerald-600 mt-1 tracking-tight">92 / 100</div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/60">
          <TrendingUp size={12} />
          +12
        </span>
      </div>
      <div className="space-y-3">
        {[
          { l: 'Hiring spike (4 sales roles)', w: 90 },
          { l: 'Series A · 12 M$ raised', w: 78 },
          { l: 'Growth 28 % MoM (SimilarWeb)', w: 66 },
          { l: 'Stack migrated to HubSpot', w: 42 },
        ].map((s) => (
          <div key={s.l} className="flex items-center gap-3">
            <span className="text-xs text-slate-500 flex-1 truncate">{s.l}</span>
            <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-linear-to-r from-emerald-500 to-emerald-400" style={{ width: `${s.w}%` }} />
            </div>
            <span className="text-[11px] font-bold text-emerald-600 w-8 text-right tabular-nums">+{s.w}</span>
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function MaxLinkedInMockup() {
  return (
    <MockShell url="app.allax.ai / lead / max / decision-makers">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4">Decision-makers · acmecloud.io</div>
      <div className="space-y-2.5">
        {[
          { n: 'Claire Rouvier', r: 'VP Sales', tag: 'Champion' },
          { n: 'Jules Martin', r: 'CTO', tag: 'Influencer' },
          { n: 'Sophie Bardin', r: 'COO', tag: 'Buyer' },
        ].map((p, i) => (
          <div key={p.n} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-white shadow-sm shadow-slate-200/40">
            <div className="w-10 h-10 rounded-full bg-linear-to-br from-emerald-500 to-emerald-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
              {p.n.split(' ').map(x => x[0]).join('')}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-800">{p.n}</div>
              <div className="text-[11px] text-slate-400">{p.r}</div>
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${i === 0 ? 'bg-emerald-50 text-emerald-600 border-emerald-200/60' : 'bg-slate-50 text-slate-500 border-slate-200/60'}`}>
              {p.tag}
            </span>
            <TrendingUp size={12} className="text-emerald-500" />
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function MaxSignalsMockup() {
  return (
    <MockShell url="app.allax.ai / lead / max / signals">
      <div className="grid grid-cols-2 gap-3">
        {[
          { k: 'Hiring', v: '× 4 AEs', d: '7 days ago' },
          { k: 'Funding', v: '12 M$ · Series A', d: '14 days ago' },
          { k: 'Growth', v: '+28 % MoM', d: 'last quarter' },
          { k: 'Tech', v: 'Migrated → HubSpot', d: '3 days ago' },
        ].map((s) => (
          <div key={s.k} className="p-3.5 rounded-xl border border-slate-100 bg-white shadow-sm shadow-slate-200/30">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">{s.k}</div>
            <div className="text-sm font-black text-slate-800 mt-1">{s.v}</div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {s.d}
            </div>
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function MaxBulkMockup() {
  return (
    <MockShell url="app.allax.ai / lead / max / bulk · queue">
      <div className="flex justify-between items-start mb-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bulk job · priority queue</div>
          <div className="text-lg font-black text-slate-800 mt-1">120 / 200 contacts scored</div>
        </div>
        <span className="text-[10px] font-bold px-3 py-1.5 rounded-full bg-linear-to-r from-purple-500 to-pink-500 text-white shadow-sm">PRIORITY</span>
      </div>
      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-4 shadow-inner">
        <div className="h-full rounded-full bg-linear-to-r from-emerald-500 to-emerald-400" style={{ width: '60%' }} />
      </div>
      <div className="space-y-2 text-xs">
        {[
          { q: 'B2B SaaS · Paris', n: '48 / 50 ✓', done: true },
          { q: 'FinTech · London', n: '36 / 50 ✓', done: true },
          { q: 'AI Tooling · Berlin', n: '24 / 50 …', done: false },
          { q: 'HealthTech · Madrid', n: '12 / 50 …', done: false },
        ].map((row) => (
          <div key={row.q} className={`flex items-center gap-2 p-2 rounded-lg ${row.done ? 'bg-emerald-50/50' : ''}`}>
            <span className="flex-1 text-slate-500">{row.q}</span>
            <span className={`font-mono text-[11px] font-semibold ${row.done ? 'text-emerald-600' : 'text-slate-400'}`}>
              {row.n}
            </span>
          </div>
        ))}
      </div>
    </MockShell>
  );
}
