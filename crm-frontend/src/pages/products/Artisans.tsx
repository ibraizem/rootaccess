import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import {
  ShieldCheck,
  Check,
  Users,
  MapPin,
  Clock,
  Search,
  ArrowRight,
  Sparkles,
  Quote,
  ChevronDown,
  Package,
  Repeat,
  FileCheck,
  Zap,
  Building2,
  LayoutGrid,
} from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';
import FeatureSection from '@/components/landing/FeatureSection';
import SidePanel from '@/components/landing/SidePanel';
import { artisansApi } from '@/services/artisans-api';

interface SimpleItem { v: string; l: string }
interface Offer { title: string; body: string }
interface Segment { persona: string; scenario: string; outcome: string }
interface Step { title: string; desc: string }
interface Feature { eyebrow: string; title: string; body: string; bullets: string[] }

const SEGMENTS = ['energy', 'insurer', 'realestate', 'platform', 'other'] as const;
const STAT_ICONS: LucideIcon[] = [ShieldCheck, MapPin, Users, Clock];
const FEATURE_ICONS: LucideIcon[] = [Search, ShieldCheck, Clock];
const OFFER_ICONS: LucideIcon[] = [Package, Repeat, FileCheck];
const SEGMENT_ICONS: LucideIcon[] = [Zap, ShieldCheck, Building2, LayoutGrid];

export default function ArtisansPage() {
  const { t } = useTranslation();
  const statsItems = t('productPages.artisans.stats.items', { returnObjects: true }) as readonly SimpleItem[];
  const features = t('productPages.artisans.features', { returnObjects: true }) as readonly Feature[];
  const offers = t('productPages.artisans.offers.items', { returnObjects: true }) as readonly Offer[];
  const docItems = t('productPages.artisans.docs.items', { returnObjects: true }) as readonly string[];
  const segments = t('productPages.artisans.segments.items', { returnObjects: true }) as readonly Segment[];
  const steps = t('productPages.artisans.how.items', { returnObjects: true }) as readonly Step[];
  const references = t('productPages.artisans.references.items', { returnObjects: true }) as readonly string[];
  const testimonials = t('productPages.artisans.testimonials.items', { returnObjects: true }) as readonly { quote: string; author: string; role: string }[];
  const faqItems = t('productPages.artisans.faq.items', { returnObjects: true }) as readonly { q: string; a: string }[];

  // Sous HashRouter, un <a href="#contact"> changerait la route. On intercepte
  // les ancres internes pour scroller dans la page sans toucher au routing.
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const el = document.getElementById(href.slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const featureMockups = [
    <ArtisanSearchMockup key="search" />,
    <ArtisanDossierMockup key="dossier" />,
    <ArtisanExpiryMockup key="expiry" />,
  ];

  return (
    <MarketingPageShell>
      {/* Hero */}
      <section className="relative px-4 pt-8 pb-16 md:pt-12 md:pb-24 overflow-hidden">
        <div aria-hidden className="absolute top-[-120px] left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-indigo-400/10 rounded-full blur-[100px]" />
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
              <ShieldCheck className="w-4 h-4 mr-2 text-blue-600" />
              <span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.hero.eyebrow')}</span>
            </motion.div>

            <motion.h1
              className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-linear-to-r from-indigo-500 via-indigo-950 to-violet-500"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              {t('productPages.artisans.hero.headline_pre')}
              {t('productPages.artisans.hero.headline_emph')}
              {t('productPages.artisans.hero.headline_post')}
            </motion.h1>

            <motion.p
              className="text-lg md:text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto lg:mx-0"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
            >
              {t('productPages.artisans.hero.sub')}
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <a
                href="#contact"
                className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-indigo-500/25 transition-all duration-300"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>{t('productPages.artisans.hero.cta_primary')}</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </a>
              <a
                href="#offres"
                className="inline-flex items-center justify-center gap-2 border-2 border-gray-200 text-gray-700 hover:border-indigo-200 hover:bg-indigo-50/50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
              >
                {t('productPages.artisans.hero.cta_secondary')}
              </a>
            </motion.div>

            <motion.div
              className="pt-8 border-t border-gray-100 flex flex-wrap gap-8 justify-center lg:justify-start"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
            >
              {statsItems.map((s, i) => {
                const Icon = STAT_ICONS[i % STAT_ICONS.length];
                return (
                  <div key={s.l} className="flex flex-col items-center lg:items-start">
                    <div className="text-2xl font-bold text-gray-900">{s.v}</div>
                    <div className="text-sm text-gray-500 font-medium flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5" />
                      {s.l}
                    </div>
                  </div>
                );
              })}
            </motion.div>
          </motion.div>

          {/* Visual */}
          <motion.div
            className="relative lg:h-[500px] flex items-center justify-center"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.8 }}
          >
            <ArtisanHeroVisual />
          </motion.div>
        </div>
      </section>

      {/* References / logos band */}
      <section className="relative px-4 py-10 border-y border-slate-200/60 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-6">{t('productPages.artisans.references.title')}</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            {references.map((r) => (
              <div key={r} className="h-11 px-6 rounded-xl bg-white border border-slate-200/70 shadow-sm flex items-center text-sm font-semibold text-slate-400">{r}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature sections */}
      {features.map((f, i) => (
        <FeatureSection
          key={f.title}
          id={`feature-${i}`}
          title={f.title}
          subtitle={f.eyebrow}
          description={f.body}
          features={f.bullets}
          icon={FEATURE_ICONS[i % FEATURE_ICONS.length]}
          gradient="from-blue-500 to-blue-950"
          iconColor="text-blue-600"
          bgColor="bg-blue-50"
          reverse={i % 2 === 1}
          badge={{ text: f.eyebrow, stat: statsItems[i]?.v ?? statsItems[0]?.v ?? '' }}
        >
          <SidePanel gradient="from-indigo-500 to-violet-600">
            {featureMockups[i]}
          </SidePanel>
        </FeatureSection>
      ))}

      {/* 8 documents band */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900">{t('productPages.artisans.docs.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.artisans.docs.sub')}</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {docItems.map((doc, i) => (
              <motion.div
                key={doc}
                className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-xl px-4 py-3 flex items-center gap-2"
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05, duration: 0.4 }}
              >
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-sm font-semibold text-slate-800">{doc}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Offers */}
      <section id="offres" className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.offers.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.offers.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.artisans.offers.sub')}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {offers.map((o, i) => {
              const Icon = OFFER_ICONS[i % OFFER_ICONS.length];
              return (
                <motion.div
                  key={o.title}
                  className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-7 flex flex-col hover:shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-200 transition-all"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1, duration: 0.5 }}
                >
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center">
                    <Icon size={22} />
                  </div>
                  <h3 className="font-bold text-lg text-slate-900 mt-5 mb-2">{o.title}</h3>
                  <p className="text-sm text-slate-500 flex-1">{o.body}</p>
                  <div className="mt-6 pt-5 border-t border-slate-100">
                    <div className="text-sm font-bold text-indigo-600 mb-4">{t('productPages.artisans.offers.priceNote')}</div>
                    <a href="#contact" className="block bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl px-4 py-2.5 text-center font-semibold transition-colors">
                      {t('productPages.artisans.offers.cta')}
                    </a>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Segments */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.segments.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.segments.title')}</h2>
            <p className="text-slate-500 mt-3">{t('productPages.artisans.segments.sub')}</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {segments.map((s, i) => {
              const Icon = SEGMENT_ICONS[i % SEGMENT_ICONS.length];
              return (
                <motion.div
                  key={s.persona}
                  className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 flex flex-col hover:border-indigo-200 hover:shadow-lg transition-all"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1, duration: 0.5 }}
                >
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                    <Icon size={20} />
                  </div>
                  <h3 className="font-bold text-lg text-slate-900 mb-2">{s.persona}</h3>
                  <p className="text-sm text-slate-500">{s.scenario}</p>
                  <p className="mt-auto pt-3 text-sm font-semibold text-indigo-600 flex items-center gap-1.5">
                    <ArrowRight className="w-4 h-4 shrink-0" />
                    {s.outcome}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How */}
      <section className="relative px-4 py-16 md:py-24 bg-white/40 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.how.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.how.title')}</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {steps.map((step, i) => (
              <div key={step.title} className="text-center">
                <div className="w-12 h-12 mx-auto rounded-full bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-lg shadow-indigo-500/25">{i + 1}</div>
                <h3 className="font-bold text-lg text-slate-900 mt-4">{step.title}</h3>
                <p className="text-sm text-slate-500 mt-2">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="relative px-4 py-16 md:py-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.testimonials.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.testimonials.title')}</h2>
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
                <Quote className="w-8 h-8 text-indigo-200 mb-4" />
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
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.faq.eyebrow')}</span></span>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.faq.title')}</h2>
          </div>
          <div className="space-y-3">
            {faqItems.map((item) => (
              <details key={item.q} className="group bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-xl [&[open]]:shadow-md transition-shadow">
                <summary className="flex items-center justify-between px-5 py-4 cursor-pointer text-sm font-semibold text-slate-900 hover:text-indigo-600 transition-colors">
                  {item.q}
                  <ChevronDown size={16} className="text-slate-400 group-open:rotate-180 transition-transform" />
                </summary>
                <div className="px-5 pb-4 text-sm text-slate-500 leading-relaxed">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <ContactSection />

      {/* Final CTA */}
      <section className="relative px-4 py-20 md:py-28 bg-linear-to-br from-indigo-600 via-indigo-700 to-violet-800 text-white overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t('productPages.artisans.finalCta.title')}</h2>
          <p className="mt-4 text-lg text-indigo-100">{t('productPages.artisans.finalCta.sub')}</p>
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            <a href="#contact" className="inline-flex items-center gap-2 px-8 py-3 bg-white text-indigo-700 font-bold rounded-xl hover:bg-indigo-50 transition-colors shadow-xl">
              <ShieldCheck size={18} />
              {t('productPages.artisans.finalCta.cta_primary')}
            </a>
            <Link to="/signin" className="inline-flex items-center gap-2 px-8 py-3 border border-white/30 text-white hover:bg-white/10 font-semibold rounded-xl transition-colors">
              {t('productPages.artisans.finalCta.cta_secondary')}
            </Link>
          </div>
        </div>
      </section>
    </MarketingPageShell>
  );
}

function ContactSection() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', company: '', email: '', segment: 'energy', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    try {
      await artisansApi.contact(form);
      setStatus('success');
    } catch {
      setStatus('error');
    }
  }

  const inputCls = 'w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-indigo-500 outline-none text-slate-900 placeholder-slate-400 transition-colors';

  return (
    <section id="contact" className="relative px-4 py-16 md:py-24">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200"><span className="text-xs font-semibold text-blue-600">{t('productPages.artisans.contact.eyebrow')}</span></span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mt-3">{t('productPages.artisans.contact.title')}</h2>
          <p className="text-slate-500 mt-3">{t('productPages.artisans.contact.sub')}</p>
        </div>
        <div className="bg-white/60 backdrop-blur-sm border border-slate-200/60 rounded-2xl p-6 md:p-8 shadow-xl shadow-indigo-500/5">
          {status === 'success' ? (
            <div className="flex items-center justify-center gap-3 py-8 text-indigo-700 font-semibold text-center">
              <Check size={20} className="text-indigo-600 shrink-0" />
              {t('productPages.artisans.contact.success')}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <input className={inputCls} required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('productPages.artisans.contact.name')} />
                <input className={inputCls} required value={form.company} onChange={(e) => set('company', e.target.value)} placeholder={t('productPages.artisans.contact.company')} />
              </div>
              <input type="email" className={inputCls} required value={form.email} onChange={(e) => set('email', e.target.value)} placeholder={t('productPages.artisans.contact.email')} />
              <select className={inputCls} value={form.segment} onChange={(e) => set('segment', e.target.value)} aria-label={t('productPages.artisans.contact.segment')}>
                {SEGMENTS.map((s) => (
                  <option key={s} value={s}>{t('productPages.artisans.contact.segmentOptions.' + s)}</option>
                ))}
              </select>
              <textarea className={inputCls + ' min-h-[120px] resize-y'} value={form.message} onChange={(e) => set('message', e.target.value)} placeholder={t('productPages.artisans.contact.message')} />
              <button type="submit" disabled={status === 'sending'} className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-colors shadow-lg shadow-indigo-500/25">
                <ShieldCheck size={18} />
                {status === 'sending' ? t('productPages.artisans.contact.sending') : t('productPages.artisans.contact.submit')}
              </button>
              {status === 'error' && (
                <p className="text-sm text-red-600 text-center">{t('productPages.artisans.contact.error')}</p>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- Hero glassmorphism visual ---------- */

function ArtisanHeroVisual() {
  const checks = ['Kbis', 'Identité', 'URSSAF', 'Qualifs'];
  return (
    <div className="relative w-full max-w-lg mx-auto">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-indigo-500/20 filter blur-[100px] rounded-full pointer-events-none" />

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
            <div className="w-11 h-11 rounded-xl bg-linear-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-bold text-sm shadow-lg shadow-indigo-500/20">
              PM
            </div>
            <div>
              <div className="text-sm font-bold text-gray-900">Plomberie Martin</div>
              <div className="text-xs text-gray-500 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-indigo-500" />
                Plombier · Île-de-France
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 bg-indigo-100 text-indigo-700 rounded-full text-xs font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
            Réseau vérifié
          </div>
        </div>

        {/* Mini stats */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100">
            <div className="flex justify-between items-start mb-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600" />
              <Check className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-base font-bold text-gray-900">RC Pro</div>
            <div className="text-xs text-gray-600 font-medium">valide 2026</div>
          </div>
          <div className="p-4 rounded-2xl bg-violet-50/50 border border-violet-100">
            <div className="flex justify-between items-start mb-2">
              <ShieldCheck className="w-5 h-5 text-violet-600" />
              <Check className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-base font-bold text-gray-900">Décennale</div>
            <div className="text-xs text-gray-600 font-medium">valide 2026</div>
          </div>
        </div>

        {/* Verification list */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">Pièces contrôlées</div>
          {checks.map((c) => (
            <div
              key={c}
              className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100"
            >
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-lg bg-indigo-100 text-indigo-600">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <span className="text-sm font-semibold text-gray-900">{c}</span>
              </div>
              <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">Vérifié</span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Floating cards */}
      <HeroFloatingCard
        icon={ShieldCheck}
        text="RC Pro à jour"
        subtext="Échéance suivie"
        position="-top-6 -right-6"
        delay={1}
      />
      <HeroFloatingCard
        icon={Sparkles}
        text="Décennale vérifiée"
        subtext="Preuve conservée"
        position="-bottom-6 -left-6"
        delay={1.5}
      />

      {/* Gradient line */}
      <svg className="absolute inset-0 pointer-events-none -z-10 overflow-visible">
        <motion.path
          d="M 100 100 Q 150 50 200 100"
          fill="none"
          stroke="url(#artisan-gradient-line)"
          strokeWidth="2"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.2 }}
          transition={{ duration: 2, delay: 0.5 }}
        />
        <defs>
          <linearGradient id="artisan-gradient-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
            <stop offset="50%" stopColor="#6366f1" stopOpacity="1" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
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
      <div className="w-10 h-10 rounded-full bg-linear-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-lg">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs font-bold text-gray-900">{text}</div>
        <div className="text-[10px] text-gray-500 font-medium">{subtext}</div>
      </div>
    </motion.div>
  );
}

/* ---------- Feature mockups ---------- */

function ArtisanSearchMockup() {
  const rows = [
    { co: 'Plomberie Martin', tags: ['Plomberie'], zone: '75 · Paris' },
    { co: 'Élec Dupont & Fils', tags: ['Électricité'], zone: '92 · Hauts-de-Seine' },
    { co: 'Chauffage Bernard', tags: ['Chauffage'], zone: '78 · Yvelines' },
    { co: 'SARL Lefèvre', tags: ['Plomberie', 'Chauffage'], zone: '95 · Val-d’Oise' },
  ];
  return (
    <div className="w-full h-full bg-linear-to-br from-indigo-50 to-violet-50 p-6 flex flex-col justify-center">
      <div className="bg-white rounded-lg shadow-sm border border-indigo-200 overflow-hidden">
        {/* Filter bar */}
        <div className="bg-linear-to-r from-indigo-500 to-violet-600 text-white p-4">
          <div className="text-sm opacity-90 flex items-center gap-2 mb-3">
            <Search className="w-4 h-4" />
            Recherche réseau
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="text-xs font-bold bg-white/20 px-3 py-1.5 rounded-full">Métier · PLOM</span>
            <span className="text-xs font-bold bg-white/20 px-3 py-1.5 rounded-full">Dép. · 75</span>
            <span className="text-xs font-bold bg-white/20 px-3 py-1.5 rounded-full">Région · IDF</span>
          </div>
        </div>
        {/* Results */}
        <div className="p-4 space-y-2">
          {rows.map((r, index) => (
            <motion.div
              key={r.co}
              className="flex items-center gap-3 p-3 rounded-lg bg-indigo-50/50 border border-indigo-100"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4 + index * 0.1 }}
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">{r.co}</div>
                <div className="flex items-center gap-1.5 mt-1">
                  {r.tags.map((tg) => (
                    <span key={tg} className="text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">{tg}</span>
                  ))}
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-400 shrink-0">{r.zone}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ArtisanDossierMockup() {
  const docs = [
    { d: 'Kbis', s: 'Vérifié' },
    { d: 'CIN + selfie', s: 'Vérifié' },
    { d: 'Diplômes', s: 'Vérifié' },
    { d: 'RC Pro', s: 'Vérifié' },
    { d: 'Décennale', s: 'Vérifié' },
    { d: 'URSSAF', s: 'Vérifié' },
  ];
  return (
    <div className="w-full h-full bg-linear-to-br from-indigo-50 to-violet-50 p-6 flex flex-col justify-center">
      <div className="bg-white rounded-lg shadow-sm border border-indigo-200 overflow-hidden">
        <div className="bg-linear-to-r from-indigo-500 to-violet-600 text-white p-4">
          <div className="text-sm opacity-90 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            Contrôle documentaire
          </div>
          <div className="text-lg font-bold">Dossier vérifié</div>
        </div>
        <div className="p-4 space-y-2">
          {docs.map((row, index) => (
            <motion.div
              key={row.d}
              className="flex items-center gap-3 py-2 px-3 rounded-lg bg-indigo-50/50 border border-indigo-100"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4 + index * 0.08 }}
            >
              <div className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-semibold text-slate-700 flex-1">{row.d}</span>
              <span className="text-[11px] font-bold text-indigo-600">{row.s}</span>
            </motion.div>
          ))}
        </div>
        <div className="border-t border-indigo-100 p-4 bg-linear-to-r from-indigo-500 to-violet-600 text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" />
          <span className="text-xs font-semibold">Preuve conservée — mobilisable en cas de litige</span>
        </div>
      </div>
    </div>
  );
}

function ArtisanExpiryMockup() {
  const rows = [
    { co: 'Plomberie Martin', cert: 'RC Pro valide jusqu’au 2026-12-31', pct: '92%' },
    { co: 'Élec Dupont & Fils', cert: 'Décennale valide jusqu’au 2027-03-30', pct: '78%' },
    { co: 'Chauffage Bernard', cert: 'RC Pro valide jusqu’au 2026-09-15', pct: '64%' },
  ];
  return (
    <div className="w-full h-full bg-linear-to-br from-indigo-50 to-violet-50 p-6 flex flex-col justify-center">
      <div className="bg-white rounded-lg shadow-sm border border-indigo-200 overflow-hidden">
        <div className="bg-linear-to-r from-indigo-500 to-violet-600 text-white p-4">
          <div className="text-sm opacity-90 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Suivi des échéances
          </div>
          <div className="text-lg font-bold">Assurances à jour</div>
        </div>
        <div className="p-4 space-y-3">
          {rows.map((r, index) => (
            <motion.div
              key={r.co}
              className="rounded-lg bg-indigo-50/50 border border-indigo-100 p-3"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4 + index * 0.1 }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-800">{r.co}</span>
                <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">À jour</span>
              </div>
              <div className="text-[11px] text-slate-500 mb-2">{r.cert}</div>
              <div className="w-full bg-indigo-200 rounded-full h-1.5">
                <div
                  className="bg-linear-to-r from-indigo-500 to-violet-600 h-1.5 rounded-full"
                  style={{ width: r.pct }}
                />
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
