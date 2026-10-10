import React from 'react';
import { motion } from 'framer-motion';
import { FileCheck, Clock, DollarSign, ListChecks, ArrowRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../../lib/utils';

interface CdoStatsGridProps {
    selectedCdo: any;
}

const ACCENT_MAP = {
    blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
    green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
    slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
    amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
    purple: { border: 'border-l-purple-500', iconBg: 'bg-purple-50 dark:bg-purple-950', iconText: 'text-purple-500' },
};

const KpiCard: React.FC<{ label: string; value: React.ReactNode; sub?: string; icon: React.ReactNode; accent?: keyof typeof ACCENT_MAP }> = ({ label, value, sub, icon, accent = 'blue' }) => {
    const a = ACCENT_MAP[accent];
    return (
        <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
            <Card noPadding className="border-l-0 rounded-l-none">
                <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                    <div className="min-w-0 flex-1">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
                        <div className="min-h-[1.25rem] flex items-center">
                            {typeof value === 'string' ? (
                                <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate" title={value}>{value}</h3>
                            ) : (
                                value
                            )}
                        </div>
                        {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight truncate" title={sub}>{sub}</p>}
                    </div>
                    <div className={cn('p-1 rounded bg-opacity-50 shrink-0', a.iconBg, a.iconText)}>
                        {React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 14 })}
                    </div>
                </div>
            </Card>
        </div>
    );
};

export const CdoStatsGrid: React.FC<CdoStatsGridProps> = ({ selectedCdo }) => {
    if (!selectedCdo) return null;

    const process = selectedCdo.processes?.[0];

    return (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                <KpiCard
                    label="Processus"
                    value={process?.name || 'Standard'}
                    sub={process?.code || 'N/A'}
                    icon={<FileCheck />}
                    accent="blue"
                />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                <KpiCard
                    label="Déclencheur Phase 2"
                    value={(process as any)?.step2TriggerStatus || 'RDV_PLANIFIE'}
                    sub={`Statut pour phase: ${(process as any)?.productionSteps?.[0]?.name || (process as any)?.stage2Name || 'Production'}`}
                    icon={<ArrowRight />}
                    accent="green"
                />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                <KpiCard
                    label="Déclencheur validation"
                    value={process?.triggerStatus || '-'}
                    sub="Statut pour créer dossier partenaire"
                    icon={<Clock />}
                    accent="amber"
                />
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
                <KpiCard
                    label={`Conformité (${process?.checklistTemplates?.[0]?.items?.length || 0})`}
                    value={
                        <div className="flex flex-wrap gap-1 mt-0.5">
                            {process?.checklistTemplates?.[0]?.items?.map((item: any, i: number) => (
                                <span
                                    key={i}
                                    className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded text-[8px] font-black border border-slate-200 dark:border-slate-700 whitespace-nowrap uppercase"
                                >
                                    {item.code}
                                </span>
                            )) || <span className="text-[9px] text-slate-400 italic">Aucune checklist</span>}
                        </div>
                    }
                    icon={<ListChecks />}
                    accent="purple"
                />
            </motion.div>
        </div>
    );
};
