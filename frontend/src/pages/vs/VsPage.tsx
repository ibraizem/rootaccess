import { Link, useParams, Navigate } from 'react-router-dom';
import { Check, X, ArrowRight, ChevronRight, Info } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
    getVsData,
    pickLang,
    type BiText,
    type VsData,
    type PricingRow,
    type FeatureRow,
} from './vsData';

function FeatureCell({ value, lang, t }: { value: boolean | BiText; lang: string; t: any }) {
    if (value === true) {
        return (
            <span className="inline-flex items-center gap-1.5 text-green-400 font-bold">
                <Check className="w-4 h-4" /> {t('vs.cell.yes', 'Oui')}
            </span>
        );
    }
    if (value === false) {
        return (
            <span className="inline-flex items-center gap-1.5 text-gray-600">
                <X className="w-4 h-4" /> {t('vs.cell.no', 'Non')}
            </span>
        );
    }
    return <span className="text-gray-300 text-sm">{pickLang(value, lang)}</span>;
}

function PricingTable({ rows, lang, t }: { rows: PricingRow[]; lang: string; t: any }) {
    return (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0a0a0f]">
            <table className="w-full text-left text-sm">
                <thead>
                    <tr className="border-b border-white/10 bg-white/[0.03]">
                        <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider w-1/3">{t('vs.table.item', 'Élément')}</th>
                        <th className="p-5 text-xs font-bold text-green-400 uppercase tracking-wider w-1/3">RootAccess</th>
                        <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider w-1/3">{t('vs.table.competitor', 'Concurrent')}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {rows.map((row, i) => (
                        <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                            <td className="p-5 font-medium text-gray-200">{pickLang(row.feature, lang)}</td>
                            <td className={`p-5 font-mono ${row.winner === 'ra' ? 'text-green-400 font-black' : 'text-gray-300'}`}>{pickLang(row.rootaccess, lang)}</td>
                            <td className={`p-5 font-mono ${row.winner === 'competitor' ? 'text-purple-300 font-black' : 'text-gray-400'}`}>{pickLang(row.competitor, lang)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function FeatureMatrix({
    rows, competitor, lang, t,
}: { rows: FeatureRow[]; competitor: string; lang: string; t: any }) {
    return (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0a0a0f]">
            <table className="w-full text-left text-sm">
                <thead>
                    <tr className="border-b border-white/10 bg-white/[0.03]">
                        <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider w-2/5">{t('vs.table.feature', 'Fonctionnalité')}</th>
                        <th className="p-5 text-xs font-bold text-green-400 uppercase tracking-wider">RootAccess</th>
                        <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider">{competitor}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {rows.map((row, i) => (
                        <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                            <td className="p-5 font-medium text-gray-200">{pickLang(row.feature, lang)}</td>
                            <td className="p-5"><FeatureCell value={row.rootaccess} lang={lang} t={t} /></td>
                            <td className="p-5"><FeatureCell value={row.competitor} lang={lang} t={t} /></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface VsPageInnerProps {
    data: VsData;
}

function VsPageInner({ data }: VsPageInnerProps) {
    const { t, i18n } = useTranslation();
    const lang = i18n.language || 'fr';
    return (
        <div className="min-h-screen bg-[#050508] text-white font-sans">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-green-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-5xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-green-500/30 bg-green-500/10 text-green-400 text-xs font-mono tracking-wider mb-8 uppercase rounded-full">
                            {t('vs.badge', 'Comparaison')} · {data.competitorName}
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-6 text-white">
                            {pickLang(data.hero.headline, lang)}
                        </h1>
                        <p className="max-w-3xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                            {pickLang(data.hero.sub, lang)}
                        </p>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                            <Link
                                to="/signup"
                                className="px-8 py-4 bg-green-600 hover:bg-green-500 text-white font-bold text-sm uppercase tracking-wider transition-all shadow-[0_8px_20px_rgba(34,197,94,0.2)] hover:shadow-[0_12px_30px_rgba(34,197,94,0.4)] flex items-center gap-2 rounded-lg"
                            >
                                {t('vs.hero.cta_signup', 'Obtenir 2 € de crédits')}
                                <ChevronRight className="w-4 h-4" />
                            </Link>
                            <Link
                                to="/pricing"
                                className="px-8 py-4 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-sm uppercase tracking-wider transition-colors rounded-lg"
                            >
                                {t('vs.hero.cta_pricing', 'Voir les tarifs')}
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Pricing */}
            <section className="px-4 py-20 border-b border-white/5">
                <div className="max-w-5xl mx-auto">
                    <div className="mb-10 text-center">
                        <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-3">
                            {t('vs.pricing.title', 'Tarifs côte à côte')}
                        </h2>
                        <p className="text-gray-400 max-w-2xl mx-auto">
                            {t('vs.pricing.subtitle', 'Prix publics catalogue — observés mai 2026. Les deux côtés sont en paiement à l\'usage.')}
                        </p>
                    </div>
                    <PricingTable rows={data.pricing} lang={lang} t={t} />
                </div>
            </section>

            {/* Features */}
            <section className="px-4 py-20 border-b border-white/5">
                <div className="max-w-5xl mx-auto">
                    <div className="mb-10 text-center">
                        <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-3">
                            {t('vs.features.title', 'Matrice de fonctionnalités')}
                        </h2>
                        <p className="text-gray-400 max-w-2xl mx-auto">
                            {t('vs.features.subtitle', 'Ce qui est livré dans l\'API aujourd\'hui.')}
                        </p>
                    </div>
                    <FeatureMatrix rows={data.features} competitor={data.competitorName} lang={lang} t={t} />
                </div>
            </section>

            {/* Closing */}
            <section className="px-4 py-20 border-b border-white/5">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-6">
                        {pickLang(data.closing.title, lang)}
                    </h2>
                    <p className="text-lg text-gray-300 mb-10 leading-relaxed">{pickLang(data.closing.body, lang)}</p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        <Link
                            to="/signup"
                            className="px-8 py-4 bg-green-600 hover:bg-green-500 text-white font-bold text-sm uppercase tracking-wider transition-all rounded-lg flex items-center gap-2 shadow-[0_8px_20px_rgba(34,197,94,0.2)]"
                        >
                            {t('vs.closing.cta_start', 'Commencer')} <ArrowRight className="w-4 h-4" />
                        </Link>
                        <Link
                            to="/docs"
                            className="px-8 py-4 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-sm uppercase tracking-wider transition-colors rounded-lg"
                        >
                            {t('vs.closing.cta_docs', 'Lire la doc')}
                        </Link>
                    </div>
                </div>
            </section>

            {/* Source note */}
            <section className="px-4 py-12">
                <div className="max-w-3xl mx-auto">
                    <div className="flex items-start gap-3 p-5 rounded-xl border border-white/5 bg-white/[0.02] text-xs text-gray-500 leading-relaxed">
                        <Info className="w-4 h-4 mt-0.5 shrink-0 text-gray-600" />
                        <span>{pickLang(data.sourceNote, lang)}</span>
                    </div>
                </div>
            </section>
        </div>
    );
}

export function VsPageBySlug() {
    const { slug } = useParams<{ slug: string }>();
    const data = slug ? getVsData(slug) : null;
    if (!data) return <Navigate to="/" replace />;
    return <VsPageInner data={data} />;
}

export default VsPageBySlug;
