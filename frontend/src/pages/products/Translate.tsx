import { useState } from 'react';
import { Copy, Zap, ArrowRight, Languages, Check, Globe, Database, Layers, GitBranch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { TranslatePlayground } from '../../components/products/playgrounds';

/**
 * Page produit publique `/product/translate`.
 *
 * Couvre le seul endpoint `POST /v1/translate` mais expose ses 3 modes :
 *   - texte unique vs batch
 *   - formality default | more | less
 *   - glossary + context
 *
 * Accent design : lime (primary RootAccess) + saffron pour l'highlight pricing.
 */

export function TranslatePage() {
    const { t } = useTranslation();
    const [tab, setTab] = useState<'simple' | 'batch' | 'glossary'>('simple');
    const CURL_EXAMPLES: Record<'simple' | 'batch' | 'glossary', string> = {
        simple: `curl -X POST "https://api.rootaccess.dev/v1/translate" \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -d '{
        "text": "Bonjour, comment allez-vous aujourd'\\''hui ?",
        "source_lang": "auto",
        "target_lang": "EN-US",
        "formality": "less"
      }'

    # Returns the translated string + char count + cost.`,

        batch: `curl -X POST "https://api.rootaccess.dev/v1/translate" \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -d '{
        "text": [
          "Welcome to our platform.",
          "Your subscription expires in 7 days.",
          "Click here to renew."
        ],
        "target_lang": "FR",
        "formality": "more"
      }'

    # Up to 50 texts per request. Translated in parallel.
    # Billed = sum of source char counts.`,

        glossary: `curl -X POST "https://api.rootaccess.dev/v1/translate" \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -d '{
        "text": "Notre nouveau produit Helix transforme le marketing.",
        "target_lang": "EN-US",
        "context": "Helix is a SaaS marketing automation product.",
        "glossary": {
          "Helix": "Helix",
          "marketing": "growth marketing"
        }
      }'

    # Glossary terms preserved verbatim, context guides disambiguation.`,
    };

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-lime-500/30 selection:text-lime-200">

            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-lime-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-lime-500/30 bg-lime-500/10 text-lime-400 text-xs tracking-wider mb-8">
                            <Languages className="w-3 h-3" />
                            {t('products.translate.hero.badge', 'TRADUCTION MULTI-LANGUES API')}
                            <span className="px-1.5 py-0.5 bg-lime-500/20 text-lime-300 text-[10px] rounded">SSE</span>
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.translate.hero.line1', '4× MOINS CHER')}</span>
                            <span className="block">{t('products.translate.hero.line2', 'QUE LES BIG TRANSLATE APIS')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.translate.hero.description',
                                "API de traduction professionnelle. Texte unique ou batch, 30+ langues principales et variantes régionales, niveau de formalité, contexte et glossaires. Facturée au caractère, sans abonnement minimum.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.translate.hero.features.langs', '30+ langues + variantes')} />
                            <FeatureCheck text={t('products.translate.hero.features.formality', 'Niveau de formalité')} />
                            <FeatureCheck text={t('products.translate.hero.features.glossary', 'Glossaires custom')} />
                            <FeatureCheck text={t('products.translate.hero.features.batch', 'Batch jusqu\'à 50')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-lime-500 hover:bg-lime-400 text-black font-black text-lg transition-all shadow-[0_0_20px_rgba(132,204,22,0.4)] hover:shadow-[0_0_40px_rgba(132,204,22,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.translate.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs/translate" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.translate.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price comparison banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono">
                    <span className="flex items-center gap-2 uppercase tracking-wider text-[var(--ra-fg-2)]">
                        <Zap className="w-4 h-4 text-lime-500" /> {t('products.translate.tagline.per', 'RootAccess Translate')}
                    </span>
                    <span className="text-[var(--ra-fg-0)] font-bold text-lg">{t('products.translate.tagline.price', '$0.005 / 1k chars')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)] line-through text-xs uppercase tracking-wider">{t('products.translate.tagline.competitor', 'DeepL Pro · $0.020 / 1k chars')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)] text-xs uppercase tracking-wider">{t('products.translate.tagline.value', 'free 24h cache · batch at no extra cost')}</span>
                </div>
            </div>

            {/* Live playground — design terminal partagé avec dashboard tools */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 mb-2 tracking-[0.2em] uppercase">{t('products.translate.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">
                            {t('products.translate.playground.title', 'Essaye sans compte')}
                        </h2>
                        <p className="text-sm text-[var(--ra-fg-2)] mt-3 max-w-2xl mx-auto">
                            {t('products.translate.playground.subtitle',
                                "Saisis n'importe quel texte. La démo streame chaque token en direct via /v1/translate/stream. Pour un usage production, prends une clé API.")}
                        </p>
                    </div>

                    <TranslatePlayground />

                    {/* Tabs curl/python/js d'origine déplacés en référence — à conserver
                        pour les devs qui veulent voir le payload exact. */}
                    <div className="mt-12 max-w-4xl mx-auto">
                        <div className="text-center mb-4">
                            <div className="text-xs font-bold text-[var(--ra-fg-3)] tracking-[0.2em] uppercase">{t('products.translate.playground.curl_kicker', '/// CURL EXAMPLES')}</div>
                        </div>
                        <div className="flex justify-center mb-4">
                            <div className="inline-flex border border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                                {(['simple', 'batch', 'glossary'] as const).map(tg => (
                                    <button
                                        key={tg}
                                        onClick={() => setTab(tg)}
                                        className={`px-5 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${tab === tg ? 'bg-lime-500 text-black' : 'text-[var(--ra-fg-2)] hover:text-[var(--ra-fg-0)]'}`}
                                    >
                                        {tg}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden">
                            <div className="flex items-center justify-between px-5 py-2 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                                <span className="text-xs text-[var(--ra-fg-3)]">translate_{tab}.sh</span>
                                <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                    <Copy className="w-3 h-3" /> COPY
                                </button>
                            </div>
                            <pre className="p-5 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{CURL_EXAMPLES[tab]}</pre>
                        </div>

                        {/* Streaming SSE section */}
                        <div className="mt-8">
                            <h3 className="text-lg font-black text-[var(--ra-fg-0)] uppercase mb-3 tracking-wide">
                                {t('products.translate.streaming_title', 'Streaming (SSE)')}
                            </h3>
                            <p className="text-sm text-[var(--ra-fg-2)] mb-4 leading-relaxed">
                                {t(
                                    'products.translate.streaming_desc',
                                    'Receive each token as it\'s translated. Ideal for long documents (>10k chars) where blocking latency hurts UX.'
                                )}
                            </p>
                            <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden">
                                <div className="flex items-center justify-between px-5 py-2 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                                    <span className="text-xs text-[var(--ra-fg-3)]">translate_stream.sh</span>
                                </div>
                                <pre className="p-5 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{`curl -N -X POST https://api.rootaccess.dev/v1/translate/stream \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text":"Lorem ipsum dolor sit amet…","source_lang":"auto","target_lang":"FR","model":"ra_rapide"}'`}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Pipeline */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-lime-500 mb-2 tracking-[0.2em] uppercase">{t('products.translate.pipeline.kicker', '/// TRANSLATION PIPELINE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.translate.pipeline.title', 'Comment ça marche')}</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <PipelineStep n="01" title={t('products.translate.pipeline.step1.title', 'Detection')} desc={t('products.translate.pipeline.step1.desc', 'Automatic source language detection (auto) or explicit pin via source_lang.')} />
                        <PipelineStep n="02" title={t('products.translate.pipeline.step2.title', 'Cache')} desc={t('products.translate.pipeline.step2.desc', '24h TTL lookup on (text + languages + formality + model). Hits = 0 ms, 0 billing.')} />
                        <PipelineStep n="03" title={t('products.translate.pipeline.step3.title', 'Generation')} desc={t('products.translate.pipeline.step3.desc', 'Selected LLM models (fast or quality). Token-by-token streaming server-side, synchronous response client-side.')} />
                        <PipelineStep n="04" title={t('products.translate.pipeline.step4.title', 'Post-processing')} desc={t('products.translate.pipeline.step4.desc', 'Strip spurious prefixes, de-quoting, preserve source formatting (line breaks, HTML, markdown).')} />
                    </div>
                </div>
            </section>

            {/* Features */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 mb-2 tracking-[0.2em] uppercase">{t('products.translate.features.kicker', '/// FEATURES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.translate.features.title', 'Tout ce qu\'il faut, rien de plus')}</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <FeatureCard
                            icon={<Globe className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.detection.title', 'Auto-detection')}
                            desc={t('products.translate.features.detection.desc', 'source_lang: auto detects the input language. No pre-qualification needed.')}
                        />
                        <FeatureCard
                            icon={<GitBranch className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.formality.title', 'Formality')}
                            desc={t('products.translate.features.formality.desc', 'default | more | less. Switches between tu/vous (FR), du/Sie (DE), informal/formal across 9 languages.')}
                        />
                        <FeatureCard
                            icon={<Layers className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.context.title', 'Context')}
                            desc={t('products.translate.features.context.desc', 'Additional non-translated text injected into the system prompt for disambiguation (terms, brands, tone).')}
                        />
                        <FeatureCard
                            icon={<Database className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.glossary.title', 'Glossary')}
                            desc={t('products.translate.features.glossary.desc', 'Map { src: tgt } that forces translation of critical terms (product names, business jargon).')}
                        />
                        <FeatureCard
                            icon={<Zap className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.batch.title', 'Batch parallel')}
                            desc={t('products.translate.features.batch.desc', 'Up to 50 texts per request. Server-side parallel translation, billed by sum of source chars.')}
                        />
                        <FeatureCard
                            icon={<Languages className="text-lime-500 w-5 h-5" />}
                            title={t('products.translate.features.variants.title', 'Regional variants')}
                            desc={t('products.translate.features.variants.desc', 'EN-US/EN-GB, PT-PT/PT-BR, ES-419, ZH-HANS/ZH-HANT, FR-CA. ISO 639-1 + variant codes.')}
                        />
                    </div>
                </div>
            </section>

            {/* Response schema */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Database className="text-lime-500" />
                        {t('products.translate.schema.title', 'Schéma de réponse')}
                    </h2>
                    <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto">
                        <pre>{TRANSLATE_SCHEMA}</pre>
                    </div>
                </div>
            </section>

            {/* Pricing comparison */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">{t('products.translate.pricing.title', 'Tarif au caractère')}</h2>
                    <div className="grid md:grid-cols-3 gap-6">
                        <PricingCard
                            title={t('products.translate.pricing.rootaccess.title', 'RootAccess')}
                            price={t('products.translate.pricing.rootaccess.price', '$0.005')}
                            unit={t('products.translate.pricing.rootaccess.unit', '/ 1,000 chars')}
                            features={[
                                t('products.translate.pricing.rootaccess.feature_1', '30+ languages + variants'),
                                t('products.translate.pricing.rootaccess.feature_2', 'Free 24h cache'),
                                t('products.translate.pricing.rootaccess.feature_3', 'Batch at no extra cost'),
                                t('products.translate.pricing.rootaccess.feature_4', 'Glossaries + context'),
                                t('products.translate.pricing.rootaccess.feature_5', 'Simple JSON API'),
                            ]}
                            icon={<Zap className="text-lime-500 w-5 h-5" />}
                            highlight
                        />
                        <PricingCard
                            title={t('products.translate.pricing.deepl.title', 'DeepL Pro')}
                            price={t('products.translate.pricing.deepl.price', '$0.020')}
                            unit={t('products.translate.pricing.deepl.unit', '/ 1,000 chars')}
                            features={[
                                t('products.translate.pricing.deepl.feature_1', 'High base cost'),
                                t('products.translate.pricing.deepl.feature_2', 'Additional monthly subscription'),
                                t('products.translate.pricing.deepl.feature_3', 'No dedicated batch'),
                                t('products.translate.pricing.deepl.feature_4', 'Premium glossary'),
                                t('products.translate.pricing.deepl.feature_5', '—'),
                            ]}
                            icon={<Languages className="text-[var(--ra-fg-3)] w-5 h-5" />}
                            muted
                        />
                        <PricingCard
                            title={t('products.translate.pricing.google.title', 'Google Translate')}
                            price={t('products.translate.pricing.google.price', '$0.020')}
                            unit={t('products.translate.pricing.google.unit', '/ 1,000 chars')}
                            features={[
                                t('products.translate.pricing.google.feature_1', 'Standard rate'),
                                t('products.translate.pricing.google.feature_2', 'No formality param'),
                                t('products.translate.pricing.google.feature_3', 'No context param'),
                                t('products.translate.pricing.google.feature_4', 'Complex glossary'),
                                t('products.translate.pricing.google.feature_5', '—'),
                            ]}
                            icon={<Globe className="text-[var(--ra-fg-3)] w-5 h-5" />}
                            muted
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.translate.pricing.subtitle', 'Pas d\'abonnement minimum, pas de palier dégressif piégeur. Tu paies les caractères que tu traduis, point. Cache 24h auto sur les répétitions.')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.translate.bottom_cta.title', 'Tes utilisateurs n\'attendront plus DeepL')}
                    </h2>
                    <div className="w-24 h-1 bg-lime-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.translate.bottom_cta.description', 'Localisation SaaS, traduction de contenus utilisateur, support multilingue d\'agents — le tout dans une seule API qui marche avec ta clé existante RootAccess.')}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-6 justify-center">
                        <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                            [ {t('products.translate.bottom_cta.primary', 'START FREE')} ] <ArrowRight className="w-6 h-6" />
                        </Link>
                        <Link to="/docs/translate" className="inline-flex px-12 py-5 border border-lime-500 text-lime-500 hover:bg-lime-500 hover:text-black font-black text-xl transition-all uppercase tracking-wide items-center gap-3">
                            [ {t('products.translate.bottom_cta.secondary', 'READ THE DOCS')} ] <Languages className="w-6 h-6" />
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    );
}

// ── Sub-components ──────────────────────────────────────────────────

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-lime-500/10 text-lime-500 border border-lime-500/20 group-hover:bg-lime-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function PipelineStep({ n, title, desc }: { n: string; title: string; desc: string }) {
    return (
        <div className="relative text-center p-6 border border-[var(--ra-border)] bg-white/5 hover:bg-[var(--ra-border)] transition-colors group">
            <div className="text-xs font-mono text-lime-500 mb-4 group-hover:text-[var(--ra-fg-0)] transition-colors uppercase tracking-widest">{n}</div>
            <div className="font-black text-[var(--ra-fg-0)] mb-3 uppercase tracking-wide text-sm">{title}</div>
            <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed group-hover:text-[var(--ra-fg-1)]">{desc}</div>
        </div>
    );
}

function FeatureCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className="p-6 border border-[var(--ra-border)] bg-[var(--ra-bg-1)] hover:border-lime-500/30 transition-colors">
            <div className="flex items-center gap-3 mb-3">{icon}<span className="font-black text-[var(--ra-fg-0)] uppercase tracking-wide text-sm">{title}</span></div>
            <p className="text-xs text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

function PricingCard({ title, price, unit, features, icon, highlight, muted }: { title: string; price: string; unit: string; features: string[]; icon: React.ReactNode; highlight?: boolean; muted?: boolean; }) {
    return (
        <div className={`p-8 border ${highlight ? 'border-lime-500 bg-lime-500/5' : muted ? 'border-[var(--ra-border)] bg-[var(--ra-bg-1)] opacity-70' : 'border-[var(--ra-border)] bg-[var(--ra-bg-1)]'} hover:border-lime-500/50 transition-colors text-left`}>
            <div className="flex items-center gap-2 mb-4">{icon}<span className="text-xs uppercase tracking-widest text-[var(--ra-fg-2)]">{title}</span></div>
            <div className={`text-4xl font-black mb-1 ${muted ? 'text-[var(--ra-fg-3)] line-through' : 'text-[var(--ra-fg-0)]'}`}>{price}</div>
            <div className="text-xs text-[var(--ra-fg-3)] mb-6 uppercase tracking-wider">{unit}</div>
            <ul className="space-y-2 text-sm text-[var(--ra-fg-1)]">
                {features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                        <Check className={`w-3 h-3 mt-1 flex-shrink-0 ${muted ? 'text-[var(--ra-fg-3)]' : 'text-lime-500'}`} />
                        <span className={muted ? 'text-[var(--ra-fg-3)]' : ''}>{f}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// ── Schema ─────────────────────────────────────────────────────────────

const TRANSLATE_SCHEMA = `{
  "translations": [
    {
      "detected_source_lang": "FR",
      "text":                 "Hello, how are you doing today?",
      "billed_characters":    43
    }
  ],
  "total_characters": 43,
  "cost":             0.000215,
  "model":            "ra_rapide",
  "cached":           false,
  "latency_ms":       320
}`;

export default TranslatePage;
