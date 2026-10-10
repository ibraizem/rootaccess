
import { Download, FileText, X, Zap, Database, Server, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function WebDataRAGPage() {
    const { t, i18n } = useTranslation();
    const [activeTab, setActiveTab] = useState('markdown');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const examples = {
        markdown: t('use_cases.web_data_rag.demo.example.markdown'),
        json: t('use_cases.web_data_rag.demo.example.json', { returnObjects: true })
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-red-500/30 selection:text-red-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-red-500/30 bg-red-500/10 text-red-400 text-xs tracking-wider mb-8 uppercase">
                            <Database className="w-3 h-3" />
                            {t('use_cases.web_data_rag.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.web_data_rag.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.web_data_rag.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(220,38,38,0.4)] hover:shadow-[0_0_40px_rgba(220,38,38,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.web_data_rag.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.web_data_rag.hero.cta_playbook')} ]
                            </a>
                        </div>
                        <p className="mt-8 text-xs text-gray-500 font-mono tracking-wide uppercase">Developer-first infrastructure. No credit card required.</p>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        SUB-100MS LATENCY
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <Server className="w-4 h-4 text-red-500" />
                        AUTO-SCALING
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        POWERING NEXT-GEN AI AGENTS
                    </span>
                </div>
            </div>

            {/* The Production Gap */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-red-500 mb-2 tracking-[0.2em] uppercase">/// PROBLÉMATIQUE</div>
                        <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.web_data_rag.gap.title')}</h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <GapCard
                            title={t('use_cases.web_data_rag.gap.cards.cutoff.title')}
                            desc={t('use_cases.web_data_rag.gap.cards.cutoff.desc')}
                        />
                        <GapCard
                            title={t('use_cases.web_data_rag.gap.cards.infra.title')}
                            desc={t('use_cases.web_data_rag.gap.cards.infra.desc')}
                        />
                        <GapCard
                            title={t('use_cases.web_data_rag.gap.cards.arms.title')}
                            desc={t('use_cases.web_data_rag.gap.cards.arms.desc')}
                        />
                        <GapCard
                            title={t('use_cases.web_data_rag.gap.cards.token.title')}
                            desc={t('use_cases.web_data_rag.gap.cards.token.desc')}
                        />
                    </div>
                </div>
            </section>

            {/* Playbook Section */}
            <section className="ra-section bg-[#050508] border-y border-white/5">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 flex justify-center order-2 md:order-1">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative -rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-red-500/5 blur-2xl group-hover:bg-red-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-red-500/10 flex items-center justify-center mx-auto mb-6 border border-red-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <FileText className="w-10 h-10 text-red-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">Web Agents</div>
                                <div className="text-sm text-gray-500 font-mono">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 space-y-8 order-1 md:order-2">
                        <div className="text-xs font-bold text-red-500 uppercase tracking-widest">/// RESSOURCE GRATUITE</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.web_data_rag.playbook.title')}</h2>
                        <p className="text-gray-400 text-lg">
                            {t('use_cases.web_data_rag.playbook.description')}
                        </p>
                        <ul className="space-y-4 text-gray-300">
                            {(t('use_cases.web_data_rag.playbook.items', { returnObjects: true }) as string[]).map((item, i) => (
                                <li key={i} className="flex items-start gap-3">
                                    <div className="mt-1.5 w-1.5 h-1.5 bg-red-500" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 hover:text-red-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.web_data_rag.playbook.cta')} ]
                        </a>
                    </div>
                </div>
            </section>

            {/* API Interface */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div>
                            <div className="text-xs font-bold text-red-500 uppercase tracking-widest mb-4">/// INTERFACE DONNÉES WEB</div>
                            <h2 className="text-3xl font-black mb-8 text-white uppercase">{t('use_cases.web_data_rag.interface.title')}</h2>
                            <div className="space-y-8">
                                <div>
                                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">{t('use_cases.web_data_rag.interface.inputs')}</h3>
                                    <div className="font-mono text-xs text-gray-400 bg-[#050508] p-6 border border-white/10 space-y-3">
                                        <div className="flex gap-3"><span className="text-blue-400 font-bold">GET</span> <span className="text-gray-300">/v1/search?q="API changelog"</span></div>
                                        <div className="flex gap-3"><span className="text-green-400 font-bold">POST</span> <span className="text-gray-300">/v1/crawl {'{ "url": "docs.acme.com" }'}</span></div>
                                        <div className="flex gap-3"><span className="text-blue-400 font-bold">GET</span> <span className="text-gray-300">/v1/pdf?url="https://site.com/report.pdf"</span></div>
                                    </div>
                                </div>
                                <div className="space-y-6">
                                    <FeatureItem
                                        icon={<Zap className="text-yellow-400" />}
                                        title={t('use_cases.web_data_rag.interface.features.fresh')}
                                        desc={t('use_cases.web_data_rag.interface.features.fresh_desc')}
                                    />
                                    <FeatureItem
                                        icon={<Server className="text-blue-400" />}
                                        title={t('use_cases.web_data_rag.interface.features.unified')}
                                        desc={t('use_cases.web_data_rag.interface.features.unified_desc')}
                                    />
                                    <FeatureItem
                                        icon={<Database className="text-purple-400" />}
                                        title={t('use_cases.web_data_rag.interface.features.output')}
                                        desc={t('use_cases.web_data_rag.interface.features.output_desc')}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Interactive Demo */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-red-500/20 to-orange-500/20 rounded-none blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[#0a0a0f] border border-white/10 rounded-none overflow-hidden shadow-2xl hover:border-red-500/30 transition-colors">
                                <div className="flex items-center justify-between border-b border-white/10 bg-white/5">
                                    <div className="flex">
                                        <button
                                            onClick={() => setActiveTab('markdown')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'markdown' ? 'border-red-500 text-red-400 bg-red-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            {t('use_cases.web_data_rag.demo.tabs.markdown')}
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('json')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'json' ? 'border-orange-500 text-orange-400 bg-orange-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            {t('use_cases.web_data_rag.demo.tabs.json')}
                                        </button>
                                    </div>
                                    <div className="px-4 text-xs text-red-500 font-mono animate-pulse">{t('use_cases.web_data_rag.demo.live')}</div>
                                </div>
                                <div className="p-6 font-mono text-xs text-gray-300 overflow-x-auto h-[350px]">
                                    <pre>{(() => {
                                        const content = examples[activeTab as keyof typeof examples];
                                        return typeof content === 'string' ? content : JSON.stringify(content, null, 2);
                                    })()}</pre>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Deployment Architecture */}
            <section className="ra-section bg-[#050508]">
                <div className="max-w-5xl mx-auto text-center">
                    <h2 className="text-3xl font-black mb-16 text-white uppercase">{t('use_cases.web_data_rag.architecture.title')}</h2>
                    <div className="grid md:grid-cols-3 gap-8 text-left">
                        <StepCard
                            num="01"
                            title={t('use_cases.web_data_rag.architecture.steps.1.title')}
                            desc={t('use_cases.web_data_rag.architecture.steps.1.desc')}
                        />
                        <StepCard
                            num="02"
                            title={t('use_cases.web_data_rag.architecture.steps.2.title')}
                            desc={t('use_cases.web_data_rag.architecture.steps.2.desc')}
                        />
                        <StepCard
                            num="03"
                            title={t('use_cases.web_data_rag.architecture.steps.3.title')}
                            desc={t('use_cases.web_data_rag.architecture.steps.3.desc')}
                        />
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.web_data_rag.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-red-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.web_data_rag.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.web_data_rag.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function GapCard({ title, desc }: { title: string, desc: string }) {
    return (
        <div className="p-8 bg-[#0a0a0f] border border-red-900/20 hover:border-red-500/40 transition-colors group">
            <div className="mb-6 text-red-500 group-hover:scale-110 transition-transform"><X className="w-8 h-8" /></div>
            <h3 className="font-black text-xl text-white mb-3 uppercase">{title}</h3>
            <p className="text-sm text-gray-400 leading-relaxed">{desc}</p>
        </div>
    );
}

function FeatureItem({ icon, title, desc }: any) {
    return (
        <div className="flex gap-4">
            <div className="shrink-0 p-3 bg-white/5 h-fit border border-white/5">{icon}</div>
            <div>
                <h3 className="font-black text-gray-200 mb-1 uppercase">{title}</h3>
                <p className="text-sm text-gray-400 leading-relaxed">{desc}</p>
            </div>
        </div>
    );
}

function StepCard({ num, title, desc }: any) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}
