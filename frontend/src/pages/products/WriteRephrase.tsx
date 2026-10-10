import { Zap, PenLine, Edit3, Check, Wand2, Database, Layers, Sparkles, GitBranch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { RephrasePlayground } from '../../components/products/playgrounds';

/**
 * Page produit publique `/product/write` — Combine Write + Rephrase.
 * 
 * Couvre :
 * - Write : correction grammaire + style + ton
 * - Rephrase : reformulation contextuelle + simplification + condensation
 * 
 * Endpoint unique : POST /v1/rephrase (avec param `mode` pour différencier)
 * Esthétique : accent saffron (write) + rose (rephrase) = orange
 */
export function WriteRephrasePage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-orange-500/30 selection:text-orange-200">

            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-orange-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400 text-xs tracking-wider mb-8">
                            <PenLine className="w-3 h-3" />
                            <Edit3 className="w-3 h-3" />
                            {t('products.write_rephrase.hero.badge', 'WRITE & REPHRASE API')}
                            <span className="px-1.5 py-0.5 bg-orange-500/20 text-orange-300 text-[10px] rounded">SSE</span>
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.write_rephrase.hero.line1', 'GRAMMAR · STYLE · TONE')}</span>
                            <span className="block">{t('products.write_rephrase.hero.line2', 'PARAPHRASE · SIMPLIFY · CONDENSE')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.write_rephrase.hero.description',
                                "Corrige la grammaire, ajuste le style (academic, business, casual, simple, concise) et le ton. Reformule avec 6 styles × 5 tons. Traduction + réécriture en une passe. Streaming SSE, batch jusqu'à 50, cache 24h.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.write_rephrase.hero.features.grammar', 'Grammaire + fluidité')} />
                            <FeatureCheck text={t('products.write_rephrase.hero.features.styles', '6 styles × 5 tons')} />
                            <FeatureCheck text={t('products.write_rephrase.hero.features.translate', 'Traduit + réécrit')} />
                            <FeatureCheck text={t('products.write_rephrase.hero.features.streaming', 'Streaming SSE')} />
                            <FeatureCheck text={t('products.write_rephrase.hero.features.batch', 'Batch jusqu\'à 50')} />
                            <FeatureCheck text={t('products.write_rephrase.hero.features.cache', 'Cache 24h gratuit')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-orange-500 hover:bg-orange-400 text-black font-black text-lg transition-all shadow-[0_0_20px_rgba(245,158,11,0.4)] hover:shadow-[0_0_40px_rgba(245,158,11,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.write_rephrase.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs/rephrase" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.write_rephrase.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono">
                        <span className="flex items-center gap-2 uppercase tracking-wider text-[var(--ra-fg-2)]">
                            <Zap className="w-4 h-4 text-orange-500" /> {t('products.write_rephrase.tagline.per', 'RootAccess Write & Rephrase')}
                        </span>
                        <span className="text-[var(--ra-fg-0)] font-bold text-lg">{t('products.write_rephrase.tagline.price', '$0.005 / 1k chars')}</span>
                        <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                        <span className="text-[var(--ra-fg-3)] line-through text-xs uppercase tracking-wider">{t('products.write_rephrase.tagline.competitor', 'DeepL Write · $0.02 / 1k chars')}</span>
                        <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                        <span className="text-[var(--ra-fg-3)] text-xs uppercase tracking-wider">{t('products.write_rephrase.tagline.value', '4× cheaper · no subscription')}</span>
                </div>
            </div>

            {/* Features Comparison */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">{t('products.write_rephrase.comparison.kicker', '/// COMPARISON')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.write_rephrase.comparison.title', 'WRITE VS REPHRASE')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-6">
                        {/* Write */}
                        <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6">
                            <h3 className="text-xl font-bold text-[var(--ra-fg-0)] mb-4">Write</h3>
                            <p className="text-[var(--ra-fg-2)] mb-4">{t('products.write_rephrase.comparison.write.desc', 'Fix and adapt existing style/tone')}</p>
                            <ul className="space-y-2 text-sm">
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.write.grammar', 'Corrige la grammaire')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.write.style', 'Ajuste le style (6 options)')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.write.tone', 'Ajuste le ton (5 options)')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.write.keep', 'Conserve le sens original')}</li>
                            </ul>
                        </div>
                        
                        {/* Rephrase */}
                        <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6">
                            <h3 className="text-xl font-bold text-[var(--ra-fg-0)] mb-4">Rephrase</h3>
                            <p className="text-[var(--ra-fg-2)] mb-4">{t('products.write_rephrase.comparison.rephrase.desc', 'Complete text reformulation')}</p>
                            <ul className="space-y-2 text-sm">
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.rephrase.paraphrase', 'Paraphrase le texte')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.rephrase.simplify', 'Simplifie le langage')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.rephrase.condense', 'Condense le contenu')}</li>
                                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {t('products.write_rephrase.comparison.rephrase.adapt', 'Adapte au public cible')}</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            {/* Live playground */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">{t('products.write_rephrase.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">
                            {t('products.write_rephrase.playground.title', 'Essaye sans compte')}
                        </h2>
                    </div>
                    <RephrasePlayground />
                </div>
            </section>

            {/* Example */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">{t('products.write_rephrase.example.kicker', '/// EXAMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.write_rephrase.example.title', 'POST /v1/rephrase')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-orange-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <code className="text-orange-400 text-sm">POST /v1/rephrase</code>
                            <span className="text-xs text-[var(--ra-fg-3)]">v2.0</span>
                        </div>
                        <pre className="p-6 text-sm text-[var(--ra-fg-1)] overflow-x-auto">{`{
  "text": "The quick brown fox jumps over the lazy dog",
  "mode": "rephrase", // ou "write" pour correction
  "style": "business",
  "tone": "confident",
  "lang": "en"
}`}</pre>
                    </div>
                    <div className="mt-6 text-center">
                        <p className="text-[var(--ra-fg-3)] text-sm">
                            {t('products.write_rephrase.example.note', 'Utilise mode="write" pour la correction, mode="rephrase" (défaut) pour la reformulation')}
                        </p>
                    </div>
                </div>
            </section>

            {/* Use Cases */}
            <section className="ra-section bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-orange-500 mb-2 tracking-[0.2em] uppercase">{t('products.write_rephrase.usecases.kicker', '/// USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.write_rephrase.usecases.title', 'CAS D\'USAGE')}</h2>
                    </div>
                    <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-4">
                        {[
                            { icon: <Wand2 className="w-5 h-5" />, title: t('products.write_rephrase.usecases.blogging.title', 'Blogging'), desc: t('products.write_rephrase.usecases.blogging.desc', 'Articles optimisés SEO, style unique') },
                            { icon: <Database className="w-5 h-5" />, title: t('products.write_rephrase.usecases.kb.title', 'Base de connaissances'), desc: t('products.write_rephrase.usecases.kb.desc', 'Documentation technique claire') },
                            { icon: <Layers className="w-5 h-5" />, title: t('products.write_rephrase.usecases.multilingual.title', 'Multilingue'), desc: t('products.write_rephrase.usecases.multilingual.desc', 'Adaptation culturelle + traduction') },
                            { icon: <Sparkles className="w-5 h-5" />, title: t('products.write_rephrase.usecases.marketing.title', 'Marketing'), desc: t('products.write_rephrase.usecases.marketing.desc', 'Copies percutantes, A/B testing') },
                            { icon: <GitBranch className="w-5 h-5" />, title: t('products.write_rephrase.usecases.integration.title', 'Intégration'), desc: t('products.write_rephrase.usecases.integration.desc', 'Pipeline automatisé, batch') },
                        ].map((item, i) => (
                            <div key={i} className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-4 flex items-start gap-3">
                                <span className="text-orange-500 mt-0.5">{item.icon}</span>
                                <div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] text-sm">{item.title}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-xs mt-1">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}

// Partagé avec Rephrase.tsx
function FeatureCheck({ text }: { text: string }) {
    return (
        <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-500" />
            <span>{text}</span>
        </div>
    );
}

export default WriteRephrasePage;
