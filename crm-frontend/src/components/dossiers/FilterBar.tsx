import React, { memo } from 'react';
import { Search, Filter, X, Clock, Loader2, Send, CheckCircle, Trash2, RotateCcw, Download } from 'lucide-react';
import { ResultUnitStatus } from '../../services/api';

interface FilterBarProps {
    search: string;
    onSearchChange: (value: string) => void;
    statusFilter: string | null;
    onStatusChange: (status: string | null) => void;
    totalResults: number;
    onExport: () => void;
}

export const FilterBar = memo(({
    search,
    onSearchChange,
    statusFilter,
    onStatusChange,
    totalResults,
    onExport
}: FilterBarProps) => {

    const statuses = [
        { value: ResultUnitStatus.DRAFT, label: 'Brouillon', icon: Clock },
        { value: ResultUnitStatus.IN_PROGRESS, label: 'En cours', icon: Loader2 },
        { value: ResultUnitStatus.SUBMITTED, label: 'Soumis', icon: Send },
        { value: ResultUnitStatus.VALIDATED, label: 'Validé', icon: CheckCircle },
        { value: ResultUnitStatus.REJECTED, label: 'Rejeté', icon: Trash2 },
    ];

    return (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 animate-in fade-in slide-in-from-top-2 duration-500">
            <div className="flex flex-wrap items-center gap-4 flex-1">
                {/* Global Search */}
                <div className="relative group flex-1 max-w-md">
                    <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors ${search ? 'text-blue-600' : 'text-slate-400'}`}>
                        <Search size={18} />
                    </div>
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Rechercher par dossier, entreprise, email..."
                        className="w-full pl-11 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-medium transition-all focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-600 dark:focus:border-blue-500 outline-none placeholder:text-slate-400"
                    />
                    {search && (
                        <button
                            onClick={() => onSearchChange('')}
                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>

                {/* Status Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800">
                    <button
                        onClick={() => onStatusChange(null)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${statusFilter === null
                            ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-600'
                            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                            }`}
                    >
                        Tous
                    </button>
                    {statuses.map((s) => {
                        const Icon = s.icon;
                        const isSelected = statusFilter === s.value;
                        return (
                            <button
                                key={s.value}
                                onClick={() => onStatusChange(s.value)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${isSelected
                                    ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-600'
                                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                                    }`}
                            >
                                <Icon size={14} className={isSelected && s.value === ResultUnitStatus.IN_PROGRESS ? 'animate-spin' : ''} />
                                {s.label}
                            </button>
                        );
                    })}
                </div>

                {/* Clear All */}
                {(search || statusFilter) && (
                    <button
                        onClick={() => {
                            onSearchChange('');
                            onStatusChange(null);
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-500 hover:text-red-600 transition-colors"
                    >
                        <RotateCcw size={14} />
                        Réinitialiser
                    </button>
                )}
            </div>

            {/* Actions & Count */}
            <div className="flex items-center gap-3">
                <button
                    onClick={onExport}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-black uppercase tracking-widest rounded-xl transition-all border border-slate-200 dark:border-slate-700"
                    title="Exporter en Excel"
                >
                    <Download size={16} />
                    Export
                </button>

                <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30">
                    <span className="text-xs font-black text-blue-600 uppercase tracking-widest leading-none">
                        {totalResults}
                    </span>
                    <span className="text-[10px] font-bold text-blue-400 uppercase tracking-tight">
                        Résultats
                    </span>
                </div>
            </div>
        </div>
    );
});

FilterBar.displayName = 'FilterBar';
