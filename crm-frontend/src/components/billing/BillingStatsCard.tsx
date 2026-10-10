
import React from 'react';
import { TrendingUp, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { Card } from '../ui/Card';

interface BillingStatsCardProps {
    stats: {
        totalValidated: { count: number; amount: number };
        facturable: { count: number; amount: number };
    } | null;
    isLoading: boolean;
}

export const BillingStatsCard: React.FC<BillingStatsCardProps> = ({ stats, isLoading }) => {
    if (isLoading || !stats) {
        return (
            <Card className="p-4 flex items-center justify-center min-h-[100px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-[10px] font-bold uppercase tracking-widest">Calcul en cours...</span>
                </div>
            </Card>
        );
    }

    const { totalValidated, facturable } = stats;

    return (
        <Card className="relative overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            <div className="absolute top-0 right-0 p-32 bg-primary-500/10 dark:bg-primary-500/20 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />

            <div className="p-4 relative z-10 grid grid-cols-2 gap-4 divide-x divide-slate-200 dark:divide-white/10">
                {/* Block 1: Validated / Productivity */}
                <div className="space-y-2">
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <div className="p-1.5 bg-emerald-500/10 dark:bg-emerald-500/20 rounded-md">
                            <CheckCircle2 size={14} />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest">Production Validée</span>
                    </div>
                    <div>
                        <div className="text-base font-black tracking-tight text-slate-900 dark:text-white leading-tight">{totalValidated.count} <span className="text-sm text-slate-400 font-normal">URs</span></div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                            Valeur théorique: <span className="text-slate-900 dark:text-white font-bold">{totalValidated.amount.toLocaleString()} €</span>
                        </div>
                    </div>
                </div>

                {/* Block 2: Billable / Revenue */}
                <div className="pl-4 space-y-2">
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                        <div className="p-1.5 bg-amber-500/10 dark:bg-amber-500/20 rounded-md">
                            <TrendingUp size={14} />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest">Facturable (Non émis)</span>
                    </div>
                    <div>
                        <div className="text-base font-black tracking-tight text-slate-900 dark:text-white leading-tight">{facturable.amount.toLocaleString()} <span className="text-sm text-slate-400 font-normal">€</span></div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                            Dont <span className="text-slate-900 dark:text-white font-bold">{facturable.count}</span> URs en attente
                        </div>
                    </div>
                </div>
            </div>
        </Card>
    );
};
