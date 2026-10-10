import { Copy, Zap, ArrowRight, Binary, Globe2, Database, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { EmbedPlayground } from '../../components/products/playgrounds';

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

export function EmbedPage() {
    const { t } = useTranslation();
    const curlExample = `curl -X POST "https://api.rootaccess.ai/v1/embed" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "input": [
      "Comment configurer un crawler distribué ?",
      "How to set up a distributed crawler?"
    ]
  }'

${t('products.embed.curl.response', '# Response :')}
# { "object": "list", "data": [ {embedding: [...], index: 0}, ...],
#              "model": "rootaccess-embed-multilingual", "embedding_dim": 1024,
#              "usage": { "prompt_tokens": 18 } }`;
    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-purple-500/30 selection:text-purple-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs tracking-wider mb-8">
                            <Binary className="w-3 h-3" />
                            {t('products.embed.hero.badge', 'EMBEDDINGS MULTILINGUES · 1024-DIM')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.embed.hero.line1', 'EMBEDDINGS À LA DEMANDE')}</span>
                            <span className="block">{t('products.embed.hero.line2', '1024 DIMENSIONS · 100 LANGUES')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.embed.hero.description',
                                "Embeddings multilingues servis en pure Rust. Compatible OpenAI `/v1/embeddings`. Rerank, similarity, RAG, sémantique multilingue — un seul endpoint, un seul modèle, 1024 dimensions.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.embed.hero.features.multilingual', '100+ langues')} />
                            <FeatureCheck text={t('products.embed.hero.features.openai', 'Compat OpenAI')} />
                            <FeatureCheck text={t('products.embed.hero.features.batch', 'Batch jusqu\'à 100 inputs')} />
                            <FeatureCheck text={t('products.embed.hero.features.cheap', '20× moins cher')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(168,85,247,0.4)] hover:shadow-[0_0_40px_rgba(168,85,247,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.embed.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.embed.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Binary className="w-4 h-4 text-purple-500" /> {t('products.embed.tagline.per', 'bge-m3 · 1024d')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.embed.tagline.price', '€0.0001 / 1k tokens')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.embed.tagline.meta', 'l2-normalized · mean pooling · 1024-dim')}</span>
                </div>
            </div>

            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.embed.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.embed.playground.title', 'Try without an account')}</h2>
                    </div>
                    <EmbedPlayground />
                </div>
            </section>

            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.embed.demo.kicker', '/// EXAMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.embed.demo.title', 'POST /v1/embed')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-purple-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">embed.sh</span>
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
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">{t('products.embed.usecases.kicker', '/// USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.embed.usecases.title', '3 patterns')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Database className="text-purple-400 w-6 h-6" />} title={t('products.embed.usecases.rag.title', 'RAG / vector store')} desc={t('products.embed.usecases.rag.desc', "Index tes docs dans pgvector/Qdrant/Pinecone, embed la query, top-k cosine. Multilingue FR/EN/+ direct.")} />
                        <UseCaseCard icon={<Globe2 className="text-purple-400 w-6 h-6" />} title={t('products.embed.usecases.rerank.title', 'Rerank SERP')} desc={t('products.embed.usecases.rerank.desc', "Sur /v1/search ou tes propres résultats, embed query + snippets, resort par cosine. Précision RAG +30%.")} />
                        <UseCaseCard icon={<Binary className="text-purple-400 w-6 h-6" />} title={t('products.embed.usecases.dedup.title', 'Dedup sémantique')} desc={t('products.embed.usecases.dedup.desc', "Cluster N documents quasi-identiques (paraphrases, traductions) en groupes — sans LLM, embeddings only.")} />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.embed.bottom_cta.title', 'Embeddings multilingues, 20× moins cher.')}
                    </h2>
                    <div className="w-24 h-1 bg-purple-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.embed.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-purple-500/10 text-purple-500 border border-purple-500/20 group-hover:bg-purple-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-purple-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}
