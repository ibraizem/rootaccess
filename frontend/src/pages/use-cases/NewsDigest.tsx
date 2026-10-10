
import { Check, Download, TrendingUp, ArrowRight, Zap, Globe, FileText, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { motion } from 'framer-motion';

export function NewsDigestPage() {
    const { t, i18n } = useTranslation();
    const [payloadType, setPayloadType] = useState('digest');
    const pdfUrl = i18n.language.startsWith('fr') ? '/playbooks/rootaccess_playbook_fr.pdf' : '/playbooks/rootaccess_playbook_en.pdf';

    const examples = {
        digest: [
            {
                "title": "NVIDIA Expands AI Infrastructure",
                "url": "https://nvidianews.nvidia.com/...",
                "snippet": "New integration with major cloud providers...",
                "source": "official_blog",
                "sentiment": "positive"
            },
            {
                "title": "Q3 Tech Trend Report",
                "url": "https://techcrunch.com/...",
                "snippet": "Report highlights 14% growth in AI silicon...",
                "source": "news_media",
                "sentiment": "neutral"
            }
        ],
        stream: {
            "event": "news_detected",
            "data": {
                "source": "reuters.com",
                "headline": "Semiconductor shortage eases",
                "timestamp": "2024-03-22T09:15:00Z"
            }
        }
    };

    return (
        <div className="min-h-screen  bg-[#050508] font-mono selection:bg-green-500/30 selection:text-green-200">
            {/* Hero Section */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-green-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-green-500/30 bg-green-500/10 text-green-400 text-xs tracking-wider mb-8 uppercase">
                            <TrendingUp className="w-3 h-3" />
                            {t('use_cases.news_digest.hero.badge')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                            {t('use_cases.news_digest.hero.title')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {t('use_cases.news_digest.hero.description')}
                        </p>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-green-600 hover:bg-green-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(22,163,74,0.4)] hover:shadow-[0_0_40px_rgba(22,163,74,0.6)] flex items-center gap-2 uppercase tracking-wide"
                            >
                                [ {t('use_cases.news_digest.hero.cta_key')} ]
                            </Link>
                            <a
                                href={pdfUrl}
                                download
                                className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg transition-all uppercase tracking-wide flex items-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                [ {t('use_cases.news_digest.hero.cta_playbook')} ]
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[#0a0a0c] border-b border-white/5 py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-gray-400">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Globe className="w-4 h-4 text-blue-500" />
                        GLOBAL COVERAGE
                    </span>
                    <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        REAL-TIME STREAM
                    </span>
                    <span className="h-4 w-px bg-white/10 hidden sm:block"></span>
                    <span className="text-gray-600">
                        CURATED MARKET SIGNALS
                    </span>
                </div>
            </div>

            {/* Inputs & Outputs */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="grid md:grid-cols-2 gap-12 relative">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-[#0a0a0f] border border-white/10 flex items-center justify-center z-10 hidden md:flex">
                            <ArrowRight className="w-5 h-5 text-gray-400" />
                        </div>
                        <IOCard
                            title={t('use_cases.news_digest.io.inputs.title')}
                            icon={<Layers className="text-blue-400" />}
                            items={t('use_cases.news_digest.io.inputs.items', { returnObjects: true })}
                        />
                        <IOCard
                            title={t('use_cases.news_digest.io.outputs.title')}
                            icon={<FileText className="text-green-400" />}
                            items={t('use_cases.news_digest.io.outputs.items', { returnObjects: true })}
                            highlight
                        />
                    </div>
                </div>
            </section>

            {/* Playbook Section */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center gap-16">
                    <div className="flex-1 space-y-8">
                        <div className="text-xs font-bold text-green-500 uppercase tracking-widest">/// GUIDE D'IMPLÉMENTATION</div>
                        <h2 className="text-4xl font-black text-white uppercase">{t('use_cases.news_digest.playbook.title')}</h2>
                        <p className="text-gray-400 text-lg">
                            {t('use_cases.news_digest.playbook.description')}
                        </p>
                        <ul className="space-y-4 text-gray-300">
                            {(t('use_cases.news_digest.playbook.items', { returnObjects: true }) as string[]).map((item, i) => (
                                <li key={i} className="flex items-center gap-3">
                                    <div className="w-1.5 h-1.5 bg-green-500" />
                                    {item}
                                </li>
                            ))}
                        </ul>
                        <a
                            href={pdfUrl}
                            download
                            className="px-8 py-4 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 text-green-400 hover:text-green-300 font-bold uppercase tracking-wide flex items-center gap-2 transition-all"
                        >
                            <Download className="w-4 h-4" />
                            [ {t('use_cases.news_digest.playbook.cta')} ]
                        </a>
                    </div>
                    <div className="flex-1 flex justify-center">
                        <div className="w-72 h-96 bg-[#0a0a0f] border border-white/10 shadow-2xl flex items-center justify-center relative rotate-3 hover:rotate-0 transition-transform duration-500 group">
                            <div className="absolute inset-0 bg-green-500/5 blur-2xl group-hover:bg-green-500/10 transition-all" />
                            <div className="relative z-10 text-center p-8">
                                <div className="w-20 h-20 bg-green-500/10 flex items-center justify-center mx-auto mb-6 border border-green-500/20 group-hover:scale-110 transition-transform duration-500">
                                    <TrendingUp className="w-10 h-10 text-green-400" />
                                </div>
                                <div className="font-black text-2xl text-white mb-2 uppercase">Market Digest</div>
                                <div className="text-sm text-gray-500 font-mono">VOL. 01</div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Developer Preview */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="grid lg:grid-cols-2 gap-16 items-center">
                        <div>
                            <div className="text-xs font-bold text-green-500 uppercase tracking-widest mb-4">/// APERÇU DÉVELOPPEUR</div>
                            <h2 className="text-3xl font-black mb-6 text-white uppercase">{t('use_cases.news_digest.developer.title')}</h2>
                            <p className="text-gray-400 text-lg mb-10 leading-relaxed">
                                {t('use_cases.news_digest.developer.description')}
                            </p>
                            <div className="space-y-4">
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-green-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-green-500" /> {t('use_cases.news_digest.developer.checks.json')}
                                </div>
                                <div className="flex gap-4 items-center text-sm text-gray-400 p-4 border border-white/10 hover:border-green-500/30 transition-colors">
                                    <Check className="w-5 h-5 text-green-500" /> {t('use_cases.news_digest.developer.checks.dedup')}
                                </div>
                            </div>
                        </div>

                        {/* Interactive Demo */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-r from-green-500/20 to-teal-500/20 rounded-none blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
                            <div className="relative bg-[#0a0a0f] border border-white/10 rounded-none overflow-hidden shadow-2xl hover:border-green-500/30 transition-colors">
                                <div className="flex items-center justify-between border-b border-white/10 bg-white/5">
                                    <div className="flex">
                                        <button
                                            onClick={() => setPayloadType('digest')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${payloadType === 'digest' ? 'border-green-500 text-green-400 bg-green-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            DIGEST_PAYLOAD
                                        </button>
                                        <button
                                            onClick={() => setPayloadType('stream')}
                                            className={`px-6 py-3 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${payloadType === 'stream' ? 'border-teal-500 text-teal-400 bg-teal-500/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                                        >
                                            REALTIME_STREAM
                                        </button>
                                    </div>
                                    <div className="px-4 text-xs text-green-500 font-mono animate-pulse">● LIVE</div>
                                </div>
                                <div className="p-6 font-mono text-xs text-gray-300 overflow-x-auto h-[350px]">
                                    <pre>{JSON.stringify(examples[payloadType as keyof typeof examples], null, 2)}</pre>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Technical FAQ */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-4xl mx-auto">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">{t('use_cases.news_digest.faq.title')}</h2>
                    <div className="space-y-4">
                        <FAQItem
                            icon={<FileText className="text-blue-400" />}
                            question={t('use_cases.news_digest.faq.items.1.question')}
                            answer={t('use_cases.news_digest.faq.items.1.answer')}
                        />
                        <FAQItem
                            icon={<Globe className="text-green-400" />}
                            question={t('use_cases.news_digest.faq.items.2.question')}
                            answer={t('use_cases.news_digest.faq.items.2.answer')}
                        />
                        <FAQItem
                            icon={<Zap className="text-yellow-400" />}
                            question={t('use_cases.news_digest.faq.items.3.question')}
                            answer={t('use_cases.news_digest.faq.items.3.answer')}
                        />
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.news_digest.cta_bottom.title')}
                    </h2>
                    <div className="w-24 h-1 bg-green-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.news_digest.cta_bottom.description')}
                    </p>
                    <Link
                        to="/signup"
                        className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3"
                    >
                        [ {t('use_cases.news_digest.cta_bottom.button')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function IOCard({ title, items, icon, highlight }: any) {
    return (
        <div className={`p-8 border transition-all duration-300 hover:-translate-y-1 ${highlight ? 'bg-green-500/5 border-green-500/30' : 'bg-[#0a0a0f] border-white/10 hover:border-white/20'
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

function FAQItem({ icon, question, answer }: any) {
    return (
        <div className="p-8 border border-white/5 hover:border-white/20 transition-colors flex gap-6">
            <div className="shrink-0 mt-1 p-2 bg-white/5 h-fit border border-white/5">{icon}</div>
            <div>
                <h3 className="font-black text-lg mb-2 text-white uppercase">{question}</h3>
                <p className="text-gray-400 leading-relaxed text-sm">{answer}</p>
            </div>
        </div>
    );
}
