
import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface PeriodSelectorProps {
    month: number;
    year: number;
    onChange: (month: number, year: number) => void;
}

export const PeriodSelector: React.FC<PeriodSelectorProps> = ({ month, year, onChange }) => {
    const currentDate = new Date(year, month - 1);

    const handlePrevious = () => {
        const newDate = new Date(year, month - 2);
        onChange(newDate.getMonth() + 1, newDate.getFullYear());
    };

    const handleNext = () => {
        const newDate = new Date(year, month);
        onChange(newDate.getMonth() + 1, newDate.getFullYear());
    };

    return (
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800">
            <button
                onClick={handlePrevious}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-slate-500"
            >
                <ChevronLeft size={16} />
            </button>

            <div className="flex items-center gap-2 px-2 min-w-[140px] justify-center">
                <div className="p-1.5 bg-primary-500/10 rounded-md text-primary-600">
                    <Calendar size={14} />
                </div>
                <div className="flex flex-col items-center">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white leading-tight">
                        {format(currentDate, 'MMMM yyyy', { locale: fr })}
                    </span>
                    <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest leading-none mt-0.5">
                        Période de facturation
                    </span>
                </div>
            </div>

            <button
                onClick={handleNext}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-slate-500"
            >
                <ChevronRight size={16} />
            </button>
        </div>
    );
};
