import React, { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import {
    Settings, DollarSign, Clock, Globe, Lock, Loader2,
    Target, Plus, X, Zap, Users, FileText, CheckCircle2
} from 'lucide-react';
import apiService from '../../services/api';
import { useToast } from '../ui/Toast';
import { BillingFrequency, ProcessBlueprint, CdoConfig, ChecklistItemConfig, ProductionStepConfig } from '../../types';

interface BlueprintEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    blueprint: ProcessBlueprint;
    onSuccess: () => void;
}

export const BlueprintEditModal: React.FC<BlueprintEditModalProps> = ({
    isOpen,
    onClose,
    blueprint,
    onSuccess
}) => {
    const { success, error: toastError } = useToast();
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'general' | 'lead' | 'production' | 'validation'>('general');

    // Form state
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isPublic, setIsPublic] = useState(false);
    const [unitValue, setUnitValue] = useState(0);
    const [currency, setCurrency] = useState('EUR');
    const [billingFrequency, setBillingFrequency] = useState<BillingFrequency>(BillingFrequency.WEEKLY);
    const [slaDeadlineHours, setSlaDeadlineHours] = useState(72);
    const [leadStatuses, setLeadStatuses] = useState<string[]>([]);
    const [productionTriggerStatus, setProductionTriggerStatus] = useState('');
    const [productionSteps, setProductionSteps] = useState<ProductionStepConfig[]>([]);
    const [urCreationTriggerStatus, setUrCreationTriggerStatus] = useState('');
    const [globalChecklist, setGlobalChecklist] = useState<ChecklistItemConfig[]>([]);

    // Init form from blueprint data
    useEffect(() => {
        if (isOpen && blueprint) {
            const cfg = blueprint.config;
            setName(blueprint.name || '');
            setDescription(blueprint.description || '');
            setIsPublic(blueprint.isPublic || false);
            setUnitValue(cfg?.economics?.unitValue ?? 0);
            setCurrency(cfg?.economics?.currency ?? 'EUR');
            setBillingFrequency(cfg?.economics?.billingFrequency ?? BillingFrequency.WEEKLY);
            setSlaDeadlineHours(cfg?.validation?.slaDeadlineHours ?? 72);
            setLeadStatuses(cfg?.leadFlow?.statuses ?? []);
            setProductionTriggerStatus(cfg?.leadFlow?.productionTriggerStatus ?? '');
            setProductionSteps(cfg?.productionFlow?.steps ?? []);
            setUrCreationTriggerStatus(cfg?.validation?.urCreationTriggerStatus ?? '');
            setGlobalChecklist(cfg?.validation?.checklist ?? []);
            setActiveTab('general');
        }
    }, [isOpen, blueprint]);

    const handleSave = async () => {
        if (!name.trim()) {
            toastError('Le nom est requis');
            return;
        }

        setLoading(true);
        try {
            const config: CdoConfig = {
                economics: { unitValue, currency, billingFrequency },
                leadFlow: {
                    statuses: leadStatuses,
                    transitionTriggers: [],
                    productionTriggerStatus,
                },
                productionFlow: {
                    steps: productionSteps.map(s => ({
                        ...s,
                        isUrCreationTrigger: s.isUrCreationTrigger || false,
                        customStatuses: s.customStatuses || [],
                    })),
                },
                validation: {
                    slaDeadlineHours,
                    urCreationTriggerStatus: urCreationTriggerStatus ||
                        productionSteps.find(s => s.isUrCreationTrigger)?.name ||
                        productionSteps[productionSteps.length - 1]?.name || '',
                    checklist: globalChecklist,
                },
            };

            await apiService.updateBlueprint(blueprint.id, {
                name,
                description: description || undefined,
                isPublic,
                config,
            });

            success('Blueprint mis à jour avec succès !');
            onSuccess();
            onClose();
        } catch (err: any) {
            console.error(err);
            toastError(err.response?.data?.message || 'Erreur lors de la mise à jour');
        } finally {
            setLoading(false);
        }
    };

    const tabs = [
        { id: 'general' as const, label: 'Général', icon: Settings },
        { id: 'lead' as const, label: 'Phase 1', icon: Users },
        { id: 'production' as const, label: 'Phase 2+', icon: Zap },
        { id: 'validation' as const, label: 'Validation', icon: FileText },
    ];

    if (!isOpen) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Modifier le Blueprint"
            maxWidth="max-w-4xl"
        >
            <div className="space-y-4">
                {/* Tabs */}
                <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
                    {tabs.map(tab => {
                        const Icon = tab.icon;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 ${activeTab === tab.id
                                    ? 'text-blue-600 border-blue-600 bg-blue-50/50 dark:bg-blue-900/10'
                                    : 'text-slate-400 border-transparent hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                            >
                                <Icon size={14} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Tab: Général */}
                {activeTab === 'general' && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">Nom *</label>
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">Description</label>
                            <textarea
                                value={description}
                                onChange={e => setDescription(e.target.value)}
                                rows={2}
                                className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-sm focus:border-blue-600 outline-none resize-none"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-black uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                                    <DollarSign size={12} /> Valeur UR (HT) *
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="number"
                                        value={unitValue}
                                        onChange={e => setUnitValue(Number(e.target.value))}
                                        min={0}
                                        className="flex-1 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                    />
                                    <select
                                        value={currency}
                                        onChange={e => setCurrency(e.target.value)}
                                        className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                    >
                                        <option value="EUR">EUR</option>
                                        <option value="USD">USD</option>
                                        <option value="GBP">GBP</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                                    <Clock size={12} /> Facturation
                                </label>
                                <select
                                    value={billingFrequency}
                                    onChange={e => setBillingFrequency(e.target.value as BillingFrequency)}
                                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                >
                                    <option value={BillingFrequency.WEEKLY}>Hebdomadaire</option>
                                    <option value={BillingFrequency.MONTHLY}>Mensuelle</option>
                                    <option value={BillingFrequency.ON_DEMAND}>À la demande</option>
                                </select>
                            </div>
                        </div>
                        <label className="flex items-center gap-3 cursor-pointer pt-2">
                            <input
                                type="checkbox"
                                checked={isPublic}
                                onChange={e => setIsPublic(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                {isPublic ? <Globe size={14} className="text-emerald-600" /> : <Lock size={14} className="text-slate-400" />}
                                {isPublic ? 'Public dans la marketplace' : 'Blueprint privé'}
                            </span>
                        </label>
                    </div>
                )}

                {/* Tab: Phase 1 — Lead Flow */}
                {activeTab === 'lead' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-black uppercase text-slate-400">Statuts du Lead</label>
                            <button
                                onClick={() => setLeadStatuses([...leadStatuses, `STATUS_${leadStatuses.length + 1}`])}
                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                                <Plus size={14} /> Ajouter
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {leadStatuses.map((status, idx) => (
                                <div
                                    key={idx}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border-2 transition-all ${productionTriggerStatus === status
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                                        }`}
                                >
                                    <button
                                        onClick={() => setProductionTriggerStatus(status)}
                                        className={`p-0.5 rounded ${productionTriggerStatus === status ? 'text-white' : 'text-slate-400 hover:text-blue-600'}`}
                                        title="Définir comme déclencheur"
                                    >
                                        <Target size={14} />
                                    </button>
                                    <input
                                        type="text"
                                        value={status}
                                        onChange={e => {
                                            const old = leadStatuses[idx];
                                            const newStatuses = leadStatuses.map((s, i) => i === idx ? e.target.value.toUpperCase() : s);
                                            setLeadStatuses(newStatuses);
                                            if (productionTriggerStatus === old) setProductionTriggerStatus(e.target.value.toUpperCase());
                                        }}
                                        className={`bg-transparent border-none outline-none font-black text-xs w-28 uppercase ${productionTriggerStatus === status ? 'text-white placeholder-white/50' : 'text-slate-900 dark:text-white'}`}
                                    />
                                    {leadStatuses.length > 1 && (
                                        <button
                                            onClick={() => {
                                                const s = leadStatuses[idx];
                                                setLeadStatuses(prev => prev.filter((_, i) => i !== idx));
                                                if (productionTriggerStatus === s) setProductionTriggerStatus(leadStatuses[0] || '');
                                            }}
                                            className={`p-0.5 rounded ${productionTriggerStatus === status ? 'text-white/70 hover:text-white' : 'text-slate-400 hover:text-red-500'}`}
                                        >
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                        {productionTriggerStatus && (
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30">
                                <div className="flex items-center gap-2 text-blue-600 text-xs font-bold">
                                    <Target size={14} />
                                    Déclencheur Phase 2 :
                                    <span className="px-2 py-0.5 bg-blue-600 text-white rounded font-black text-[10px]">
                                        {productionTriggerStatus}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: Phase 2+ — Production */}
                {activeTab === 'production' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-black uppercase text-slate-400">Étapes de Production</label>
                            <button
                                onClick={() => setProductionSteps([...productionSteps, {
                                    name: `Étape ${productionSteps.length + 1}`,
                                    allowedRoles: ['AGENT'],
                                    enabledTools: [],
                                    checklist: [],
                                    isUrCreationTrigger: false,
                                    customStatuses: ['A_TRAITER'],
                                }])}
                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                                <Plus size={14} /> Ajouter Étape
                            </button>
                        </div>
                        <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
                            {productionSteps.map((step, idx) => (
                                <div
                                    key={idx}
                                    className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700"
                                >
                                    <div className="flex items-center gap-3 mb-3">
                                        <span className="w-7 h-7 flex items-center justify-center bg-blue-600 text-white rounded-lg font-black text-xs">
                                            {idx + 1}
                                        </span>
                                        <input
                                            type="text"
                                            value={step.name}
                                            onChange={e => {
                                                const ns = [...productionSteps];
                                                ns[idx] = { ...ns[idx], name: e.target.value };
                                                setProductionSteps(ns);
                                            }}
                                            placeholder="Nom de l'étape"
                                            className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-sm focus:border-blue-600 outline-none"
                                        />
                                        {productionSteps.length > 1 && (
                                            <button
                                                onClick={() => setProductionSteps(prev => prev.filter((_, i) => i !== idx))}
                                                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>

                                    {/* Statuts de l'étape */}
                                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Statuts</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {(step.customStatuses || []).map((s, sIdx) => (
                                            <div
                                                key={sIdx}
                                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all ${urCreationTriggerStatus === s && step.isUrCreationTrigger
                                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                                                    }`}
                                            >
                                                <button
                                                    onClick={() => {
                                                        const ns = productionSteps.map((st, i) => ({ ...st, isUrCreationTrigger: i === idx }));
                                                        setProductionSteps(ns);
                                                        setUrCreationTriggerStatus(s);
                                                    }}
                                                    className={`p-0.5 rounded ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'text-white' : 'text-slate-400 hover:text-emerald-600'}`}
                                                    title="Déclencheur UR"
                                                >
                                                    <Zap size={10} />
                                                </button>
                                                <input
                                                    type="text"
                                                    value={s}
                                                    onChange={e => {
                                                        const ns = [...productionSteps];
                                                        const sts = [...(ns[idx].customStatuses || [])];
                                                        const old = sts[sIdx];
                                                        sts[sIdx] = e.target.value.toUpperCase();
                                                        ns[idx] = { ...ns[idx], customStatuses: sts };
                                                        setProductionSteps(ns);
                                                        if (urCreationTriggerStatus === old && step.isUrCreationTrigger) setUrCreationTriggerStatus(sts[sIdx]);
                                                    }}
                                                    className={`bg-transparent border-none outline-none font-black text-[10px] w-20 uppercase text-center ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'text-white' : 'text-slate-900 dark:text-white'}`}
                                                />
                                                <button
                                                    onClick={() => {
                                                        const ns = [...productionSteps];
                                                        ns[idx] = { ...ns[idx], customStatuses: (ns[idx].customStatuses || []).filter((_, i) => i !== sIdx) };
                                                        setProductionSteps(ns);
                                                        if (urCreationTriggerStatus === s) setUrCreationTriggerStatus('');
                                                    }}
                                                    className="text-slate-400 hover:text-red-500"
                                                >
                                                    <X size={10} />
                                                </button>
                                            </div>
                                        ))}
                                        <button
                                            onClick={() => {
                                                const ns = [...productionSteps];
                                                const sts = [...(ns[idx].customStatuses || [])];
                                                ns[idx] = { ...ns[idx], customStatuses: [...sts, `STATUT_${sts.length + 1}`] };
                                                setProductionSteps(ns);
                                            }}
                                            className="px-2.5 py-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 text-[10px] font-black hover:border-blue-600 transition-colors"
                                        >
                                            <Plus size={10} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Tab: Validation */}
                {activeTab === 'validation' && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-black uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                                <Clock size={12} /> SLA Global (heures) *
                            </label>
                            <input
                                type="number"
                                value={slaDeadlineHours}
                                onChange={e => setSlaDeadlineHours(Number(e.target.value))}
                                min={1}
                                className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                            />
                            <p className="text-[10px] text-slate-400 mt-1">Délai maximum pour compléter une UR</p>
                        </div>

                        {/* Checklist */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="text-xs font-black uppercase text-slate-400">Checklist Documents</label>
                                <button
                                    onClick={() => setGlobalChecklist([...globalChecklist, { code: '', label: '', required: false }])}
                                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                >
                                    <Plus size={14} /> Ajouter
                                </button>
                            </div>
                            <div className="space-y-2 max-h-[250px] overflow-y-auto">
                                {globalChecklist.map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-700">
                                        <input
                                            type="text"
                                            value={item.code}
                                            onChange={e => {
                                                const nc = [...globalChecklist];
                                                nc[idx] = { ...nc[idx], code: e.target.value.toUpperCase() };
                                                setGlobalChecklist(nc);
                                            }}
                                            placeholder="CODE"
                                            className="w-20 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[10px] font-black uppercase outline-none focus:border-blue-600"
                                        />
                                        <input
                                            type="text"
                                            value={item.label}
                                            onChange={e => {
                                                const nc = [...globalChecklist];
                                                nc[idx] = { ...nc[idx], label: e.target.value };
                                                setGlobalChecklist(nc);
                                            }}
                                            placeholder="Intitulé du document"
                                            className="flex-1 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-bold outline-none focus:border-blue-600"
                                        />
                                        <label className="flex items-center gap-1 text-[10px] font-bold text-slate-500 whitespace-nowrap">
                                            <input
                                                type="checkbox"
                                                checked={item.required}
                                                onChange={e => {
                                                    const nc = [...globalChecklist];
                                                    nc[idx] = { ...nc[idx], required: e.target.checked };
                                                    setGlobalChecklist(nc);
                                                }}
                                                className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                                            />
                                            Requis
                                        </label>
                                        <label className="flex items-center gap-1 text-[10px] font-bold text-slate-500 whitespace-nowrap">
                                            <input
                                                type="checkbox"
                                                checked={item.requiresSignature || false}
                                                onChange={e => {
                                                    const nc = [...globalChecklist];
                                                    nc[idx] = { ...nc[idx], requiresSignature: e.target.checked };
                                                    setGlobalChecklist(nc);
                                                }}
                                                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600"
                                            />
                                            Signature
                                        </label>
                                        <button
                                            onClick={() => setGlobalChecklist(prev => prev.filter((_, i) => i !== idx))}
                                            className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                                        >
                                            <X size={12} />
                                        </button>
                                    </div>
                                ))}
                                {globalChecklist.length === 0 && (
                                    <p className="text-xs text-slate-400 text-center py-4">Aucun document dans la checklist</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <Button
                        variant="ghost"
                        onClick={onClose}
                        disabled={loading}
                        className="font-bold text-xs"
                    >
                        Annuler
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={loading || !name.trim()}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wide px-6 shadow-sm shadow-blue-600/20"
                    >
                        {loading ? (
                            <><Loader2 size={14} className="animate-spin mr-2" /> Sauvegarde...</>
                        ) : (
                            <><CheckCircle2 size={14} className="mr-2" /> Enregistrer</>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
