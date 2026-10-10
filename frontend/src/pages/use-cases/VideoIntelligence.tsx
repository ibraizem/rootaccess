import { Link } from 'react-router-dom';
import { ArrowRight, Youtube, FileText, Brain } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function VideoIntelligencePage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-red-500/30 selection:text-red-200 text-white">
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-red-500/30 bg-red-500/10 text-red-400 text-xs tracking-wider mb-8 uppercase">
                        <Youtube className="w-3 h-3" />
                        {t('use_cases.video_intelligence.hero.badge', 'VIDEO INTELLIGENCE')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.video_intelligence.hero.title', 'Transformez la vidéo en signal exploitable')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.video_intelligence.hero.description', 'Transcripts multi-langues à grande échelle. Indexez podcasts, conférences, interviews ou contenu concurrent. Sans Selenium, sans navigateur headless lourd.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.video_intelligence.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/product/transcript" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.video_intelligence.hero.cta_docs', 'VOIR L\'API')} ]
                        </Link>
                    </div>
                </div>
            </section>

            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.video_intelligence.pipeline.title', 'Pipeline transcript → insight')}
                    </h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <StepCard
                            num="01"
                            color="red"
                            title={t('use_cases.video_intelligence.pipeline.steps.fetch.title', 'Récupérer')}
                            desc={t('use_cases.video_intelligence.pipeline.steps.fetch.desc', 'API transcript : URL YouTube → transcript timestamped multi-langues en <200ms.')}
                            icon={<Youtube className="text-red-400" />}
                        />
                        <StepCard
                            num="02"
                            color="red"
                            title={t('use_cases.video_intelligence.pipeline.steps.parse.title', 'Structurer')}
                            desc={t('use_cases.video_intelligence.pipeline.steps.parse.desc', 'Markdown clean prêt pour embeddings. Speakers détectés si disponibles dans la source.')}
                            icon={<FileText className="text-red-400" />}
                        />
                        <StepCard
                            num="03"
                            color="red"
                            title={t('use_cases.video_intelligence.pipeline.steps.answer.title', 'Interroger')}
                            desc={t('use_cases.video_intelligence.pipeline.steps.answer.desc', 'API answer pour RAG sur le corpus vidéo : citations + sources horodatées.')}
                            icon={<Brain className="text-red-400" />}
                        />
                    </div>
                </div>
            </section>

            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-red-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.video_intelligence.apis.title', '3 APIs composables')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
                        <ApiCard name="Transcript" path="/v1/transcript" price="1,50 € / 1K" link="/product/transcript" color="red" />
                        <ApiCard name="Answer" path="/v1/answer" price="0,0035 € / query" link="/product/answer" color="red" />
                        <ApiCard name="Search" path="/v1/search" price="0,001 € / req" link="/product/web-search" color="red" />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.video_intelligence.cta_bottom.title', 'Indexez votre univers vidéo')}
                    </h2>
                    <div className="w-24 h-1 bg-red-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.video_intelligence.cta_bottom.description', 'Transcripts à grande échelle, RAG vidéo, monitoring de concurrents YouTube. 2€ de crédits offerts.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.video_intelligence.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function StepCard({ num, title, desc, icon, color }: any) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className={`mb-6 p-3 bg-${color}-500/10 inline-block transition-transform hover:scale-110`}>{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}

function ApiCard({ name, path, price, link, color }: any) {
    return (
        <Link to={link} className={`block p-6 bg-[#0a0a0f] border border-white/10 hover:border-${color}-500/40 transition-all group`}>
            <div className="flex items-center justify-between mb-3">
                <span className={`text-${color}-400 font-black uppercase`}>{name}</span>
                <ArrowRight className={`w-4 h-4 text-gray-500 group-hover:text-${color}-400 transition-colors`} />
            </div>
            <div className="text-xs font-mono text-gray-500 mb-2">{path}</div>
            <div className="text-sm text-gray-400">{price}</div>
        </Link>
    );
}
