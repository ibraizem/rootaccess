import React, { memo } from 'react';
import { Check, Circle, ArrowRight } from 'lucide-react';
import { ResultUnitStatus } from '../../services/api';

interface WorkflowTimelineProps {
    currentStatus: ResultUnitStatus;
}

const WORKFLOW_STEPS = [
    { status: ResultUnitStatus.DRAFT, label: 'Brouillon' },
    { status: ResultUnitStatus.IN_PROGRESS, label: 'En cours' },
    { status: ResultUnitStatus.SUBMITTED, label: 'Soumis' },
    { status: ResultUnitStatus.VALIDATED, label: 'Validé' }
];

const getStatusIndex = (status: ResultUnitStatus): number => {
    // Handle rejected/cancelled as special cases
    if (status === ResultUnitStatus.REJECTED) return -1;
    if (status === ResultUnitStatus.CANCELLED) return -2;
    return WORKFLOW_STEPS.findIndex(step => step.status === status);
};

export const WorkflowTimeline = memo(({ currentStatus }: WorkflowTimelineProps) => {
    const currentIndex = getStatusIndex(currentStatus);
    const isRejected = currentStatus === ResultUnitStatus.REJECTED;
    const isCancelled = currentStatus === ResultUnitStatus.CANCELLED;

    if (isRejected) {
        return (
            <div className="flex items-center justify-center py-3 px-6 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-2xl">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center">
                        <span className="text-white text-xs font-black">✕</span>
                    </div>
                    <span className="text-sm font-bold text-red-600 uppercase tracking-wide">
                        Dossier Rejeté — Corrections requises
                    </span>
                </div>
            </div>
        );
    }

    if (isCancelled) {
        return (
            <div className="flex items-center justify-center py-3 px-6 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl">
                <span className="text-sm font-bold text-slate-500 uppercase tracking-wide">
                    Dossier Annulé
                </span>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-between py-4 px-6 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
            {WORKFLOW_STEPS.map((step, index) => {
                const isCompleted = currentIndex > index;
                const isCurrent = currentIndex === index;
                const isUpcoming = currentIndex < index;

                return (
                    <React.Fragment key={step.status}>
                        {/* Step Circle */}
                        <div className="flex flex-col items-center gap-2">
                            <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm transition-all duration-300 ${isCompleted
                                        ? 'bg-green-600 text-white shadow-lg shadow-green-200 dark:shadow-green-900/30'
                                        : isCurrent
                                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 dark:shadow-blue-900/30 ring-4 ring-blue-100 dark:ring-blue-900/50'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                                    }`}
                            >
                                {isCompleted ? (
                                    <Check size={18} strokeWidth={3} />
                                ) : (
                                    <span>{index + 1}</span>
                                )}
                            </div>
                            <span
                                className={`text-[10px] font-bold uppercase tracking-widest transition-colors ${isCompleted
                                        ? 'text-green-600'
                                        : isCurrent
                                            ? 'text-blue-600'
                                            : 'text-slate-400'
                                    }`}
                            >
                                {step.label}
                            </span>
                        </div>

                        {/* Connector Line (not after last step) */}
                        {index < WORKFLOW_STEPS.length - 1 && (
                            <div className="flex-1 mx-3 h-1 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${currentIndex > index
                                            ? 'bg-green-600 w-full'
                                            : currentIndex === index
                                                ? 'bg-blue-600 w-1/2'
                                                : 'w-0'
                                        }`}
                                />
                            </div>
                        )}
                    </React.Fragment>
                );
            })}
        </div>
    );
});

WorkflowTimeline.displayName = 'WorkflowTimeline';
