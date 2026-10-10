import { motion } from 'framer-motion';
import { Eye, Lock, Database, Clock, Fingerprint, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const sectionConfig = [
    {
        icon: <Database className="w-5 h-5 text-blue-500" />,
        key: 'collection',
        gradient: 'from-blue-500/5',
        border: 'hover:border-blue-500/20',
    },
    {
        icon: <Lock className="w-5 h-5 text-green-500" />,
        key: 'security',
        gradient: 'from-green-500/5',
        border: 'hover:border-green-500/20',
    },
    {
        icon: <Clock className="w-5 h-5 text-amber-500" />,
        key: 'retention',
        gradient: 'from-amber-500/5',
        border: 'hover:border-amber-500/20',
    },
    {
        icon: <Fingerprint className="w-5 h-5 text-purple-500" />,
        key: 'gdpr',
        gradient: 'from-purple-500/5',
        border: 'hover:border-purple-500/20',
    },
];

export function PrivacyPage() {
    const { t } = useTranslation();

    const sections = sectionConfig.map((cfg) => ({
        icon: cfg.icon,
        title: t(`legal_pages.privacy.sections.${cfg.key}.title`),
        content: t(`legal_pages.privacy.sections.${cfg.key}.content`),
        border: cfg.border,
        gradient: cfg.gradient,
    }));

    return (
        <div className="min-h-screen bg-[#050508] font-sans text-white">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-green-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-green-500/30 bg-green-500/10 text-green-400 text-xs font-mono tracking-wider mb-6 uppercase rounded-full">
                            <Eye className="w-3 h-3" /> {t('legal_pages.privacy.title')}
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-4">
                            {t('legal_pages.privacy.title')}
                        </h1>
                        <p className="text-lg text-gray-400 max-w-2xl mx-auto leading-relaxed">
                            {t('legal_pages.privacy.subtitle')}
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Sections grid */}
            <section className="px-4 py-16">
                <div className="max-w-5xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {sections.map((section, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1, duration: 0.4 }}
                                className={`group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-all ${section.border}`}
                            >
                                <div className={`absolute inset-0 bg-gradient-to-b ${section.gradient} to-transparent opacity-0 group-hover:opacity-100 transition-opacity`} />
                                <div className="relative p-8">
                                    <div className="mb-6 p-3 rounded-2xl bg-white/5 w-fit group-hover:bg-white/10 ring-1 ring-white/10 transition-colors">
                                        {section.icon}
                                    </div>
                                    <h2 className="text-lg font-bold text-white uppercase tracking-tight mb-4">
                                        {section.title}
                                    </h2>
                                    <p className="text-sm text-gray-400 leading-relaxed">
                                        {section.content}
                                    </p>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Footer badge */}
            <section className="px-4 pb-20">
                <div className="max-w-5xl mx-auto">
                    <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5, duration: 0.4 }}
                        className="flex justify-center"
                    >
                        <div className="inline-flex items-center gap-3 px-6 py-4 rounded-2xl border border-green-500/20 bg-green-500/5">
                            <ShieldCheck className="w-6 h-6 text-green-500 shrink-0" />
                            <span className="text-sm font-bold text-green-400 uppercase tracking-widest">
                                {t('legal_pages.privacy.footer_badge')}
                            </span>
                        </div>
                    </motion.div>
                </div>
            </section>
        </div>
    );
}

export default PrivacyPage;
