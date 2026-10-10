import { Copy, Zap, ArrowRight, Layers, RefreshCw, Database, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { BatchPlayground } from '../../components/products/playgrounds';

/**
 * Page produit /product/batch — Batch Scraping API.
 * Endpoint : POST /v1/batch { urls[], format? } — 1 call, N URLs parallèles.
 * Esthétique : cyan (parallélisme / pipelines).
 */
export function BatchPage() {
    const { t } = useTranslation();

    const curlExample = `curl -X POST "https://api.rootaccess.ai/v1/batch" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "urls": [
      "https://news.ycombinator.com",
      "https://lobste.rs",
      "https://hckrnews.com"
    ],
    "format": "markdown"
  }'

# ${t('products.batch.curl.response', 'Response:')}
# { "total": 3, "successful": 3, "total_latency_ms": 1842, "cost": 0.006,
#   "pages": [ { "url": "...", "ok": true, "title": "...", "content": "..." },
#              { "url": "...", "ok": true, ... },
#              { "url": "...", "ok": false, "error": "timeout" } ] }`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-cyan-500/30 selection:text-cyan-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-xs tracking-wider mb-8">
                            <Layers className="w-3 h-3" />
                            {t('products.batch.hero.badge', 'BATCH SCRAPE · PARALLÈLE · 1 APPEL')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.batch.hero.line1', 'SCRAPE 50 URLS')}</span>
                            <span className="block">{t('products.batch.hero.line2', 'EN UN SEUL APPEL')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.batch.hero.description',
                                "Pipe 50 URLs en une seule requête, exécution parallèle côté serveur, retry 429/5xx intégré, retour groupé par URL avec succès/échec/contenu/timing. Réduit la latence vs 50 appels séquentiels par 10× sans gérer la concurrence côté client.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.batch.hero.features.parallel', 'Parallélisme serveur 5+')} />
                            <FeatureCheck text={t('products.batch.hero.features.retry', 'Retry 429/5xx auto')} />
                            <FeatureCheck text={t('products.batch.hero.features.payg', 'Facturé seulement succès')} />
                            <FeatureCheck text={t('products.batch.hero.features.formats', 'Markdown / Text / HTML')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_40px_rgba(6,182,212,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.batch.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.batch.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Layers className="w-4 h-4 text-cyan-500" /> {t('products.batch.tagline.per')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.batch.tagline.price')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.batch.tagline.meta')}</span>
                </div>
            </div>

            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.batch.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.batch.playground.title')}</h2>
                        <p className="text-sm text-[var(--ra-fg-2)] mt-3">
                            {t('products.batch.playground.blurb')}
                        </p>
                    </div>
                    <BatchPlayground />
                </div>
            </section>

            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.batch.demo.kicker', '/// EXEMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.batch.demo.title', 'POST /v1/batch')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-cyan-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">batch.sh</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <pre className="p-6 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{curlExample}</pre>
                    </div>
                </div>
            </section>

            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.batch.usecases.kicker', '/// CAS D\'USAGE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.batch.usecases.title', '3 cas d\'usage')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Database className="text-cyan-400 w-6 h-6" />} title={t('products.batch.usecases.serp.title', 'Hydratation SERP')} desc={t('products.batch.usecases.serp.desc', "Après /v1/search, pipe les 20 meilleures URLs dans /v1/batch pour récupérer tout le contenu d'un coup. Économise 19 RTT.")} />
                        <UseCaseCard icon={<RefreshCw className="text-cyan-400 w-6 h-6" />} title={t('products.batch.usecases.refresh.title', 'Refresh corpus')} desc={t('products.batch.usecases.refresh.desc', "Re-scrape périodiquement N URLs d'un corpus indexé. Plus simple qu'un job worker, retour immédiat, dedup intégré.")} />
                        <UseCaseCard icon={<Layers className="text-cyan-400 w-6 h-6" />} title={t('products.batch.usecases.compare.title', 'Comparaison rapide')} desc={t('products.batch.usecases.compare.desc', "Compare 10-50 fiches produit / articles / docs en parallèle. Idéal pour data extraction multi-source.")} />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.batch.bottom_cta.title', '10× moins de RTT. Même prix.')}
                    </h2>
                    <div className="w-24 h-1 bg-cyan-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.batch.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-cyan-500/10 text-cyan-500 border border-cyan-500/20 group-hover:bg-cyan-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-cyan-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

export default BatchPage;
