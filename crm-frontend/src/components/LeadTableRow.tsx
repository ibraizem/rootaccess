import React, { ReactNode, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2, Zap, Mail, MessageSquare, Phone } from 'lucide-react';
import { ColumnDef, LeadTableService } from '../services/LeadTableService';
import { Lead as GlobalLead, User as GlobalUser } from '../types';

interface Lead extends GlobalLead {
    campaigns?: Array<{
        campaign?: {
            process?: any;
        };
    }>;
    frozenAt?: string | Date;
    [key: string]: any;
}

interface Phase {
    name: string;
    statuses: string[];
    triggerToNext?: string;
}

type User = GlobalUser;

interface ConfirmModal {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: 'danger' | 'warning' | 'info';
    confirmText?: string;
    extraActionText?: string;
    onExtraAction?: () => void;
}

interface UrCreatedNotification {
    urId: string;
    leadCompany: string;
    cdoId: string;
}

interface LeadTableRowProps {
    lead: Lead;
    columns: ColumnDef[];
    isSelected: boolean;
    toggleSelect: (id: string) => void;
    activePhaseIdx: number;
    phases: Phase[];
    currentUser: User | null;
    updateLead: (id: string, updates: any) => Promise<any>;
    handleViewLead: (lead: Lead) => void;
    onAction: (lead: Lead, type: string) => void;
    isTriggerStatusForLead: (lead: Lead, status: string) => boolean;
    isStep2TriggerForLead: (lead: Lead, status: string) => boolean;
    getLeadStatuses: (lead: Lead) => string[];
    nextPhaseName: string;
    setConfirmModal: (modal: ConfirmModal) => void;
    getCdoIdForLead: (lead: Lead) => string | null;
    setUrCreatedNotification: (notification: UrCreatedNotification) => void;
    setActionModalLead: (lead: Lead) => void;
    setActiveActionModal: (modal: 'email' | 'sms' | 'call' | 'schedule' | null) => void;
    success: (message: string, options?: any) => void;
    showError: (message: string, options?: any) => void;
    enrichingLeadIds: Set<string>;
}

export const LeadTableRow: React.FC<LeadTableRowProps> = ({
    lead,
    columns,
    isSelected,
    toggleSelect,
    activePhaseIdx,
    phases,
    currentUser,
    updateLead,
    handleViewLead,
    onAction,
    isTriggerStatusForLead,
    isStep2TriggerForLead,
    getLeadStatuses,
    nextPhaseName,
    setConfirmModal,
    getCdoIdForLead,
    setUrCreatedNotification,
    setActionModalLead,
    setActiveActionModal,
    success,
    showError,
    enrichingLeadIds
}) => {
    const { t } = useTranslation();
    const isLeadEnriched = useMemo((): boolean => {
        // Un lead est considéré comme "enrichi" s'il possède à la fois des données Sirene (SIRET ou Code NAF)
        // ET des données Google (Note ou Nombre d'avis).
        // On ne se base plus sur le téléphone qui est souvent présent à l'import.
        const hasSirene = !!lead.siret || !!lead.codeNafApe || !!lead.customFields?.sireneData;
        const hasGoogle = !!lead.noteGoogle || lead.rating !== undefined || !!lead.customFields?.lastGoogleSync;
        
        return hasSirene && hasGoogle;
    }, [lead.siret, lead.codeNafApe, lead.noteGoogle, lead.rating, lead.customFields]);

    const handleStatusChange = useCallback(async (e: React.ChangeEvent<HTMLSelectElement>) => {
        e.stopPropagation();
        const newStatus = e.target.value;
        const isTrigger = isTriggerStatusForLead(lead, newStatus);
        const isCurrentTrigger = isTriggerStatusForLead(lead, lead.status || '');

        if (isCurrentTrigger && newStatus !== lead.status) {
            if (currentUser?.role !== 'SUPER_ADMIN') {
                e.target.value = lead.status || '';
                return;
            }
            setConfirmModal({
                isOpen: true,
                title: 'Modifier le statut déclencheur',
                message: `Vous êtes sur le point de modifier un lead ayant déjà généré une UR. Changer ce statut supprimera l'UR associée.`,
                variant: 'warning',
                onConfirm: async () => {
                    try {
                        await updateLead(lead.id, { status: newStatus });
                        success("Statut mis à jour");
                    } catch (error) {
                        showError("Erreur lors de la mise à jour.");
                    } finally {
                        setConfirmModal({
                            isOpen: false,
                            title: '',
                            message: '',
                            onConfirm: () => {}
                        });
                    }
                }
            });
            e.target.value = lead.status || '';
            return;
        }

        const isStep2Trigger = isStep2TriggerForLead(lead, newStatus);
        if (isStep2Trigger && newStatus !== lead.status) {
            // Calculer le premier statut de Phase 2 (ex: EN_ATTENTE) au lieu d'envoyer le trigger
            const nextPhaseIdx = activePhaseIdx + 1;
            const nextPhase = phases[nextPhaseIdx];
            const phase2EntryStatus = nextPhase?.statuses?.find(s => s !== 'REJETE') || newStatus;
            
            setConfirmModal({
                isOpen: true,
                title: `Transférer vers ${nextPhaseName} ?`,
                message: `Ce lead va être déplacé vers l'onglet "${nextPhaseName}" avec le statut "${phase2EntryStatus}".\n\n📅 RDV déjà planifié ? Si non, vous pourrez planifier un rendez-vous juste après.`,
                variant: 'info',
                confirmText: 'Transférer et planifier un RDV',
                extraActionText: 'Déjà planifié (transférer sans RDV)',
                onConfirm: async () => {
                    try {
                        await updateLead(lead.id, { status: phase2EntryStatus });
                        success(`Lead transféré vers ${nextPhaseName}`);
                        setActionModalLead(lead);
                        setActiveActionModal('schedule');
                    } catch (error) {
                        showError('Erreur lors du transfert.');
                    } finally {
                        setConfirmModal({
                            isOpen: false,
                            title: '',
                            message: '',
                            onConfirm: () => {}
                        });
                    }
                },
                onExtraAction: async () => {
                    try {
                        await updateLead(lead.id, { status: phase2EntryStatus });
                        success(`Lead transféré vers ${nextPhaseName}`);
                    } catch (error) {
                        showError('Erreur lors du transfert.');
                    }
                }
            });
            e.target.value = lead.status || '';
            return;
        }

        if (isTrigger && newStatus !== lead.status) {
            const cdoId = getCdoIdForLead(lead);
            setConfirmModal({
                isOpen: true,
                title: 'Créer une Unité de Résultat ?',
                message: `En passant au statut "${newStatus}", une Unité de Résultat sera créée automatiquement.`,
                variant: 'info',
                confirmText: 'Créer l\'UR',
                onConfirm: async () => {
                    try {
                        const result = await updateLead(lead.id, { status: newStatus });
                        if (result?.urCreated) {
                            success('UR créée !');
                            setUrCreatedNotification({
                                urId: result.urCreated.urId,
                                leadCompany: lead.company || '',
                                cdoId: cdoId || result.urCreated.cdoId
                            });
                        }
                    } finally {
                        setConfirmModal({
                            isOpen: false,
                            title: '',
                            message: '',
                            onConfirm: () => {}
                        });
                    }
                }
            });
            e.target.value = lead.status || '';
            return;
        }

        try {
            await updateLead(lead.id, { status: newStatus });
        } catch (error) {
            console.error('Error updating lead status:', error);
        }
    }, [lead, currentUser, isTriggerStatusForLead, isStep2TriggerForLead, nextPhaseName, updateLead, success, showError, setConfirmModal, setActionModalLead, setActiveActionModal, getCdoIdForLead, setUrCreatedNotification]);

    const handleEnrichment = useCallback(() => {
        if (!isLeadEnriched) {
            onAction(lead, 'enrich');
        }
    }, [isLeadEnriched, onAction, lead]);

    const handleQuickAction = useCallback((type: 'email' | 'sms' | 'call') => {
        setActionModalLead(lead);
        setActiveActionModal(type);
    }, [setActionModalLead, setActiveActionModal, lead]);

    const statusOptions = useMemo(() => {
        const currentPhase = phases[activePhaseIdx];
        const phaseStatuses = currentPhase?.statuses || getLeadStatuses(lead);
        const triggerToNext = currentPhase?.triggerToNext;
        const statusSet = new Set([...phaseStatuses, lead.status || '']);
        if (triggerToNext) statusSet.add(triggerToNext);
        return Array.from(statusSet);
    }, [phases, activePhaseIdx, getLeadStatuses, lead.status]);

    const isStatusDisabled = useMemo(() => {
        const triggerStatus = getLeadStatuses(lead).find(s => isTriggerStatusForLead(lead, s));
        return ((lead.status === triggerStatus) && currentUser?.role !== 'SUPER_ADMIN') || !!lead.frozenAt;
    }, [lead.status, getLeadStatuses, isTriggerStatusForLead, currentUser?.role, lead.frozenAt]);

    return (
        <tr onClick={() => handleViewLead(lead)} className={`bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group border-b border-slate-100 dark:border-slate-800 cursor-pointer ${isSelected ? 'bg-primary-50/50 dark:bg-primary-900/10' : ''}`}>
            <td className="p-3 w-4" onClick={(e) => e.stopPropagation()}>
                <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(lead.id)}
                    className="rounded border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-950 text-primary-600 focus:ring-primary-500 focus:ring-offset-white dark:focus:ring-offset-slate-900 cursor-pointer"
                />
            </td>
            {columns.filter(c => c.visible).map((col) => (
                <td key={col.key} className="px-3 py-2.5" style={{ width: col.width, minWidth: col.width }}>
                    {col.key === 'status' ? (
                        <select
                            onClick={(e) => e.stopPropagation()}
                            value={lead.status || ''}
                            disabled={isStatusDisabled}
                            onChange={handleStatusChange}
                            className={`
                        px-2 py-0.5 rounded text-[9px] font-black uppercase border cursor-pointer outline-none focus:ring-1 focus:ring-primary-500 bg-white dark:bg-slate-900 tracking-widest leading-none
                        text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800
                    `}
                        >
                            {statusOptions.map((status) => (
                                <option key={status} value={status}>{status}</option>
                            ))}
                        </select>
                    ) : col.key === 'score' ? (
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-black border transition-colors ${(lead.score || 0) >= 80 ? 'text-green-600 bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800' : 'text-slate-500 bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700'}`}>
                            {lead.score ?? 0}
                        </div>
                    ) : col.key === 'createdAt' ? (
                        <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                {new Date(lead.createdAt || '').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                            </span>
                            <span className="text-[9px] text-slate-400 font-medium">
                                {new Date(lead.createdAt || '').toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </div>
                    ) : col.key === 'createdBy' ? (
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-tighter">{(lead as any).createdBy || '-'}</span>
                    ) : col.key === 'company' ? (
                        <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900 dark:text-slate-200">
                                {(() => {
                                    const val = LeadTableService.getCellValue(lead, col.key, col.originalKey);
                                    return (val !== null && val !== undefined && val !== '') ? String(val) : '-';
                                })()}
                            </span>
                            {lead.customFields?.sireneData?.isEmployeur && (
                                <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded">Employeur</span>
                            )}
                        </div>
                    ) : col.key === 'address' ? (
                        <div className="text-xs text-slate-900 dark:text-slate-200">
                            <div>
                                {(() => {
                                    const val = LeadTableService.getCellValue(lead, col.key, col.originalKey);
                                    return (val !== null && val !== undefined && val !== '') ? String(val) : '-';
                                })()}
                            </div>
                            {lead.customFields?.complement && (
                                <div className="text-slate-900 dark:text-slate-200">{lead.customFields.complement as ReactNode}</div>
                            )}
                        </div>
                    ) : col.key === 'allaxIntentScore' ? (
                        (() => {
                            const v = (lead as any).allaxIntentScore as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">-</span>;
                            const pct = Math.round(v * 100);
                            const tone = pct >= 75 ? 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-900/20 dark:border-emerald-800'
                              : pct >= 50 ? 'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800'
                              : pct >= 25 ? 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800'
                              : 'text-slate-500 bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700';
                            return (
                                <div className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-black border ${tone}`}>
                                    {pct}%
                                </div>
                            );
                        })()
                    ) : col.key === 'allaxIndustryFit' || col.key === 'allaxSizeFit' ? (
                        (() => {
                            const v = (lead as any)[col.key] as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">-</span>;
                            return <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{Math.round(v * 100)}%</span>;
                        })()
                    ) : col.key === 'allaxIsHiring' ? (
                        (() => {
                            const v = (lead as any).allaxIsHiring as boolean | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">-</span>;
                            return v
                              ? <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Oui</span>
                              : <span className="text-xs text-slate-400">Non</span>;
                        })()
                    ) : col.key === 'allaxSignals' ? (
                        (() => {
                            const signals = ((lead as any).allaxSignals as string[] | null | undefined) ?? [];
                            if (signals.length === 0) return <span className="text-xs text-slate-400">-</span>;
                            const SIGNAL_LABELS: Record<string, string> = {
                                hiring: 'Recrutement',
                                funding: 'Levée',
                                expanding: 'Expansion',
                                replatforming: 'Replatform',
                                partnership: 'Partenariat',
                                media_buzz: 'Média',
                                acquisition: 'M&A',
                                other: 'Autre',
                            };
                            return (
                                <div className="flex flex-wrap gap-1">
                                    {signals.slice(0, 3).map((s, i) => (
                                        <span key={i} className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                                            {SIGNAL_LABELS[s.toLowerCase()] ?? s}
                                        </span>
                                    ))}
                                    {signals.length > 3 && (
                                        <span className="text-[10px] text-slate-500 font-bold">+{signals.length - 3}</span>
                                    )}
                                </div>
                            );
                        })()
                    ) : col.key === 'allaxExtractedAt' ? (
                        (() => {
                            const v = (lead as any).allaxExtractedAt as string | Date | null | undefined;
                            if (!v) return <span className="text-xs text-slate-400">-</span>;
                            const d = new Date(v);
                            return <span className="text-[10px] font-bold text-slate-500 font-mono">{d.toLocaleDateString('fr-FR')}</span>;
                        })()
                    ) : col.key === 'solarPower' ? (
                        (() => {
                            const v = (lead as any).enrichedData?.solar?.input?.peak_kwc as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">—</span>;
                            return <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">{v.toFixed(1)} kWc</span>;
                        })()
                    ) : col.key === 'solarProduction' ? (
                        (() => {
                            const v = (lead as any).enrichedData?.solar?.analysis?.production_kwh_year as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">—</span>;
                            return <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">{t('solar.perYear', { value: Math.round(v).toLocaleString('fr-FR') })}</span>;
                        })()
                    ) : col.key === 'solarPayback' ? (
                        (() => {
                            const v = (lead as any).enrichedData?.solar?.simulation?.payback_years as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">—</span>;
                            return <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">{t('solar.paybackYears', { value: v.toFixed(1) })}</span>;
                        })()
                    ) : col.key === 'solarScore' ? (
                        (() => {
                            const v = (lead as any).enrichedData?.solar?.simulation?.potential_score as number | null | undefined;
                            if (v == null) return <span className="text-xs text-slate-400">—</span>;
                            const score = Math.round(v);
                            const tone = score >= 70
                              ? 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-900/20 dark:border-emerald-800/50'
                              : score >= 40
                                ? 'text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-900/20 dark:border-amber-800/50'
                                : 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-800/40 dark:border-slate-700/50';
                            return (
                                <div className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-black border tabular-nums ${tone}`}>
                                    {score}
                                </div>
                            );
                        })()
                    ) : (
                        <span className="text-xs text-slate-900 dark:text-slate-200">
                            {(() => {
                                const val = LeadTableService.getCellValue(lead, col.key, col.originalKey);
                                if (typeof val === 'boolean') return val ? 'Oui' : 'Non';
                                return (val !== null && val !== undefined && val !== '') ? String(val) : '-';
                            })()}
                        </span>
                    )}
                </td>
            ))}
            <td className="px-3 py-1.5 text-center sticky right-0 bg-white dark:bg-slate-900 z-10 shadow-l-md" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-center gap-1">
                    {/* 🎯 BOUTON ENRICHISSEMENT INTELLIGENT */}
                    <button 
                        onClick={handleEnrichment}
                        className={`p-1.5 rounded-lg transition-all relative ${
                            enrichingLeadIds.has(lead.id) 
                                ? 'text-purple-600 bg-purple-100 dark:bg-purple-900/30' 
                                : isLeadEnriched
                                    ? 'text-green-600 bg-green-100 dark:bg-green-900/30 cursor-not-allowed opacity-60'
                                    : 'text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20'
                        }`} 
                        title={
                            enrichingLeadIds.has(lead.id) 
                                ? 'Enrichissement en cours...' 
                                : isLeadEnriched
                                    ? 'Déjà enrichi ✓'
                                    : 'Enrichir Sirene + Google'
                        }
                        disabled={enrichingLeadIds.has(lead.id) || isLeadEnriched}
                        aria-label={enrichingLeadIds.has(lead.id) ? 'Enrichissement en cours' : isLeadEnriched ? 'Déjà enrichi' : 'Enrichir le lead'}
                    >
                        {enrichingLeadIds.has(lead.id) ? (
                            <Loader2 size={14} className="animate-spin" />
                        ) : isLeadEnriched ? (
                            <CheckCircle2 size={14} />
                        ) : (
                            <Zap size={14} />
                        )}
                    </button>
                    
                    <button 
                        onClick={() => handleQuickAction('email')} 
                        className="p-1.5 text-slate-600 hover:text-primary-600 dark:hover:text-primary-400 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-all" 
                        title="Email"
                        aria-label="Envoyer un email"
                    >
                        <Mail size={14} />
                    </button>
                    <button 
                        onClick={() => handleQuickAction('sms')} 
                        className="p-1.5 text-slate-600 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all" 
                        title="SMS"
                        aria-label="Envoyer un SMS"
                    >
                        <MessageSquare size={14} />
                    </button>
                    <button 
                        onClick={() => handleQuickAction('call')} 
                        className="p-1.5 text-slate-600 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all" 
                        title="Appeler"
                        aria-label="Appeler le lead"
                    >
                        <Phone size={14} />
                    </button>
                </div>
            </td>
        </tr>
    );
};
