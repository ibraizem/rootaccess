import { useState } from 'react';
import { Check, FileJson, Zap, ArrowRight, Terminal as TerminalIcon, Globe } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchPlayground } from '../../components/products/playgrounds';

export function WebSearchPage() {
    const { t } = useTranslation();
    const [activeSchema, setActiveSchema] = useState('generic');

    return (
        <div className="min-h-screen  bg-[var(--ra-bg-0)] font-mono selection:bg-blue-500/30 selection:text-blue-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />

                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-400 text-xs tracking-wider mb-8">
                            <TerminalIcon className="w-3 h-3" />
                            {t('products.web_search.hero.badge')}
                        </div>

                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            {t('products.web_search.hero.title').split('\n').map((line, i) => (
                                <span key={i} className="block">{line}</span>
                            ))}
                        </h1>

                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.web_search.hero.description')}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.web_search.hero.features.no_card')} />
                            <FeatureCheck text={t('products.web_search.hero.features.json')} />
                            <FeatureCheck text={t('products.web_search.hero.features.freshness')} />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:shadow-[0_0_40px_rgba(37,99,235,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('products.web_search.hero.cta_key')} ]
                            </Link>
                            <Link
                                to="/docs"
                                className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide"
                            >
                                [ {t('products.web_search.hero.cta_docs')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Globe className="w-4 h-4 text-[var(--ra-fg-3)]" />
                        {t('products.web_search.pricing.banner')}
                    </span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)]">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        {t('products.web_search.pricing.per_request')}
                    </span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">
                        {t('products.web_search.pricing.subtitle')}
                    </span>
                </div>
            </div>

            {/* Live playground — design terminal partagé */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-blue-500 mb-2 tracking-[0.2em] uppercase">/// LIVE DEMO</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.web_search.demo.title', 'Essaye sans compte')}</h2>
                    </div>
                    <SearchPlayground />
                </div>
            </section>

            {/* Response Schema */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)] relative">
                <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none">
                    <FileJson className="w-96 h-96 text-[var(--ra-fg-0)]" />
                </div>

                <div className="max-w-5xl mx-auto relative z-10">
                    <div className="grid md:grid-cols-2 gap-16 items-center">
                        <div className="space-y-8">
                            <div>
                                <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.web_search.schema.section', 'STRUCTURE DES DONNÉES')}</div>
                                <h2 className="text-3xl font-black text-[var(--ra-fg-0)] mb-6 uppercase">{t('products.web_search.schema.title')}</h2>
                                <p className="text-xl text-[var(--ra-fg-2)] leading-relaxed">
                                    {t('products.web_search.schema.description')}
                                </p>
                            </div>

                            <div className="space-y-3">
                                <SchemaItem label={t('products.web_search.schema_items.generic')} id="generic" active={activeSchema === 'generic'} onClick={() => setActiveSchema('generic')} />
                                <SchemaItem label={t('products.web_search.schema_items.news')} id="news" active={activeSchema === 'news'} onClick={() => setActiveSchema('news')} />
                                <SchemaItem label={t('products.web_search.schema_items.images')} id="images" active={activeSchema === 'images'} onClick={() => setActiveSchema('images')} />
                                <SchemaItem label={t('products.web_search.schema_items.scholar')} id="scholar" active={activeSchema === 'scholar'} onClick={() => setActiveSchema('scholar')} />
                            </div>
                        </div>

                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[var(--ra-bg-0)] border border-[var(--ra-border)] rounded-lg p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-hidden shadow-2xl min-h-[400px]">
                                <SchemaPreview id={activeSchema} t={t} />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-4 uppercase">{t('products.web_search.pricing.title')}</h2>
                        <p className="text-[var(--ra-fg-2)] max-w-2xl mx-auto">{t('products.web_search.pricing.subtitle')}</p>
                    </div>

                    <div className="max-w-sm mx-auto">
                        <PricingCard
                            title={t('products.web_search.pricing.standard')}
                            price={t('products.web_search.pricing.per_request')?.split(' / ')[0] || "0,001 €"}
                            unit={`/ ${t('products.web_search.pricing.per_request')?.split(' / ')[1] || "requête"}`}
                            highlight
                            features={t('products.web_search.pricing.features', { returnObjects: true }) as string[]}
                        />
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-4xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.web_search.bottom_cta.title')}
                    </h2>
                    <div className="w-24 h-1 bg-blue-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.web_search.bottom_cta.description')}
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
            <div className="p-1 rounded-none bg-blue-500/10 text-blue-500 border border-blue-500/20 group-hover:bg-blue-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}



function SchemaItem({ label, active, onClick }: { label: string, id: string, active?: boolean, onClick: () => void }) {
    return (
        <div
            onClick={onClick}
            className={`p-4 rounded-none border cursor-pointer transition-all flex items-center justify-between group ${active
                ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.15)]'
                : 'bg-white/5 border-[var(--ra-border)] text-[var(--ra-fg-2)] hover:bg-[var(--ra-border)] hover:border-[var(--ra-border)]'
                }`}
        >
            <span className={`text-sm font-bold uppercase tracking-wider ${active ? 'text-blue-400' : 'text-[var(--ra-fg-2)] group-hover:text-[var(--ra-fg-1)]'}`}>{label}</span>
            {active && <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />}
        </div>
    );
}

function SchemaPreview({ id, t }: { id: string, t: any }) {
    const schemas: any = {
        generic: {
            title: t('products.web_search.schemas.generic.title'),
            url: "https://example.com/article",
            description: t('products.web_search.schemas.generic.description'),
            date: "2026-06-30",
            metadata: {
                source: "web",
                reliability: 0.98
            }
        },
        news: {
            title: t('products.web_search.schemas.news.title'),
            url: "https://news.example.com/tech-summit",
            source: "TechDaily",
            published_at: "2025-02-17T09:00:00Z",
            author: "Sarah Connor",
            content: t('products.web_search.schemas.news.content')
        },
        images: {
            title: t('products.web_search.schemas.images.title'),
            source_url: "https://images.example.com/neural-net.jpg",
            thumbnail_url: "https://images.example.com/thumb/123",
            dimensions: { width: 1920, height: 1080 },
            format: "jpeg"
        },
        scholar: {
            title: t('products.web_search.schemas.scholar.title'),
            authors: ["Vaswani et al."],
            year: 2017,
            citations: 25000,
            abstract: t('products.web_search.schemas.scholar.abstract'),
            pdf_url: "https://arxiv.org/pdf/1706.03762"
        }
    };

    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
            >
                <pre className="language-json"><code dangerouslySetInnerHTML={{
                    __html: JSON.stringify(schemas[id] || schemas['generic'], null, 2).replace(/\n/g, '<br/>').replace(/ /g, '&nbsp;')
                }} /></pre>
            </motion.div>
        </AnimatePresence>
    );
}

function PricingCard({ title, price, unit, highlight, features }: any) {
    const { t } = useTranslation();
    return (
        <div className={`p-8 border ${highlight
            ? 'bg-blue-900/10 border-blue-500 ring-1 ring-blue-500/20'
            : 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]'} transition-all hover:scale-[1.02] duration-300 group`}>

            <h3 className={`text-lg font-black uppercase mb-4 ${highlight ? 'text-blue-400' : 'text-[var(--ra-fg-0)]'}`}>{title}</h3>

            <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-black text-[var(--ra-fg-0)] tracking-tight">{price}</span>
                <span className="text-sm text-[var(--ra-fg-3)] font-mono">{unit}</span>
            </div>

            <ul className="space-y-4 pt-6 border-t border-[var(--ra-border)] mb-8">
                {features.map((feat: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-sm text-[var(--ra-fg-2)] font-mono">
                        <div className={`w-1 h-1 ${highlight ? 'bg-blue-500' : 'bg-gray-500'}`}></div>
                        {feat}
                    </li>
                ))}
            </ul>

            <Link
                to="/signup"
                className={`w-full block py-3 text-center text-sm font-bold uppercase tracking-wider transition-all border ${highlight
                    ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-500'
                    : 'bg-transparent border-white/20 text-[var(--ra-fg-0)] hover:bg-white hover:text-black'
                    }`}
            >
                {t('products.common.choose_plan')}
            </Link>
        </div>
    );
}
