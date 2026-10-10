import { Copy, Zap, ArrowRight, FileText, Database, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { DocumentsPlayground } from '../../components/products/playgrounds';

/**
 * Page produit /product/documents — Document extraction API.
 *
 * Endpoint : GET /v1/documents?url=...&format=...
 * Extract text/markdown/structured data from PDFs, HTML, Office docs.
 *
 * Esthétique : emerald accent (≠ amber Maps, cyan WebSearch).
 */
export function DocumentsPage() {
    const { t } = useTranslation();
    const curlExample = `${t('products.documents.curl.comment_pdf')}
curl "https://api.rootaccess.ai/v1/documents?url=https://example.com/report.pdf&format=markdown" \\
  -H "Authorization: Bearer $TOKEN"

${t('products.documents.curl.comment_word')}
curl "https://api.rootaccess.ai/v1/documents?url=https://example.com/contract.docx&format=markdown&preserve_tables=true" \\
  -H "Authorization: Bearer $TOKEN"

${t('products.documents.curl.comment_html')}
curl "https://api.rootaccess.ai/v1/documents?url=https://blog.example.com/post&format=text" \\
  -H "Authorization: Bearer $TOKEN"`;
    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-emerald-500/30 selection:text-emerald-200">

            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs tracking-wider mb-8">
                            <FileText className="w-3 h-3" />
                            {t('products.documents.hero.badge', 'EXTRACTION PDF / OFFICE / HTML')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.documents.hero.line1', 'DOCUMENTS EN')}</span>
                            <span className="block">{t('products.documents.hero.line2', 'TEXTE STRUCTURÉ')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.documents.hero.description',
                                "Parse PDF, Word, Excel, PowerPoint, HTML et texte brut. Markdown propre prêt pour ingestion RAG. Tableaux préservés, sections extraites, sans bruit de rendu.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.documents.hero.features.pdf_table')} />
                            <FeatureCheck text={t('products.documents.hero.features.ocr')} />
                            <FeatureCheck text={t('products.documents.hero.features.rag_ready')} />
                            <FeatureCheck text={t('products.documents.hero.features.max_size')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:shadow-[0_0_40px_rgba(16,185,129,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.documents.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.documents.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><FileText className="w-4 h-4 text-emerald-500" /> {t('products.documents.tagline.per')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.documents.tagline.price')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.documents.tagline.meta')}</span>
                </div>
            </div>

            {/* Live playground — design terminal partagé */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-emerald-500 mb-2 tracking-[0.2em] uppercase">{t('products.documents.demo.kicker')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.documents.demo.title')}</h2>
                    </div>
                    <DocumentsPlayground />
                </div>
            </section>

            {/* Curl demo */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-emerald-500 mb-2 tracking-[0.2em] uppercase">{t('products.documents.curl.kicker')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.documents.curl.title')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] rounded-none overflow-hidden hover:border-emerald-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">documents.sh</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <pre className="p-6 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{curlExample}</pre>
                        <div className="px-6 py-3 bg-emerald-900/5 border-t border-emerald-500/10 text-center">
                            <p className="text-xs text-emerald-400/80">{t('products.documents.curl.comment')}</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Supported formats grid */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-emerald-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.documents.formats.section', 'FORMATS SUPPORTÉS')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.documents.formats.title', '7 formats · 1 endpoint')}</h2>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto">
                        {['pdf', 'docx', 'xlsx', 'pptx', 'html', 'md', 'txt', 'csv'].map((key) => (
                            <div key={key} className="p-6 bg-white/5 border border-[var(--ra-border)] hover:border-emerald-500/30 transition-colors text-center group">
                                <div className="text-2xl font-black text-emerald-500 mb-2 uppercase">{key}</div>
                                <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed">{t(`products.documents.formats.${key}`)}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Response schema */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-8">
                        <div className="text-xs font-bold text-emerald-500 mb-2 tracking-[0.2em] uppercase">{t('products.documents.schema.kicker')}</div>
                    </div>
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Database className="text-emerald-500" /> {t('products.documents.schema.title')}
                    </h2>
                    <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto">
                        <pre>{RESPONSE_SCHEMA}</pre>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-12 uppercase">{t('products.documents.pricing.title', 'Tarif par page')}</h2>
                    <div className="p-12 border-2 border-emerald-500 bg-emerald-500/5">
                        <div className="text-6xl font-black text-[var(--ra-fg-0)] mb-2">$0,002</div>
                        <div className="text-sm text-emerald-400 uppercase tracking-widest mb-8">/ page extraite</div>
                        <ul className="space-y-3 text-sm text-[var(--ra-fg-1)] text-left max-w-md mx-auto">
                            {['pdf_pages', 'excel_sheet', 'html_md_txt', 'ocr_included', 'max_size'].map((key) => (
                                <li key={key} className="flex items-start gap-2">
                                    <Check className="w-4 h-4 text-emerald-500 mt-0.5" />
                                    <span>{t(`products.documents.pricing.${key}`)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.documents.bottom_cta.title', 'Construis une base de connaissances, vite.')}
                    </h2>
                    <div className="w-24 h-1 bg-emerald-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.documents.bottom_cta.description', 'Ingère contrats, rapports, manuels, politiques — récupère du markdown propre prêt pour indexation vectorielle ou chat LLM.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.documents.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const RESPONSE_SCHEMA = `{
  "url":         "https://example.com/report.pdf",
  "format":      "markdown",
  "mime_type":   "application/pdf",
  "content":     "# Annual Report 2025\\n\\n## Executive Summary\\n\\n...",
  "metadata": {
    "pages":      42,
    "title":      "Annual Report 2025",
    "author":     "Acme Corp",
    "created":    "2025-03-15",
    "language":   "en"
  },
  "tables_count":   8,
  "images_count":   23,
  "token_count":    14820,
  "latency_ms":     2340,
  "cost":           0.084
}`;
