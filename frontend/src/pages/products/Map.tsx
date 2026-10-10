import { useState } from 'react';
import { Check, Zap, ArrowRight, Map as MapIcon, Globe, Filter, List, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { MapPlayground } from '../../components/products/playgrounds';

export function MapPage() {
    const { t } = useTranslation();
    const [activeSchema, setActiveSchema] = useState('common');

    const schemas: any = {
        common: {
            links: [
                { url: "https://example.com/", title: "Home" },
                { url: "https://example.com/blog", title: "Blog" },
                { url: "https://example.com/blog/intro", title: "Introduction" }
            ],
            metadata: {
                total_found: 3,
                domain: "example.com"
            },
            statusCode: 200,
            cost_usd: 0.002
        },
        links: [
            { url: "https://example.com/", title: "Home" },
            { url: "https://example.com/blog", title: "Blog" },
            { url: "https://example.com/blog/intro", title: "Introduction" },
            { url: "https://example.com/about", title: "About Us" },
            { url: "https://example.com/contact", title: "Contact" }
        ],
        metadata: {
            total_found: 5,
            domain: "example.com",
            duration_ms: 450,
            sitemap_found: true
        }
    };

    return (
        <div className="min-h-screen  bg-[var(--ra-bg-0)] font-mono selection:bg-cyan-500/30 selection:text-cyan-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />

                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-xs tracking-wider mb-8">
                            <MapIcon className="w-3 h-3" />
                            {t('products.map.hero.badge')}
                        </div>

                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            {t('products.map.hero.title').split('\n').map((line, i) => (
                                <span key={i} className="block">{line}</span>
                            ))}
                        </h1>

                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.map.hero.description')}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.map.hero.features.fallback')} />
                            <FeatureCheck text={t('products.map.hero.features.dedup')} />
                            <FeatureCheck text={t('products.map.hero.features.flat_fee')} />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_40px_rgba(6,182,212,0.6)] flex items-center gap-2 uppercase tracking-wide"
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
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Globe className="w-4 h-4 text-cyan-500" />
                        {t('products.map.pricing.banner')}
                    </span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        {t('products.map.pricing.per_site')}
                    </span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">
                        {t('products.map.pricing.subtitle')}
                    </span>
                </div>
            </div>

            {/* Live playground — design terminal partagé */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.map.demo.section', 'LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.map.demo.title', 'Essaye sans compte')}</h2>
                    </div>
                    <MapPlayground />
                </div>
            </section>

            {/* Smart Workflow Section */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.map.workflow.section', 'WORKFLOW OPTIMISÉ')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.map.workflow.title')}</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
                        <WorkflowStep
                            step="01"
                            title={t('products.map.workflow.step1.title')}
                            desc={t('products.map.workflow.step1.desc')}
                            price={t('products.map.workflow.step1.price')}
                            icon={<MapIcon className="text-cyan-400 w-6 h-6" />}
                        />
                        <div className="hidden md:flex items-center justify-center text-gray-700">
                            <div className="w-full h-px bg-[var(--ra-border)] relative">
                                <ArrowRight className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 text-[var(--ra-fg-3)] bg-[var(--ra-bg-1)] px-1" />
                            </div>
                        </div>
                        <WorkflowStep
                            step="02"
                            title={t('products.map.workflow.step2.title')}
                            desc={t('products.map.workflow.step2.desc')}
                            price={t('products.map.workflow.step2.price')}
                            icon={<Filter className="text-purple-400 w-6 h-6" />}
                        />
                        <div className="hidden md:flex items-center justify-center text-gray-700">
                            <div className="w-full h-px bg-[var(--ra-border)] relative">
                                <ArrowRight className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 text-[var(--ra-fg-3)] bg-[var(--ra-bg-1)] px-1" />
                            </div>
                        </div>
                        <WorkflowStep
                            step="03"
                            title={t('products.map.workflow.step3.title')}
                            desc={t('products.map.workflow.step3.desc')}
                            price={t('products.map.workflow.step3.price')}
                            icon={<List className="text-green-400 w-6 h-6" />}
                        />
                    </div>
                </div>
            </section>

            {/* Discovery Pipeline */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.map.pipeline.section', 'PIPELINE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.map.pipeline.title')}</h2>
                    </div>

                    <div className="relative">
                        <div className="absolute top-1/2 left-0 w-full h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent -translate-y-1/2 hidden md:block" />
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 relative z-10">
                            {[1, 2, 3, 4, 5].map((step) => (
                                <PipelineStep
                                    key={step}
                                    number={`0${step}`}
                                    title={t(`products.map.pipeline.steps.${step}.title`)}
                                    desc={t(`products.map.pipeline.steps.${step}.desc`)}
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Response Schema */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Share2 className="text-cyan-500" />
                        {t('products.map.schema.title')}
                    </h2>
                    <div className="grid md:grid-cols-2 gap-12">
                        <div className="space-y-8">
                            <p className="text-[var(--ra-fg-2)] leading-relaxed text-sm">
                                {t('products.map.schema.description')}
                            </p>
                            <div className="space-y-2">
                                <SchemaItem label={t('products.map.schema.tabs.full')} active={activeSchema === 'common'} onClick={() => setActiveSchema('common')} />
                                <SchemaItem label={t('products.map.schema.tabs.links')} active={activeSchema === 'links'} onClick={() => setActiveSchema('links')} />
                                <SchemaItem label={t('products.map.schema.tabs.metadata')} active={activeSchema === 'metadata'} onClick={() => setActiveSchema('metadata')} />
                            </div>
                        </div>
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-cyan-600 to-blue-600 rounded-lg blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[var(--ra-bg-0)] border border-[var(--ra-border)] rounded-lg p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto shadow-2xl h-[300px]">
                                <pre>{JSON.stringify(schemas[activeSchema], null, 2)}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-4xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">{t('products.map.pricing.title')}</h2>
                    <div className="flex justify-center">
                        <PricingCard
                            title={t('products.map.pricing.card_title')}
                            price="$0.002"
                            unit="/ site"
                            highlight
                            features={["Sitemap Discovery", "Deep Crawling Fallback", "Unlimited Pages", "Deduplication"]}
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.map.pricing.subtitle')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.map.bottom_cta.title')}
                    </h2>
                    <div className="w-24 h-1 bg-cyan-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.map.bottom_cta.description')}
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

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-cyan-500/10 text-cyan-500 border border-cyan-500/20 group-hover:bg-cyan-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function PipelineStep({ number, title, desc }: { number: string, title: string, desc: string }) {
    return (
        <div className="relative text-center p-6 border border-[var(--ra-border)] bg-white/5 hover:bg-[var(--ra-border)] transition-colors z-10 group">
            <div className="text-xs font-mono text-cyan-500 mb-4 group-hover:text-[var(--ra-fg-0)] transition-colors uppercase tracking-widest">{number}</div>
            <div className="font-black text-[var(--ra-fg-0)] mb-3 uppercase tracking-wide text-sm">{title}</div>
            <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed group-hover:text-[var(--ra-fg-1)]">{desc}</div>
        </div>
    );
}

function WorkflowStep({ step, title, desc, price, icon }: any) {
    return (
        <div className="p-8 rounded-none bg-[var(--ra-bg-1)] border border-[var(--ra-border)] relative hover:border-cyan-500/30 transition-colors group h-full">
            <div className="absolute -top-3 left-6 px-3 py-1 bg-[var(--ra-bg-2)] border border-[var(--ra-border)] text-xs font-bold text-[var(--ra-fg-2)] uppercase tracking-wider">
                STEP {step}
            </div>
            <div className="mb-6 group-hover:scale-110 transition-transform duration-300">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] mb-6 font-mono leading-relaxed">{desc}</p>
            <div className="text-xs font-bold text-cyan-400 bg-cyan-500/10 px-4 py-2 inline-block border border-cyan-500/20 uppercase tracking-widest">
                {price}
            </div>
        </div>
    );
}

function SchemaItem({ label, active, onClick }: { label: string, active?: boolean, onClick?: () => void }) {
    return (
        <div
            onClick={onClick}
            className={`p-4 rounded-none border transition-colors cursor-pointer ${active ? 'bg-cyan-500/10 border-cyan-500 text-cyan-400' : 'bg-white/5 border-[var(--ra-border)] text-[var(--ra-fg-2)] hover:bg-[var(--ra-border)]'
                }`}>
            <div className="font-bold text-xs uppercase tracking-wider">{label}</div>
        </div>
    );
}

function PricingCard({ title, price, unit, highlight, features }: any) {
    const { t } = useTranslation();
    return (
        <div className={`p-8 border ${highlight
            ? 'bg-cyan-900/10 border-cyan-500 ring-1 ring-cyan-500/20 w-full max-w-sm'
            : 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]'} transition-all hover:scale-[1.02] duration-300 group`}>

            <h3 className={`text-lg font-black uppercase mb-4 ${highlight ? 'text-cyan-400' : 'text-[var(--ra-fg-0)]'}`}>{title}</h3>

            <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-black text-[var(--ra-fg-0)] tracking-tight">{price}</span>
                <span className="text-sm text-[var(--ra-fg-3)] font-mono">{unit}</span>
            </div>

            <ul className="space-y-4 pt-6 border-t border-[var(--ra-border)] mb-8">
                {features.map((feat: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-sm text-[var(--ra-fg-2)] font-mono">
                        <div className={`w-1 h-1 ${highlight ? 'bg-cyan-500' : 'bg-gray-500'}`}></div>
                        {feat}
                    </li>
                ))}
            </ul>

            <Link
                to="/signup"
                className={`w-full block py-3 text-center text-sm font-bold uppercase tracking-wider transition-all border ${highlight
                    ? 'bg-cyan-600 border-cyan-600 text-white hover:bg-cyan-500'
                    : 'bg-transparent border-white/20 text-[var(--ra-fg-0)] hover:bg-white hover:text-black'
                    }`}
            >
                {t('products.common.choose_plan')}
            </Link>
        </div>
    );
}
