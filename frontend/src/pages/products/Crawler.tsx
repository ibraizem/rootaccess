import { useState } from 'react';
import { Check, Zap, ArrowRight, Layers, Network, Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { CrawlPlayground } from '../../components/products/playgrounds';

export function CrawlerPage() {
    const { t } = useTranslation();
    const [activeEvent, setActiveEvent] = useState('page');

    const events: any = {
        page: {
            type: "page",
            data: {
                url: "https://example.com/docs/intro",
                title: "Docs Intro",
                markdown: "# Title\n\nBody...",
                metadata: { depth: 1, status: 200 },
                links: ["https://example.com/api"]
            }
        },
        usage: {
            type: "usage",
            data: {
                pages_crawled: 15,
                credits_used: 15,
                duration_ms: 1200
            }
        },
        done: {
            type: "done",
            data: {
                total_pages: 42,
                status: "completed"
            }
        },
        error: {
            type: "error",
            data: {
                url: "https://example.com/broken",
                code: 404,
                message: "Not Found"
            }
        }
    };

    return (
        <div className="min-h-screen  bg-[var(--ra-bg-0)] font-mono selection:bg-orange-500/30 selection:text-orange-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-orange-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />

                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400 text-xs tracking-wider mb-8">
                            <Network className="w-3 h-3" />
                            {t('products.crawler.hero.badge')}
                            <span className="px-1.5 py-0.5 bg-orange-500/20 text-orange-300 text-[10px] rounded">STREAMING</span>
                        </div>

                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            {t('products.crawler.hero.title').split('\n').map((line, i) => (
                                <span key={i} className="block">{line}</span>
                            ))}
                        </h1>

                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.crawler.hero.description')}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.crawler.hero.features.subdomains')} />
                            <FeatureCheck text={t('products.crawler.hero.features.sitemaps')} />
                            <FeatureCheck text={t('products.crawler.hero.features.concurrency')} />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-orange-600 hover:bg-orange-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:shadow-[0_0_40px_rgba(249,115,22,0.6)] flex items-center gap-2 uppercase tracking-wide"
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
                        <Layers className="w-4 h-4 text-orange-500" />
                        {t('products.crawler.pricing.banner')}
                    </span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        {t('products.crawler.pricing.per_page')}
                    </span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">
                        {t('products.crawler.pricing.subtitle')}
                    </span>
                </div>
            </div>

            {/* Interactive Demo Section */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.crawler.demo.section', 'LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.crawler.demo.title', 'Essaye sans compte')}</h2>
                    </div>
                    <CrawlPlayground />
                </div>
            </section>

            {/* Pipeline Section */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.crawler.pipeline.section', 'PIPELINE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.crawler.pipeline.title')}</h2>
                    </div>

                    <div className="relative">
                        <div className="absolute top-1/2 left-0 w-full h-px bg-gradient-to-r from-transparent via-orange-500/20 to-transparent -translate-y-1/2 hidden md:block" />
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 relative z-10">
                            {[1, 2, 3, 4, 5].map((step) => (
                                <PipelineStep
                                    key={step}
                                    number={`0${step}`}
                                    title={t(`products.crawler.pipeline.steps.${step}.title`)}
                                    desc={t(`products.crawler.pipeline.steps.${step}.desc`)}
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Response Schema */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-12 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Activity className="text-orange-500" />
                        {t('products.crawler.streaming_events.title')}
                    </h2>
                    <div className="grid md:grid-cols-2 gap-12">
                        <div className="space-y-8">
                            <p className="text-[var(--ra-fg-2)] leading-relaxed text-sm">
                                {t('products.crawler.streaming_events.description')}
                            </p>
                            <div className="space-y-2">
                                <SchemaItem label="event: page" active={activeEvent === 'page'} onClick={() => setActiveEvent('page')} />
                                <SchemaItem label="event: usage" active={activeEvent === 'usage'} onClick={() => setActiveEvent('usage')} />
                                <SchemaItem label="event: done" active={activeEvent === 'done'} onClick={() => setActiveEvent('done')} />
                                <SchemaItem label="event: error" active={activeEvent === 'error'} onClick={() => setActiveEvent('error')} />
                            </div>
                            <div className="p-4 border border-[var(--ra-border)] bg-white/5 rounded-none text-xs text-[var(--ra-fg-2)] font-mono">
                                {t('products.crawler.streaming_events.tips')}
                            </div>
                        </div>
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-orange-600 to-red-600 rounded-lg blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[var(--ra-bg-1)] border border-[var(--ra-border)] rounded-lg p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto shadow-2xl h-[300px]">
                                <pre>{JSON.stringify(events[activeEvent], null, 2)}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section ra-section-alt border-t border-[var(--ra-border)]">
                <div className="max-w-4xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">{t('products.crawler.pricing.title')}</h2>
                    <div className="flex justify-center">
                        <PricingCard
                            title={t('products.crawler.pricing.card_title')}
                            price="$0.001"
                            unit="/ page"
                            highlight
                            features={(t('products.crawler.pricing.features', { returnObjects: true, defaultValue: ["Pages réussies uniquement", "Profondeur illimitée", "Extraction Markdown", "Streaming SSE"] }) as string[])}
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.crawler.pricing.subtitle')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.crawler.bottom_cta.title')}
                    </h2>
                    <div className="w-24 h-1 bg-orange-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.crawler.bottom_cta.description')}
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
            <div className="p-1 rounded-none bg-orange-500/10 text-orange-500 border border-orange-500/20 group-hover:bg-orange-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function PipelineStep({ number, title, desc }: { number: string, title: string, desc: string }) {
    return (
        <div className="relative text-center p-6 border border-[var(--ra-border)] bg-white/5 hover:bg-[var(--ra-border)] transition-colors z-10 group">
            <div className="text-xs font-mono text-orange-500 mb-4 group-hover:text-[var(--ra-fg-0)] transition-colors uppercase tracking-widest">{number}</div>
            <div className="font-black text-[var(--ra-fg-0)] mb-3 uppercase tracking-wide text-sm">{title}</div>
            <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed group-hover:text-[var(--ra-fg-1)]">{desc}</div>
        </div>
    );
}

function SchemaItem({ label, active, onClick }: { label: string, active?: boolean, onClick?: () => void }) {
    return (
        <div
            onClick={onClick}
            className={`p-4 rounded-none border transition-colors cursor-pointer ${active ? 'bg-orange-500/10 border-orange-500 text-orange-400' : 'bg-white/5 border-[var(--ra-border)] text-[var(--ra-fg-2)] hover:bg-[var(--ra-border)]'
                }`}>
            <div className="font-bold text-xs uppercase tracking-wider">{label}</div>
        </div>
    );
}


function PricingCard({ title, price, unit, highlight, features }: any) {
    const { t } = useTranslation();
    return (
        <div className={`p-8 border ${highlight
            ? 'bg-orange-900/10 border-orange-500 ring-1 ring-orange-500/20 w-full max-w-sm'
            : 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]'} transition-all hover:scale-[1.02] duration-300 group`}>

            <h3 className={`text-lg font-black uppercase mb-4 ${highlight ? 'text-orange-400' : 'text-[var(--ra-fg-0)]'}`}>{title}</h3>

            <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-black text-[var(--ra-fg-0)] tracking-tight">{price}</span>
                <span className="text-sm text-[var(--ra-fg-3)] font-mono">{unit}</span>
            </div>

            <ul className="space-y-4 pt-6 border-t border-[var(--ra-border)] mb-8">
                {features.map((feat: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-sm text-[var(--ra-fg-2)] font-mono">
                        <div className={`w-1 h-1 ${highlight ? 'bg-orange-500' : 'bg-gray-500'}`}></div>
                        {feat}
                    </li>
                ))}
            </ul>

            <Link
                to="/signup"
                className={`w-full block py-3 text-center text-sm font-bold uppercase tracking-wider transition-all border ${highlight
                    ? 'bg-orange-600 border-orange-600 text-white hover:bg-orange-500'
                    : 'bg-transparent border-white/20 text-[var(--ra-fg-0)] hover:bg-white hover:text-black'
                    }`}
            >
                {t('products.common.choose_plan')}
            </Link>
        </div>
    );
}
