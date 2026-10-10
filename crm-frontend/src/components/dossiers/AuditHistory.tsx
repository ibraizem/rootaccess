import React, { memo } from 'react';
import { motion } from 'framer-motion';
import {
    History, User, PlayCircle,
    Send, CheckCircle2, XCircle, Ban,
    Clock
} from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '../../lib/utils';

interface AuditEvent {
    id: string;
    type: string;
    createdAt: string;
    actor?: {
        name: string;
        image?: string;
    } | null;
    payload?: any;
}

interface AuditHistoryProps {
    events: AuditEvent[];
    loading?: boolean;
}

const EVENT_CONFIG: Record<string, { icon: any, color: string, label: string, bg: string }> = {
    'ResultUnitCreated': { icon: PlayCircle, color: 'text-blue-600', bg: 'bg-blue-50', label: 'Dossier créé' },
    'ResultUnitStarted': { icon: PlayCircle, color: 'text-blue-600', bg: 'bg-blue-50', label: 'Production démarrée' },
    'ResultUnitSubmitted': { icon: Send, color: 'text-amber-600', bg: 'bg-amber-50', label: 'Soumis pour validation' },
    'ResultUnitValidated': { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50', label: 'Dossier validé contractuellement' },
    'ResultUnitRejected': { icon: XCircle, color: 'text-rose-600', bg: 'bg-rose-50', label: 'Dossier rejeté' },
    'ResultUnitCancelled': { icon: Ban, color: 'text-slate-600', bg: 'bg-slate-50', label: 'Dossier annulé / supprimé' },
};

export const AuditHistory = memo(({ events, loading }: AuditHistoryProps) => {
    if (loading) {
        return (
            <div className="space-y-4 animate-pulse">
                {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-slate-50 dark:bg-slate-800/50 rounded-xl" />
                ))}
            </div>
        );
    }

    if (!events || events.length === 0) {
        return (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                <History size={40} className="mb-3 opacity-20" />
                <p className="text-xs font-bold uppercase tracking-widest">Aucun historique disponible</p>
            </div>
        );
    }

    return (
        <div className="relative pl-8 space-y-8 before:absolute before:inset-y-0 before:left-[15px] before:w-[2px] before:bg-slate-100 dark:before:bg-slate-800">
            {events.map((event, index) => {
                const config = EVENT_CONFIG[event.type] || {
                    icon: Clock,
                    color: 'text-slate-500',
                    bg: 'bg-slate-50',
                    label: event.type
                };
                const Icon = config.icon;

                return (
                    <motion.div
                        key={event.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05 }}
                        className="relative"
                    >
                        {/* Dot / Icon Container */}
                        <div className={cn(
                            "absolute -left-[23px] top-0 w-[46px] h-[46px] rounded-full border-4 border-white dark:border-slate-900 flex items-center justify-center shadow-sm z-10 transition-transform hover:scale-110",
                            config.bg,
                            config.color
                        )}>
                            <Icon size={18} strokeWidth={2.5} />
                        </div>

                        {/* Content Card */}
                        <div className="bg-white dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-sm hover:shadow-md transition-shadow group">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className={cn("text-xs font-black uppercase tracking-widest", config.color)}>
                                    {config.label}
                                </h4>
                                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase flex items-center gap-1.5">
                                    <Clock size={12} />
                                    {format(new Date(event.createdAt), "d MMMM 'à' HH:mm", { locale: fr })}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {event.actor ? (
                                    <div className="flex items-center gap-2 px-2 py-1 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700/50">
                                        {event.actor.image ? (
                                            <img src={event.actor.image} alt="" className="w-5 h-5 rounded-full ring-1 ring-slate-200" />
                                        ) : (
                                            <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                                                <User size={10} className="text-blue-600" />
                                            </div>
                                        )}
                                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                            {event.actor.name}
                                        </span>
                                    </div>
                                ) : (
                                    <span className="text-[10px] font-bold text-slate-400 italic">Système Automatique</span>
                                )}

                                {event.payload?.reason && (
                                    <div className="flex-1 ml-2 px-3 py-1.5 bg-rose-50/50 dark:bg-rose-900/10 border border-rose-100/50 dark:border-rose-500/20 rounded-lg text-[11px] text-rose-700 dark:text-rose-400 italic font-medium leading-relaxed">
                                        "{event.payload.reason}"
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                );
            })}
        </div>
    );
});
