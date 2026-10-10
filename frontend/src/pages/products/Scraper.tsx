import { useState } from 'react';
import { Check, FileJson, Zap, ArrowRight, Layers, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ScrapePlayground } from '../../components/products/playgrounds';

export function ScraperPage() {
    const { t } = useTranslation();
    const [activeSchema, setActiveSchema] = useState('common');

    const schemas: any = {
        common: {
            url: "https://example.com/article",
            statusCode: 200,
            metadata: {
                title: "Example Article",
                author: "John Doe",
                published: "2025-02-15"
            },
            cost_usd: 0.001
        },
        markdown: {
            markdown: "# AI Agents in 2025\n\nAgents are moving from demos to production...",
            img: ["https://example.com/hero.png"],
            links: ["https://example.com/related"]
        },
        html: {
            html: "<!DOCTYPE html><html><head>...</head><body>...</body></html>"
        },
        screenshot: {
            screenshot: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
            viewport: { width: 1920, height: 1080 }
        }
    };

    return (
        <div className="min-h-screen  bg-[var(--ra-bg-0)] font-mono selection:bg-green-500/30 selection:text-green-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-green-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />

                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-green-500/30 bg-green-500/10 text-green-400 text-xs tracking-wider mb-8">
                            <Layers className="w-3 h-3" />
                            {t('products.scraper.hero.badge')}
                        </div>

                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            {t('products.scraper.hero.title').split('\n').map((line, i) => (
                                <span key={i} className="block">{line}</span>
                            ))}
                        </h1>

                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.scraper.hero.description')}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.scraper.hero.features.js_rendering')} />
                            <FeatureCheck text={t('products.scraper.hero.features.redirects')} />
                            <FeatureCheck text={t('products.scraper.hero.features.markdown')} />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-green-600 hover:bg-green-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(34,197,94,0.4)] hover:shadow-[0_0_40px_rgba(34,197,94,0.6)] flex items-center gap-2 uppercase tracking-wide"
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
                        <Layers className="w-4 h-4 text-green-500" />
                        {t('products.scraper.pricing.banner')}
                    </span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        {t('products.scraper.pricing.per_page')}
                    </span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">
                        {t('products.scraper.pricing.subtitle')}
                    </span>
                </div>
            </div>

            {/* Live playground — design terminal partagé */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-green-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.scraper.demo.section', 'LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.scraper.demo.title', 'Essaye sans compte')}</h2>
                    </div>
                    <ScrapePlayground />
                </div>
            </section>

            {/* Pipeline Section */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-green-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.scraper.pipeline.section', 'PIPELINE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.scraper.pipeline.title')}</h2>
                    </div>

                    <div className="relative">
                        <div className="absolute top-1/2 left-0 w-full h-px bg-gradient-to-r from-transparent via-green-500/20 to-transparent -translate-y-1/2 hidden md:block" />
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 relative z-10">
                            {[1, 2, 3, 4, 5].map((step) => (
                                <PipelineStep
                                    key={step}
                                    number={`0${step}`}
                                    title={t(`products.scraper.pipeline.steps.${step}.title`)}
                                    desc={t(`products.scraper.pipeline.steps.${step}.desc`)}
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Legacy vs RootAccess Comparison */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-3xl font-black mb-16 text-center text-[var(--ra-fg-0)] uppercase tracking-tight">
                        {t('products.scraper.comparison.title')}
                    </h2>
                    <div className="grid md:grid-cols-2 gap-8">
                        {/* Legacy */}
                        <div className="p-8 border border-[var(--ra-border)] bg-[var(--ra-bg-1)] relative overflow-hidden group hover:border-red-500/30 transition-colors">
                            <div className="absolute top-0 left-0 w-full h-1 bg-red-500/50" />
                            <h3 className="text-xl font-black text-red-500 mb-8 uppercase tracking-wider flex items-center gap-3">
                                <X className="w-6 h-6" /> {t('products.scraper.comparison.legacy.title')}
                            </h3>
                            <ul className="space-y-6">
                                <li className="flex items-start gap-4 text-[var(--ra-fg-2)] font-mono text-sm leading-relaxed">
                                    <X className="w-5 h-5 text-red-500/50 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.legacy.point1')}</span>
                                </li>
                                <li className="flex items-start gap-4 text-[var(--ra-fg-2)] font-mono text-sm leading-relaxed">
                                    <X className="w-5 h-5 text-red-500/50 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.legacy.point2')}</span>
                                </li>
                                <li className="flex items-start gap-4 text-[var(--ra-fg-2)] font-mono text-sm leading-relaxed">
                                    <X className="w-5 h-5 text-red-500/50 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.legacy.point3')}</span>
                                </li>
                            </ul>
                        </div>

                        {/* RootAccess */}
                        <div className="p-8 border border-green-500/30 bg-[var(--ra-bg-1)] relative overflow-hidden shadow-[0_0_50px_rgba(34,197,94,0.05)] group hover:border-green-500/50 transition-colors">
                            <div className="absolute top-0 left-0 w-full h-1 bg-green-500" />
                            <h3 className="text-xl font-black text-green-500 mb-8 uppercase tracking-wider flex items-center gap-3">
                                <Check className="w-6 h-6" /> {t('products.scraper.comparison.rootaccess.title')}
                            </h3>
                            <ul className="space-y-6">
                                <li className="flex items-start gap-4 text-[var(--ra-fg-0)] font-mono text-sm leading-relaxed">
                                    <Check className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.rootaccess.point1')}</span>
                                </li>
                                <li className="flex items-start gap-4 text-[var(--ra-fg-0)] font-mono text-sm leading-relaxed">
                                    <Check className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.rootaccess.point2')}</span>
                                </li>
                                <li className="flex items-start gap-4 text-[var(--ra-fg-0)] font-mono text-sm leading-relaxed">
                                    <Check className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                                    <span>{t('products.scraper.comparison.rootaccess.point3')}</span>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            {/* Response Schema */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <FileJson className="text-green-500" />
                        {t('products.scraper.schema.title')}
                    </h2>
                    <div className="grid md:grid-cols-2 gap-12">
                        <div className="space-y-8">
                            <p className="text-[var(--ra-fg-2)] leading-relaxed text-sm">
                                {t('products.scraper.schema.description')}
                            </p>
                            <div className="space-y-2">
                                <SchemaItem label={t('products.scraper.schema.tabs.common')} active={activeSchema === 'common'} onClick={() => setActiveSchema('common')} />
                                <SchemaItem label={t('products.scraper.schema.tabs.markdown')} active={activeSchema === 'markdown'} onClick={() => setActiveSchema('markdown')} />
                                <SchemaItem label={t('products.scraper.schema.tabs.html')} active={activeSchema === 'html'} onClick={() => setActiveSchema('html')} />
                                <SchemaItem label={t('products.scraper.schema.tabs.screenshot')} active={activeSchema === 'screenshot'} onClick={() => setActiveSchema('screenshot')} />
                            </div>
                        </div>
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-green-600 to-emerald-600 rounded-lg blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[var(--ra-bg-0)] border border-[var(--ra-border)] rounded-lg p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto shadow-2xl h-[400px]">
                                <pre>{JSON.stringify(schemas[activeSchema], null, 2)}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-4xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">{t('products.scraper.pricing.title')}</h2>
                    <div className="flex justify-center">
                        <PricingCard
                            title={t('products.scraper.pricing.card_title')}
                            price="$0.001"
                            unit="/ page"
                            highlight
                            features={["Markdown Conversion", "Raw HTML", "Screenshot Capture", "JS Rendering"]}
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.scraper.pricing.subtitle')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.scraper.bottom_cta.title')}
                    </h2>
                    <div className="w-24 h-1 bg-green-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.scraper.bottom_cta.description')}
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
            <div className="p-1 rounded-none bg-green-500/10 text-green-500 border border-green-500/20 group-hover:bg-green-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function PipelineStep({ number, title, desc }: { number: string, title: string, desc: string }) {
    return (
        <div className="relative text-center p-6 border border-[var(--ra-border)] bg-white/5 hover:bg-[var(--ra-border)] transition-colors z-10 group">
            <div className="text-xs font-mono text-green-500 mb-4 group-hover:text-[var(--ra-fg-0)] transition-colors uppercase tracking-widest">{number}</div>
            <div className="font-black text-[var(--ra-fg-0)] mb-3 uppercase tracking-wide text-sm">{title}</div>
            <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed group-hover:text-[var(--ra-fg-1)]">{desc}</div>
        </div>
    );
}

function SchemaItem({ label, active, onClick }: { label: string, active?: boolean, onClick?: () => void }) {
    return (
        <div
            onClick={onClick}
            className={`p-4 rounded-none border transition-colors cursor-pointer ${active ? 'bg-green-500/10 border-green-500 text-green-400' : 'bg-white/5 border-[var(--ra-border)] text-[var(--ra-fg-2)] hover:bg-[var(--ra-border)]'
                }`}>
            <div className="font-bold text-xs uppercase tracking-wider">{label}</div>
        </div>
    );
}

function PricingCard({ title, price, unit, highlight, features }: any) {
    const { t } = useTranslation();
    return (
        <div className={`p-8 border ${highlight
            ? 'bg-green-900/10 border-green-500 ring-1 ring-green-500/20 w-full max-w-sm'
            : 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]'} transition-all hover:scale-[1.02] duration-300 group`}>

            <h3 className={`text-lg font-black uppercase mb-4 ${highlight ? 'text-green-400' : 'text-[var(--ra-fg-0)]'}`}>{title}</h3>

            <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-black text-[var(--ra-fg-0)] tracking-tight">{price}</span>
                <span className="text-sm text-[var(--ra-fg-3)] font-mono">{unit}</span>
            </div>

            <ul className="space-y-4 pt-6 border-t border-[var(--ra-border)] mb-8">
                {features.map((feat: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-sm text-[var(--ra-fg-2)] font-mono">
                        <div className={`w-1 h-1 ${highlight ? 'bg-green-500' : 'bg-gray-500'}`}></div>
                        {feat}
                    </li>
                ))}
            </ul>

            <Link
                to="/signup"
                className={`w-full block py-3 text-center text-sm font-bold uppercase tracking-wider transition-all border ${highlight
                    ? 'bg-green-600 border-green-600 text-white hover:bg-green-500'
                    : 'bg-transparent border-white/20 text-[var(--ra-fg-0)] hover:bg-white hover:text-black'
                    }`}
            >
                {t('products.common.choose_plan')}
            </Link>
        </div>
    );
}
