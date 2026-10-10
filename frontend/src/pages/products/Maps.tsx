import { Zap, ArrowRight, MapPin, Star, Database, Layers, Globe, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { MapsSearchPlayground } from '../../components/products/playgrounds';

/**
 * Page produit /product/maps — Google Maps POI scraper.
 *
 * Couvre 3 endpoints :
 *   - POST /v1/maps/search       (POIs par query, $0.005/POI)
 *   - POST /v1/maps/reviews      (reviews d'un POI, $0.001/review)
 *   - POST /v1/maps/jobs         (bulk async 1-100 queries)
 *
 * Esthétique alignée sur les autres pages products/ (font-mono + cyber-dark)
 * mais accent **amber/saffron** (cohérence avec le saffron de PoiCard.rating).
 */
export function MapsPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-amber-500/30 selection:text-amber-200">

            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs tracking-wider mb-8">
                            <MapPin className="w-3 h-3" />
                            {t('products.maps.hero.badge', 'EXTRACTEUR FICHES GOOGLE MAPS')}
                            <span className="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] rounded">PHOTOS</span>
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.maps.hero.line1', 'DONNÉES LOCALES')}</span>
                            <span className="block">{t('products.maps.hero.line2', 'À GRANDE ÉCHELLE')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.maps.hero.description',
                                "Extraire les fiches d'entreprises depuis Google Maps : titre, rating, horaires, téléphone, site web, coordonnées, avis. Requête unique, batches bulk, jobs async. Browser headless + fallback multi-endpoint.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.maps.hero.features.headless', 'Headless stealth')} />
                            <FeatureCheck text={t('products.maps.hero.features.bulk', 'Jobs bulk async')} />
                            <FeatureCheck text={t('products.maps.hero.features.reviews', 'Extraction des avis')} />
                            <FeatureCheck text={t('products.maps.hero.features.cache', 'Cache 24h')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-amber-600 hover:bg-amber-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(245,158,11,0.4)] hover:shadow-[0_0_40px_rgba(245,158,11,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.maps.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/maps" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.maps.cta.try', 'TESTER EN LIVE')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Price banner */}
            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <MapPin className="w-4 h-4 text-amber-500" /> {t('products.maps.tagline.per_search')}
                    </span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider">
                        <Zap className="w-4 h-4 text-yellow-500" /> {t('products.maps.tagline.per_search_price')}
                    </span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="flex items-center gap-2 uppercase tracking-wider">
                        <Star className="w-4 h-4 text-amber-500" /> {t('products.maps.tagline.per_review')}
                    </span>
                    <span className="text-[var(--ra-fg-0)]">{t('products.maps.tagline.per_review_price')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.maps.tagline.meta')}</span>
                </div>
            </div>

            {/* Live playground — design terminal partagé */}
            <section className="ra-section">
                <div className="ra-container" style={{ maxWidth: 1400 }}>
                    <div className="text-center mb-10">
                        <div className="text-xs font-bold text-amber-500 mb-2 tracking-[0.2em] uppercase">{t('products.maps.playground.kicker')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">
                            {t('products.maps.playground.title', 'Essaye sans compte')}
                        </h2>
                    </div>
                    <MapsSearchPlayground />
                </div>
            </section>

            {/* Pipeline */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-16">
                        <div className="text-xs font-bold text-amber-500 mb-2 tracking-[0.2em] uppercase">{t('products.maps.pipeline.kicker')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.maps.pipeline.title', 'Comment les fiches sont extraites')}</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <PipelineStep n="01" title={t('products.maps.pipeline.step1.title')} desc={t('products.maps.pipeline.step1.desc')} />
                        <PipelineStep n="02" title={t('products.maps.pipeline.step2.title')} desc={t('products.maps.pipeline.step2.desc')} />
                        <PipelineStep n="03" title={t('products.maps.pipeline.step3.title')} desc={t('products.maps.pipeline.step3.desc')} />
                        <PipelineStep n="04" title={t('products.maps.pipeline.step4.title')} desc={t('products.maps.pipeline.step4.desc')} />
                    </div>
                </div>
            </section>

            {/* Response schema */}
            <section className="ra-section bg-[var(--ra-bg-0)]">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Database className="text-amber-500" />
                        {t('products.maps.schema.title', 'Schéma d\'une fiche')}
                    </h2>
                    <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto">
                        <pre>{POI_SCHEMA}</pre>
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="max-w-5xl mx-auto text-center">
                    <h2 className="text-3xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-16 uppercase">{t('products.maps.pricing.title', 'Tarif à l\'usage')}</h2>
                    <div className="grid md:grid-cols-3 gap-6">
                        <PricingCard
                            title={t('products.maps.pricing.card1.title')}
                            price="$0,005"
                            unit="/ listing"
                            features={[
                                t('products.maps.pricing.card1.feature1'),
                                t('products.maps.pricing.card1.feature2'),
                                t('products.maps.pricing.card1.feature3'),
                                t('products.maps.pricing.card1.feature4'),
                                t('products.maps.pricing.card1.feature5'),
                            ]}
                            icon={<MapPin className="text-amber-500 w-5 h-5" />}
                        />
                        <PricingCard
                            title={t('products.maps.pricing.card2.title')}
                            price="$0,001"
                            unit="/ review"
                            features={[
                                t('products.maps.pricing.card2.feature1'),
                                t('products.maps.pricing.card2.feature2'),
                                t('products.maps.pricing.card2.feature3'),
                                t('products.maps.pricing.card2.feature4'),
                                t('products.maps.pricing.card2.feature5'),
                            ]}
                            icon={<Star className="text-amber-500 w-5 h-5" />}
                            highlight
                        />
                        <PricingCard
                            title={t('products.maps.pricing.card3.title')}
                            price="$0,005"
                            unit="/ listing"
                            features={[
                                t('products.maps.pricing.card3.feature1'),
                                t('products.maps.pricing.card3.feature2'),
                                t('products.maps.pricing.card3.feature3'),
                                t('products.maps.pricing.card3.feature4'),
                                t('products.maps.pricing.card3.feature5'),
                            ]}
                            icon={<Layers className="text-amber-500 w-5 h-5" />}
                        />
                    </div>
                    <p className="mt-12 text-[var(--ra-fg-3)] text-sm max-w-2xl mx-auto leading-relaxed">
                        {t('products.maps.pricing.subtitle', 'Cache 24h auto sur toutes les queries. Les hits cache ne sont pas refacturés. Bulk = même tarif que single (1 query = 1 recherche).')}
                    </p>
                </div>
            </section>

            {/* Bottom CTA */}
            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.maps.bottom_cta.title', 'Cartographie ton marché')}
                    </h2>
                    <div className="w-24 h-1 bg-amber-500 mx-auto mb-8"></div>
                    <p className="text-xl text-[var(--ra-fg-2)] mb-12 max-w-2xl mx-auto">
                        {t('products.maps.bottom_cta.description', 'Génération de leads, audits SEO local, mapping concurrentiel, étude de marché — construit sur un pipeline headless qu\'aucune API rate-limitée ne peut égaler.')}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-6 justify-center">
                        <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                            [ {t('products.maps.bottom_cta.button1')} ] <ArrowRight className="w-6 h-6" />
                        </Link>
                        <Link to="/maps" className="inline-flex px-12 py-5 border border-amber-500 text-amber-500 hover:bg-amber-500 hover:text-black font-black text-xl transition-all uppercase tracking-wide items-center gap-3">
                            [ {t('products.maps.bottom_cta.button2')} ] <Globe className="w-6 h-6" />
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
            <div className="p-1 rounded-none bg-amber-500/10 text-amber-500 border border-amber-500/20 group-hover:bg-amber-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function PipelineStep({ n, title, desc }: { n: string; title: string; desc: string }) {
    return (
        <div className="relative text-center p-6 border border-[var(--ra-border)] bg-white/5 hover:bg-[var(--ra-border)] transition-colors group">
            <div className="text-xs font-mono text-amber-500 mb-4 group-hover:text-[var(--ra-fg-0)] transition-colors uppercase tracking-widest">{n}</div>
            <div className="font-black text-[var(--ra-fg-0)] mb-3 uppercase tracking-wide text-sm">{title}</div>
            <div className="text-xs text-[var(--ra-fg-2)] leading-relaxed group-hover:text-[var(--ra-fg-1)]">{desc}</div>
        </div>
    );
}

function PricingCard({ title, price, unit, features, icon, highlight }: { title: string; price: string; unit: string; features: string[]; icon: React.ReactNode; highlight?: boolean; }) {
    return (
        <div className={`p-8 border ${highlight ? 'border-amber-500 bg-amber-500/5' : 'border-[var(--ra-border)] bg-[var(--ra-bg-1)]'} hover:border-amber-500/50 transition-colors text-left`}>
            <div className="flex items-center gap-2 mb-4">{icon}<span className="text-xs uppercase tracking-widest text-[var(--ra-fg-2)]">{title}</span></div>
            <div className="text-4xl font-black text-[var(--ra-fg-0)] mb-1">{price}</div>
            <div className="text-xs text-[var(--ra-fg-3)] mb-6 uppercase tracking-wider">{unit}</div>
            <ul className="space-y-2 text-sm text-[var(--ra-fg-1)]">
                {features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                        <Check className="w-3 h-3 text-amber-500 mt-1 flex-shrink-0" />
                        <span>{f}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}


const POI_SCHEMA = `{
  "title":         "La Tour d'Argent",
  "category":      "Restaurant gastronomique",
  "address":       "15 Quai de la Tournelle, 75005 Paris",
  "rating":        4.6,
  "review_count":  1284,
  "phone":         "+33 1 43 54 23 31",
  "website":       "https://tourdargent.com",
  "hours_text":    "Ouvert · Ferme à 23:00",
  "lat":           48.8508,
  "lng":           2.3536,
  "google_url":    "https://www.google.com/maps/place/.../@48.85,2.35,15z",
  "price_range":   "€€€€",
  "thumbnail_url": null
}`;
