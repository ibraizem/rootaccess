import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';

interface ErrorStateProps {
    error: Error | null;
    onRetry: () => void;
    title?: string;
    compact?: boolean;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
    error,
    onRetry,
    title = 'Une erreur est survenue',
    compact = false
}) => {
    if (!error) return null;

    if (compact) {
        return (
            <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-xl">
                <AlertCircle size={20} className="text-red-500 shrink-0" />
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-red-700 dark:text-red-300 truncate">
                        {error.message || title}
                    </p>
                </div>
                <button
                    onClick={onRetry}
                    className="p-2 text-red-600 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                    title="Réessayer"
                >
                    <RefreshCw size={16} />
                </button>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-center py-16 px-8 text-center">
            <div className="p-4 bg-red-100 dark:bg-red-900/20 rounded-2xl mb-6">
                <AlertCircle size={48} className="text-red-500" />
            </div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {title}
            </h3>
            <p className="text-slate-500 dark:text-slate-400 mb-6 max-w-md">
                {error.message || 'Impossible de charger les données. Veuillez réessayer.'}
            </p>
            <Button
                onClick={onRetry}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-3 rounded-xl flex items-center gap-2"
            >
                <RefreshCw size={18} />
                Réessayer
            </Button>
        </div>
    );
};
