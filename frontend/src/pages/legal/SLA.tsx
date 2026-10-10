import { motion } from 'framer-motion';
import { Activity, Clock, ShieldCheck, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const metricIcons = [
    <Activity className="w-5 h-5 text-green-500" />,
    <Zap className="w-5 h-5 text-blue-500" />,
    <Clock className="w-5 h-5 text-purple-500" />,
];

const metricGradients = [
    'from-green-500/10',
    'from-blue-500/10',
    'from-purple-500/10',
];

const metricRings = [
    'ring-green-500/30',
    'ring-blue-500/30',
    'ring-purple-500/30',
];

export function SLAPage() {
    const { t } = useTranslation();

    const metrics = [
        {
            title: t('legal_pages.sla.metrics.uptime'),
            desc: t('legal_pages.sla.metrics.uptime_desc'),
            value: '99.9%',
        },
        {
            title: t('legal_pages.sla.metrics.latency'),
            desc: t('legal_pages.sla.metrics.latency_desc'),
            value: '< 200ms',
        },
        {
            title: t('legal_pages.sla.metrics.support'),
            desc: t('legal_pages.sla.metrics.support_desc'),
            value: '1h (S1)',
        },
    ];

    return (
        <div className="min-h-screen bg-[#050508] font-sans text-white">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs font-mono tracking-wider mb-6 uppercase rounded-full">
                            <ShieldCheck className="w-3 h-3" /> SLA
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-4">
                            {t('legal_pages.sla.title')}
                        </h1>
                        <p className="text-lg text-gray-400 max-w-2xl mx-auto leading-relaxed">
                            {t('legal_pages.sla.subtitle')}
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Metric cards */}
            <section className="px-4 py-16">
                <div className="max-w-5xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {metrics.map((metric, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.12, duration: 0.4 }}
                                className="group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-all"
                            >
                                <div className={`absolute inset-0 bg-gradient-to-b ${metricGradients[idx]} to-transparent opacity-60 group-hover:opacity-100 transition-opacity`} />
                                <div className="relative p-8 flex flex-col h-full">
                                    <div className={`mb-8 p-3 rounded-2xl bg-white/5 w-fit ring-1 ring-white/10 group-hover:${metricRings[idx].replace('ring-', 'ring-')} transition-shadow`}>
                                        {metricIcons[idx]}
                                    </div>
                                    <div className="flex-1 flex flex-col justify-between">
                                        <div>
                                            <h3 className="text-white font-bold uppercase text-xs tracking-widest mb-1">
                                                {metric.title}
                                            </h3>
                                            <p className="text-[10px] text-gray-500 mb-5 uppercase tracking-wider">
                                                {metric.desc}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-4xl font-black text-white tracking-tighter">
                                                {metric.value}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Guarantee + Maintenance */}
            <section className="px-4 pb-20">
                <div className="max-w-5xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.4, duration: 0.4 }}
                            className="group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-green-500/20 transition-all"
                        >
                            <div className="absolute inset-0 bg-gradient-to-b from-green-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="relative p-8">
                                <div className="flex items-center gap-3 mb-5">
                                    <div className="p-2.5 rounded-xl bg-green-500/10 ring-1 ring-green-500/20">
                                        <Activity className="w-5 h-5 text-green-500" />
                                    </div>
                                    <h2 className="text-lg font-black text-white uppercase tracking-tight">
                                        {t('legal_pages.sla.uptime_guarantee')}
                                    </h2>
                                </div>
                                <p className="text-sm text-gray-400 leading-relaxed">
                                    {t('legal_pages.sla.uptime_desc')}
                                </p>
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.5, duration: 0.4 }}
                            className="group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-blue-500/20 transition-all"
                        >
                            <div className="absolute inset-0 bg-gradient-to-b from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="relative p-8">
                                <div className="flex items-center gap-3 mb-5">
                                    <div className="p-2.5 rounded-xl bg-blue-500/10 ring-1 ring-blue-500/20">
                                        <Clock className="w-5 h-5 text-blue-500" />
                                    </div>
                                    <h2 className="text-lg font-black text-white uppercase tracking-tight">
                                        {t('legal_pages.sla.maintenance')}
                                    </h2>
                                </div>
                                <p className="text-sm text-gray-400 leading-relaxed">
                                    {t('legal_pages.sla.maintenance_desc')}
                                </p>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>
        </div>
    );
}

export default SLAPage;
