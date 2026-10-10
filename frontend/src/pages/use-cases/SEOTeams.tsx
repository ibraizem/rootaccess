
import { Check, Download, BarChart, Search, FileText, Settings, Database, Globe, ArrowRight, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function SEOTeamsPage() {
    const { t, i18n } = useTranslation();
    const [activeFormat, setActiveFormat] = useState('json');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const examples = {
        json: [
            {
                url: "https://example.com/blog/seo",
                title: "Technical SEO Guide",
                headings: {
                    h1: "Audit Checklist",
                    h2: ["Crawl Mapping", "Indexability"]
                },
                internal_links: 14,
                status: 200
            }
        ],
        markdown: `
# Technical SEO Guide

## Audit Checklist
- Crawl Mapping
- Indexability

[Internal Link Count: 14]
[Status: 200 OK]
        `,
        csv: `url,title,h1,status
https://example.com/blog/seo,"Technical SEO Guide","Audit Checklist",200`
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-blue-500/30 selection:text-blue-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-blue-500/30 bg-blue-500/10 text-blue-400 text-xs tracking-wider mb-8 uppercase">
                            <BarChart className="w-3 h-3" />
                            {t('use_cases.seo_teams.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.seo_teams.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.seo_teams.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(59,130,246,0.4)] hover:shadow-[0_0_40px_rgba(59,130,246,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.seo_teams.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.seo_teams.hero.cta_playbook')} ]
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Database className="w-4 h-4 text-blue-500" />
                        NO BLOCKING
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <FileText className="w-4 h-4 text-purple-500" />
                        CLEAN DATA
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        TRUSTED BY SEO AGENCIES WORLDWIDE
                    </span>
                </div>
            </div>

            {/* Daily Workflow Applications */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-blue-500 mb-2 tracking-[0.2em] uppercase">/// APPLICATIONS WORKFLOW</div>
                        <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.seo_teams.workflow.title')}</h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <WorkflowCard
                            icon={<BarChart className="text-blue-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.audit')}
                            desc={t('use_cases.seo_teams.workflow.cards.audit_desc')}
                        />
                        <WorkflowCard
                            icon={<Search className="text-purple-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.competitor')}
                            desc={t('use_cases.seo_teams.workflow.cards.competitor_desc')}
                        />
                        <WorkflowCard
                            icon={<FileText className="text-green-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.gap')}
                            desc={t('use_cases.seo_teams.workflow.cards.gap_desc')}
                        />
                        <WorkflowCard
                            icon={<Settings className="text-orange-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.presales')}
                            desc={t('use_cases.seo_teams.workflow.cards.presales_desc')}
                        />
                        <WorkflowCard
                            icon={<Database className="text-cyan-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.tool')}
                            desc={t('use_cases.seo_teams.workflow.cards.tool_desc')}
                        />
                        <WorkflowCard
                            icon={<Globe className="text-pink-400" />}
                            title={t('use_cases.seo_teams.workflow.cards.custom')}
                            desc={t('use_cases.seo_teams.workflow.cards.custom_desc')}
                            highlight
                        />
                    </div>
                </div>
            </section>

            {/* Interactive Output Specification */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="flex flex-col md:flex-row items-center justify-between mb-12">
                        <div>
                            <div className="text-xs font-bold text-blue-500 mb-2 tracking-[0.2em] uppercase">/// MOTEUR D'EXPORT</div>
                            <h2 className="text-3xl font-black text-white uppercase">{t('use_cases.seo_teams.export.title')}</h2>
                        </div>
                        <div className="hidden md:block text-right">
                            <div className="text-xs text-gray-500 font-mono">{t('use_cases.seo_teams.export.status')}</div>
                            <div className="text-xs text-blue-500 font-mono">{t('use_cases.seo_teams.export.format_mode')}</div>
                        </div>
                    </div>

                    <div className="grid lg:grid-cols-[350px,1fr] gap-0 bg-[#0a0a0c] border border-white/10 rounded-none overflow-hidden hover:border-blue-500/30 transition-colors duration-500">
                        {/* Sidebar */}
                        <div className="p-8 border-r border-white/10 bg-[#050508] space-y-8">
                            <div className="space-y-4">
                                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t('use_cases.seo_teams.export.output_label')}</label>
                                <div className="space-y-2">
                                    {['json', 'markdown', 'csv'].map(f => (
                                        <div
                                            key={f}
                                            onClick={() => setActiveFormat(f)}
                                            className={`flex items-center gap-3 p-3 cursor-pointer transition-all border ${activeFormat === f
                                                ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.15)]'
                                                : 'bg-white/5 border-white/5 text-gray-400 hover:bg-white/10'
                                                }`}
                                        >
                                            <span className="text-xs font-bold uppercase tracking-wider">{f.toUpperCase()}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="p-4 bg-white/5 border border-white/5 text-xs text-gray-400 leading-relaxed">
                                {t('use_cases.seo_teams.export.description')}
                            </div>
                        </div>

                        {/* Preview */}
                        <div className="flex flex-col min-h-[500px] bg-[#0c0c10]">
                            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#050508]">
                                <div className="flex items-center gap-3">
                                    <div className="flex gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                        <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                        <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                    </div>
                                    <div className="text-xs text-gray-500 font-mono ml-4">
                                        {t('use_cases.seo_teams.export.filename')}.{activeFormat}
                                    </div>
                                </div>
                            </div>
                            <div className="flex-1 p-8 font-mono text-xs text-gray-300 overflow-x-auto">
                                <pre>{(() => {
                                    const content = examples[activeFormat as keyof typeof examples];
                                    return typeof content === 'string' ? content : JSON.stringify(content, null, 2);
                                })()}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Free Resource */}
            <section className="ra-section bg-[#050508]">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 space-y-8">
                        <div className="text-xs font-bold text-blue-500 uppercase tracking-widest">/// RESSOURCE GRATUITE</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.seo_teams.playbook.title')}</h2>
                        <ul className="space-y-4 text-gray-400">
                            {(t('use_cases.seo_teams.playbook.items', { returnObjects: true }) as string[]).map((item, i) => (
                                <li key={i} className="flex items-center gap-3">
                                    <div className="w-1.5 h-1.5 bg-blue-500" />
                                    {item}
                                </li>
                            ))}
                        </ul>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-400 hover:text-blue-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.seo_teams.playbook.cta')} ]
                        </a>
                    </div>
                    <div className="flex-1 flex justify-center">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-blue-500/5 blur-2xl group-hover:bg-blue-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-blue-500/10 flex items-center justify-center mx-auto mb-6 border border-blue-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <FileText className="w-10 h-10 text-blue-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">SEO Playbook</div>
                                <div className="text-sm text-gray-500">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Before / After */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-12 text-center text-white uppercase flex items-center justify-center gap-3">
                        <Terminal className="text-blue-500 w-6 h-6" />
                        LEGACY vs ROOTACCESS
                    </h2>
                    <div className="grid md:grid-cols-2 gap-8">
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-red-500 font-mono flex items-center gap-2 uppercase">
                                /// {t('use_cases.seo_teams.comparison.bad')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.bad1')} negative />
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.bad2')} negative />
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.bad3')} negative />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xl font-bold mb-8 text-green-500 font-mono flex items-center gap-2 uppercase">
                                /// {t('use_cases.seo_teams.comparison.good')}
                            </h3>
                            <div className="space-y-4">
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.good1')} />
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.good2')} />
                                <ComparisonItem text={t('use_cases.seo_teams.comparison.items.good3')} />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.seo_teams.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-blue-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.seo_teams.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.seo_teams.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function WorkflowCard({ icon, title, desc, highlight }: any) {
    return (
        <div className={`p-8 border transition-all duration-300 hover:-translate-y-1 ${highlight ? 'bg-blue-500/5 border-blue-500/30' : 'bg-[#0a0a0c] border-white/10 hover:border-white/20'
            }`}>
            <div className="mb-6 p-3 bg-white/5 inline-block text-white/80">{icon}</div>
            <h3 className="text-lg font-black mb-3 text-white uppercase">{title}</h3>
            <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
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
