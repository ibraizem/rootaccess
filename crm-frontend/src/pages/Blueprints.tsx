import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import apiService from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { ProcessBlueprint, BillingFrequency, BLUEPRINT_TOOL_META } from '../types';
import { BlueprintEditModal } from '../components/dossiers/BlueprintEditModal';
import {
    Plus,
    Package,
    Globe,
    Lock,
    Trash2,
    Copy,
    Edit,
    Loader2,
    Search,
    Zap,
    DollarSign,
    Clock,
    User,
    ChevronRight,
    X,
    Target,
    Shield,
    FileCheck2,
    AlertTriangle,
    PenTool,
    Users
} from 'lucide-react';

const ROLES_LABELS: Record<string, string> = {
    AGENT: 'Agent',
    MANAGER: 'Manager',
    VALIDATOR: 'Validateur',
    ADMIN: 'Admin',
    PARTNER: 'Partenaire',
};

export default function Blueprints() {
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'mine' | 'public'>('all');
    const [selectedBlueprint, setSelectedBlueprint] = useState<ProcessBlueprint | null>(null);
    const [editingBlueprint, setEditingBlueprint] = useState<ProcessBlueprint | null>(null);

    const { data: blueprints = [], isLoading } = useQuery({
        queryKey: ['blueprints', filter],
        queryFn: () => apiService.getBlueprints({
            publicOnly: filter === 'public',
            mine: filter === 'mine',
        }),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => apiService.deleteBlueprint(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['blueprints'] });
            success('Blueprint supprimé');
            setSelectedBlueprint(null);
        },
        onError: (err: any) => {
            toastError(err.response?.data?.message || 'Erreur lors de la suppression');
        },
    });

    const cloneMutation = useMutation({
        mutationFn: (id: string) => apiService.cloneBlueprint(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['blueprints'] });
            success('Blueprint cloné avec succès');
        },
        onError: (err: any) => {
            toastError(err.response?.data?.message || 'Erreur lors du clonage');
        },
    });

    const filteredBlueprints = blueprints.filter((bp: ProcessBlueprint) =>
        bp.name.toLowerCase().includes(search.toLowerCase()) ||
        bp.description?.toLowerCase().includes(search.toLowerCase())
    );

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    const getBillingLabel = (freq: BillingFrequency) => {
        switch (freq) {
            case BillingFrequency.WEEKLY: return 'Hebdo';
            case BillingFrequency.MONTHLY: return 'Mensuel';
            case BillingFrequency.ON_DEMAND: return 'Demande';
            default: return freq;
        }
    };

    const FILTER_TABS = [
        { id: 'all', label: 'Tous', icon: Package },
        { id: 'mine', label: 'Mes Blueprints', icon: User },
        { id: 'public', label: 'Publics', icon: Globe },
    ];

    return (
        <div className="space-y-3 pb-12 relative">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <Package size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Blueprints
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Modèles de configuration réutilisables pour vos CDO
                            </p>
                        </div>
                    </div>
                }
                right={
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate('/admin/blueprint-builder')}
                        className="font-bold text-[10px] uppercase flex items-center gap-1.5 transition-all"
                    >
                        <Plus size={12} />
                        Nouveau
                    </Button>
                }
            />

            <div className="max-w-7xl mx-auto px-4 mt-4">
                <div className="flex items-center gap-2 mb-4">
                    <div className="flex-1 relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Rechercher un blueprint..."
                            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10 outline-none transition-all"
                        />
                    </div>
                    <div className="flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                        {FILTER_TABS.map((f) => (
                            <button
                                key={f.id}
                                onClick={() => setFilter(f.id as 'all' | 'mine' | 'public')}
                                className={cn(
                                    'px-2.5 py-1 rounded-md text-[10px] font-black uppercase transition-all flex items-center gap-1.5',
                                    filter === f.id
                                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                                )}
                            >
                                <f.icon size={11} />
                                {f.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Content */}
                {isLoading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 size={32} className="animate-spin text-blue-600" />
                    </div>
                ) : filteredBlueprints.length === 0 ? (
                    <Card className="p-12 text-center">
                        <Package size={48} className="mx-auto text-slate-300 mb-4" />
                        <h3 className="text-xs font-semibold text-slate-500 mb-1">Aucun Blueprint</h3>
                        <p className="text-xs text-slate-400 mb-6">
                            Créez votre premier modèle de configuration pour automatiser vos CDO
                        </p>
                        <Button
                            variant="primary"
                            onClick={() => navigate('/admin/blueprint-builder')}
                            className="inline-flex items-center gap-2"
                        >
                            <Plus size={16} />
                            Créer un Blueprint
                        </Button>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredBlueprints.map((bp: ProcessBlueprint) => (
                            <div
                                key={bp.id}
                                className="p-3 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl hover:shadow hover:border-blue-200 dark:hover:border-blue-800 transition-all group"
                                onClick={() => setSelectedBlueprint(bp)}
                            >
                                <div className="flex items-start justify-between mb-2.5">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex items-center justify-center shrink-0">
                                            <Package size={16} className="text-blue-600" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-900 dark:text-white uppercase text-xs">
                                                {bp.name}
                                            </h3>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                {bp.isPublic ? (
                                                    <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-1.5 py-0.5 rounded flex-shrink-0">
                                                        <Globe size={9} />
                                                        PUBLIC
                                                    </span>
                                                ) : (
                                                    <span className="flex items-center gap-1 text-[9px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded flex-shrink-0">
                                                        <Lock size={9} />
                                                        PRIVÉ
                                                    </span>
                                                )}
                                                {bp.type === 'PROSPECTION' ? (
                                                    <span className="flex items-center gap-1 text-[9px] font-bold text-orange-600 bg-orange-50 dark:bg-orange-900/20 px-1.5 py-0.5 rounded flex-shrink-0">
                                                        <Zap size={9} />
                                                        PROSPECTION
                                                    </span>
                                                ) : (
                                                    <span className="flex items-center gap-1 text-[9px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-1.5 py-0.5 rounded flex-shrink-0">
                                                        <Users size={9} />
                                                        RECRUTEMENT
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-600 transition-colors shrink-0" />
                                </div>

                                {bp.description && (
                                    <p className="text-[10px] text-slate-500 mb-2.5 line-clamp-2 leading-tight">{bp.description}</p>
                                )}

                                <div className="flex items-center gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                        <DollarSign size={10} />
                                        <span className="font-bold">{bp.config?.economics?.unitValue ?? '—'}</span>
                                        <span>{bp.config?.economics?.currency ?? 'EUR'}</span>
                                    </div>
                                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                        <Zap size={10} />
                                        <span className="font-bold">
                                            {(bp.config?.productionFlow?.steps?.length ?? 0) + (bp.config?.leadFlow?.statuses?.length ? 1 : 0)}
                                        </span>
                                        <span>
                                            {((bp.config?.productionFlow?.steps?.length ?? 0) + (bp.config?.leadFlow?.statuses?.length ? 1 : 0)) > 1 ? 'phases' : 'phase'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                        <Clock size={10} />
                                        <span>{getBillingLabel(bp.config?.economics?.billingFrequency)}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Detail Modal */}
                {selectedBlueprint && createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6">
                        <div
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
                            onClick={() => setSelectedBlueprint(null)}
                        />

                        <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-50 dark:bg-blue-900/20 rounded-md flex items-center justify-center border border-blue-100 dark:border-blue-800/50">
                                        <Package size={16} className="text-blue-600" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                            {selectedBlueprint.name}
                                        </h2>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                            {selectedBlueprint.isPublic ? (
                                                <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-1 py-0.5 rounded leading-none">
                                                    <Globe size={8} />
                                                    Public
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-[9px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded leading-none">
                                                    <Lock size={8} />
                                                    Privé
                                                </span>
                                            )}
                                            {selectedBlueprint.type === 'PROSPECTION' ? (
                                                <span className="flex items-center gap-1 text-[9px] font-bold text-orange-600 bg-orange-50 dark:bg-orange-900/20 px-1 py-0.5 rounded leading-none">
                                                    <Zap size={8} />
                                                    Prospection
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-[9px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-1 py-0.5 rounded leading-none">
                                                    <Users size={8} />
                                                    Recrutement
                                                </span>
                                            )}
                                            <span className="text-[9px] text-slate-400">
                                                Créé le {formatDate(selectedBlueprint.createdAt)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setSelectedBlueprint(null)}
                                    className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 border-t border-slate-200 dark:border-slate-800 dark:bg-slate-900/50">
                                {selectedBlueprint.description && (
                                    <p className="text-[10px] text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                                        {selectedBlueprint.description}
                                    </p>
                                )}

                                {/* Paramètres Économiques */}
                                <div>
                                    <h3 className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">
                                        <DollarSign size={12} className="text-blue-600" />
                                        Modèle Économique & SLA
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                        <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
                                            <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Valeur par UR</span>
                                            <p className="font-bold text-sm text-slate-900 dark:text-white leading-tight mt-0.5">
                                                {selectedBlueprint.config?.economics?.unitValue ?? 0} <span className="text-[10px] font-medium text-slate-400">{selectedBlueprint.config?.economics?.currency ?? 'EUR'}</span>
                                            </p>
                                        </div>
                                        <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
                                            <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Facturation</span>
                                            <p className="font-bold text-xs text-slate-900 dark:text-white leading-tight mt-0.5">
                                                {getBillingLabel(selectedBlueprint.config?.economics?.billingFrequency)}
                                            </p>
                                        </div>
                                        <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
                                            <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">SLA Résolution</span>
                                            <p className="font-bold text-xs text-slate-900 dark:text-white leading-tight mt-0.5">
                                                {selectedBlueprint.config?.validation?.slaDeadlineHours ?? 0} heures
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Flow Phase 1 */}
                                <div>
                                    <h3 className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">
                                        <Zap size={12} className="text-blue-600" />
                                        Phase 1 : Lead Generation
                                    </h3>
                                    <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-x-auto">
                                        <div className="flex items-center gap-1.5 min-w-max">
                                            {selectedBlueprint.config?.leadFlow?.statuses?.map((status, idx) => {
                                                const isTrigger = status === selectedBlueprint.config?.leadFlow?.productionTriggerStatus;
                                                return (
                                                    <React.Fragment key={idx}>
                                                        <div className={`flex items-center gap-1.5 px-2 py-1 rounded border ${isTrigger
                                                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                                                            : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                                                            }`}>
                                                            <span className="font-bold text-[10px]">{status}</span>
                                                            {isTrigger && <Target size={12} className="text-blue-500" />}
                                                        </div>
                                                        {idx < (selectedBlueprint.config?.leadFlow?.statuses?.length || 0) - 1 && (
                                                            <ChevronRight size={12} className="text-slate-300 dark:text-slate-600 flex-shrink-0" />
                                                        )}
                                                    </React.Fragment>
                                                )
                                            })}
                                        </div>
                                    </div>
                                </div>

                                {/* Flow Phase 2 */}
                                <div>
                                    <h3 className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">
                                        <Package size={12} className="text-blue-600" />
                                        Phase 2+ : Moteur de Production
                                    </h3>
                                    <div className="space-y-2">
                                        {selectedBlueprint.config?.productionFlow?.steps?.map((step, idx) => (
                                            <div key={idx} className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                                                {/* Step header */}
                                                <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-700/50">
                                                    <div className="w-5 h-5 rounded bg-blue-600 flex items-center justify-center font-black text-[9px] text-white shrink-0">
                                                        {idx + 1}
                                                    </div>
                                                    <h4 className="font-black text-xs text-slate-900 dark:text-white uppercase flex-1 truncate">{step.name}</h4>
                                                    {step.isUrCreationTrigger && (
                                                        <span className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 border border-emerald-200 dark:border-emerald-800/50 rounded text-[8px] font-black uppercase shrink-0">
                                                            <Zap size={8} />
                                                            Déclencheur UR
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="p-3 space-y-2">
                                                    {/* Statuts */}
                                                    {step.customStatuses && step.customStatuses.length > 0 && (
                                                        <div>
                                                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1 tracking-wider">Statuts</p>
                                                            <div className="flex flex-wrap gap-1">
                                                                {step.customStatuses.map((s: string, sIdx: number) => {
                                                                    const isUrTrigger = step.isUrCreationTrigger &&
                                                                        (selectedBlueprint.config?.validation?.urCreationTriggerStatus === s ||
                                                                            (!selectedBlueprint.config?.validation?.urCreationTriggerStatus && sIdx === 0));
                                                                    return (
                                                                        <span key={sIdx} className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold border ${isUrTrigger
                                                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-800/50'
                                                                            : 'border-slate-100 bg-slate-50 text-slate-500 dark:bg-slate-800/50 dark:border-slate-700 dark:text-slate-400'
                                                                            }`}>
                                                                            {isUrTrigger && <Zap size={8} className="text-emerald-600" />}
                                                                            {s}
                                                                        </span>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Outils */}
                                                    {step.enabledTools && step.enabledTools.length > 0 && (
                                                        <div>
                                                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1 tracking-wider">Outils</p>
                                                            <div className="flex flex-wrap gap-1">
                                                                {step.enabledTools.map((tool: string) => {
                                                                    const meta = (BLUEPRINT_TOOL_META as any)[tool];
                                                                    return (
                                                                        <span key={tool} className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/50">
                                                                            {meta?.label ?? tool}
                                                                        </span>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Rôles */}
                                                    {step.allowedRoles && step.allowedRoles.length > 0 && (
                                                        <div>
                                                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1 tracking-wider flex items-center gap-1">
                                                                <Users size={8} />
                                                                Rôles autorisés
                                                            </p>
                                                            <div className="flex flex-wrap gap-1">
                                                                {step.allowedRoles.map((role: string) => (
                                                                    <span key={role} className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600">
                                                                        {ROLES_LABELS[role] ?? role}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Critères de Validation */}
                                <div>
                                    <h3 className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 uppercase tracking-wider">
                                        <Shield size={12} className="text-blue-600" />
                                        Documents &amp; Critères de Validation
                                        {selectedBlueprint.config?.validation?.checklist && (
                                            <span className="ml-1 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded text-[8px] font-black">
                                                {selectedBlueprint.config.validation.checklist.length} critère{selectedBlueprint.config.validation.checklist.length !== 1 ? 's' : ''}
                                            </span>
                                        )}
                                    </h3>
                                    {selectedBlueprint.config?.validation?.checklist && selectedBlueprint.config.validation.checklist.length > 0 ? (
                                        <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                                            {/* Sous-header compteur */}
                                            <div className="flex items-center gap-3 px-3 py-1.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700/50">
                                                <span className="flex items-center gap-1 text-[8px] font-black text-red-600 uppercase">
                                                    <AlertTriangle size={8} />
                                                    {selectedBlueprint.config.validation.checklist.filter(i => i.required).length} requis
                                                </span>
                                                <span className="flex items-center gap-1 text-[8px] font-black text-violet-600 uppercase">
                                                    <PenTool size={8} />
                                                    {selectedBlueprint.config.validation.checklist.filter(i => i.requiresSignature).length} à signer
                                                </span>
                                            </div>
                                            <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
                                                {selectedBlueprint.config.validation.checklist.map((item, idx) => (
                                                    <div key={idx} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                        <FileCheck2 size={12} className="text-slate-300 dark:text-slate-600 shrink-0" />
                                                        <code className="text-[8px] font-black bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-1 py-0.5 rounded shrink-0">
                                                            {item.code}
                                                        </code>
                                                        <span className="flex-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">{item.label || <em className="text-slate-400">Sans libellé</em>}</span>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            {item.required && (
                                                                <span className="flex items-center gap-0.5 px-1 py-0.5 bg-red-50 dark:bg-red-900/20 text-red-600 border border-red-100 dark:border-red-800/50 rounded text-[8px] font-black uppercase">
                                                                    <AlertTriangle size={8} />
                                                                    Requis
                                                                </span>
                                                            )}
                                                            {item.requiresSignature && (
                                                                <span className="flex items-center gap-0.5 px-1 py-0.5 bg-violet-50 dark:bg-violet-900/20 text-violet-600 border border-violet-100 dark:border-violet-800/50 rounded text-[8px] font-black uppercase">
                                                                    <PenTool size={8} />
                                                                    Signature
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-slate-400">
                                            <FileCheck2 size={14} className="opacity-40" />
                                            <span className="text-[11px] font-medium">Aucun critère de validation défini</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Modal Footer / Actions */}
                            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-1.5">
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setEditingBlueprint(selectedBlueprint);
                                            setSelectedBlueprint(null);
                                        }}
                                        className="h-8 px-2.5 text-[11px] font-bold flex items-center gap-1 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        <Edit size={12} />
                                        Modifier
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => cloneMutation.mutate(selectedBlueprint.id)}
                                        disabled={cloneMutation.isPending}
                                        className="h-8 px-2.5 text-[11px] font-bold flex items-center gap-1 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        {cloneMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />}
                                        Cloner
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => deleteMutation.mutate(selectedBlueprint.id)}
                                        disabled={deleteMutation.isPending}
                                        className="h-8 px-2 text-[11px] font-bold flex items-center gap-1 text-red-600 border-red-100 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-200 dark:hover:border-red-800 transition-all"
                                    >
                                        <Trash2 size={12} />
                                    </Button>
                                </div>

                                <Button
                                    variant="primary"
                                    onClick={() => {
                                        navigate('/dossiers/new', { state: { initialBlueprintId: selectedBlueprint.id } });
                                        setSelectedBlueprint(null);
                                    }}
                                    className="h-8 px-4 font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-600/20 rounded-md text-[11px]"
                                >
                                    Utiliser ce modèle
                                </Button>
                            </div>
                        </div>
                    </div>
                    , document.body)}
            </div>

            {/* Edit Blueprint Modal */}
            {editingBlueprint && (
                <BlueprintEditModal
                    isOpen={!!editingBlueprint}
                    onClose={() => setEditingBlueprint(null)}
                    blueprint={editingBlueprint}
                    onSuccess={() => {
                        queryClient.invalidateQueries({ queryKey: ['blueprints'] });
                        setEditingBlueprint(null);
                    }}
                />
            )}
        </div>
    );
}
