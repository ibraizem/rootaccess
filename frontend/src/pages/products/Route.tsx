import { Copy, Zap, ArrowRight, GitBranch, Cpu, Filter, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { RoutePlayground } from '../../components/products/playgrounds';

export function RoutePage() {
    const { t } = useTranslation();

    const cardCls = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

    const curlExample = `${t('products.route.curl.request', 'Request:')}
curl -X POST "https://api.rootaccess.ai/v1/route" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "${t('products.route.curl.request_desc', 'Find Michelin-starred restaurants in Paris 11')}",
    "candidates": [
      { "id": "search",  "desc": "${t('products.route.curl.candidates_search', 'general web search')}" },
      { "id": "maps",    "desc": "${t('products.route.curl.candidates_maps', 'google maps POIs by query + location')}" },
      { "id": "answer",  "desc": "${t('products.route.curl.candidates_answer', 'rag + llm structured answer')}" }
    ]
  }'

# ${t('products.route.curl.response', 'Response:')} { "pick": "maps", "confidence": 0.94, "threshold": 0.5, "all_scores": [...] }`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-purple-500/30 selection:text-purple-200">

            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs tracking-wider mb-8">
                            <GitBranch className="w-3 h-3" />
                            {t('products.route.hero.badge', "CLASSIFIEUR D'INTENT + ROUTER")}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.route.hero.line1', 'ROUTE TES QUERIES')}</span>
                            <span className="block">{t('products.route.hero.line2', 'AVANT LES APPELS LLM')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.route.hero.description',
                                "Classifie une query utilisateur (search, scrape, answer, custom) et route vers la bonne API. Réduit la facture LLM de 60% sur les queries simples. À utiliser comme AI gateway en amont de tes agents.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.route.hero.features.latency', 'Classification sub-100ms')} />
                            <FeatureCheck text={t('products.route.hero.features.candidates', 'Candidats personnalisables')} />
                            <FeatureCheck text={t('products.route.hero.features.scores', 'Scores de confiance')} />
                            <FeatureCheck text={t('products.route.hero.features.no_llm', 'Sans LLM')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(168,85,247,0.4)] hover:shadow-[0_0_40px_rgba(168,85,247,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.route.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-border-strong)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.route.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><GitBranch className="w-4 h-4 text-purple-500" /> {t('products.route.tagline.per', 'par classify')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.route.tagline.price', '$0,0001 / call')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.route.tagline.meta', 'latence <100ms · embeddings-based · cached')}</span>
                </div>
            </div>

            {/* Live playground */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.route.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.route.playground.title', 'Essaye sans compte')}</h2>
                    </div>
                    <RoutePlayground />
                </div>
            </section>

            {/* Demo / Curl example */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.route.demo.kicker', '/// COMMENT ÇA MARCHE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.route.demo.title', 'Envoie une query, récupère la meilleure route')}</h2>
                    </div>
                    <div className={`max-w-4xl mx-auto border overflow-hidden hover:border-purple-500/30 transition-colors ${cardCls}`}>
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">route.sh</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <pre className="p-6 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{curlExample}</pre>
                    </div>
                </div>
            </section>

            {/* Use cases */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.route.usecases.kicker', '/// CAS D\'USAGE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.route.usecases.title', '3 patterns')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard
                            icon={<Cpu className="text-purple-400 w-6 h-6" />}
                            title={t('products.route.usecases.gateway.title', 'Passerelle IA')}
                            desc={t('products.route.usecases.gateway.desc',
                                "En amont de tes appels LLM — route les queries simples vers du déterministe (cache, regex, KV lookup). Réduit la facture LLM de 40-60%.")}
                        />
                        <UseCaseCard
                            icon={<Filter className="text-purple-400 w-6 h-6" />}
                            title={t('products.route.usecases.multitool.title', 'Agent multi-tools')}
                            desc={t('products.route.usecases.multitool.desc',
                                "Ton agent a 15+ tools ? /v1/route choisit le bon en 50ms au lieu d'un function-call LLM à chaque tour.")}
                        />
                        <UseCaseCard
                            icon={<GitBranch className="text-purple-400 w-6 h-6" />}
                            title={t('products.route.usecases.triage.title', "Triage d'intent")}
                            desc={t('products.route.usecases.triage.desc',
                                "Chatbot support — route auto entre billing / technique / sales sans passer par un LLM full-context.")}
                        />
                    </div>
                </div>
            </section>

            {/* Schema */}
            <section className="ra-section">
                <div className="max-w-5xl mx-auto">
                    <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.route.schema.kicker', '/// SCHÉMA DE RÉPONSE')}</div>
                    <h2 className="text-2xl font-black mb-8 text-[var(--ra-fg-0)] uppercase">{t('products.route.schema.title', 'Schéma de réponse')}</h2>
                    <div className={`border p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto ${cardCls}`}>
                        <pre>{RESPONSE_SCHEMA}</pre>
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.route.bottom_cta.title', 'Routing plus intelligent, factures réduites.')}
                    </h2>
                    <div className="w-24 h-1 bg-purple-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.route.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-purple-500/10 text-purple-500 border border-purple-500/20 group-hover:bg-purple-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-purple-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

const RESPONSE_SCHEMA = `{
  "pick":        "maps",
  "confidence":  0.94,
  "threshold":   0.5,
  "all_scores": [
    { "id": "maps",    "score": 0.94 },
    { "id": "search",  "score": 0.41 },
    { "id": "answer",  "score": 0.28 }
  ],
  "latency_ms":  47,
  "cost":        0.0001
}`;

export default RoutePage;
