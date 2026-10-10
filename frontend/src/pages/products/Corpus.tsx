import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Database, BookOpen, Split, Search, Trash2, Plus, Check, Layers, Brain, FileText } from 'lucide-react';
import { CorpusPlayground } from '../../components/products/playgrounds';

export function CorpusPage() {
    const { t } = useTranslation();

    const cardCls = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)] rounded-xl';
    const cardTitleCls = 'font-bold text-[var(--ra-fg-0)] text-xl mb-2';
    const cardDescCls = 'text-[var(--ra-fg-2)] text-sm mb-4';
    const cardLabelCls = 'text-[var(--ra-fg-3)] text-xs mt-1';

    const integrationCode = `${t('products.corpus.integration.comment1', '// 1. Create a corpus')}
POST /v1/corpus
{
  "name": "${t('products.corpus.integration.param_name', 'My knowledge base')}",
  "description": "${t('products.corpus.integration.param_desc', 'Product documentation')}"
}

${t('products.corpus.integration.comment2', '// 2. Add a document')}
POST /v1/corpus/{corpus_id}/documents
{
  "url": "https://example.com/doc.pdf"
  // or "text": "My content..."
  // or "file": base64
}

${t('products.corpus.integration.comment3', '// 3. The document is automatically:')}
//    - ${t('products.corpus.integration.step1', 'Downloaded/extracted')}
//    - ${t('products.corpus.integration.step2', 'Split into chunks')}
//    - ${t('products.corpus.integration.step3', 'Vectorized (proprietary model)')}
//    - ${t('products.corpus.integration.step4', 'Indexed for search')}

${t('products.corpus.integration.comment4', '// 4. Search the corpus')}
POST /v1/corpus/{corpus_id}/search
{
  "query": "${t('products.corpus.integration.query', 'What is the return policy?')}"
}`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-purple-500/30 selection:text-purple-200">
            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs tracking-wider mb-8">
                            <Database className="w-3 h-3" />
                            <Brain className="w-3 h-3" />
                            {t('products.corpus.hero.badge', 'RAG PRIVÉ · EMBEDDINGS')}
                        </div>
                        
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.corpus.hero.line1', 'VOTRE CONNAISSANCE')}</span>
                            <span className="block">{t('products.corpus.hero.line2', 'VECTORISÉE ET RECHERCHABLE')}</span>
                        </h1>
                        
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.corpus.hero.description',
                                "Stockez, vectorisez et recherchez vos documents avec des embeddings multilingues. Parfait pour les agents IA qui ont besoin d'accéder à votre base de connaissances privée.")}
                        </p>
                        
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.corpus.hero.features.vectorized', 'Documents vectorisés')} />
                            <FeatureCheck text={t('products.corpus.hero.features.multilingual', 'Embeddings multilingues')} />
                            <FeatureCheck text={t('products.corpus.hero.features.semantic', 'Recherche sémantique')} />
                            <FeatureCheck text={t('products.corpus.hero.features.chunked', 'Chunking intelligent')} />
                            <FeatureCheck text={t('products.corpus.hero.features.private', '100% privé et sécurisé')} />
                        </div>
                        
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(147,51,234,0.4)] hover:shadow-[0_0_40px_rgba(147,51,234,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.corpus.cta.start', 'CRÉER UN CORPUS')} ]
                            </Link>
                            <Link to="/docs/corpus" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-border-strong)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.corpus.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Live playground */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.corpus.playground.kicker', 'LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.corpus.playground.title', 'Try document ingestion')}</h2>
                    </div>
                    <CorpusPlayground />
                </div>
            </section>

            {/* Price Banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono">
                    <span className="flex items-center gap-2 uppercase tracking-wider text-[var(--ra-fg-2)]">
                        <Database className="w-4 h-4 text-purple-500" /> Corpus RAG
                    </span>
                    <span className="text-[var(--ra-fg-0)] font-bold text-lg">{t('products.corpus.price_banner.included', 'Included with Allax CRM')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)] text-xs uppercase tracking-wider">{t('products.corpus.price_banner.no_extra', 'No extra cost')}</span>
                </div>
            </div>

            {/* Features */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.corpus.features.kicker', 'FEATURES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.corpus.features.title', 'FULL CORPUS MANAGEMENT')}</h2>
                    </div>
                    
                    <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-6">
                        <div className={`p-6 ${cardCls}`}>
                            <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center mb-4">
                                <Plus className="w-5 h-5 text-purple-500" />
                            </div>
                            <h3 className={cardTitleCls}>{t('products.corpus.features.create.title', 'Create a Corpus')}</h3>
                            <p className={cardDescCls}>
                                {t('products.corpus.features.create.desc', 'Create a vector storage space for your documents. Each corpus is isolated and secured.')}
                            </p>
                            <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                <code className="text-purple-400 text-xs">POST /v1/corpus</code>
                                <p className={cardLabelCls}>{t('products.corpus.features.create.action', 'Creates a new corpus')}</p>
                            </div>
                        </div>
                        
                        <div className={`p-6 ${cardCls}`}>
                            <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center mb-4">
                                <BookOpen className="w-5 h-5 text-purple-500" />
                            </div>
                            <h3 className={cardTitleCls}>{t('products.corpus.features.add.title', 'Add Documents')}</h3>
                            <p className={cardDescCls}>
                                {t('products.corpus.features.add.desc', 'Add PDFs, text, or URLs. Automatic content extraction, chunking, and vectorization.')}
                            </p>
                            <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                <code className="text-purple-400 text-xs">POST /v1/corpus/:id/documents</code>
                                <p className={cardLabelCls}>{t('products.corpus.features.add.action', 'Document ingestion')}</p>
                            </div>
                        </div>
                        
                        <div className={`p-6 ${cardCls}`}>
                            <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center mb-4">
                                <Trash2 className="w-5 h-5 text-purple-500" />
                            </div>
                            <h3 className={cardTitleCls}>{t('products.corpus.features.delete.title', 'Delete a Corpus')}</h3>
                            <p className={cardDescCls}>
                                {t('products.corpus.features.delete.desc', 'Complete deletion of the corpus and all its associated documents/chunks.')}
                            </p>
                            <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                <code className="text-purple-400 text-xs">DELETE /v1/corpus/:id</code>
                                <p className={cardLabelCls}>{t('products.corpus.features.delete.action', 'Permanent deletion')}</p>
                            </div>
                        </div>
                        
                        <div className={`md:col-span-2 p-6 ${cardCls}`}>
                            <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center mb-4">
                                <Layers className="w-5 h-5 text-purple-500" />
                            </div>
                            <h3 className={cardTitleCls}>{t('products.corpus.features.list.title', 'List Corpora')}</h3>
                            <p className={cardDescCls}>
                                {t('products.corpus.features.list.desc', 'Retrieve all your corpora with their metadata (document count, size, etc.).')}
                            </p>
                            <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                <code className="text-purple-400 text-xs">GET /v1/corpus</code>
                                <p className={cardLabelCls}>{t('products.corpus.features.list.action', 'Full list with stats')}</p>
                            </div>
                        </div>
                        
                        <div className={`p-6 ${cardCls}`}>
                            <div className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center mb-4">
                                <Search className="w-5 h-5 text-purple-500" />
                            </div>
                            <h3 className={cardTitleCls}>{t('products.corpus.features.search.title', 'Search in Corpus')}</h3>
                            <p className={cardDescCls}>
                                {t('products.corpus.features.search.desc', 'Semantic search in your vectorized documents. Find the most relevant chunks.')}
                            </p>
                            <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                <code className="text-purple-400 text-xs">GET /v1/corpus/chunks/:id</code>
                                <p className={cardLabelCls}>{t('products.corpus.features.search.action', 'Retrieve a specific chunk')}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Technology */}
            <section className="ra-section bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.corpus.tech.kicker', 'TECHNOLOGY')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.corpus.tech.title', 'WHY CHOOSE OUR CORPORA?')}</h2>
                    </div>
                    
                    <div className="max-w-4xl mx-auto">
                        <div className={`p-8 ${cardCls}`}>
                            <div className="grid md:grid-cols-3 gap-6 text-center">
                                <div>
                                    <div className="w-16 h-16 bg-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Brain className="w-8 h-8 text-purple-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.corpus.tech.model.title', 'Proprietary Embeddings')}</h3>
                                    <p className={cardDescCls}>
                                        {t('products.corpus.tech.model.desc', 'State-of-the-art embedding model, multilingual, 1024 dimensions. Optimized for search.')}
                                    </p>
                                </div>
                                <div>
                                    <div className="w-16 h-16 bg-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Split className="w-8 h-8 text-purple-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.corpus.tech.chunking.title', 'Smart Chunking')}</h3>
                                    <p className={cardDescCls}>
                                        {t('products.corpus.tech.chunking.desc', 'Automatic document splitting into optimal chunks for semantic search.')}
                                    </p>
                                </div>
                                <div>
                                    <div className="w-16 h-16 bg-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <FileText className="w-8 h-8 text-purple-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.corpus.tech.multiformat.title', 'Multi-format')}</h3>
                                    <p className={cardDescCls}>
                                        {t('products.corpus.tech.multiformat.desc', 'Supports PDF, Word, plain text, Markdown, HTML, and more. Automatic extraction.')}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Integration */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.corpus.integration.kicker', 'INTEGRATION')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.corpus.integration.title', 'HOW TO USE IT')}</h2>
                    </div>
                    
                    <div className="max-w-4xl mx-auto">
                        <div className={`p-6 ${cardCls}`}>
                            <pre className="text-sm text-[var(--ra-fg-1)] overflow-x-auto">{integrationCode}</pre>
                        </div>
                    </div>
                </div>
            </section>

            {/* Use Cases */}
            <section className="ra-section bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-purple-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.corpus.usecases.kicker', 'USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.corpus.usecases.title', 'IDEAL FOR')}</h2>
                    </div>
                    
                    <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-4">
                        {[
                            { icon: <Database className="w-5 h-5" />, title: t('products.corpus.usecases.agents.title', 'AI Agents'), desc: t('products.corpus.usecases.agents.desc', 'Context for your AI assistants') },
                            { icon: <BookOpen className="w-5 h-5" />, title: t('products.corpus.usecases.docs.title', 'Documentation'), desc: t('products.corpus.usecases.docs.desc', 'Search your internal docs') },
                            { icon: <FileText className="w-5 h-5" />, title: t('products.corpus.usecases.contracts.title', 'Contracts'), desc: t('products.corpus.usecases.contracts.desc', 'Quick access to legal clauses') },
                            { icon: <Brain className="w-5 h-5" />, title: t('products.corpus.usecases.kb.title', 'Knowledge Base'), desc: t('products.corpus.usecases.kb.desc', 'Centralized knowledge base') },
                            { icon: <Search className="w-5 h-5" />, title: t('products.corpus.usecases.qa.title', 'Q&A'), desc: t('products.corpus.usecases.qa.desc', 'Internal question/answer system') },
                            { icon: <Layers className="w-5 h-5" />, title: t('products.corpus.usecases.rag.title', 'RAG Applications'), desc: t('products.corpus.usecases.rag.desc', 'For your custom RAG apps') },
                        ].map((item, i) => (
                            <div key={i} className={`p-4 flex items-start gap-3 ${cardCls}`}>
                                <span className="text-purple-500 mt-0.5">{item.icon}</span>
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

function FeatureCheck({ text }: { text: string }) {
    return (
        <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-500" />
            <span>{text}</span>
        </div>
    );
}

export default CorpusPage;
