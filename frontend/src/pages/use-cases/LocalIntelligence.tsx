import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, Search, Database, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function LocalIntelligencePage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-amber-500/30 selection:text-amber-200 text-white">
            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs tracking-wider mb-8 uppercase">
                        <MapPin className="w-3 h-3" />
                        {t('use_cases.local_intelligence.hero.badge', 'LOCAL INTELLIGENCE')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.local_intelligence.hero.title', 'Cartographiez n\'importe quel marché local')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.local_intelligence.hero.description', 'Extrayez fiches d\'entreprises, ratings, horaires et coordonnées sur Google Maps pour générer des listes de prospects locaux, des études de marché ou alimenter votre app de découverte.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-amber-600 hover:bg-amber-500 text-white font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.local_intelligence.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/maps" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.local_intelligence.hero.cta_demo', 'ESSAYER LE PLAYGROUND')} ]
                        </Link>
                    </div>
                </div>
            </section>

            {/* Pipeline */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.local_intelligence.pipeline.title', 'Pipeline de bout en bout')}
                    </h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <StepCard
                            num="01"
                            color="amber"
                            title={t('use_cases.local_intelligence.pipeline.steps.search.title', 'Cibler')}
                            desc={t('use_cases.local_intelligence.pipeline.steps.search.desc', 'Query libre type "restaurants paris 11" + filtre langue + limite résultats.')}
                            icon={<Search className="text-amber-400" />}
                        />
                        <StepCard
                            num="02"
                            color="amber"
                            title={t('use_cases.local_intelligence.pipeline.steps.extract.title', 'Extraire')}
                            desc={t('use_cases.local_intelligence.pipeline.steps.extract.desc', '12 champs structurés par fiche : nom, coordonnées, rating, reviews, horaires, téléphone, site web, prix.')}
                            icon={<Database className="text-amber-400" />}
                        />
                        <StepCard
                            num="03"
                            color="amber"
                            title={t('use_cases.local_intelligence.pipeline.steps.reviews.title', 'Analyser')}
                            desc={t('use_cases.local_intelligence.pipeline.steps.reviews.desc', 'Endpoint reviews dédié : extraire avis + ratings + réponses owner pour signal qualitatif.')}
                            icon={<Star className="text-amber-400" />}
                        />
                    </div>
                </div>
            </section>

            {/* APIs */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.local_intelligence.apis.title', 'Construit avec 2 APIs RootAccess')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                        <ApiCard
                            name="Maps"
                            path="/v1/maps/search"
                            price={t('use_cases.local_intelligence.apis.maps_price', '$0,005 / fiche · bulk async + cache 24h')}
                            link="/product/maps"
                            color="amber"
                        />
                        <ApiCard
                            name="Maps Reviews"
                            path="/v1/maps/reviews"
                            price={t('use_cases.local_intelligence.apis.reviews_price', '$0,001 / avis · auteur + rating + texte')}
                            link="/product/maps"
                            color="amber"
                        />
                    </div>
                </div>
            </section>

            {/* CTA bottom */}
            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.local_intelligence.cta_bottom.title', 'Construisez votre layer local')}
                    </h2>
                    <div className="w-24 h-1 bg-amber-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.local_intelligence.cta_bottom.description', '2€ de crédits offerts. Sans carte bancaire. Production-ready dès la première requête.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.local_intelligence.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function StepCard({ num, title, desc, icon, color }: any) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className={`mb-6 p-3 bg-${color}-500/10 inline-block transition-transform hover:scale-110`}>{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}

function ApiCard({ name, path, price, link, color }: any) {
    return (
        <Link to={link} className={`block p-6 bg-[#0a0a0f] border border-white/10 hover:border-${color}-500/40 transition-all group`}>
            <div className="flex items-center justify-between mb-3">
                <span className={`text-${color}-400 font-black uppercase`}>{name}</span>
                <ArrowRight className={`w-4 h-4 text-gray-500 group-hover:text-${color}-400 transition-colors`} />
            </div>
            <div className="text-xs font-mono text-gray-500 mb-2">{path}</div>
            <div className="text-sm text-gray-400">{price}</div>
        </Link>
    );
}
