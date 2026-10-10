import { Copy, Zap, ArrowRight, GitCompare, Clock, AlertTriangle, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { DiffPlayground } from '../../components/products/playgrounds';

export function DiffPage() {
    const { t } = useTranslation();

    const cardCls = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-orange-500/30 selection:text-orange-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-orange-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400 text-xs tracking-wider mb-8">
                            <GitCompare className="w-3 h-3" />
                            {t('products.diff.hero.badge', 'CONTENT DIFF · SNAPSHOT')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.diff.hero.line1', 'COMPARE 2 SNAPSHOTS')}</span>
                            <span className="block">{t('products.diff.hero.line2', 'TEXTE · LIENS · METADATA')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.diff.hero.description',
                                "Snapshot une URL, compare-la à une version précédente (URL ou markdown raw). Retourne : text_diff, links_added/removed, metadata_changes, word_count_delta, status (changed/unchanged).")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.diff.hero.features.dual', 'URL vs URL ou vs texte')} />
                            <FeatureCheck text={t('products.diff.hero.features.struct', 'Diff structurel + textuel')} />
                            <FeatureCheck text={t('products.diff.hero.features.links', 'Links added / removed')} />
                            <FeatureCheck text={t('products.diff.hero.features.fast', 'Aucun stockage requis')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-orange-600 hover:bg-orange-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:shadow-[0_0_40px_rgba(249,115,22,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.diff.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-border-strong)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.diff.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><GitCompare className="w-4 h-4 text-orange-500" /> {t('products.diff.price_banner.tier', 'tier 1 HTTP diff')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.diff.price_banner.price', '€0.004 / diff')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.diff.price_banner.algo', 'readability + jaccard text + link set delta')}</span>
                </div>
            </div>

            {/* Live playground */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.diff.playground.kicker', 'LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.diff.playground.title', 'Try it live, no account needed')}</h2>
                    </div>
                    <DiffPlayground />
                </div>
            </section>

            {/* Example */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.diff.demo.kicker', 'EXAMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.diff.demo.title', 'POST /v1/diff')}</h2>
                    </div>
                    <div className={`max-w-4xl mx-auto border overflow-hidden hover:border-orange-500/30 transition-colors ${cardCls}`}>
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">diff.sh</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <pre className="p-6 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{CURL_EXAMPLE}</pre>
                    </div>
                </div>
            </section>

            {/* Use cases */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.diff.usecases.kicker', 'USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.diff.usecases.title', '3 patterns')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Clock className="text-orange-400 w-6 h-6" />} title={t('products.diff.usecases.compete.title', 'Veille concurrentielle')} desc={t('products.diff.usecases.compete.desc', "Snapshot J — snapshot J+30. Détecte changement de pricing, nouvelle feature, modif landing. Ratio signal / bruit clean.")} />
                        <UseCaseCard icon={<AlertTriangle className="text-orange-400 w-6 h-6" />} title={t('products.diff.usecases.detect.title', 'Détection de modification')} desc={t('products.diff.usecases.detect.desc', "Compliance / brand monitoring : alerte si un partenaire / fournisseur change ses CGV, TOS, mentions légales.")} />
                        <UseCaseCard icon={<GitCompare className="text-orange-400 w-6 h-6" />} title={t('products.diff.usecases.qa.title', 'QA staging vs prod')} desc={t('products.diff.usecases.qa.desc', "Compare ton URL staging à la prod. Diff structurel détecte les régressions de contenu ou de balisage SEO.")} />
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.diff.bottom_cta.title', 'Snapshot, compare, agis.')}
                    </h2>
                    <div className="w-24 h-1 bg-orange-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-[var(--ra-accent)] text-black font-black text-xl hover:opacity-80 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.diff.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-orange-500/10 text-orange-500 border border-orange-500/20 group-hover:bg-orange-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-orange-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

const CURL_EXAMPLE = `curl -X POST "https://api.rootaccess.ai/v1/diff" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://example.com/pricing",
    "previous_url": "https://web.archive.org/web/20250101/https://example.com/pricing"
  }'

# Response :
# { "status": "Changed", "text_diff": "...", "links_added": [{...}],
#   "links_removed": [{...}], "metadata_changes": [...], "word_count_delta": +47,
#   "current_markdown": "..." }`;

export default DiffPage;
