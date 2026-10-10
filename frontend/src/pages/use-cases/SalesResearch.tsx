
import { Check, Download, Users, ArrowRight, Target, Briefcase, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function SalesResearchPage() {
    const { t, i18n } = useTranslation();
    const [activeTab, setActiveTab] = useState('dossier');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const examples = {
        dossier: {
            "company": "TechCorp Inc.",
            "signals": [
                { "type": "hiring", "desc": "Hiring 5 Enterprise AEs", "score": "high" },
                { "type": "funding", "desc": "Series B - $30M led by VC-X", "score": "high" },
                { "type": "tech", "desc": "Migrating to AWS", "score": "medium" }
            ],
            "decision_makers": [
                { "name": "Jane Doe", "role": "VP Engineering", "interest": "Cloud Ops" },
                { "name": "John Smith", "role": "CTO", "interest": "Security" }
            ]
        },
        enrichment: {
            "email": "jane@techcorp.com",
            "linkedin": "linkedin.com/in/jane-doe",
            "recent_posts": [
                "Excited to announce our new cloud partnership...",
                "Hiring for DevOps roles!"
            ],
            "topics": ["Cloud", "DevOps", "Scale"]
        }
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-yellow-500/30 selection:text-yellow-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-yellow-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 text-xs tracking-wider mb-8 uppercase">
                            <Target className="w-3 h-3" />
                            {t('use_cases.sales_research.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.sales_research.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.sales_research.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-yellow-600 hover:bg-yellow-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(234,179,8,0.4)] hover:shadow-[0_0_40px_rgba(234,179,8,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.sales_research.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.sales_research.hero.cta_playbook')} ]
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Users className="w-4 h-4 text-blue-500" />
                        DECISION MAKER INTEL
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <Target className="w-4 h-4 text-yellow-500" />
                        BUYING SIGNALS
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        AUTOMATED PROSPECTING
                    </span>
                </div>
            </div>

            {/* Automate the Research */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.sales_research.automate.title')}</h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <StepCard
                            num="01"
                            title={t('use_cases.sales_research.automate.steps.lists.title')}
                            desc={t('use_cases.sales_research.automate.steps.lists.desc')}
                            icon={<Search className="text-blue-400" />}
                        />
                        <StepCard
                            num="02"
                            title={t('use_cases.sales_research.automate.steps.enrich.title')}
                            desc={t('use_cases.sales_research.automate.steps.enrich.desc')}
                            icon={<Users className="text-yellow-400" />}
                        />
                        <StepCard
                            num="03"
                            title={t('use_cases.sales_research.automate.steps.outreach.title')}
                            desc={t('use_cases.sales_research.automate.steps.outreach.desc')}
                            icon={<Briefcase className="text-green-400" />}
                        />
                    </div>
                </div>
            </section>

            {/* Playbook Section */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 flex justify-center order-2 md:order-1">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative -rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-yellow-500/5 blur-2xl group-hover:bg-yellow-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-yellow-500/10 flex items-center justify-center mx-auto mb-6 border border-yellow-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <Target className="w-10 h-10 text-yellow-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">Outbound Playbook</div>
                                <div className="text-sm text-gray-500 font-mono">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 space-y-8 order-1 md:order-2">
                        <div className="text-xs font-bold text-yellow-500 uppercase tracking-widest">/// RESSOURCE GRATUITE</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.sales_research.playbook.title')}</h2>
                        <ul className="space-y-4 text-gray-400">
                            {(t('use_cases.sales_research.playbook.items', { returnObjects: true }) as string[]).map((item, i) => (
                                <li key={i} className="flex items-start gap-3">
                                    <div className="mt-1.5 w-1.5 h-1.5 bg-yellow-500" />
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-yellow-500/10 hover:bg-yellow-500/20 border border-yellow-500/20 text-yellow-400 hover:text-yellow-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.sales_research.playbook.cta')} ]
                        </a>
                    </div>
                </div>
            </section>

            {/* Live Data Example */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div>
                            <div className="text-xs font-bold text-yellow-500 uppercase tracking-widest mb-4">/// COUCHE INTELLIGENCE</div>
                            <h2 className="text-3xl font-black mb-6 text-white uppercase">{t('use_cases.sales_research.data.title')}</h2>
                            <p className="text-gray-400 text-lg mb-10 leading-relaxed">
                                {t('use_cases.sales_research.data.description')}
                            </p>
                            <div className="space-y-4">
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-yellow-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-yellow-500" /> {t('use_cases.sales_research.data.signals')}
                                </div>
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-yellow-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-yellow-500" /> {t('use_cases.sales_research.data.decision')}
                                </div>
                            </div>
                        </div>

                        {/* Interactive Demo */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-yellow-500/20 to-orange-500/20 rounded-none blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[#0a0a0f] border border-white/10 rounded-none overflow-hidden shadow-2xl hover:border-yellow-500/30 transition-colors">
                                <div className="flex items-center justify-between border-b border-white/10 bg-white/5">
                                    <div className="flex">
                                        <button
                                            onClick={() => setActiveTab('dossier')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'dossier' ? 'border-yellow-500 text-yellow-400 bg-yellow-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            FULL_DOSSIER
                                        </button>
                                        <button
                                            onClick={() => setActiveTab('enrichment')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${activeTab === 'enrichment' ? 'border-orange-500 text-orange-400 bg-orange-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            CONTACT_ENRICH
                                        </button>
                                    </div>
                                    <div className="px-4 text-xs text-yellow-500 font-mono animate-pulse">● LIVE</div>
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
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.sales_research.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-yellow-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.sales_research.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.sales_research.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function StepCard({ num, title, desc, icon }: any) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className="mb-6 p-3 bg-white/5 inline-block text-white/80 transition-transform hover:scale-110">{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}
