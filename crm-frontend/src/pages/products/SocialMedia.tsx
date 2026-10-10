import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Share2, Check, Shield, Users, ChevronDown, MessageSquare, Send, ArrowRight, Sparkles, Calendar, BarChart3, TrendingUp, Linkedin, Twitter, Instagram, Youtube } from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';
import { testimonials1 } from '@/lib/social/helpers/testomonials';

interface Feature { eyebrow: string; title: string; body: string; bullets: readonly string[] }

interface UseCaseItem { persona: string; scenario: string; outcome: string }
interface SecurityItem { name: string; body: string }
interface FaqItem { q: string; a: string }

const HERO_STATS = [
  { v: '+120%', l: "taux d'engagement moyen" },
  { v: '3x', l: 'leads LinkedIn qualifiés' },
  { v: '-80%', l: 'de temps de rédaction' },
  { v: '30+', l: 'plateformes connectées' },
] as const;

export default function SocialMediaPage() {
  const { t } = useTranslation();
  const features = t('productPages.social.features', { returnObjects: true }) as readonly Feature[];
  const useCases = t('productPages.social.useCases.items', { returnObjects: true }) as readonly UseCaseItem[];
  const securityItems = t('productPages.social.securityItems.items', { returnObjects: true }) as readonly SecurityItem[];
  const faqItems = t('productPages.social.faqItems.items', { returnObjects: true }) as readonly FaqItem[];
  const references = t('productPages.social.references.items', { returnObjects: true }) as readonly string[];

  const title = `${t('productPages.social.eyebrow')} | Allax CRM`;
  const description = t('productPages.social.metaDescription') || 'Social Media par Allax CRM - Automatisation de la publication sur les réseaux sociaux avec IA';
  const canonical = 'https://allax.ai/product/social-media';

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
              className="flex flex-wrap items-center gap-3"
            >
              <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200">
                <Sparkles className="w-4 h-4 mr-2 text-blue-600" />
                <span className="text-xs font-semibold text-blue-600">{t('productPages.social.eyebrow')}</span>
              </span>
              <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md shadow-blue-500/25">
                9,90 €/mois
              </span>
            </motion.div>

            <motion.h1
              className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-linear-to-r from-blue-600 via-blue-950 to-indigo-500"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              {t('productPages.social.title')}
            </motion.h1>

            <motion.p
              className="text-lg md:text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto lg:mx-0"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
            >
              {t('productPages.social.intro')}
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <Link
                to="/signin"
                className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-blue-500/25 transition-all duration-300"
              >
                <Share2 className="w-5 h-5" />
                <span>{t('productPages.social.cta')}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#features"
                className="group inline-flex items-center justify-center gap-2 border-2 border-gray-200 text-gray-700 hover:border-blue-200 hover:bg-blue-50/50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
              >
                {t('productPages.social.platforms.eyebrow')}
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </a>
            </motion.div>

            <motion.div
              className="pt-8 border-t border-gray-100 flex flex-wrap gap-8 justify-center lg:justify-start"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
            >
              {HERO_STATS.map((s) => (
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
            <SocialHeroVisual />
          </motion.div>
        </div>
      </section>

      {/* References / logos band */}
      <section className="relative px-4 py-10 border-y border-slate-200/60 bg-blue-50/30 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-6">{t('productPages.social.references.title')}</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            {references.map((r) => (
              <div key={r} className="h-11 px-6 rounded-xl bg-white border border-blue-100/70 shadow-sm flex items-center text-sm font-semibold text-slate-400">{r}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="relative px-4 py-12 bg-white/40 backdrop-blur-sm border-y border-slate-200/60">
        <div className="max-w-6xl mx-auto">
          <p className="text-center text-sm font-semibold text-slate-500 uppercase tracking-wider mb-8">Performances constatées</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="text-3xl md:text-4xl font-black text-blue-600">+120%</div>
              <div className="text-sm text-slate-500 mt-1">de taux d'engagement moyen</div>
            </div>
            <div className="text-center">
              <div className="text-3xl md:text-4xl font-black text-blue-600">3x</div>
              <div className="text-sm text-slate-500 mt-1">plus de leads LinkedIn qualifiés</div>
            </div>
            <div className="text-center">
              <div className="text-3xl md:text-4xl font-black text-blue-600">-80%</div>
              <div className="text-sm text-slate-500 mt-1">de temps passé à rédiger</div>
            </div>
            <div className="text-center">
              <div className="text-3xl md:text-4xl font-black text-blue-600">100%</div>
              <div className="text-sm text-slate-500 mt-1">Sécurisé & Cloud-native</div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      {features && features.map((f, i) => (
        <section key={f.title} id={i === 0 ? 'features' : undefined} className="relative px-4 py-16 md:py-24">
          <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center">
            {i % 2 === 0 ? (
              <><FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} /><SocialMockupSlot index={i} /></>
            ) : (
              <><SocialMockupSlot index={i} /><FeatureCopy eyebrow={f.eyebrow} title={f.title} body={f.body} bullets={f.bullets} /></>
            )}
          </div>
        </section>
      ))}

      {/* Platforms */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.social.platforms.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.social.platforms.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.social.platforms.sub')}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            {(t('productPages.social.platforms.items', { returnObjects: true }) as string[]).map((platform) => (
              <PlatformBadge key={platform} name={platform} />
            ))}
          </div>
        </div>
      </section>

      {/* Use cases */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.social.useCases.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.social.useCases.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.social.useCases.sub')}</p>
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

      {/* Testimonials */}
      <TestimonialsSection />

      {/* Security */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.social.securityItems.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.social.securityItems.title')}</h2>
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

      {/* FAQ */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.social.faqItems.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.social.faqItems.title')}</h2>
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
      <section className="relative px-4 py-20 md:py-28 bg-linear-to-br from-blue-600 via-indigo-700 to-indigo-800 text-white overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t('productPages.social.finalCta.title')}</h2>
          <p className="mt-4 text-lg text-blue-200">{t('productPages.social.finalCta.sub')}</p>
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            <Link to="/signin" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-blue-700 font-bold rounded-xl hover:bg-blue-50 transition-colors shadow-xl">
              <Share2 size={18} />
              {t('productPages.social.finalCta.cta_primary')}
            </Link>
            <a href="#" className="inline-flex items-center gap-2 px-8 py-3 border border-white/30 text-white hover:bg-white/10 font-semibold rounded-xl transition-colors">
              {t('productPages.social.finalCta.cta_secondary')}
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
        {bullets && bullets.map((b) => (
          <li key={b} className="flex items-start gap-2 text-sm text-slate-600">
            <Check size={16} className="text-blue-600 mt-0.5 shrink-0" />
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SocialMockupSlot({ index }: { index: number }) {
  const mockups = [<SocialChannelsMockup />, <SocialPostGeneratorMockup />, <SocialSchedulingMockup />];
  return (
    <div className="relative">
      <div className="absolute inset-0 bg-linear-to-br from-blue-500/10 to-indigo-500/10 rounded-3xl blur-3xl" />
      <div className="relative bg-white/70 backdrop-blur-sm border border-slate-200/60 rounded-2xl shadow-xl overflow-hidden">
        {mockups[index] || <SocialChannelsMockup />}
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
        <span className="w-3 h-3 rounded-full bg-indigo-400 ring-2 ring-indigo-200" />
        <span className="ml-auto text-[11px] font-mono text-slate-400 tracking-tight">{url}</span>
      </div>
      <div className="p-6 bg-linear-to-br from-white to-slate-50/50">{children}</div>
    </div>
  );
}

/* ---------- Hero glassmorphism visual ---------- */

function SocialHeroVisual() {
  const channels = [
    { icon: Linkedin, label: 'LinkedIn', color: 'from-blue-500 to-sky-600' },
    { icon: Twitter, label: 'X', color: 'from-slate-800 to-slate-950' },
    { icon: Instagram, label: 'Instagram', color: 'from-blue-500 to-indigo-600' },
    { icon: Youtube, label: 'YouTube', color: 'from-indigo-500 to-blue-700' },
  ];
  return (
    <div className="relative w-full max-w-lg mx-auto">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-blue-500/20 filter blur-[100px] rounded-full pointer-events-none" />

      <motion.div
        className="relative z-10 bg-white/80 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/60 overflow-hidden"
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, type: 'spring' }}
      >
        {/* Shimmer */}
        <div className="absolute inset-0 bg-linear-to-tr from-white/0 via-white/40 to-white/0 animate-shimmer-slow pointer-events-none" />

        {/* John header */}
        <div className="px-5 py-3 bg-linear-to-r from-blue-600 to-indigo-600 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-white/40 bg-white/20">
            <img src="/john.png" alt="John" className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate">John · Social Media</p>
            <p className="text-[11px] text-white/70">Agent IA · En ligne</p>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 bg-white/20 text-white rounded-full text-xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Live
          </div>
        </div>

        {/* Chat body */}
        <div className="p-5 space-y-4 bg-gray-50/50 min-h-[220px]">
          {/* User message */}
          <div className="flex items-start gap-2.5 justify-end">
            <div className="bg-blue-500 text-white rounded-2xl rounded-br-md px-4 py-2.5 max-w-[80%]">
              <p className="text-sm leading-relaxed">Crée 5 posts LinkedIn et Instagram pour cette semaine.</p>
            </div>
            <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
              <span className="text-[10px] font-bold text-gray-500">VOUS</span>
            </div>
          </div>

          {/* Typing indicator */}
          <motion.div
            className="flex items-center gap-1.5 px-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            <motion.div
              className="flex gap-1"
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            >
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            </motion.div>
            <span className="text-[11px] text-gray-400">John réfléchit...</span>
          </motion.div>

          {/* Agent response */}
          <motion.div
            className="flex items-start gap-2.5"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.2, duration: 0.5 }}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden ring-2 ring-white shadow-sm bg-white shrink-0">
              <img src="/john.png" alt="" className="w-full h-full object-cover" />
            </div>
            <div className="bg-white text-gray-800 rounded-2xl rounded-bl-md px-4 py-2.5 max-w-[85%] shadow-sm border border-gray-100">
              <p className="text-sm leading-relaxed">5 posts planifiés sur LinkedIn, Instagram, TikTok et Twitter. Audience : +340 abonnés cette semaine. +12% d'engagement. Rapport de performance envoyé.</p>
            </div>
          </motion.div>
        </div>

        {/* Channel chips */}
        <div className="px-5 pb-4 flex flex-wrap gap-2">
          {channels.map((c) => (
            <span
              key={c.label}
              className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-gray-50 border border-gray-100 text-xs font-semibold text-gray-700"
            >
              <span className={`w-5 h-5 rounded-full bg-linear-to-br ${c.color} text-white flex items-center justify-center`}>
                <c.icon className="w-3 h-3" />
              </span>
              {c.label}
            </span>
          ))}
        </div>

        {/* Engagement mini stats */}
        <div className="px-5 pb-5 grid grid-cols-2 gap-3">
          <div className="p-3 rounded-2xl bg-blue-50/50 border border-blue-100">
            <div className="flex justify-between items-start mb-1">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span className="text-[10px] font-bold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded">7 j</span>
            </div>
            <div className="text-sm font-bold text-gray-900">48,2K</div>
            <div className="text-[11px] text-gray-600 font-medium">portée</div>
          </div>
          <div className="p-3 rounded-2xl bg-indigo-50/50 border border-indigo-100">
            <div className="flex justify-between items-start mb-1">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              <span className="text-[10px] font-bold text-indigo-600 bg-indigo-100 px-1.5 py-0.5 rounded">+38%</span>
            </div>
            <div className="text-sm font-bold text-gray-900">6,4%</div>
            <div className="text-[11px] text-gray-600 font-medium">engagement</div>
          </div>
        </div>
      </motion.div>

      {/* Floating cards */}
      <HeroFloatingCard
        icon={Send}
        text="Post programmé"
        subtext="LinkedIn + X"
        position="-top-6 -right-6"
        delay={1}
      />
      <HeroFloatingCard
        icon={TrendingUp}
        text="Engagement +38 %"
        subtext="vs. semaine passée"
        position="-bottom-6 -left-6"
        delay={1.5}
      />

      {/* Gradient line */}
      <svg className="absolute inset-0 pointer-events-none -z-10 overflow-visible">
        <motion.path
          d="M 100 100 Q 150 50 200 100"
          fill="none"
          stroke="url(#social-gradient-line)"
          strokeWidth="2"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.2 }}
          transition={{ duration: 2, delay: 0.5 }}
        />
        <defs>
          <linearGradient id="social-gradient-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="1" />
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
      <div className="w-10 h-10 rounded-full bg-linear-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs font-bold text-gray-900">{text}</div>
        <div className="text-[10px] text-gray-500 font-medium">{subtext}</div>
      </div>
    </motion.div>
  );
}

function SocialChannelsMockup() {
  return (
    <MockShell url="app.allax.ai / social / accounts">
      <div className="space-y-3">
        {[
          { n: 'Profil LinkedIn - CEO', s: 'Connecté', d: 'Dernière synchro : il y a 10 min', color: 'from-blue-500 to-sky-600' },
          { n: 'Page LinkedIn Entreprise', s: 'Connecté', d: 'Dernière synchro : il y a 10 min', color: 'from-blue-600 to-indigo-700' },
          { n: 'Compte X (Twitter)', s: 'Connecté', d: 'Dernière synchro : il y a 1h', color: 'from-slate-800 to-slate-950' },
        ].map((b) => (
          <div key={b.n} className="p-4 rounded-xl border border-slate-100 bg-white shadow-sm shadow-slate-200/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl bg-linear-to-br ${b.color} text-white flex items-center justify-center text-lg font-black shadow-sm`}>
                <Share2 size={16} />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-800">{b.n}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{b.d}</div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded-full">{b.s}</span>
          </div>
        ))}
      </div>
    </MockShell>
  );
}

function SocialPostGeneratorMockup() {
  return (
    <MockShell url="app.allax.ai / social / ai-writer">
      <div className="p-4 rounded-xl border border-slate-100 bg-white shadow-sm shadow-slate-200/30">
        <div className="flex items-center gap-2 mb-3">
          <MessageSquare size={16} className="text-blue-500" />
          <span className="text-xs font-bold text-slate-700">Rédacteur IA - Post LinkedIn</span>
        </div>
        <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-100 leading-relaxed">
          🚀 Nous venons de lancer notre nouveau module multicanal sur Allax ! 

          Plus besoin de jongler entre votre outil de prospection et vos outils de publication sociale. Vous pouvez désormais automatiser vos séquences et vos posts directement depuis le même CRM.

          Qu'en pensez-vous ? 👇
        </p>
        <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-100">
          <span className="text-[10px] text-slate-400">Score de lisibilité : Excellent</span>
          <button className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1">
            <Send size={12} /> Publier maintenant
          </button>
        </div>
      </div>
    </MockShell>
  );
}

function SocialSchedulingMockup() {
  return (
    <MockShell url="app.allax.ai / social / planner">
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-slate-700">Calendrier des publications</span>
          <span className="text-[10px] text-slate-400">Mai 2026</span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, idx) => (
            <div key={idx} className="py-1">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {Array.from({ length: 14 }).map((_, idx) => {
            const dayNum = idx + 20;
            const hasPost = dayNum === 21 || dayNum === 23 || dayNum === 26;
            return (
              <div key={idx} className={`py-2 rounded-lg border ${hasPost ? 'border-blue-200 bg-blue-50/50 font-bold text-blue-700' : 'border-slate-100 text-slate-400'}`}>
                {dayNum}
                {hasPost && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mx-auto mt-0.5" />}
              </div>
            );
          })}
        </div>
      </div>
    </MockShell>
  );
}

// ============ NEW COMPONENTS FOR PHASE 2 ============

function PlatformBadge({ name }: { name: string }) {
  const platformLogos: Record<string, string> = {
    'LinkedIn': '💼',
    'X (Twitter)': '🐦',
    'Instagram': '📷',
    'YouTube': '📺',
    'Facebook': '👍',
    'Discord': '💬',
    'Mastodon': '🐘',
    'Reddit': '🔴',
    'TikTok': '🎵',
    'Telegram': '✈️',
    'Medium': '📝',
    'Dev.to': '💻',
    'Hashnode': '⚡',
    'Bluesky': '☁️',
    'Dribbble': '🎨',
    'Farcaster': '✨',
    'Google My Business': '📍',
    'Kick': '🦘',
    'Lemmy': '🌱',
    'MeWe': '🌐',
    'Moltbook': '📖',
    'Nostr': '🔑',
    'Pinterest': '📌',
    'Skool': '🎓',
    'Slack': '💎',
    'Twitch': '🎮',
    'VK': '🔷',
    'Whop': '🎯',
    'WordPress': '📰',
    'Threads': '🧵',
    'Listmonk': '📧',
  };

  return (
    <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-full text-sm font-medium text-slate-700 shadow-sm hover:shadow-md transition-shadow">
      <span className="text-lg">{platformLogos[name] || '🔗'}</span>
      <span>{name}</span>
    </div>
  );
}

function TestimonialsSection() {
  const { t } = useTranslation();

  return (
    <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.social.testimonials.eyebrow')}</span></span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.social.testimonials.title')}</h2>
          <p className="text-slate-500 mt-3">{t('productPages.social.testimonials.sub')}</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {testimonials1.slice(0, 6).map((testimonial: any, idx: number) => (
            <div key={idx} className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4 mb-4">
                <img
                  src={testimonial.picture}
                  alt={testimonial.name}
                  className="w-12 h-12 rounded-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
                <div>
                  <h4 className="font-bold text-slate-900">{testimonial.name}</h4>
                  <p className="text-sm text-slate-500">{testimonial.description}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {typeof testimonial.content === 'string' 
                  ? testimonial.content 
                  : testimonial.content?.props?.children || ''}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
