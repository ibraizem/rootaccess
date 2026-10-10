
import { Check, Download, Globe, LayoutTemplate, Activity, ArrowRight, BarChart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function MarketMonitoringPage() {
    const { t, i18n } = useTranslation();
    const [activeTab, setActiveTab] = useState('json');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const outputExample = {
        "monitoring_report": {
            "site": "competitor-x.com",
            "price_update": "Tier 1 increased from $49 to $59",
            "new_features": ["SSO Support", "API v2"],
            "status": "changed",
            "source": "https://competitor-x.com/pricing",
            "timestamp": "2024-03-20T10:00:00Z"
        }
    };

    const diffExample = {
        "diff": {
            "url": "https://competitor-x.com/pricing",
            "changes": [
                {
                    "path": "pricing.enterprise",
                    "old": "$999/mo",
                    "new": "Contact Sales"
                },
                {
                    "path": "features",
                    "added": ["Audit Logs"]
                }
            ]
        }
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-cyan-500/30 selection:text-cyan-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-xs tracking-wider mb-8 uppercase">
                            <Activity className="w-3 h-3" />
                            {t('use_cases.market_monitoring.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.market_monitoring.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.market_monitoring.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_40px_rgba(6,182,212,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.market_monitoring.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.market_monitoring.hero.cta_playbook')} ]
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Activity className="w-4 h-4 text-cyan-500" />
                        REAL-TIME ALERTS
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <Globe className="w-4 h-4 text-blue-500" />
                        GLOBAL COVERAGE
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        MONITOR COMPETITORS AT SCALE
                    </span>
                </div>
            </div>

            {/* Strategy Guide Section */}
            <section className="ra-section bg-[#050508]">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 space-y-8">
                        <div className="text-xs font-bold text-cyan-500 uppercase tracking-widest">/// GUIDE STRATÉGIQUE</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.market_monitoring.strategy.title')}</h2>
                        <ul className="space-y-4 text-gray-400">
                            {(t('use_cases.market_monitoring.strategy.items', { returnObjects: true }) as string[]).map((item, i) => (
                                <li key={i} className="flex items-start gap-3">
                                    <div className="mt-1.5 w-1.5 h-1.5 bg-cyan-500" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-cyan-400 hover:text-cyan-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.market_monitoring.strategy.cta')} ]
                        </a>
                    </div>
                    <div className="flex-1 flex justify-center">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-cyan-500/5 blur-2xl group-hover:bg-cyan-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-cyan-500/10 flex items-center justify-center mx-auto mb-6 border border-cyan-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <Globe className="w-10 h-10 text-cyan-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">Monitoring Playbook</div>
                                <div className="text-sm text-gray-500">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Comparison Section */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-12 text-center text-white uppercase flex items-center justify-center gap-3">
                        <BarChart className="text-cyan-500 w-6 h-6" />
                        LEGACY vs ROOTACCESS
                    </h2>
                    <div className="grid md:grid-cols-2 gap-8">
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-red-500 flex items-center gap-2 uppercase">
                                /// {t('use_cases.market_monitoring.comparison.bad')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.bad1')} negative />
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.bad2')} negative />
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.bad3')} negative />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-green-500 flex items-center gap-2 uppercase">
                                /// {t('use_cases.market_monitoring.comparison.good')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.good1')} />
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.good2')} />
                                <ComparisonItem text={t('use_cases.market_monitoring.comparison.items.good3')} />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* API Output */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div>
                            <div className="text-xs font-bold text-cyan-500 uppercase tracking-widest mb-4">/// SORTIE API</div>
                            <h2 className="text-3xl font-black mb-6 text-white uppercase">{t('use_cases.market_monitoring.output.title')}</h2>
                            <p className="text-gray-400 text-lg mb-8 leading-relaxed">
                                {t('use_cases.market_monitoring.output.description')}
                            </p>
                            <div className="space-y-6">
                                <h3 className="font-bold text-gray-200 uppercase text-xs tracking-wider">Standard Extraction Fields</h3>
                                <ul className="space-y-4">
                                    <li className="flex items-center gap-3 text-gray-400">
                                        <div className="w-1.5 h-1.5 bg-cyan-500" /> Current Pricing & Tiers
                                    </li>
                                    <li className="flex items-center gap-3 text-gray-400">
                                        <div className="w-1.5 h-1.5 bg-cyan-500" /> Feature Lists & Comparisons
                                    </li>
                                    <li className="flex items-center gap-3 text-gray-400">
                                        <div className="w-1.5 h-1.5 bg-cyan-500" /> New Product Announcements
                                    </li>
                                    <li className="flex items-center gap-3 text-gray-400">
                                        <div className="w-1.5 h-1.5 bg-cyan-500" /> Verified Source URLs
                                    </li>
                                </ul>
                            </div>
                        </div>

                        {/* Interactive Demo */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 rounded-none blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[#0a0a0f] border border-white/10 rounded-none overflow-hidden shadow-2xl hover:border-cyan-500/30 transition-colors">
                                <div className="flex items-center border-b border-white/10 bg-white/5">
                                    <button
                                        onClick={() => setActiveTab('json')}
                                        className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'json' ? 'border-cyan-500 text-cyan-400 bg-cyan-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                    >
                                        SNAPSHOT.JSON
                                    </button>
                                    <button
                                        onClick={() => setActiveTab('diff')}
                                        className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'diff' ? 'border-blue-500 text-blue-400 bg-blue-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                    >
                                        DIFF_ALERT.JSON
                                    </button>
                                </div>
                                <div className="p-6 font-mono text-xs text-gray-300 overflow-x-auto h-[320px]">
                                    <pre>{JSON.stringify(activeTab === 'json' ? outputExample : diffExample, null, 2)}</pre>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Infrastructure Q&A */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-4xl mx-auto">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.market_monitoring.faq.title')}</h2>
                    <div className="grid md:grid-cols-2 gap-6">
                        <FAQItem
                            icon={<LayoutTemplate className="text-blue-400" />}
                            question={t('use_cases.market_monitoring.faq.items.1.question')}
                            answer={t('use_cases.market_monitoring.faq.items.1.answer')}
                        />
                        <FAQItem
                            icon={<Activity className="text-cyan-400" />}
                            question={t('use_cases.market_monitoring.faq.items.2.question')}
                            answer={t('use_cases.market_monitoring.faq.items.2.answer')}
                        />
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.market_monitoring.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-cyan-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.market_monitoring.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.market_monitoring.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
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

function FAQItem({ icon, question, answer }: any) {
    return (
        <div className="p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="mb-6 p-3 bg-white/5 inline-block text-white/80">{icon}</div>
            <h3 className="font-black text-lg mb-3 text-white uppercase">{question}</h3>
            <p className="text-gray-400 text-sm leading-relaxed">{answer}</p>
        </div>
    );
}
