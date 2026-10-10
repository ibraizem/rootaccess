import { Copy, Zap, ArrowRight, Palette, Image, Type, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { BrandPlayground } from '../../components/products/playgrounds';

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

export function BrandPage() {
    const { t } = useTranslation();
    const curlExample = `curl -X POST "https://api.rootaccess.ai/v1/brand" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "url": "https://stripe.com" }'

${t('products.brand.curl.response', '# Response :')}
# { "name": "Stripe", "logo_url": "...", "favicon_url": "...", "og_image": "...",
#   "theme_color": "#635bff", "colors": ["#635bff", "#0a2540", ...],
#   "fonts": ["sohne-var", "Segoe UI", ...],
#   "social_links": { "twitter": "...", "linkedin": "...", "github": "..." } }`;
    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-pink-500/30 selection:text-pink-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-pink-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-pink-500/30 bg-pink-500/10 text-pink-400 text-xs tracking-wider mb-8">
                            <Palette className="w-3 h-3" />
                            {t('products.brand.hero.badge', 'BRAND IDENTITY EXTRACTION')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.brand.hero.line1', 'LOGO · COULEURS · FONTS')}</span>
                            <span className="block">{t('products.brand.hero.line2', 'EN UN APPEL')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.brand.hero.description',
                                "Extrait la brand identity de n'importe quel site : favicons multi-tailles, apple-touch-icon, og:image, palette CSS détectée, font-family, theme-color, liens sociaux (LinkedIn, Twitter, Instagram, GitHub).")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.brand.hero.features.logo', 'Logo + favicon variants')} />
                            <FeatureCheck text={t('products.brand.hero.features.palette', 'Palette CSS détectée')} />
                            <FeatureCheck text={t('products.brand.hero.features.fonts', 'Font-family stack')} />
                            <FeatureCheck text={t('products.brand.hero.features.social', 'Social links auto')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-pink-600 hover:bg-pink-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(236,72,153,0.4)] hover:shadow-[0_0_40px_rgba(236,72,153,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.brand.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.brand.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Palette className="w-4 h-4 text-pink-500" /> {t('products.brand.tagline.per', '7+ fields / call')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.brand.tagline.price', '€0.003 / call')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.brand.tagline.meta', 'tier 1 extractor · CSS scan · DOM static')}</span>
                </div>
            </div>

            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-pink-500 mb-2 tracking-[0.2em] uppercase">{t('products.brand.playground.kicker', '/// LIVE DEMO')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.brand.playground.title', 'Try without an account')}</h2>
                    </div>
                    <BrandPlayground />
                </div>
            </section>

            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-pink-500 mb-2 tracking-[0.2em] uppercase">{t('products.brand.demo.kicker', '/// EXAMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.brand.demo.title', 'POST /v1/brand')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-pink-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">brand.sh</span>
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
                        <div className="text-xs font-bold text-pink-500 mb-2 tracking-[0.2em] uppercase">{t('products.brand.usecases.kicker', '/// USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.brand.usecases.title', '3 patterns')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Image className="text-pink-400 w-6 h-6" />} title={t('products.brand.usecases.crm.title', 'Enrichissement CRM')} desc={t('products.brand.usecases.crm.desc', "Lookup domain → fetch logo + couleur primaire pour afficher la fiche entreprise avec son branding réel.")} />
                        <UseCaseCard icon={<Type className="text-pink-400 w-6 h-6" />} title={t('products.brand.usecases.theme.title', 'Theming auto')} desc={t('products.brand.usecases.theme.desc', "Plug embed widget sur le site client → pull palette + fonts → s'intègre visuellement sans config.")} />
                        <UseCaseCard icon={<Palette className="text-pink-400 w-6 h-6" />} title={t('products.brand.usecases.compet.title', 'Veille concurrence')} desc={t('products.brand.usecases.compet.desc', "Snapshot la brand identity de tes concurrents (logo / colors / fonts) à l'instant T pour analyse.")} />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.brand.bottom_cta.title', "Toute l'identité visuelle, en un appel.")}
                    </h2>
                    <div className="w-24 h-1 bg-pink-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.brand.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-pink-500/10 text-pink-500 border border-pink-500/20 group-hover:bg-pink-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-pink-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}
