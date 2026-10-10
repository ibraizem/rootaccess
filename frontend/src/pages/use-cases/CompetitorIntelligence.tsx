
import { Check, Download, Database, ShoppingBag, Layers, Server, ArrowRight, BarChart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function CompetitorIntelligencePage() {
    const { t, i18n } = useTranslation();
    const [activeTab, setActiveTab] = useState('merged');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const examples = {
        merged: {
            "product_id": "SKU-123456",
            "title": "Pro Tech Jacket",
            "price": {
                "current": 299.00,
                "currency": "USD"
            },
            "stock": "in_stock",
            "variants": ["S", "M", "L", "XL"],
            "competitors": [
                {
                    "site": "competitor-a.com",
                    "price": 310.00,
                    "stock": "low_stock"
                },
                {
                    "site": "competitor-b.com",
                    "price": 295.00,
                    "stock": "out_of_stock"
                }
            ],
            "last_updated": "2024-03-21T14:30:00Z"
        },
        snapshot: {
            "timestamp": "2024-03-21T14:30:00Z",
            "url": "https://competitor.com/p/item-123",
            "raw_html_hash": "a1b2c3d4...",
            "extracted_data": {
                "title": "Pro Tech Jacket",
                "price_as_displayed": "$299.00",
                "attributes": {
                    "color": "Midnight Black",
                    "features": ["Waterproof", "Windproof"]
                }
            }
        }
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-purple-500/30 selection:text-purple-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs tracking-wider mb-8 uppercase">
                            <ShoppingBag className="w-3 h-3" />
                            {t('use_cases.competitor_intelligence.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.competitor_intelligence.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.competitor_intelligence.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(168,85,247,0.4)] hover:shadow-[0_0_40px_rgba(168,85,247,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.competitor_intelligence.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.competitor_intelligence.hero.cta_playbook')} ]
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <ShoppingBag className="w-4 h-4 text-purple-500" />
                        SKU TRACKING
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <BarChart className="w-4 h-4 text-blue-500" />
                        PRICE HISTORY
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        AUTOMATED MARKET INTELLIGENCE
                    </span>
                </div>
            </div>

            {/* Comparison Section */}
            <section className="ra-section bg-[#050508]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.competitor_intelligence.comparison.title')}</h2>
                    <div className="grid md:grid-cols-2 gap-8">
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-red-500 flex items-center gap-2 font-mono uppercase">
                                /// {t('use_cases.competitor_intelligence.comparison.diy')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.diy1')} negative />
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.diy2')} negative />
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.diy3')} negative />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-green-500 flex items-center gap-2 font-mono uppercase">
                                /// {t('use_cases.competitor_intelligence.comparison.zero_layer')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.llm1')} />
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.llm2')} />
                                <ComparisonItem text={t('use_cases.competitor_intelligence.comparison.items.llm3')} />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Playbook Section */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 flex justify-center order-2 md:order-1">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative -rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-purple-500/5 blur-2xl group-hover:bg-purple-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-purple-500/10 flex items-center justify-center mx-auto mb-6 border border-purple-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <Database className="w-10 h-10 text-purple-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">Competitor Playbook</div>
                                <div className="text-sm text-gray-500 font-mono">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 space-y-8 order-1 md:order-2">
                        <div className="text-xs font-bold text-purple-400 uppercase tracking-widest">/// RESSOURCE GRATUITE</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.competitor_intelligence.playbook.title')}</h2>
                        <p className="text-gray-400 text-lg">
                            {t('use_cases.competitor_intelligence.playbook.description')}
                        </p>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 text-purple-400 hover:text-purple-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.competitor_intelligence.playbook.cta')} ]
                        </a>
                    </div>
                </div>
            </section>

            {/* Capabilities */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.competitor_intelligence.outputs.title')}</h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <CapabilityCard
                            title={t('use_cases.competitor_intelligence.outputs.inputs.title')}
                            icon={<Layers className="text-blue-400" />}
                            items={t('use_cases.competitor_intelligence.outputs.inputs.items', { returnObjects: true })}
                        />
                        <CapabilityCard
                            title={t('use_cases.competitor_intelligence.outputs.outputs.title')}
                            icon={<ShoppingBag className="text-purple-400" />}
                            items={t('use_cases.competitor_intelligence.outputs.outputs.items', { returnObjects: true })}
                            highlight
                        />
                        <CapabilityCard
                            title={t('use_cases.competitor_intelligence.outputs.storage.title')}
                            icon={<Server className="text-green-400" />}
                            items={t('use_cases.competitor_intelligence.outputs.storage.items', { returnObjects: true })}
                        />
                    </div>
                </div>
            </section>

            {/* Example Snapshot */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div>
                            <div className="text-xs font-bold text-purple-500 uppercase tracking-widest mb-4">/// DONNÉES LIVE</div>
                            <h2 className="text-3xl font-black mb-6 text-white uppercase">{t('use_cases.competitor_intelligence.snapshot.title')}</h2>
                            <p className="text-gray-400 text-lg mb-10 leading-relaxed">
                                {t('use_cases.competitor_intelligence.snapshot.description')}
                            </p>
                            <div className="space-y-4">
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-purple-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-purple-500" /> {t('use_cases.competitor_intelligence.snapshot.features.json')}
                                </div>
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-purple-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-purple-500" /> {t('use_cases.competitor_intelligence.snapshot.features.diff')}
                                </div>
                            </div>
                        </div>

                        {/* Interactive Demo */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-purple-500/20 to-blue-500/20 rounded-none blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[#0a0a0f] border border-white/10 rounded-none overflow-hidden shadow-2xl hover:border-purple-500/30 transition-colors">
                                <div className="flex items-center justify-between border-b border-white/10 bg-white/5">
                                    <div className="flex">
                                        <button
                                            onClick={() => setActiveTab('merged')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'merged' ? 'border-purple-500 text-purple-400 bg-purple-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            MERGED_VIEW
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('snapshot')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'snapshot' ? 'border-blue-500 text-blue-400 bg-blue-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            RAW_SNAPSHOT
                                        </button>
                                    </div>
                                    <div className="px-4 text-xs text-purple-500 font-mono animate-pulse">● LIVE</div>
                                </div>
                                <div className="p-6 font-mono text-xs text-gray-300 overflow-x-auto h-[350px]">
                                    <pre>{JSON.stringify(examples[activeTab as keyof typeof examples], null, 2)}</pre>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-white/10 bg-gradient-to-b from-[#050508] to-purple-900/10">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.competitor_intelligence.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-purple-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.competitor_intelligence.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.competitor_intelligence.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function ComparisonItem({ text, negative }: { text: string, negative?: boolean }) {
    return (
        <div className={`flex items-start gap-4 p-4 border transition-colors ${negative ? 'bg-red-900/5 border-red-900/20 hover:border-red-500/30' : 'bg-green-900/5 border-green-900/20 hover:border-green-500/30'
            }`}>
            <div className={`mt-0.5 ${negative ? 'text-red-500' : 'text-green-500'}`}>
                {negative ? <span className="font-mono text-lg leading-none">×</span> : <Check className="w-4 h-4" />}
            </div>
            <span className="text-gray-300 text-sm">{text}</span>
        </div>
    );
}

function CapabilityCard({ title, items, icon, highlight }: any) {
    return (
        <div className={`p-8 border transition-all duration-300 hover:-translate-y-1 ${highlight ? 'bg-purple-500/5 border-purple-500/30' : 'bg-[#0a0a0f] border-white/10 hover:border-white/20'
            }`}>
            <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-white/5 border border-white/5">{icon}</div>
                <h3 className="font-black text-white uppercase">{title}</h3>
            </div>
            <ul className="space-y-4">
                {items.map((item: string, i: number) => (
                    <li key={i} className="flex items-center gap-3 text-gray-400 text-sm">
                        <div className="w-1.5 h-1.5 bg-gray-600" />
                        {item}
                    </li>
                ))}
            </ul>
        </div>
    );
}
