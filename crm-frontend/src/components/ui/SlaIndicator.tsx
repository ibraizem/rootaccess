import React from 'react';
import { cn } from '../../lib/utils';
import { Clock, AlertTriangle, CheckCircle2, AlertCircle } from 'lucide-react';

interface SlaIndicatorProps {
    targetDate?: Date | string;
    durationMinutes?: number;
    elapsedMinutes?: number;
    value?: number;
    status?: 'OK' | 'KO' | 'PENDING' | 'WARNING';
    className?: string;
    compact?: boolean;
}

export const SlaIndicator: React.FC<SlaIndicatorProps> = ({
    targetDate,
    durationMinutes = 60,
    elapsedMinutes = 0,
    value,
    status = 'OK',
    className,
    compact = false
}) => {
    // Calculate percentage if duration provided, or use value if provided
    const percentage = value !== undefined
        ? Math.min(100, Math.max(0, value))
        : Math.min(100, Math.max(0, (elapsedMinutes / durationMinutes) * 100));

    // Determine visual state
    let state: 'success' | 'warning' | 'danger' = 'success';
    if (status === 'KO' || percentage >= 100) state = 'danger';
    else if (status === 'WARNING' || percentage > 75) state = 'warning';

    // Icons
    const icons = {
        success: CheckCircle2,
        warning: Clock, // Or AlertTriangle
        danger: AlertCircle
    };

    const Icon = icons[state];

    // Colors
    const colors = {
        success: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-900/20 dark:border-emerald-800',
        warning: 'text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-900/20 dark:border-amber-800',
        danger: 'text-rose-600 bg-rose-50 border-rose-200 dark:text-rose-400 dark:bg-rose-900/20 dark:border-rose-800'
    };

    const barColors = {
        success: 'bg-emerald-500',
        warning: 'bg-amber-500',
        danger: 'bg-rose-500'
    };

    if (compact) {
        return (
            <div className={cn("flex items-center gap-1.5 font-bold text-xs", colors[state].split(' ')[0], className)} title={`SLA: ${Math.round(percentage)}% used`}>
                <Icon size={14} />
                <span>{status === 'KO' ? 'Violé' : percentage >= 100 ? 'Expiré' : `${durationMinutes - elapsedMinutes}m`}</span>
            </div>
        );
    }

    return (
        <div className={cn(
            "flex items-center gap-3 px-3 py-1.5 rounded-lg border transition-all",
            colors[state],
            className
        )}>
            <div className={cn("p-1 rounded-full bg-white/50 dark:bg-black/20")}>
                <Icon size={14} className="animate-in zoom-in duration-300" />
            </div>

            <div className="flex flex-col gap-0.5 min-w-[80px]">
                <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider opacity-80">
                    <span>SLA</span>
                    <span>{Math.round(percentage)}%</span>
                </div>
                <div className="w-full h-1.5 bg-black/5 dark:bg-white/10 rounded-full overflow-hidden">
                    <div
                        className={cn("h-full rounded-full transition-all duration-500 ease-out", barColors[state])}
                        style={{ width: `${percentage}%` }}
                    />
                </div>
            </div>
        </div>
    );
};
