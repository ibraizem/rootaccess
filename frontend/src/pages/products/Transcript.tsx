import { Copy, Zap, ArrowRight, Mic, Globe2, Database, Check, Languages } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { TranscriptPlayground } from '../../components/products/playgrounds';

export function TranscriptPage() {
    const { t } = useTranslation();

    const curlExample = `curl -X POST "https://rootaccess.io/v1/transcript" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    "lang": "en"
  }'

# ${t('products.transcript.curl.response', 'Response:')} {
#   "video_id":    "kOedG3qA4Hk",
#   "title":       "Rust in 100 Seconds",
#   "channel":     "Fireship",
#   "duration_sec": 108,
#   "language":    "en",
#   "transcript": [
#     { "start": 0.0, "text": "Rust is a multi-paradigm..." },
#     { "start": 5.2, "text": "It was designed by..."   }
#   ],
#   "full_text":      "Rust is a multi-paradigm...",
#   "segment_count":  42,
#   "latency_ms":     1240
# }`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-red-500/30 selection:text-red-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-red-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-red-500/30 bg-red-500/10 text-red-400 text-xs tracking-wider mb-8">
                            <Mic className="w-3 h-3" />
                            {t('products.transcript.hero.badge', 'TRANSCRIPT VIDÉO · POST /v1/transcript')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.transcript.hero.line1', 'VIDÉO → TEXTE STRUCTURÉ')}</span>
                            <span className="block">{t('products.transcript.hero.line2', 'AVEC TIMESTAMPS')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.transcript.hero.description',
                                "Transcript YouTube, Dailymotion, Vimeo et autres plateformes vidéo en un appel HTTP. Pas de clé YouTube Data API, pas de quota par vidéo, pas de binaire headless. Captions auto-générées + user-provided, multi-langue, timestamps par segment.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.transcript.hero.features.no_key', 'Sans clé YouTube API')} />
                            <FeatureCheck text={t('products.transcript.hero.features.timestamps', 'Timestamps par segment')} />
                            <FeatureCheck text={t('products.transcript.hero.features.multilang', 'Multi-langue')} />
                            <FeatureCheck text={t('products.transcript.hero.features.failsafe', 'Échec = non facturé')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:shadow-[0_0_40px_rgba(239,68,68,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.transcript.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs/transcript" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.transcript.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Mic className="w-4 h-4 text-red-500" /> {t('products.transcript.tagline.per')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.transcript.tagline.price')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.transcript.tagline.meta')}</span>
                </div>
            </div>

            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-red-500 mb-2 tracking-[0.2em] uppercase">{t('products.transcript.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.transcript.playground.title')}</h2>
                    </div>
                    <TranscriptPlayground />
                </div>
            </section>

            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-red-500 mb-2 tracking-[0.2em] uppercase">{t('products.transcript.demo.kicker', '/// EXEMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.transcript.demo.title', 'POST /v1/transcript')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-red-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">transcript.sh</span>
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
                        <div className="text-xs font-bold text-red-500 mb-2 tracking-[0.2em] uppercase">{t('products.transcript.usecases.kicker', '/// CAS D\'USAGE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.transcript.usecases.title', '3 cas d\'usage')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Database className="text-red-400 w-6 h-6" />} title={t('products.transcript.usecases.rag.title', 'Video → RAG')} desc={t('products.transcript.usecases.rag.desc', "Index toutes les vidéos d'une chaîne dans pgvector. Chaque segment porte son timestamp — les citations deep-link dans la vidéo source.")} />
                        <UseCaseCard icon={<Globe2 className="text-red-400 w-6 h-6" />} title={t('products.transcript.usecases.summary.title', 'Résumé automatique')} desc={t('products.transcript.usecases.summary.desc', "Pipe full_text dans /v1/answer avec un system prompt pour highlights, TL;DR, ou résumé chapitré avec timestamps.")} />
                        <UseCaseCard icon={<Languages className="text-red-400 w-6 h-6" />} title={t('products.transcript.usecases.translate.title', 'Sous-titrage multilingue')} desc={t('products.transcript.usecases.translate.desc', "Chaîne transcript + /v1/translate pour produire les sous-titres dans 30 langues d'une vidéo originale en anglais.")} />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.transcript.bottom_cta.title', 'Une vidéo. Un appel. Un transcript structuré.')}
                    </h2>
                    <div className="w-24 h-1 bg-red-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.transcript.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-red-500/10 text-red-500 border border-red-500/20 group-hover:bg-red-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-red-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

export default TranscriptPage;
