import { Link } from 'react-router-dom';
import { ArrowRight, FileText, ScanLine, Brain, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function DocumentAIPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-emerald-500/30 selection:text-emerald-200 text-white">
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs tracking-wider mb-8 uppercase">
                        <FileText className="w-3 h-3" />
                        {t('use_cases.document_ai.hero.badge', 'DOCUMENT AI')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.document_ai.hero.title', 'PDFs, contrats, rapports → markdown RAG-ready')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.document_ai.hero.description', 'Parsez PDF, Word, Excel, PowerPoint, HTML. Tables préservées, OCR auto sur scans. Construisez une knowledge base interrogeable en quelques heures, pas semaines.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.document_ai.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/product/documents" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.document_ai.hero.cta_docs', 'VOIR L\'API')} ]
                        </Link>
                    </div>
                </div>
            </section>

            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.document_ai.pipeline.title', 'Pipeline document → knowledge base')}
                    </h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <StepCard
                            num="01"
                            color="emerald"
                            title={t('use_cases.document_ai.pipeline.steps.parse.title', 'Parser')}
                            desc={t('use_cases.document_ai.pipeline.steps.parse.desc', '7 formats supportés. Tables → markdown grids. OCR transparent sur PDFs scannés.')}
                            icon={<Layers className="text-emerald-400" />}
                        />
                        <StepCard
                            num="02"
                            color="emerald"
                            title={t('use_cases.document_ai.pipeline.steps.ocr.title', 'OCR')}
                            desc={t('use_cases.document_ai.pipeline.steps.ocr.desc', 'Reconnaissance auto sur images & scans. Pas de config, pas de cluster GPU à gérer côté client.')}
                            icon={<ScanLine className="text-emerald-400" />}
                        />
                        <StepCard
                            num="03"
                            color="emerald"
                            title={t('use_cases.document_ai.pipeline.steps.answer.title', 'Interroger')}
                            desc={t('use_cases.document_ai.pipeline.steps.answer.desc', 'API answer avec citations sur les chunks documents. Audit trail complet, source verifiable.')}
                            icon={<Brain className="text-emerald-400" />}
                        />
                    </div>
                </div>
            </section>

            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-emerald-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.document_ai.apis.title', '2 APIs pour un RAG documentaire complet')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                        <ApiCard name="Documents" path="/v1/documents" price="$0,002 / page · OCR inclus" link="/product/documents" color="emerald" />
                        <ApiCard name="Answer" path="/v1/answer" price="0,0035 € / query · citations" link="/product/answer" color="emerald" />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.document_ai.cta_bottom.title', 'Votre RAG documentaire en production')}
                    </h2>
                    <div className="w-24 h-1 bg-emerald-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.document_ai.cta_bottom.description', 'PDF, Office, OCR — un seul endpoint. Markdown propre prêt pour vos embeddings. 2€ offerts.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.document_ai.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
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
