import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Map, Search, Globe, Zap, Terminal, Shield, Clock, BarChart3, Lock, Eye, Youtube, FileText, MapPin, GitBranch, Plug, Languages, PenLine } from 'lucide-react';

export const CompanyPage = () => {
    const { t } = useTranslation();

    const fadeIn = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };

    const stagger = {
        visible: { transition: { staggerChildren: 0.1 } }
    };

    return (
        <div className="min-h-screen bg-[#050508] text-white  font-sans selection:bg-purple-500/30">

            {/* Hero Section */}
            <section className="relative pt-20 pb-16">

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                    <motion.div
                        initial="hidden"
                        animate="visible"
                        variants={stagger}
                        className="text-center max-w-4xl mx-auto"
                    >
                        <motion.div variants={fadeIn} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-purple-400 mb-8 uppercase tracking-widest">
                            <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                            {t('company_page.hero.vision')}
                        </motion.div>

                        <motion.h1 variants={fadeIn} className="text-5xl md:text-7xl font-black tracking-tight mb-8 leading-tight">
                            {t('company_page.hero.title')}
                        </motion.h1>

                        <motion.p variants={fadeIn} className="text-xl text-gray-400 mb-12 leading-relaxed max-w-2xl mx-auto">
                            {t('company_page.hero.subtitle')}
                        </motion.p>

                        <motion.div variants={fadeIn} className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-20">
                            <Link to="/signup" className="px-8 py-4 bg-white text-black font-bold text-sm uppercase tracking-wide hover:bg-gray-200 transition-colors flex items-center justify-center gap-2 w-full sm:w-auto">
                                {t('company_page.hero.cta_primary')}
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                            <Link to="/docs" className="px-8 py-4 bg-white/5 border border-white/10 text-white font-bold text-sm uppercase tracking-wide hover:bg-white/10 transition-colors w-full sm:w-auto">
                                {t('company_page.hero.cta_secondary')}
                            </Link>
                        </motion.div>

                        <motion.div variants={fadeIn} className="grid grid-cols-1 md:grid-cols-3 gap-8 border-t border-white/10 pt-12">
                            {Object.entries(t('company_page.hero.metrics', { returnObjects: true }) as Record<string, { value: string, label: string }>).map(([key, metric]) => (
                                <div key={key} className="text-center">
                                    <div className="text-4xl font-black font-mono text-white mb-2">{metric.value}</div>
                                    <div className="text-xs font-bold text-gray-500 uppercase tracking-widest">{metric.label}</div>
                                </div>
                            ))}
                        </motion.div>
                    </motion.div>
                </div>
            </section>

            {/* Navigation Anchor Strip */}
            <div className="sticky top-20 z-40 bg-[#050508]/80 backdrop-blur-md border-y border-white/5 hidden md:block">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-center gap-12 py-4">
                        {['why_now', 'gaps', 'thesis', 'stack', 'roadmap', 'principles'].map((item) => (
                            <a
                                key={item}
                                href={`#${item}`}
                                className="text-xs font-bold text-gray-500 uppercase tracking-widest hover:text-white transition-colors"
                            >
                                {t(`company_page.nav.${item}`)}
                            </a>
                        ))}
                    </div>
                </div>
            </div>

            {/* The Moment */}
            <section id="why_now" className="py-32 border-b border-white/5 relative">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid md:grid-cols-12 gap-16">
                        <div className="md:col-span-4">
                            <h2 className="text-sm font-bold text-purple-400 uppercase tracking-widest mb-4">{t('company_page.moment.title')}</h2>
                            <h3 className="text-4xl font-black mb-6">{t('company_page.moment.subtitle')}</h3>
                            <p className="text-gray-400 leading-relaxed">{t('company_page.moment.desc')}</p>
                        </div>
                        <div className="md:col-span-8 grid gap-8">
                            <div className="bg-white/5 p-8 rounded-2xl border border-white/10 hover:border-purple-500/30 transition-colors">
                                <div className="p-3 bg-purple-500/10 rounded-lg w-fit mb-4">
                                    <Zap className="w-6 h-6 text-purple-400" />
                                </div>
                                <h4 className="text-xl font-bold mb-3">{t('company_page.moment.cards.llms.title')}</h4>
                                <p className="text-gray-400">{t('company_page.moment.cards.llms.desc')}</p>
                            </div>
                            <div className="bg-white/5 p-8 rounded-2xl border border-white/10 hover:border-purple-500/30 transition-colors">
                                <div className="p-3 bg-blue-500/10 rounded-lg w-fit mb-4">
                                    <Clock className="w-6 h-6 text-blue-400" />
                                </div>
                                <h4 className="text-xl font-bold mb-3">{t('company_page.moment.cards.realtime.title')}</h4>
                                <p className="text-gray-400">{t('company_page.moment.cards.realtime.desc')}</p>
                            </div>
                            <div className="bg-white/5 p-8 rounded-2xl border border-white/10 hover:border-purple-500/30 transition-colors">
                                <div className="p-3 bg-green-500/10 rounded-lg w-fit mb-4">
                                    <BarChart3 className="w-6 h-6 text-green-400" />
                                </div>
                                <h4 className="text-xl font-bold mb-3">{t('company_page.moment.cards.enterprise.title')}</h4>
                                <p className="text-gray-400">{t('company_page.moment.cards.enterprise.desc')}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* The Problem */}
            <section id="gaps" className="py-32 border-b border-white/5 bg-[#0a0a0f]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-20">
                        <h2 className="text-sm font-bold text-red-400 uppercase tracking-widest mb-4">{t('company_page.problem.title')}</h2>
                        <h3 className="text-4xl font-black">{t('company_page.problem.subtitle')}</h3>
                    </div>
                    <div className="grid md:grid-cols-3 gap-8">
                        {['fragile', 'unified', 'verification'].map((key) => (
                            <div key={key} className="p-8 rounded-2xl bg-[#050508] border border-white/5 hover:border-red-500/20 transition-all group">
                                <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                                    <div className="w-2 h-2 bg-red-500 rounded-full" />
                                </div>
                                <h4 className="text-xl font-bold mb-4">{t(`company_page.problem.cards.${key}.title`)}</h4>
                                <p className="text-gray-400 leading-relaxed text-sm">{t(`company_page.problem.cards.${key}.desc`)}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Thesis */}
            <section id="thesis" className="py-32 border-b border-white/5 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-tr from-purple-900/10 via-transparent to-transparent pointer-events-none" />
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                    <div className="max-w-3xl mx-auto text-center mb-20">
                        <h2 className="text-sm font-bold text-purple-400 uppercase tracking-widest mb-4">{t('company_page.thesis.title')}</h2>
                        <h3 className="text-3xl md:text-5xl font-black mb-8 leading-tight">{t('company_page.thesis.subtitle')}</h3>
                        <p className="text-xl text-gray-400 leading-relaxed">{t('company_page.thesis.desc')}</p>
                    </div>

                    <div className="grid md:grid-cols-3 gap-12 text-center">
                        <div className="relative">
                            <div className="text-8xl font-black text-white/5 absolute -top-8 left-1/2 -translate-x-1/2 select-none">01</div>
                            <h4 className="text-xl font-bold mb-3 relative z-10">{t('company_page.thesis.points.access.title')}</h4>
                            <p className="text-gray-400 text-sm">{t('company_page.thesis.points.access.desc')}</p>
                        </div>
                        <div className="relative">
                            <div className="text-8xl font-black text-white/5 absolute -top-8 left-1/2 -translate-x-1/2 select-none">02</div>
                            <h4 className="text-xl font-bold mb-3 relative z-10">{t('company_page.thesis.points.understanding.title')}</h4>
                            <p className="text-gray-400 text-sm">{t('company_page.thesis.points.understanding.desc')}</p>
                        </div>
                        <div className="relative">
                            <div className="text-8xl font-black text-white/5 absolute -top-8 left-1/2 -translate-x-1/2 select-none">03</div>
                            <h4 className="text-xl font-bold mb-3 relative z-10">{t('company_page.thesis.points.control.title')}</h4>
                            <p className="text-gray-400 text-sm">{t('company_page.thesis.points.control.desc')}</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Stack */}
            <section id="stack" className="py-32 border-b border-white/5 bg-[#0a0a0f]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-20">
                        <h2 className="text-sm font-bold text-green-400 uppercase tracking-widest mb-4">{t('company_page.stack.title')}</h2>
                        <h3 className="text-4xl font-black mb-4">{t('company_page.stack.subtitle')}</h3>
                        <p className="text-gray-400 max-w-2xl mx-auto">{t('company_page.stack.desc')}</p>
                    </div>

                    <div className="space-y-4 max-w-4xl mx-auto">
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-amber-400">
                                <MapPin className="w-5 h-5" />
                                <span className="font-bold font-mono">Maps</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.maps.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-pink-400">
                                <Plug className="w-5 h-5" />
                                <span className="font-bold font-mono">MCP Server</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.mcp.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-violet-400">
                                <GitBranch className="w-5 h-5" />
                                <span className="font-bold font-mono">Route</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.route.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-purple-400">
                                <Terminal className="w-5 h-5" />
                                <span className="font-bold font-mono">Answer</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.answer.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-blue-400">
                                <Search className="w-5 h-5" />
                                <span className="font-bold font-mono">Search</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.search.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-green-400">
                                <Zap className="w-5 h-5" />
                                <span className="font-bold font-mono">Scraper</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.scrape.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-orange-400">
                                <Globe className="w-5 h-5" />
                                <span className="font-bold font-mono">Crawler</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.crawler.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-cyan-400">
                                <Map className="w-5 h-5" />
                                <span className="font-bold font-mono">Map</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.map.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-red-400">
                                <Youtube className="w-5 h-5" />
                                <span className="font-bold font-mono">YouTube</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.youtube.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-emerald-400">
                                <FileText className="w-5 h-5" />
                                <span className="font-bold font-mono">Documents</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.documents.desc')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-lime-400">
                                <Languages className="w-5 h-5" />
                                <span className="font-bold font-mono">Translate</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.translate.desc', 'Traduction multi-langues à $0.005/1k chars, 4× moins cher que les big APIs. Formality, glossaires, contexte, batch jusqu\'à 50 textes.')}</p>
                        </div>
                        <div className="grid md:grid-cols-[200px_1fr] gap-8 bg-[#050508] p-6 rounded-xl border border-white/5 items-center">
                            <div className="flex items-center gap-4 text-amber-400">
                                <PenLine className="w-5 h-5" />
                                <span className="font-bold font-mono">Write</span>
                            </div>
                            <p className="text-sm text-gray-400">{t('company_page.stack.layers.write.desc', 'Réécriture, correction grammaticale, ajustement de style (6) et ton (5). Peut traduire et réécrire en une passe. Même clé que Translate, même tarif.')}</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Roadmap */}
            <section id="roadmap" className="py-32 border-b border-white/5 relative">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="md:grid md:grid-cols-12 gap-16">
                        <div className="md:col-span-4 mb-12 md:mb-0">
                            <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-4">{t('company_page.roadmap.title')}</h2>
                            <h3 className="text-3xl font-black mb-6">{t('company_page.roadmap.subtitle')}</h3>
                            <p className="text-gray-400 leading-relaxed">{t('company_page.roadmap.desc')}</p>
                        </div>
                        <div className="md:col-span-8 relative">
                            <div className="absolute left-[19px] top-0 bottom-0 w-[1px] bg-white/10" />
                            <div className="space-y-12">
                                {Object.values(t('company_page.roadmap.items', { returnObjects: true })).map((item: any, idx) => (
                                    <div key={idx} className="relative pl-12">
                                        <div className={`absolute left-0 top-1.5 w-[39px] h-[39px] rounded-full border-4 border-[#050508] flex items-center justify-center text-xs font-bold
                                            ${item.status === 'done' ? 'bg-green-500 text-black' :
                                                item.status === 'now' ? 'bg-white text-black animate-pulse' :
                                                    'bg-[#1a1a20] text-gray-500 border border-white/10'}`}>
                                            {item.status === 'done' && <Check className="w-4 h-4" />}
                                        </div>
                                        <div className="text-xs font-mono font-bold text-gray-500 mb-1 uppercase bg-white/5 inline-block px-2 py-0.5 rounded">{item.year}</div>
                                        <h4 className="text-xl font-bold mb-2">{item.title}</h4>
                                        <p className="text-gray-400 text-sm">{item.desc}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Principles */}
            <section id="principles" className="py-32 border-b border-white/5 bg-[#0a0a0f]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-20">
                        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-4">{t('company_page.principles.title')}</h2>
                        <h3 className="text-4xl font-black">{t('company_page.principles.subtitle')}</h3>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        <div className="p-8 rounded-2xl bg-[#050508] border border-white/5">
                            <Shield className="w-10 h-10 text-white mb-6" />
                            <h4 className="text-lg font-bold mb-4">{t('company_page.principles.cards.reliability.title')}</h4>
                            <p className="text-gray-400 text-sm leading-relaxed mb-6">{t('company_page.principles.cards.reliability.desc')}</p>
                            <div className="flex gap-4 text-xs font-mono font-bold text-green-400">
                                <span>UPTIME 99.9%</span>
                                <span>P95 84ms</span>
                            </div>
                        </div>
                        <div className="p-8 rounded-2xl bg-[#050508] border border-white/5">
                            <Lock className="w-10 h-10 text-white mb-6" />
                            <h4 className="text-lg font-bold mb-4">{t('company_page.principles.cards.verifiability.title')}</h4>
                            <p className="text-gray-400 text-sm leading-relaxed mb-6">{t('company_page.principles.cards.verifiability.desc')}</p>
                            <div className="bg-black/50 p-3 rounded font-mono text-[10px] text-gray-400 border border-white/5">
                                {'{ "answer": "...", "sources": ["..."] }'}
                            </div>
                        </div>
                        <div className="p-8 rounded-2xl bg-[#050508] border border-white/5">
                            <Eye className="w-10 h-10 text-white mb-6" />
                            <h4 className="text-lg font-bold mb-4">{t('company_page.principles.cards.joy.title')}</h4>
                            <p className="text-gray-400 text-sm leading-relaxed mb-6">{t('company_page.principles.cards.joy.desc')}</p>
                            <Link to="/docs" className="text-xs font-bold uppercase tracking-wide border-b border-white hover:text-gray-300 transition-colors">View Docs</Link>
                        </div>
                    </div>
                </div>
            </section>

            {/* Values */}
            <section className="py-32">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center mb-20">
                        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-4">{t('company_page.values.title')}</h2>
                        <h3 className="text-3xl font-black">{t('company_page.values.subtitle')}</h3>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-16">
                        {Object.values(t('company_page.values.items', { returnObjects: true })).map((item: any, idx) => (
                            <div key={idx}>
                                <h4 className="text-xl font-bold mb-4 flex items-center gap-3">
                                    <span className="w-8 h-[1px] bg-white/20"></span>
                                    {item.title}
                                </h4>
                                <p className="text-gray-400 text-sm leading-relaxed pl-11">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="py-32 border-t border-white/10 bg-[#0a0a0f] text-center">
                <div className="max-w-4xl mx-auto px-4">
                    <h2 className="text-5xl font-black uppercase mb-6 tracking-tight">{t('company_page.cta_bottom.title')}</h2>
                    <p className="text-xl text-gray-400 mb-4">{t('company_page.cta_bottom.subtitle')}</p>
                    <p className="font-mono text-green-400 text-sm mb-12">{t('company_page.cta_bottom.desc')}</p>
                    <div className="flex flex-col sm:flex-row justify-center gap-4">
                        <Link to="/signup" className="px-8 py-4 bg-white text-black font-bold text-sm uppercase tracking-wide hover:bg-gray-200 transition-colors flex items-center justify-center gap-2">
                            {t('company_page.cta_bottom.primary')}
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                        <a href="mailto:contact@rootaccess.com" className="px-8 py-4 bg-transparent border border-white/20 text-white font-bold text-sm uppercase tracking-wide hover:bg-white/10 transition-colors">
                            {t('company_page.cta_bottom.secondary')}
                        </a>
                    </div>
                </div>
            </section>

        </div>
    );
};
