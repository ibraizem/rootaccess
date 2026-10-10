import { Check, Zap, ArrowRight, Terminal as TerminalIcon, Brain } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { AnswerPlayground } from '../../components/products/playgrounds';

/**
 * Page produit publique `/product/answer` — démo live via composant
 * partagé `<AnswerPlayground />` qui pointe vers `/public/neuro-web/stream`
 * (SSE phasé, auth-less, rate-limit IP). Design terminal aligné avec le
 * reste des pages product (cf. `components/products/ProductPlayground.tsx`).
 */
export function AnswerPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen  bg-[var(--ra-bg-0)] font-mono selection:bg-purple-500/30 selection:text-purple-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />

                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs tracking-wider mb-8">
                            <Brain className="w-3 h-3" />
                            {t('products.answer.hero.badge')}
                            <span className="px-1.5 py-0.5 bg-purple-500/20 text-purple-300 text-[10px] rounded">SSE</span>
                        </div>

                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            {t('products.answer.hero.title').split('\n').map((line, i) => (
                                <span key={i} className="block">{line}</span>
                            ))}
                        </h1>

                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.answer.hero.description')}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.answer.hero.features.citations')} />
                            <FeatureCheck text={t('products.answer.hero.features.schema')} />
                            <FeatureCheck text={t('products.answer.hero.features.streaming')} />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(147,51,234,0.4)] hover:shadow-[0_0_40px_rgba(147,51,234,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('landing.hero.cta_primary')} ]
                            </Link>
                            <Link
                                to="/docs"
                                className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide"
                            >
                                [ {t('landing.hero.cta_secondary')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-4 md:gap-12 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-purple-500" />
                        {t('products.answer.pricing.banner_standard')}
                    </span>
                </div>
            </div>

            {/* Live playground — design terminal partagé (SSE phasé) */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// LIVE DEMO</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.answer.demo.title', 'Essaye sans compte')}</h2>
                    </div>
                    <AnswerPlayground />
                </div>
            </section>


            {/* 3 search depth modes Section */}
            <section className="ra-section bg-[var(--ra-bg-0)] border-t border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto px-4">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.answer.depth_section.kicker', 'PROFONDEUR DE RECHERCHE')}</div>
                        <h2 className="text-3xl md:text-4xl font-black mb-4 uppercase text-[var(--ra-fg-0)]">
                            {t('products.answer.depth_section.title', '3 modes. Vous choisissez.')}
                        </h2>
                        <p className="text-[var(--ra-fg-2)] max-w-2xl mx-auto">
                            {t('products.answer.depth_section.subtitle', 'Configuré une seule fois dans vos Paramètres dashboard, appliqué automatiquement à toutes vos requêtes Answer. Override par requête si besoin.')}
                        </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <DepthCard
                            badge="01"
                            color="green"
                            label={t('products.answer.depth_section.fast.label', 'Rapide')}
                            latency={t('products.answer.depth_section.fast.latency', '~1,5–2 s')}
                            metric={t('products.answer.depth_section.fast.metric', '3 sources · 1 appel LLM')}
                            useCase={t('products.answer.depth_section.fast.usecase', 'Agents temps réel, autocomplétion, classification rapide.')}
                        />
                        <DepthCard
                            badge="02"
                            color="purple"
                            label={t('products.answer.depth_section.balanced.label', 'Équilibré')}
                            latency={t('products.answer.depth_section.balanced.latency', '~2–3 s')}
                            metric={t('products.answer.depth_section.balanced.metric', '5 sources · 1 appel LLM')}
                            useCase={t('products.answer.depth_section.balanced.usecase', 'Tout-terrain : chatbots, recherche utilisateur, RAG produit.')}
                            highlight
                        />
                        <DepthCard
                            badge="03"
                            color="amber"
                            label={t('products.answer.depth_section.deep.label', 'Profonde')}
                            latency={t('products.answer.depth_section.deep.latency', '~15–25 s')}
                            metric={t('products.answer.depth_section.deep.metric', '30–60 sources · 9–12 appels LLM · 2 gap-checks')}
                            useCase={t('products.answer.depth_section.deep.usecase', 'Veille concurrentielle, due diligence, dossiers analytiques exhaustifs.')}
                        />
                    </div>
                    <p className="text-center text-xs text-[var(--ra-fg-3)] mt-10 max-w-2xl mx-auto leading-relaxed">
                        {t('products.answer.depth_section.note', 'Le tarif Answer (0,0025 € → 0,0050 € selon le modèle) est forfaitaire par requête, indépendant de la profondeur. Le coût search est facturé séparément à 0,001 € / query.')}
                    </p>
                </div>
            </section>

            {/* Optimizations Section */}
            <section className="ra-section bg-[var(--ra-bg-0)] border-t border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto px-4">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.answer.optimizations.kicker', 'PIPELINE OPTIMIZATIONS')}</div>
                        <h2 className="text-3xl md:text-4xl font-black mb-4 uppercase text-[var(--ra-fg-0)]">
                            {t('products.answer.optimizations.title', 'Optimized from search to answer')}
                        </h2>
                        <p className="text-[var(--ra-fg-2)] max-w-2xl mx-auto">
                            {t('products.answer.optimizations.subtitle', 'Every phase of the Answer pipeline is optimized for speed and quality.')}
                        </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <OptimizationCard
                            icon="⚡"
                            title={t('products.answer.optimizations.search_cache.title', 'Search Cache')}
                            desc={t('products.answer.optimizations.search_cache.desc', 'Repeated queries hit Moka + Postgres cache. 5min TTL for freshness, instant for hot paths.')}
                        />
                        <OptimizationCard
                            icon="🚀"
                            title={t('products.answer.optimizations.parallel_v8.title', 'Parallel V8 Fallback')}
                            desc={t('products.answer.optimizations.parallel_v8.desc', 'When HTTP extraction fails, all V8 stealth browser navigations run concurrently — not sequentially.')}
                        />
                        <OptimizationCard
                            icon="🪶"
                            title={t('products.answer.optimizations.smart_compress.title', 'Smart Compression')}
                            desc={t('products.answer.optimizations.smart_compress.desc', 'Sources under 500 chars skip LLM compression. Only long-form content gets query-oriented summarization.')}
                        />
                        <OptimizationCard
                            icon="💾"
                            title={t('products.answer.optimizations.answer_cache.title', 'Answer Cache')}
                            desc={t('products.answer.optimizations.answer_cache.desc', 'Identical queries (same depth + model + language) return cached answers instantly. 10min TTL.')}
                        />
                        <OptimizationCard
                            icon="🧬"
                            title={t('products.answer.optimizations.rerank.title', 'Semantic Rerank')}
                            desc={t('products.answer.optimizations.rerank.desc', 'BGE-M3 embeddings + cosine similarity sort the most relevant sources to the top before LLM drafting.')}
                        />
                    </div>
                </div>
            </section>

            {/* Benchmark Section */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-green-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.answer.benchmark.section', 'MÉTRIQUES DE PERFORMANCE')}</div>
                        <h2 className="text-3xl font-black mb-4 uppercase text-[var(--ra-fg-0)] flex items-center justify-center gap-3">
                            {t('products.answer.benchmark.title')}
                        </h2>
                        <p className="text-[var(--ra-fg-2)] max-w-2xl mx-auto">
                            {t('products.answer.benchmark.subtitle')}
                        </p>
                    </div>

                    <div className="space-y-4 max-w-3xl mx-auto">
                        <BenchmarkBar label="RootAccess Pro" score={90.64} color="bg-purple-500" highlight />
                        <BenchmarkBar label="RootAccess Standard" score={87.99} color="bg-green-500" />
                        <BenchmarkBar label="Perplexity Sonar-Pro" score={85.80} color="bg-gray-800" />
                        <BenchmarkBar label="Linkup Standard Search" score={85.00} color="bg-gray-800" />
                        <BenchmarkBar label="Perplexity Sonar" score={77.30} color="bg-gray-800" />
                        <BenchmarkBar label="Tavily Advanced" score={72.80} color="bg-gray-900" />
                    </div>
                    <p className="text-xs text-[var(--ra-fg-3)] text-center mt-8 max-w-2xl mx-auto uppercase tracking-wide">
                        {t('products.answer.benchmark.note')}
                    </p>
                </div>
            </section>

            {/* Response Schema */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <div className="mb-12">
                        <h2 className="text-2xl font-black mb-4 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                            <TerminalIcon className="text-purple-500" />
                            {t('products.answer.endpoints_schema.title')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 gap-16">
                        <div className="space-y-12">
                            <div className="space-y-6">
                                <EndpointBadge method="POST" path="/api/v1/answer" />
                                <p className="text-[var(--ra-fg-2)] text-sm leading-relaxed">{t('products.answer.endpoints_schema.endpoints.answer')}</p>
                            </div>
                            <div className="space-y-6">
                                <EndpointBadge method="POST" path="/api/v1/answer_stream" />
                                <p className="text-[var(--ra-fg-2)] text-sm leading-relaxed">{t('products.answer.endpoints_schema.endpoints.answer_stream')}</p>
                            </div>

                            <div>
                                <h3 className="font-bold text-[var(--ra-fg-0)] mb-6 uppercase tracking-wider text-sm">{t('products.answer.endpoints_schema.response_fields.title')}</h3>
                                <div className="space-y-2">
                                    <SchemaField name="answer" type={t('products.answer.endpoints_schema.response_fields.answer.type')} desc={t('products.answer.endpoints_schema.response_fields.answer.desc')} />
                                    <SchemaField name="sources" type={t('products.answer.endpoints_schema.response_fields.sources.type')} desc={t('products.answer.endpoints_schema.response_fields.sources.desc')} />
                                    <SchemaField name="citations" type={t('products.answer.endpoints_schema.response_fields.citations.type')} desc={t('products.answer.endpoints_schema.response_fields.citations.desc')} />
                                    <SchemaField name="usage" type={t('products.answer.endpoints_schema.response_fields.usage.type')} desc={t('products.answer.endpoints_schema.response_fields.usage.desc')} />
                                </div>
                            </div>
                        </div>

                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-purple-600 to-blue-600 rounded-lg blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[var(--ra-bg-1)] border border-[var(--ra-border)] rounded-lg p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-hidden shadow-2xl">
                                <pre className="language-json"><code dangerouslySetInnerHTML={{
                                    __html: JSON.stringify({
                                        answer: "AI agents are moving from demos to production...",
                                        sources: [
                                            { title: "AI Trends 2025", url: "https://example.com/trends" }
                                        ],
                                        citations: [
                                            { text: "moving from demos", source_index: 0 }
                                        ],
                                        usage: {
                                            tokens_in: 150,
                                            tokens_out: 45,
                                            cost_usd: 0.007
                                        },
                                        latency_ms: 450
                                    }, null, 2).replace(/\n/g, '<br/>').replace(/ /g, '&nbsp;')
                                }} /></pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pricing Details */}
            <section className="ra-section ra-section-alt border-t border-[var(--ra-border)]">
                <div className="max-w-4xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">
                        {t('products.answer.pricing.title')}
                    </h2>
                    <div className="max-w-xl mx-auto">
                        <PricingCard
                            title={t('products.answer.pricing.tiers.standard.title')}
                            price={t('products.answer.pricing.tiers.standard.price')}
                            unit={t('products.answer.pricing.tiers.standard.unit')}
                            features={t('products.answer.pricing.tiers.standard.features', { returnObjects: true }) as string[]}
                            ctaLabel={t('products.common.choose_plan')}
                            highlight
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.answer.pricing.subtitle')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.answer.bottom_cta.title')}
                    </h2>
                    <div className="w-24 h-1 bg-purple-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.answer.bottom_cta.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('products.web_search.pricing.cta')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

/**
 * Génère un snippet copiable selon le langage choisi dans la sidebar.
 * On expose l'endpoint public /public/neuro-web/stream (SSE) qui est la
 * démo réelle utilisée par cette page — pas /v1/answer qui exige une
 * clé API et de l'auth.
 */

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-purple-500/10 text-purple-500 border border-purple-500/20 group-hover:bg-purple-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function DepthCard({
    badge,
    color,
    label,
    latency,
    metric,
    useCase,
    highlight,
}: {
    badge: string;
    color: 'green' | 'purple' | 'amber';
    label: string;
    latency: string;
    metric: string;
    useCase: string;
    highlight?: boolean;
}) {
    const tone = {
        green: { border: 'border-green-500/30', glow: 'shadow-[0_0_20px_rgba(34,197,94,0.10)]', text: 'text-green-400', bg: 'bg-green-500/5' },
        purple: { border: 'border-purple-500/40', glow: 'shadow-[0_0_30px_rgba(168,85,247,0.15)]', text: 'text-purple-400', bg: 'bg-purple-500/5' },
        amber: { border: 'border-amber-500/30', glow: 'shadow-[0_0_20px_rgba(245,158,11,0.10)]', text: 'text-amber-400', bg: 'bg-amber-500/5' },
    }[color];
    return (
        <div
            className={`relative p-6 border ${tone.border} ${highlight ? tone.glow + ' ' + tone.bg : 'bg-[var(--ra-bg-1)]'} flex flex-col gap-4 transition-all hover:-translate-y-0.5 hover:border-opacity-100`}
        >
            <div className="flex items-center justify-between">
                <span className={`text-[10px] font-mono ${tone.text} opacity-70 tracking-widest`}>{badge}</span>
                {highlight && (
                    <span className={`text-[9px] font-bold uppercase tracking-widest ${tone.text}`}>défaut</span>
                )}
            </div>
            <div>
                <div className={`text-2xl font-black text-[var(--ra-fg-0)] uppercase mb-1`}>{label}</div>
                <div className={`text-xs font-mono ${tone.text}`}>{latency}</div>
            </div>
            <div className="text-xs text-[var(--ra-fg-3)] font-mono tracking-wide uppercase border-t border-[var(--ra-border)] pt-3">
                {metric}
            </div>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">
                {useCase}
            </p>
        </div>
    );
}

function OptimizationCard({ icon, title, desc }: { icon: string; title: string; desc: string }) {
    return (
        <div className="border border-[var(--ra-border)] bg-[var(--ra-bg-1)] p-6 hover:border-purple-500/50 transition-colors">
            <div className="text-2xl mb-3">{icon}</div>
            <h3 className="font-bold text-[var(--ra-fg-0)] mb-2 uppercase tracking-wider text-sm">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

function BenchmarkBar({ label, score, color, highlight }: any) {
    return (
        <div className="flex items-center gap-6 group hover:bg-white/5 p-2 rounded transition-colors">
            <div className={`w-48 text-right font-bold text-xs uppercase tracking-wider ${highlight ? 'text-[var(--ra-fg-0)]' : 'text-[var(--ra-fg-3)] group-hover:text-[var(--ra-fg-1)]'}`}>{label}</div>
            <div className="flex-1 h-8 bg-[#0f0f12] overflow-hidden flex items-center border border-[var(--ra-border)]">
                <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${score}%` }}
                    transition={{ duration: 1, ease: "easeOut" }}
                    className={`h-full ${color} relative`}
                >
                </motion.div>
                <span className="ml-3 text-xs font-mono text-[var(--ra-fg-3)]">
                    {score.toFixed(2)}%
                </span>
            </div>
        </div>
    );
}

function EndpointBadge({ method, path }: { method: string, path: string }) {
    return (
        <div className="flex items-center gap-4 font-mono text-sm border border-[var(--ra-border)] bg-white/5 p-3 rounded-none">
            <span className="px-2 py-1 bg-purple-500/20 text-purple-400 font-bold text-xs uppercase tracking-wider">{method}</span>
            <span className="text-[var(--ra-fg-1)]">{path}</span>
        </div>
    );
}

function SchemaField({ name, type, desc }: { name: string, type: string, desc: string }) {
    return (
        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 p-3 border-b border-[var(--ra-border)] last:border-0 hover:bg-white/5 transition-colors">
            <span className="font-mono text-purple-400 text-sm font-bold">{name}</span>
            <span className="font-mono text-xs text-[var(--ra-fg-3)] uppercase">{type}</span>
            <span className="text-sm text-[var(--ra-fg-2)]">{desc}</span>
        </div>
    );
}

function PricingCard({ price, unit, highlight, features = [], ctaLabel }: any) {
    return (
        <div className={`p-8 border ${highlight
            ? 'bg-purple-900/10 border-purple-500 ring-1 ring-purple-500/20'
            : 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]'} transition-all hover:scale-[1.02] duration-300 group`}>

            <div className="flex items-baseline justify-center gap-1 mb-6">
                <span className="text-3xl font-black text-[var(--ra-fg-0)] tracking-tight">{price}</span>
                <span className="text-sm text-[var(--ra-fg-3)] font-mono">{unit}</span>
            </div>

            <ul className="space-y-4 pt-6 border-t border-[var(--ra-border)] mb-8">
                {(Array.isArray(features) ? features : []).map((feat: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-sm text-[var(--ra-fg-2)] font-mono">
                        <div className={`w-1 h-1 ${highlight ? 'bg-purple-500' : 'bg-gray-500'}`}></div>
                        {feat}
                    </li>
                ))}
            </ul>

            <Link
                to="/signup"
                className={`w-full block py-3 text-center text-sm font-bold uppercase tracking-wider transition-all border ${highlight
                    ? 'bg-purple-600 border-purple-600 text-white hover:bg-purple-500'
                    : 'bg-transparent border-white/20 text-[var(--ra-fg-0)] hover:bg-white hover:text-black'
                    }`}
            >
                {ctaLabel}
            </Link>
        </div>
    );
}
