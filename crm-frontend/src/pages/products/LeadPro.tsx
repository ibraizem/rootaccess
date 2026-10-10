import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Target, Check, Shield, Users, ChevronDown, Activity, ArrowRight, Quote, Sparkles, ShieldCheck, Globe } from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';

interface Feature { eyebrow: string; title: string; body: string; bullets: readonly string[] }
interface SimpleItem { v: string; l: string }
interface UseCase { persona: string; scenario: string; outcome: string }
interface SecurityItem { name: string; body: string }
interface FaqItem { q: string; a: string }
interface Testimonial { quote: string; author: string; role: string }

export default function LeadProPage() {
  const { t } = useTranslation();
  const features = t('productPages.leadPro.features', { returnObjects: true }) as readonly Feature[];
  const statsItems = t('productPages.leadPro.stats.items', { returnObjects: true }) as readonly SimpleItem[];
  const useCases = t('productPages.leadPro.useCases.items', { returnObjects: true }) as readonly UseCase[];
  const securityItems = t('productPages.leadPro.security.items', { returnObjects: true }) as readonly SecurityItem[];
  const faqItems = t('productPages.leadPro.faq.items', { returnObjects: true }) as readonly FaqItem[];
  const references = t('productPages.leadPro.references.items', { returnObjects: true }) as readonly string[];
  const testimonials = t('productPages.leadPro.testimonials.items', { returnObjects: true }) as readonly Testimonial[];

  const title = `${t('productPages.leadPro.hero.eyebrow')} | Allax CRM`;
  const description = t('productPages.leadPro.metaDescription') || 'Lead Pro par Allax CRM - Solution complète de génération et enrichissement de leads B2B avec IA';
  const canonical = 'https://allax.ai/product/lead-pro';

  return (
    <MarketingPageShell
      title={title}
      description={description}
      canonical={canonical}
    >
      {/* Hero */}
      <section className="relative px-4 pt-8 pb-16 md:pt-12 md:pb-24 overflow-hidden">
        <div aria-hidden className="absolute top-[-120px] left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-blue-400/10 rounded-full blur-[100px]" />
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
              <Target className="w-4 h-4 mr-2 text-blue-600" />
              <span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.hero.eyebrow')}</span>
            </motion.div>

            <motion.h1
              className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-linear-to-r from-blue-500 via-blue-950 to-cyan-500"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              {t('productPages.leadPro.hero.headline_pre')}
              {t('productPages.leadPro.hero.headline_emph')}
              {t('productPages.leadPro.hero.headline_post')}
            </motion.h1>

            <motion.p
              className="text-lg md:text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto lg:mx-0"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
            >
              {t('productPages.leadPro.hero.sub')}
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <Link
                to="/signin"
                className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-blue-500/25 transition-all duration-300"
              >
                <Target className="w-5 h-5" />
                <span>{t('productPages.leadPro.hero.cta_primary')}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#"
                className="inline-flex items-center justify-center gap-2 border-2 border-gray-200 text-gray-700 hover:border-blue-200 hover:bg-blue-50/50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
              >
                {t('productPages.leadPro.hero.cta_secondary')}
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
            <ProHeroVisual />
          </motion.div>
        </div>
      </section>

      {/* References / logos band */}
      <section className="relative px-4 py-10 border-y border-slate-200/60 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-6">{t('productPages.leadPro.references.title')}</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            {references.map((r) => (
              <div key={r} className="h-11 px-6 rounded-xl bg-white border border-slate-200/70 shadow-sm flex items-center text-sm font-semibold text-slate-400">{r}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="relative px-4 py-12 bg-white/40 backdrop-blur-sm border-y border-slate-200/60">
        <div className="max-w-6xl mx-auto">
          <p className="text-center text-sm font-semibold text-slate-500 uppercase tracking-wider mb-8">{t('productPages.leadPro.stats.title')}</p>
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

      {/* Features */}
      {features.map((f, i) => (
        <section key={f.title} id={i === 0 ? 'features' : undefined} className="relative px-4 py-16 md:py-24">
          <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
            {i % 2 === 0 ? (
              <><FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} /><MockupSlot index={i} /></>
            ) : (
              <><MockupSlot index={i} /><FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} /></>
            )}
          </div>
        </section>
      ))}

      {/* Use cases */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.useCases.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadPro.useCases.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.leadPro.useCases.sub')}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {useCases.map((u) => (
              <div key={u.persona} className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 hover:shadow-lg hover:shadow-blue-500/5 transition-shadow">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center mb-4"><Users size={20} /></div>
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
          <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.integrations.eyebrow')}</span></span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadPro.integrations.title')}</h2>
          <p className="text-slate-500 mt-3 max-w-2xl mx-auto">{t('productPages.leadPro.integrations.sub')}</p>
          <div className="flex flex-wrap justify-center gap-6 mt-10 opacity-40">
            {['HubSpot', 'Salesforce', 'Pipedrive', 'LinkedIn', 'Google Sheets', 'Zapier'].map((name) => (
              <div key={name} className="h-10 px-6 bg-white/60 border border-slate-200/60 rounded-xl flex items-center text-sm font-semibold text-slate-400">{name}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.security.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadPro.security.title')}</h2>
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
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.testimonials.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadPro.testimonials.title')}</h2>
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
                <Quote className="w-8 h-8 text-blue-200 mb-4" />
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
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.leadPro.faq.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.leadPro.faq.title')}</h2>
          </div>
          <div className="space-y-3">
            {faqItems.map((item) => (
              <details key={item.q} className="group bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-xl [&[open]]:shadow-md transition-shadow">
                <summary className="flex items-center justify-between px-5 py-4 cursor-pointer text-sm font-semibold text-slate-900 hover:text-blue-600 transition-colors">
                  {item.q}
                  <ChevronDown size={16} className="text-slate-400 group-open:rotate-180 transition-transform" />
                </summary>
                <div className="px-5 pb-4 text-sm text-slate-500 leading-relaxed">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative px-4 py-20 md:py-28 bg-linear-to-br from-blue-600 via-blue-700 to-cyan-800 text-white overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t('productPages.leadPro.finalCta.title')}</h2>
          <p className="mt-4 text-lg text-blue-200">{t('productPages.leadPro.finalCta.sub')}</p>
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            <Link to="/signin" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-colors shadow-xl">
              <Target size={18} />
              {t('productPages.leadPro.finalCta.cta_primary')}
            </Link>
            <a href="#" className="inline-flex items-center gap-2 px-8 py-3 border border-white/30 text-white hover:bg-white/10 font-semibold rounded-xl transition-colors">
              {t('productPages.leadPro.finalCta.cta_secondary')}
            </a>
          </div>
        </div>
      </section>
    </MarketingPageShell>
  );
}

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
  const mockups = [<ProExtractMockup />, <ProCrawlMockup />, <ProBulkMockup />, <ProApiMockup />];
  return (
    <div className="relative">
      <div className="absolute inset-0 bg-linear-to-br from-blue-500/10 to-cyan-500/10 rounded-3xl blur-3xl" />
      <div className="relative bg-white/70 backdrop-blur-sm border border-slate-200/60 rounded-2xl shadow-xl overflow-hidden">
        {mockups[index]}
      </div>
    </div>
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

function ProHeroVisual() {
  const contacts = [
    { initials: 'CR', name: 'Claire R.', detail: 'claire.r@acmecloud.io', tags: ['email', 'phone'] },
    { initials: 'MB', name: 'Marc B.', detail: 'marc@acmecloud.io', tags: ['email', 'linkedin'] },
    { initials: 'NT', name: 'Nora T.', detail: 'nora.t@acmecloud.io', tags: ['email'] },
  ];
  return (
    <div className="relative w-full max-w-lg mx-auto">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-blue-500/20 filter blur-[100px] rounded-full pointer-events-none" />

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
            <div className="w-11 h-11 rounded-xl bg-linear-to-br from-blue-500 to-cyan-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-gray-900">acmecloud.io</div>
              <div className="text-xs text-gray-500 font-mono">4 contacts · €0,008</div>
            </div>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live
          </div>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100">
            <div className="flex justify-between items-start mb-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              <Check className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-base font-bold text-gray-900">MX 4/4</div>
            <div className="text-xs text-gray-600 font-medium">emails vérifiés</div>
          </div>
          <div className="p-4 rounded-2xl bg-cyan-50/50 border border-cyan-100">
            <div className="flex justify-between items-start mb-2">
              <Activity className="w-5 h-5 text-cyan-600" />
              <span className="text-[10px] font-bold text-cyan-600 bg-cyan-100 px-1.5 py-0.5 rounded">1,8 s</span>
            </div>
            <div className="text-base font-bold text-gray-900">12 pages</div>
            <div className="text-xs text-gray-600 font-medium">crawlées</div>
          </div>
        </div>

        {/* Contact list */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">Contacts extraits</div>
          {contacts.map((c) => (
            <div
              key={c.detail}
              className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100"
            >
              <div className="w-9 h-9 rounded-full bg-linear-to-br from-blue-500 to-cyan-500 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                {c.initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-gray-900 truncate">{c.name}</div>
                <div className="text-[11px] font-mono text-gray-400 truncate">{c.detail}</div>
              </div>
              <div className="flex gap-1 shrink-0">
                {c.tags.map((tg) => (
                  <span key={tg} className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 uppercase tracking-wider">{tg}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Floating cards */}
      <HeroFloatingCard
        icon={Sparkles}
        text="Enrichissement terminé"
        subtext="4 contacts"
        position="-top-6 -right-6"
        delay={1}
      />
      <HeroFloatingCard
        icon={ShieldCheck}
        text="MX vérifié 4/4"
        subtext="Bounce rate 0 %"
        position="-bottom-6 -left-6"
        delay={1.5}
      />

      {/* Gradient line */}
      <svg className="absolute inset-0 pointer-events-none -z-10 overflow-visible">
        <motion.path
          d="M 100 100 Q 150 50 200 100"
          fill="none"
          stroke="url(#leadpro-gradient-line)"
          strokeWidth="2"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.2 }}
          transition={{ duration: 2, delay: 0.5 }}
        />
        <defs>
          <linearGradient id="leadpro-gradient-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0" />
            <stop offset="50%" stopColor="#06b6d4" stopOpacity="1" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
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
      <div className="w-10 h-10 rounded-full bg-linear-to-br from-blue-500 to-cyan-600 flex items-center justify-center text-white shadow-lg">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs font-bold text-gray-900">{text}</div>
        <div className="text-[10px] text-gray-500 font-medium">{subtext}</div>
      </div>
    </motion.div>
  );
}

function ProExtractMockup() {
  return (
    <MockShell url="app.allax.ai / lead / pro / live">
      <div className="flex items-center gap-2.5 mb-5 p-3 rounded-xl bg-slate-50 border border-slate-100">
        <span className="relative flex w-3 h-3">
          <span className="animate-ping absolute inset-0 rounded-full bg-emerald-400 opacity-75" />
          <span className="relative w-3 h-3 rounded-full bg-emerald-500" />
        </span>
        <span className="text-xs text-slate-500 font-mono font-medium">fetching · acmecloud.io / contact</span>
      </div>
      <div className="space-y-2 text-xs font-mono">
        {[
          { text: '✓ Found 4 emails', done: true },
          { text: '✓ MX verified for 4/4', done: true },
          { text: '✓ 2 LinkedIn profiles attached', done: true },
          { text: '✓ SIRET extracted from /mentions-legales', done: true },
          { text: '… 12 pages crawled · 1.8s', done: false },
        ].map((row) => (
          <div key={row.text} className={`flex items-center gap-2 py-1.5 px-3 rounded-lg ${row.done ? 'bg-emerald-50/50' : ''}`}>
            <span className={row.done ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>{row.text}</span>
            {row.done && <Check size={12} className="text-emerald-500 ml-auto" />}
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function ProCrawlMockup() {
  return (
    <MockShell url="app.allax.ai / lead / pro / sitemap">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4">Sitemap crawl · top contact pages</div>
      <div className="space-y-2">
        {[
          { p: '/team', s: 95 }, { p: '/about', s: 78 }, { p: '/contact', s: 92 }, { p: '/careers', s: 64 }, { p: '/leadership', s: 88 },
        ].map((row) => (
          <div key={row.p} className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-slate-50 transition-colors">
            <span className="text-xs font-mono text-slate-500 flex-1">{row.p}</span>
            <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden shadow-inner">
              <div className="h-full rounded-full bg-linear-to-r from-cyan-500 to-blue-500" style={{ width: `${row.s}%` }} />
            </div>
            <span className="text-[11px] font-bold text-cyan-600 w-8 text-right tabular-nums">{row.s}%</span>
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function ProBulkMockup() {
  return (
    <MockShell url="app.allax.ai / lead / pro / bulk">
      <div className="flex justify-between items-start mb-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Async queue · 4 jobs</div>
          <div className="text-2xl font-black text-slate-800 mt-1 tracking-tight">320 / 500 contacts</div>
        </div>
        <Activity size={18} className="text-cyan-500" />
      </div>
      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-5 shadow-inner">
        <div className="h-full rounded-full bg-linear-to-r from-cyan-500 to-blue-500" style={{ width: '64%' }} />
      </div>
      <div className="space-y-2">
        {[
          { q: "agences marketing · Paris", n: '120 / 120 ✓', done: true },
          { q: "cabinets d'avocats · Lyon", n: '80 / 100', done: false },
          { q: "éditeurs SaaS · Bordeaux", n: '60 / 100', done: false },
          { q: "startups RH · France", n: '60 / 180', done: false },
        ].map((row) => (
          <div key={row.q} className={`flex items-center gap-2 p-2.5 rounded-lg ${row.done ? 'bg-emerald-50/50' : ''}`}>
            <span className={`flex-1 text-xs ${row.done ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>{row.q}</span>
            <span className={`font-mono text-[11px] font-semibold ${row.done ? 'text-emerald-600' : 'text-slate-400'}`}>{row.n}</span>
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function ProApiMockup() {
  return (
    <MockShell url="api.allax.ai / v1 / leads / extract">
      <pre className="text-xs font-mono leading-relaxed text-slate-500 whitespace-pre-wrap m-0 bg-slate-50/80 p-4 rounded-xl border border-slate-100">
{`POST /v1/leads/extract
Authorization: Bearer ax_live_…
Idempotency-Key: 9f2c-cd33

{
  "domain": "acmecloud.io",
  "contact_types": ["email", "phone", "linkedin"],
  "max_pages_to_crawl": 12
}

→ 200 OK · 1.8 s
  4 contacts · €0.008
  webhook → POST hooks.zapier.com/…`}
      </pre>
    </MockShell>
  );
}
