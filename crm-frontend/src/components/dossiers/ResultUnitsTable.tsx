import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Building2, Mail, MapPin, FileText, Smartphone,
    Zap, Check, CheckCircle, Clock, Loader2, X, ArrowRight, Trash2
} from 'lucide-react';
import { ResultUnit, ResultUnitStatus } from '../../services/api';
import apiService from '../../services/api';

interface ResultUnitsTableProps {
    resultUnits: ResultUnit[];
    loading: boolean;
    isManagerOrAdmin: boolean;
    onToggleChecklist: (unitId: string, itemId: string, status: boolean) => void;
    onSyncChecklist: (unitId: string) => void;
    onSubmitUR: (unitId: string) => void;
    onValidateUR: (unitId: string) => void;
    onRejectUR: (params: { unitId: string, reason: string }) => void;
    onDeleteUR: (params: { unitId: string, reason: string }) => void;
    onViewLead: (ur: ResultUnit) => void;
}

export const ResultUnitsTable: React.FC<ResultUnitsTableProps> = ({
    resultUnits,
    loading,
    isManagerOrAdmin,
    onToggleChecklist,
    onSyncChecklist,
    onSubmitUR,
    onValidateUR,
    onRejectUR,
    onDeleteUR,
    onViewLead
}) => {
    return (
        <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm text-left border-separate border-spacing-y-4 px-8">
                <thead className="text-[10px] text-slate-400 uppercase tracking-[0.2em] font-black">
                    <tr>
                        <th className="px-6 py-4">Identité Dossier</th>
                        <th className="px-6 py-4">Checklist Conformité</th>
                        <th className="px-4 py-4">Tarification</th>
                        <th className="px-4 py-4">Progression</th>
                        <th className="px-4 py-4 text-center">Status</th>
                        <th className="px-4 py-4 text-right pr-12">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    <AnimatePresence>
                        {resultUnits.map((ur, index) => {
                            const completedCount = ur.checklistItems?.filter(i => i.isValid).length || 0;
                            const totalCount = ur.checklistItems?.length || 0;
                            const isComplete = totalCount > 0 && completedCount === totalCount;
                            const hasEmptyChecklist = totalCount === 0;

                            return (
                                <motion.tr
                                    key={ur.id}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    transition={{ delay: index * 0.05 }}
                                    className="group transition-all"
                                >
                                    {/* Identité UR */}
                                    <td className="px-6 py-5 bg-white dark:bg-slate-900 first:rounded-l-2xl border-y border-l border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all">
                                        <div className="flex items-start gap-4">
                                            <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-500/10 flex items-center justify-center text-primary-600 dark:text-primary-400 font-black text-xs border border-primary-100 dark:border-primary-500/20 flex-shrink-0 mt-1">
                                                {ur.id.slice(-2).toUpperCase()}
                                            </div>
                                            <div className="flex flex-col gap-2 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    {(ur.lead as any)?.customFields?.SIREN || (ur.lead as any)?.customFields?.siren || (ur.lead as any)?.customFields?.SIRET || (ur.lead as any)?.customFields?.siret ? (
                                                        <span className="font-mono text-[10px] font-black text-primary-900 dark:text-primary-100 border border-primary-200 dark:border-primary-700 px-1.5 py-0.5 rounded bg-primary-50 dark:bg-primary-900/40 shadow-sm whitespace-nowrap">
                                                            SIREN: {(ur.lead as any).customFields.SIREN || (ur.lead as any).customFields.siren || (ur.lead as any).customFields.SIRET || (ur.lead as any).customFields.siret}
                                                        </span>
                                                    ) : (
                                                        <span className="font-mono text-[10px] font-black text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800">
                                                            #{ur.id.slice(-6).toUpperCase()}
                                                        </span>
                                                    )}
                                                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-tighter">
                                                        {new Date(ur.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                                    </span>
                                                </div>

                                                <div className="font-black text-slate-900 dark:text-white text-base truncate leading-tight">
                                                    {(() => {
                                                        const cf = (ur.lead as any)?.customFields || {};
                                                        const nom = cf.Nom || cf.nom || '';
                                                        const prenom = cf.Prenom || cf.prenom || cf.Prénom || '';
                                                        const combined = `${nom} ${prenom}`.trim();
                                                        return ur.lead?.contactName || combined || cf.contact || cf.Contact || 'Contact Inconnu';
                                                    })()}
                                                </div>

                                                <div className="flex flex-col gap-1.5">
                                                    <div className="flex flex-col gap-0.5">
                                                        <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5 uppercase tracking-wide">
                                                            <Building2 size={12} className="text-primary-500" />
                                                            {ur.lead?.company || (ur.lead as any)?.customFields?.societe || (ur.lead as any)?.customFields?.entreprise || (ur.lead as any)?.customFields?.Société || 'Dossier Industriel'}
                                                        </div>
                                                        {ur.lead?.email && (
                                                            <div className="text-[10px] font-bold text-primary-600 dark:text-primary-400 flex items-center gap-1.5 truncate">
                                                                <Mail size={12} />
                                                                {ur.lead.email}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col gap-1 mt-1 pt-1.5 border-t border-slate-100 dark:border-slate-800/50">
                                                        {/* Adresse */}
                                                        {((ur.lead as any)?.customFields?.adresse || (ur.lead as any)?.customFields?.Adresse) && (
                                                            <div className="flex items-start gap-1.5">
                                                                <MapPin size={12} className="text-slate-400 mt-0.5" />
                                                                <div className="text-[10px] leading-tight">
                                                                    <span className="font-black text-slate-500 dark:text-slate-400 uppercase mr-1">Adresse:</span>
                                                                    <span className="font-bold text-slate-600 dark:text-slate-300">
                                                                        {(ur.lead as any).customFields.adresse || (ur.lead as any).customFields.Adresse}
                                                                        {((ur.lead as any).customFields.cp || (ur.lead as any).customFields.ville) &&
                                                                            `, ${(ur.lead as any).customFields.cp || ''} ${(ur.lead as any).customFields.ville || ''}`.trim()
                                                                        }
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Activités */}
                                                        {((ur.lead as any)?.customFields?.Activites || (ur.lead as any)?.customFields?.activites || (ur.lead as any)?.customFields?.Activités) && (
                                                            <div className="flex items-start gap-1.5">
                                                                <FileText size={12} className="text-slate-400 mt-0.5" />
                                                                <div className="text-[10px] leading-tight">
                                                                    <span className="font-black text-slate-500 dark:text-slate-400 uppercase mr-1">Activites:</span>
                                                                    <span className="font-bold text-slate-600 dark:text-slate-300">
                                                                        {(ur.lead as any).customFields.Activites || (ur.lead as any).customFields.activites || (ur.lead as any).customFields.Activités}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Département */}
                                                        {((ur.lead as any)?.customFields?.Departement || (ur.lead as any)?.customFields?.departement) && (
                                                            <div className="flex items-start gap-1.5">
                                                                <MapPin size={12} className="text-slate-400 mt-0.5" />
                                                                <div className="text-[10px] leading-tight">
                                                                    <span className="font-black text-slate-500 dark:text-slate-400 uppercase mr-1">Departement:</span>
                                                                    <span className="font-bold text-slate-600 dark:text-slate-300">
                                                                        {(ur.lead as any).customFields.Departement || (ur.lead as any).customFields.departement}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Mobile */}
                                                        {((ur.lead as any)?.customFields?.Numero_mobile || (ur.lead as any)?.customFields?.portable || (ur.lead as any)?.customFields?.mobile) && (
                                                            <div className="flex items-start gap-1.5">
                                                                <Smartphone size={12} className="text-slate-400 mt-0.5" />
                                                                <div className="text-[10px] leading-tight">
                                                                    <span className="font-black text-slate-500 dark:text-slate-400 uppercase mr-1">Mobile:</span>
                                                                    <span className="font-bold text-slate-600 dark:text-slate-300">
                                                                        {(ur.lead as any).customFields.Numero_mobile || (ur.lead as any).customFields.portable || (ur.lead as any).customFields.mobile}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Checklist */}
                                    <td className="px-6 py-5 bg-white dark:bg-slate-900 border-y border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all">
                                        {hasEmptyChecklist ? (
                                            <button
                                                onClick={() => onSyncChecklist(ur.id)}
                                                className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl font-black text-[10px] uppercase hover:bg-amber-100 dark:hover:bg-amber-500/10 transition-all active:scale-95 animate-pulse"
                                            >
                                                <Zap size={12} fill="currentColor" />
                                                Générer Checklist
                                            </button>
                                        ) : (
                                            <div className="flex flex-col gap-2 min-w-[220px] max-w-[320px]">
                                                {ur.checklistItems?.map(item => (
                                                    <button
                                                        key={item.id}
                                                        disabled={!isManagerOrAdmin || ur.status === ResultUnitStatus.VALIDATED}
                                                        onClick={() => onToggleChecklist(ur.id, item.id, !item.isValid)}
                                                        className={`group/item flex items-center gap-3 px-3 py-2 rounded-xl border transition-all ${item.isValid
                                                            ? 'bg-emerald-50/50 dark:bg-emerald-500/5 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 shadow-sm'
                                                            : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 hover:border-primary-400/50 dark:hover:border-primary-500/30'
                                                            } ${(!isManagerOrAdmin || ur.status === ResultUnitStatus.VALIDATED) ? 'opacity-60 cursor-not-allowed' : 'hover:translate-x-1 active:scale-[0.98]'}`}
                                                    >
                                                        <div className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${item.isValid
                                                            ? 'bg-emerald-500 border-emerald-500 text-white'
                                                            : 'border-slate-300 dark:border-slate-600 group-hover/item:border-primary-400'
                                                            }`}>
                                                            {item.isValid && <Check size={12} strokeWidth={4} />}
                                                        </div>
                                                        <span className="text-[11px] font-bold tracking-tight uppercase text-left leading-tight">
                                                            {item.label}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </td>

                                    {/* Prix */}
                                    <td className="px-4 py-5 bg-white dark:bg-slate-900 border-y border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all">
                                        <div className="flex flex-col">
                                            <span className="text-base font-black text-slate-900 dark:text-white leading-none">
                                                {(ur as any).unitPriceHT || 0}<span className="text-xs ml-0.5 opacity-50">€</span>
                                            </span>
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Prix Unitaire HT</span>
                                        </div>
                                    </td>

                                    {/* Progression */}
                                    <td className="px-4 py-5 bg-white dark:bg-slate-900 border-y border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all">
                                        <div className="space-y-2 w-32">
                                            <div className="flex justify-between items-end">
                                                <span className={`text-[10px] font-black uppercase tracking-tighter ${isComplete ? 'text-emerald-500' : 'text-primary-500'}`}>
                                                    {Math.round((completedCount / (totalCount || 1)) * 100)}%
                                                </span>
                                                <span className="text-[9px] font-bold text-slate-400">{completedCount}/{totalCount}</span>
                                            </div>
                                            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                <motion.div
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${(completedCount / (totalCount || 1)) * 100}%` }}
                                                    className={`h-full rounded-full ${isComplete
                                                        ? 'bg-gradient-to-r from-emerald-400 to-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                                                        : 'bg-gradient-to-r from-primary-400 to-primary-600 shadow-[0_0_10px_rgba(37,99,235,0.3)]'}`}
                                                />
                                            </div>
                                        </div>
                                    </td>

                                    {/* Status */}
                                    <td className="px-4 py-5 bg-white dark:bg-slate-900 border-y border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all text-center">
                                        {ur.status === ResultUnitStatus.VALIDATED ? (
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl font-black text-[10px] uppercase border border-emerald-100 dark:border-emerald-500/20">
                                                <CheckCircle size={12} fill="currentColor" className="opacity-20" />
                                                Validé
                                            </div>
                                        ) : ur.status === ResultUnitStatus.SUBMITTED ? (
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl font-black text-[10px] uppercase border border-blue-100 dark:border-blue-500/20">
                                                <Clock size={12} fill="currentColor" className="opacity-20" />
                                                En Contrôle
                                            </div>
                                        ) : isComplete ? (
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl font-black text-[10px] uppercase border border-indigo-100 dark:border-indigo-500/20 animate-pulse">
                                                <Zap size={12} fill="currentColor" className="opacity-20" />
                                                Prêt
                                            </div>
                                        ) : (
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-xl font-black text-[10px] uppercase border border-slate-100 dark:border-slate-700">
                                                <Loader2 size={12} className="animate-spin opacity-40" />
                                                Production
                                            </div>
                                        )}
                                    </td>

                                    {/* Actions */}
                                    <td className="px-6 py-5 bg-white dark:bg-slate-900 last:rounded-r-2xl border-y border-r border-slate-50 dark:border-slate-800/50 shadow-sm group-hover:shadow-md transition-all text-right pr-6">
                                        <div className="flex items-center justify-end gap-2 translate-x-1 opacity-0 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300">
                                            {ur.status === ResultUnitStatus.SUBMITTED && isManagerOrAdmin ? (
                                                <>
                                                    <button
                                                        onClick={() => {
                                                            const reason = prompt("Raison du rejet :");
                                                            if (reason) onRejectUR({ unitId: ur.id, reason });
                                                        }}
                                                        className="p-2 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-xl hover:bg-rose-100 transition-all active:scale-95 border border-rose-100 dark:border-rose-500/20"
                                                        title="Refuser"
                                                    >
                                                        <X size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => onValidateUR(ur.id)}
                                                        className="p-2 bg-emerald-500 text-white rounded-xl hover:bg-emerald-600 transition-all active:scale-95 shadow-lg shadow-emerald-500/30"
                                                        title="Valider"
                                                    >
                                                        <CheckCircle size={18} />
                                                    </button>
                                                </>
                                            ) : ur.status !== ResultUnitStatus.VALIDATED && isComplete ? (
                                                <button
                                                    onClick={() => onSubmitUR(ur.id)}
                                                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-black text-[10px] uppercase hover:bg-indigo-700 transition-all active:scale-95 shadow-lg shadow-indigo-600/30"
                                                >
                                                    Soumettre
                                                    <ArrowRight size={14} />
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => onViewLead(ur)}
                                                    className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-500/10 rounded-xl transition-all"
                                                    title="Voir le lead"
                                                >
                                                    <FileText size={18} />
                                                </button>
                                            )}

                                            {ur.status === ResultUnitStatus.VALIDATED && (
                                                <button
                                                    onClick={() => apiService.downloadResultUnitPdf(ur.id)}
                                                    className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-xl transition-all"
                                                    title="Rapport PDF"
                                                >
                                                    <FileText size={18} />
                                                </button>
                                            )}

                                            {isManagerOrAdmin && ur.status !== ResultUnitStatus.VALIDATED && (
                                                <button
                                                    onClick={() => {
                                                        const reason = prompt("Raison de la suppression :");
                                                        if (reason) onDeleteUR({ unitId: ur.id, reason });
                                                    }}
                                                    className="p-2 text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </motion.tr>
                            );
                        })}
                    </AnimatePresence>
                </tbody>
            </table>
        </div>
    );
};
