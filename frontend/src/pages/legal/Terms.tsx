import { motion } from 'framer-motion';
import { Shield, Scale, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const icons = [
    <Shield className="w-5 h-5 text-blue-500" />,
    <Scale className="w-5 h-5 text-purple-500" />,
];

const gradients = [
    'from-blue-500/10 via-transparent to-transparent',
    'from-purple-500/10 via-transparent to-transparent',
];

export function TermsPage() {
    const { t } = useTranslation();

    const sections = [
        {
            title: t('legal_pages.terms.sections.0.title'),
            content: t('legal_pages.terms.sections.0.content'),
        },
        {
            title: t('legal_pages.terms.sections.1.title'),
            content: t('legal_pages.terms.sections.1.content'),
        },
    ];

    return (
        <div className="min-h-screen bg-[#050508] font-sans text-white">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-blue-500/30 bg-blue-500/10 text-blue-400 text-xs font-mono tracking-wider mb-6 uppercase rounded-full">
                            <FileText className="w-3 h-3" /> {t('legal_pages.terms.title')}
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-4">
                            {t('legal_pages.terms.title')}
                        </h1>
                        <p className="text-lg text-gray-400 max-w-2xl mx-auto leading-relaxed">
                            {t('legal_pages.terms.subtitle')}
                        </p>
                        <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/5 bg-white/[0.03] text-xs text-gray-500">
                            {t('legal_pages.terms.last_update')}
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Sections */}
            <section className="px-4 py-16">
                <div className="max-w-4xl mx-auto space-y-6">
                    {sections.map((section, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.15, duration: 0.4 }}
                            className="relative group"
                        >
                            <div className={`absolute inset-0 bg-gradient-to-b ${gradients[idx]} opacity-0 group-hover:opacity-100 transition-opacity rounded-3xl`} />
                            <div className="relative p-8 rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/10 transition-all">
                                <div className="flex items-start gap-5">
                                    <div className="shrink-0 mt-1">
                                        <div className="p-3 rounded-2xl bg-white/5 group-hover:bg-white/10 ring-1 ring-white/10 transition-colors">
                                            {icons[idx]}
                                        </div>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-3 mb-4">
                                            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-white/5 text-[11px] font-mono font-bold text-gray-500">
                                                0{idx + 1}
                                            </span>
                                            <h2 className="text-xl font-bold text-white uppercase tracking-tight">
                                                {section.title}
                                            </h2>
                                        </div>
                                        <div className="prose prose-invert prose-sm max-w-none">
                                            <p className="text-gray-400 leading-[1.8] text-[15px]">
                                                {section.content}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </section>

            {/* Footer note */}
            <section className="px-4 pb-20">
                <div className="max-w-4xl mx-auto">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                        className="p-6 rounded-2xl border border-yellow-500/20 bg-yellow-500/5 flex items-start gap-4"
                    >
                        <div className="p-2 rounded-lg bg-yellow-500/10 shrink-0">
                            <Scale className="w-5 h-5 text-yellow-500" />
                        </div>
                        <div>
                            <p className="text-sm text-yellow-500/80 font-medium leading-relaxed">
                                {t('legal_pages.terms.footer_note')}
                            </p>
                            <p className="text-xs text-gray-500 mt-2">
                                {t('legal_pages.terms.last_update')}
                            </p>
                        </div>
                    </motion.div>
                </div>
            </section>
        </div>
    );
}

export default TermsPage;
