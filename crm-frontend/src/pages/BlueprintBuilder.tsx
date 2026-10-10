import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import apiService from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { getWorkflowTerm as getTerm } from '../lib/workflowTerms';
import {
    BlueprintTool,
    BillingFrequency,
    BLUEPRINT_TOOL_META,
    BlueprintRole,
    ProductionStepConfig,
    CdoConfig,
    ChecklistItemConfig,
    ProcessType,
} from '../types';
import {
    ArrowLeft,
    ArrowRight,
    Plus,
    X,
    CheckCircle2,
    Settings,
    Users,
    Zap,
    FileText,
    Loader2,
    Phone,
    MessageSquare,
    MessageCircle,
    Calendar,
    Video,
    PenTool,
    Brain,
    FileAudio,
    Upload,
    FileSpreadsheet,
    Target,
    Clock,
    DollarSign,
    ChevronRight,
    Wand2,
    Shield,
    FileCheck2,
    AlertTriangle
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

// Icon mapping for tools
const TOOL_ICONS: Record<string, React.ReactNode> = {
    Phone: <Phone size={16} />,
    MessageSquare: <MessageSquare size={16} />,
    MessageCircle: <MessageCircle size={16} />,
    Calendar: <Calendar size={16} />,
    Video: <Video size={16} />,
    PenTool: <PenTool size={16} />,
    Brain: <Brain size={16} />,
    FileAudio: <FileAudio size={16} />,
    Upload: <Upload size={16} />,
    FileSpreadsheet: <FileSpreadsheet size={16} />,
};

const STEPS = [
    { id: 1, label: 'Configuration', icon: Settings },
    { id: 2, label: 'Phase 1 : Lead Gen', icon: Users },
    { id: 3, label: 'Phase 2+ : Qualif', icon: Zap },
    { id: 4, label: 'Validation', icon: FileText },
];

const ROLES: { value: BlueprintRole; label: string }[] = [
    { value: 'AGENT', label: 'Agent' },
    { value: 'MANAGER', label: 'Manager' },
    { value: 'VALIDATOR', label: 'Validateur' },
    { value: 'ADMIN', label: 'Admin' },
    { value: 'PARTNER', label: 'Partenaire' },
];

const DEFAULT_STEP: ProductionStepConfig = {
    name: '',
    allowedRoles: ['AGENT'],
    enabledTools: [],
    checklist: [],
    isUrCreationTrigger: false,
    customStatuses: ['EN_ATTENTE', 'A_TRAITER', 'REJETE'],
};

export default function BlueprintBuilder() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { success, error: toastError } = useToast();
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isPublic, setIsPublic] = useState(false);
    const [processType, setProcessType] = useState<ProcessType>(ProcessType.RECRUITMENT);

    // Economics
    const [unitValue, setUnitValue] = useState<number>(0);
    const [currency, setCurrency] = useState('EUR');
    const [billingFrequency, setBillingFrequency] = useState<BillingFrequency>(BillingFrequency.WEEKLY);

    // Lead Flow
    const [leadStatuses, setLeadStatuses] = useState<string[]>(['NEW', 'CONTACTED', 'QUALIFIED']);
    const [productionTriggerStatus, setProductionTriggerStatus] = useState('QUALIFIED');

    // Production Flow
    const [productionSteps, setProductionSteps] = useState<ProductionStepConfig[]>([
        { ...DEFAULT_STEP, name: 'Qualification' },
    ]);

    // Validation
    const [slaDeadlineHours, setSlaDeadlineHours] = useState<number>(72);
    const [urCreationTriggerStatus, setUrCreationTriggerStatus] = useState('');
    const [globalChecklist, setGlobalChecklist] = useState<ChecklistItemConfig[]>([
        { code: 'CI', label: 'Carte d\'Identité (CI)', required: true },
        { code: 'CONTRACT', label: 'Contrat Signé', required: true, requiresSignature: true },
    ]);

    // Validation
    const isStep1Valid = name.trim().length > 0 && unitValue > 0;
    const isStep2Valid = leadStatuses.length > 0 && productionTriggerStatus.length > 0;
    const isStep3Valid = productionSteps.length > 0 && productionSteps.every(s => s.name.trim().length > 0);
    const isStep4Valid = slaDeadlineHours > 0;

    const canProceed = () => {
        switch (currentStep) {
            case 1: return isStep1Valid;
            case 2: return isStep2Valid;
            case 3: return isStep3Valid;
            case 4: return isStep4Valid;
            default: return false;
        }
    };

    const handleNext = () => {
        if (currentStep < 4 && canProceed()) {
            setCurrentStep(prev => prev + 1);
        }
    };

    const handlePrev = () => {
        if (currentStep > 1) {
            setCurrentStep(prev => prev - 1);
        }
    };

    const addLeadStatus = () => {
        const newStatus = `STATUS_${leadStatuses.length + 1}`;
        setLeadStatuses([...leadStatuses, newStatus]);
    };

    const removeLeadStatus = (index: number) => {
        const status = leadStatuses[index];
        setLeadStatuses(prev => prev.filter((_, i) => i !== index));
        if (productionTriggerStatus === status) {
            setProductionTriggerStatus(leadStatuses[0] || '');
        }
    };

    const updateLeadStatus = (index: number, value: string) => {
        const oldStatus = leadStatuses[index];
        setLeadStatuses(prev => prev.map((s, i) => i === index ? value.toUpperCase() : s));
        if (productionTriggerStatus === oldStatus) {
            setProductionTriggerStatus(value.toUpperCase());
        }
    };

    const addProductionStep = () => {
        setProductionSteps([...productionSteps, { ...DEFAULT_STEP, name: `Étape ${productionSteps.length + 1}` }]);
    };

    const removeProductionStep = (index: number) => {
        setProductionSteps(prev => prev.filter((_, i) => i !== index));
    };

    const updateProductionStep = (index: number, updates: Partial<ProductionStepConfig>) => {
        setProductionSteps(prev => prev.map((step, i) => i === index ? { ...step, ...updates } : step));
    };

    const toggleTool = (stepIndex: number, tool: BlueprintTool) => {
        const step = productionSteps[stepIndex];
        const hasT = step.enabledTools.includes(tool);
        updateProductionStep(stepIndex, {
            enabledTools: hasT
                ? step.enabledTools.filter(t => t !== tool)
                : [...step.enabledTools, tool],
        });
    };

    const toggleRole = (stepIndex: number, role: BlueprintRole) => {
        const step = productionSteps[stepIndex];
        const hasR = step.allowedRoles.includes(role);
        updateProductionStep(stepIndex, {
            allowedRoles: hasR
                ? step.allowedRoles.filter(r => r !== role)
                : [...step.allowedRoles, role],
        });
    };

    const addChecklistItem = () => {
        setGlobalChecklist(prev => [
            ...prev,
            { code: `DOC_${prev.length + 1}`, label: '', required: true }
        ]);
    };

    const removeChecklistItem = (index: number) => {
        setGlobalChecklist(prev => prev.filter((_, i) => i !== index));
    };

    const updateChecklistItem = (index: number, updates: Partial<ChecklistItemConfig>) => {
        setGlobalChecklist(prev => prev.map((item, i) => i === index ? { ...item, ...updates } : item));
    };

    const handleSubmit = async () => {
        if (!canProceed()) return;

        setLoading(true);
        try {
            const config: CdoConfig = {
                economics: {
                    unitValue,
                    currency,
                    billingFrequency,
                },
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
                    urCreationTriggerStatus: urCreationTriggerStatus || productionSteps.find(s => s.isUrCreationTrigger)?.name || productionSteps[productionSteps.length - 1]?.name || '',
                    checklist: globalChecklist,
                },
            };

            await apiService.createBlueprint({
                name,
                description: description || undefined,
                isPublic,
                type: processType,
                config,
            } as any);

            success('Blueprint créé avec succès !');
            navigate('/admin/blueprints');
        } catch (err: any) {
            console.error(err);
            toastError(err.response?.data?.message || 'Erreur lors de la création du blueprint');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 pb-12 px-4 md:px-6 relative">
            {/* Background Decorative Element */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/5 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

            <PageHeader
                left={
                    <div className="flex items-center gap-3">
                        <Wand2 size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                Nouveau Blueprint
                            </h1>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tracking-wide">
                                Créez un modèle de configuration réutilisables pour vos CDO
                            </p>
                        </div>
                    </div>
                }
                right={
                    <Button
                        variant="danger"
                        size="sm"
                        onClick={() => navigate('/admin/blueprints')}
                        className="font-bold text-[10px] uppercase flex items-center gap-1.5 transition-all"
                    >
                        <X size={12} />
                        Annuler
                    </Button>
                }
            />

            <div className="max-w-5xl mx-auto pt-6">

                {/* Stepper */}
                <div className="flex items-center justify-between mb-8 px-4">
                    <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-slate-200 dark:bg-slate-700 -z-10" />
                    {STEPS.map((step, idx) => {
                        const Icon = step.icon;
                        const isActive = currentStep === step.id;
                        const isCompleted = currentStep > step.id;
                        return (
                            <div key={step.id} className="flex items-center">
                                <div
                                    className={`flex items-center justify-center w-10 h-10 rounded-xl font-black text-sm transition-all ${isActive
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                                        : isCompleted
                                            ? 'bg-emerald-500 text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                        }`}
                                >
                                    {isCompleted ? <CheckCircle2 size={18} /> : <Icon size={18} />}
                                </div>
                                <span
                                    className={`ml-2 text-xs font-bold uppercase tracking-wide ${isActive ? 'text-blue-600' : 'text-slate-400'
                                        }`}
                                >
                                    {step.label}
                                </span>
                                {idx < STEPS.length - 1 && (
                                    <ChevronRight size={16} className="mx-4 text-slate-300" />
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* Content */}
                <Card className="p-6 mb-6">
                    {/* Step 1: Setup */}
                    {currentStep === 1 && (
                        <div className="space-y-6">
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                                    <Settings size={20} className="text-blue-600" />
                                </div>
                                <div>
                                    <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Configuration de Base</h2>
                                    <p className="text-xs text-slate-500">Identité et économie du blueprint</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-6">
                                <div className="col-span-2">
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-2">
                                        Nom du Blueprint *
                                    </label>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        placeholder={`Ex: ${getTerm(processType).stage1} v1`}
                                        className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none transition-all"
                                    />
                                </div>

                                <div className="col-span-2">
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-2">
                                        Description
                                    </label>
                                    <textarea
                                        value={description}
                                        onChange={e => setDescription(e.target.value)}
                                        placeholder="Description pour le partage communautaire..."
                                        rows={3}
                                        className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none transition-all resize-none"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-2 flex items-center gap-2">
                                        <DollarSign size={14} />
                                        Valeur UR (HT) *
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="number"
                                            value={unitValue}
                                            onChange={e => setUnitValue(Number(e.target.value))}
                                            placeholder="150"
                                            min={0}
                                            className="flex-1 px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                        />
                                        <select
                                            value={currency}
                                            onChange={e => setCurrency(e.target.value)}
                                            className="px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                        >
                                            <option value="EUR">EUR</option>
                                            <option value="USD">USD</option>
                                            <option value="GBP">GBP</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-2 flex items-center gap-2">
                                        <Clock size={14} />
                                        Fréquence de Facturation
                                    </label>
                                    <select
                                        value={billingFrequency}
                                        onChange={e => setBillingFrequency(e.target.value as BillingFrequency)}
                                        className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                    >
                                        <option value={BillingFrequency.WEEKLY}>Hebdomadaire</option>
                                        <option value={BillingFrequency.MONTHLY}>Mensuelle</option>
                                        <option value={BillingFrequency.ON_DEMAND}>À la demande</option>
                                    </select>
                                </div>

                                <div className="col-span-2">
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-3">
                                        Type de Processus *
                                    </label>
                                    <div className="grid grid-cols-2 gap-4">
                                        <button
                                            type="button"
                                            onClick={() => setProcessType(ProcessType.RECRUITMENT)}
                                            className={`flex flex-col items-center gap-3 p-4 rounded-2xl border-2 transition-all text-center ${processType === ProcessType.RECRUITMENT
                                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20'
                                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                                                }`}
                                        >
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${processType === ProcessType.RECRUITMENT ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                                                <Users size={20} />
                                            </div>
                                            <div>
                                                <p className={`text-xs font-black uppercase tracking-wider ${processType === ProcessType.RECRUITMENT ? 'text-blue-600' : 'text-slate-500'}`}>Recrutement</p>
                                                <p className="text-[10px] text-slate-400 mt-1 font-medium">Gestion de partenaires (Artisans, experts...)</p>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setProcessType(ProcessType.PROSPECTION)}
                                            className={`flex flex-col items-center gap-3 p-4 rounded-2xl border-2 transition-all text-center ${processType === ProcessType.PROSPECTION
                                                ? 'border-orange-600 bg-orange-50 dark:bg-orange-900/20'
                                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                                                }`}
                                        >
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${processType === ProcessType.PROSPECTION ? 'bg-orange-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                                                <Zap size={20} />
                                            </div>
                                            <div>
                                                <p className={`text-xs font-black uppercase tracking-wider ${processType === ProcessType.PROSPECTION ? 'text-orange-600' : 'text-slate-500'}`}>Prospection</p>
                                                <p className="text-[10px] text-slate-400 mt-1 font-medium">Acquisition de clients (B2B / B2C)</p>
                                            </div>
                                        </button>
                                    </div>
                                </div>

                                <div className="col-span-2">
                                    <label className="flex items-center gap-3 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={isPublic}
                                            onChange={e => setIsPublic(e.target.checked)}
                                            className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                                            Rendre public dans la marketplace
                                        </span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Step 2: Lead Flow */}
                    {currentStep === 2 && (
                        <div className="space-y-6">
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                                    <Users size={20} className="text-blue-600" />
                                </div>
                                <div>
                                    <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Phase 1 : Lead Generation</h2>
                                    <p className="text-xs text-slate-500">Définissez les statuts et le déclencheur de la Phase 2</p>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <label className="text-xs font-black uppercase text-slate-400">
                                        Statuts du Lead
                                    </label>
                                    <button
                                        onClick={addLeadStatus}
                                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                                    >
                                        <Plus size={14} />
                                        Ajouter
                                    </button>
                                </div>

                                <div className="flex flex-wrap gap-2 mb-6">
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
                                                onChange={e => updateLeadStatus(idx, e.target.value)}
                                                className={`bg-transparent border-none outline-none font-black text-xs w-24 uppercase ${productionTriggerStatus === status ? 'text-white placeholder-white/50' : 'text-slate-900 dark:text-white'
                                                    }`}
                                            />
                                            {leadStatuses.length > 1 && (
                                                <button
                                                    onClick={() => removeLeadStatus(idx)}
                                                    className={`p-0.5 rounded ${productionTriggerStatus === status ? 'text-white/70 hover:text-white' : 'text-slate-400 hover:text-red-500'}`}
                                                >
                                                    <X size={12} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                <div className="p-4 bg-blue-50 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30">
                                    <div className="flex items-center gap-2 text-blue-600 text-sm font-bold">
                                        <Target size={16} />
                                        <span>Déclencheur Phase 2 : </span>
                                        <span className="px-2 py-0.5 bg-blue-600 text-white rounded font-black text-xs">
                                            {productionTriggerStatus || '—'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-blue-600/70 mt-1">
                                        Quand le lead atteint ce statut, il passe en Phase 2
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Step 3: Production Engine */}
                    {currentStep === 3 && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                                        <Zap size={20} className="text-blue-600" />
                                    </div>
                                    <div>
                                        <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Phase 2+ : Qualification</h2>
                                        <p className="text-xs text-slate-500">Configurez les étapes, outils et statuts</p>
                                    </div>
                                </div>
                                <button
                                    onClick={addProductionStep}
                                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-xs hover:bg-blue-700 transition-colors"
                                >
                                    <Plus size={14} />
                                    Ajouter Étape
                                </button>
                            </div>

                            <div className="space-y-4">
                                {productionSteps.map((step, idx) => (
                                    <div
                                        key={idx}
                                        className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700"
                                    >
                                        <div className="flex items-center gap-4 mb-4">
                                            <span className="w-8 h-8 flex items-center justify-center bg-blue-600 text-white rounded-lg font-black text-sm">
                                                {idx + 1}
                                            </span>
                                            <input
                                                type="text"
                                                value={step.name}
                                                onChange={e => updateProductionStep(idx, { name: e.target.value })}
                                                placeholder="Nom de l'étape"
                                                className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-sm focus:border-blue-600 outline-none"
                                            />
                                            <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase">
                                                {step.isUrCreationTrigger && (
                                                    <>
                                                        <Zap size={12} className="text-emerald-600" />
                                                        Déclencheur UR : <span className="text-emerald-600 font-black">{urCreationTriggerStatus}</span>
                                                    </>
                                                )}
                                            </div>
                                            {productionSteps.length > 1 && (
                                                <button
                                                    onClick={() => removeProductionStep(idx)}
                                                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                                >
                                                    <X size={16} />
                                                </button>
                                            )}
                                        </div>

                                        {/* Statuses */}
                                        <div className="mb-4">
                                            <label className="block text-[10px] font-black uppercase text-slate-400 mb-2">
                                                Statuts de l'étape
                                            </label>
                                            <div className="flex flex-wrap gap-2">
                                                {(step.customStatuses || []).map((s: string, sIdx: number) => (
                                                    <div key={sIdx} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 transition-all ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 focus-within:border-blue-600 focus-within:shadow-sm'}`}>
                                                        <button
                                                            onClick={() => {
                                                                const news = [...productionSteps];
                                                                news.forEach((st, i) => st.isUrCreationTrigger = (i === idx));
                                                                setProductionSteps(news);
                                                                setUrCreationTriggerStatus(s);
                                                            }}
                                                            className={`p-1 rounded ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'text-white' : 'text-slate-400 hover:text-emerald-600'}`}
                                                            title="Définir comme déclencheur UR"
                                                        >
                                                            <Zap size={12} />
                                                        </button>
                                                        <input
                                                            type="text"
                                                            value={s}
                                                            onChange={(e) => {
                                                                const news = [...productionSteps];
                                                                const stepStatuses = [...(news[idx].customStatuses || [])];
                                                                const old = stepStatuses[sIdx];
                                                                stepStatuses[sIdx] = e.target.value.toUpperCase();
                                                                news[idx].customStatuses = stepStatuses;
                                                                setProductionSteps(news);
                                                                if (urCreationTriggerStatus === old && step.isUrCreationTrigger) setUrCreationTriggerStatus(stepStatuses[sIdx]);
                                                            }}
                                                            className={`bg-transparent border-none outline-none font-black text-[10px] w-24 text-center uppercase ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'text-white placeholder-white/50' : 'text-slate-900 dark:text-white'}`}
                                                            placeholder="STATUT"
                                                        />
                                                        <button
                                                            onClick={() => {
                                                                const news = [...productionSteps];
                                                                const stepStatuses = [...(news[idx].customStatuses || [])];
                                                                news[idx].customStatuses = stepStatuses.filter((_, i) => i !== sIdx);
                                                                setProductionSteps(news);
                                                                if (urCreationTriggerStatus === s) setUrCreationTriggerStatus('');
                                                            }}
                                                            className={`text-slate-400 hover:text-red-500 ${urCreationTriggerStatus === s && step.isUrCreationTrigger ? 'text-white/70 hover:text-white' : ''}`}
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </div>
                                                ))}
                                                <button
                                                    onClick={() => {
                                                        const news = [...productionSteps];
                                                        const stepStatuses = [...(news[idx].customStatuses || [])];
                                                        news[idx].customStatuses = [...stepStatuses, `${step.name || 'ETAPE'}_STATUT_${stepStatuses.length + 1}`];
                                                        setProductionSteps(news);
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 text-[10px] font-black hover:border-blue-600 transition-colors"
                                                >
                                                    <Plus size={12} />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Tools */}
                                        <div className="mb-4">
                                            <label className="block text-[10px] font-black uppercase text-slate-400 mb-2">
                                                Outils disponibles
                                            </label>
                                            <div className="flex flex-wrap gap-2">
                                                {Object.values(BlueprintTool).map(tool => {
                                                    const meta = BLUEPRINT_TOOL_META[tool];
                                                    const isActive = step.enabledTools.includes(tool);
                                                    return (
                                                        <button
                                                            key={tool}
                                                            onClick={() => toggleTool(idx, tool)}
                                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${isActive
                                                                ? 'bg-blue-600 text-white'
                                                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-blue-600'
                                                                }`}
                                                        >
                                                            {TOOL_ICONS[meta.icon]}
                                                            {meta.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Roles */}
                                        <div>
                                            <label className="block text-[10px] font-black uppercase text-slate-400 mb-2">
                                                Rôles autorisés
                                            </label>
                                            <div className="flex flex-wrap gap-2">
                                                {ROLES.map(role => {
                                                    const isActive = step.allowedRoles.includes(role.value);
                                                    return (
                                                        <button
                                                            key={role.value}
                                                            onClick={() => toggleRole(idx, role.value)}
                                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${isActive
                                                                ? 'bg-emerald-600 text-white'
                                                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-emerald-600'
                                                                }`}
                                                        >
                                                            {role.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Step 4: Validation */}
                    {currentStep === 4 && (
                        <div className="space-y-6">
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                                    <FileText size={20} className="text-blue-600" />
                                </div>
                                <div>
                                    <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Règles de Validation</h2>
                                    <p className="text-xs text-slate-500">SLA et critères de conformité des URs</p>
                                </div>
                            </div>

                            {/* SLA */}
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-xs font-black uppercase text-slate-400 mb-2 flex items-center gap-2">
                                        <Clock size={14} />
                                        SLA Global (heures) *
                                    </label>
                                    <input
                                        type="number"
                                        value={slaDeadlineHours}
                                        onChange={e => setSlaDeadlineHours(Number(e.target.value))}
                                        placeholder="72"
                                        min={1}
                                        className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-sm focus:border-blue-600 outline-none"
                                    />
                                    <p className="text-xs text-slate-400 mt-1">Délai maximum pour compléter une UR</p>
                                </div>
                                <div className="p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-200 dark:border-amber-900/30 flex items-start gap-3">
                                    <Clock size={18} className="text-amber-600 mt-0.5 shrink-0" />
                                    <div>
                                        <p className="text-xs font-black text-amber-700 dark:text-amber-400 uppercase mb-1">Délai contractuel</p>
                                        <p className="text-xs text-amber-600/80">
                                            Une UR non validée dans ce délai sera marquée <span className="font-black">KO</span>. Le délai démarre à la création de l'UR.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Documents & Critères de Validation */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Shield size={16} className="text-blue-600" />
                                        <span className="text-xs font-black uppercase text-slate-400">
                                            Documents &amp; Critères de Validation
                                        </span>
                                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full text-[10px] font-black">
                                            {globalChecklist.length} critère{globalChecklist.length !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                    <button
                                        onClick={addChecklistItem}
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors border border-blue-200 dark:border-blue-800"
                                    >
                                        <Plus size={14} />
                                        Ajouter un critère
                                    </button>
                                </div>

                                {globalChecklist.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-slate-400">
                                        <FileCheck2 size={32} className="mb-3 opacity-30" />
                                        <p className="text-xs font-bold">Aucun critère défini</p>
                                        <p className="text-xs text-slate-400 mt-1">Ajoutez des documents ou conditions requises pour valider une UR</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {globalChecklist.map((item, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 group"
                                            >
                                                <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                                                    <FileCheck2 size={15} className="text-blue-600" />
                                                </div>
                                                <input
                                                    type="text"
                                                    value={item.code}
                                                    onChange={e => updateChecklistItem(idx, { code: e.target.value.toUpperCase() })}
                                                    placeholder="CODE"
                                                    className="w-24 px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-black text-[10px] uppercase text-center focus:border-blue-600 outline-none"
                                                />
                                                <input
                                                    type="text"
                                                    value={item.label}
                                                    onChange={e => updateChecklistItem(idx, { label: e.target.value })}
                                                    placeholder="Libellé du document ou critère..."
                                                    className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-xs focus:border-blue-600 outline-none"
                                                />
                                                <button
                                                    onClick={() => updateChecklistItem(idx, { required: !item.required })}
                                                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-black transition-all whitespace-nowrap ${item.required
                                                        ? 'bg-red-100 dark:bg-red-900/20 text-red-600 border border-red-200 dark:border-red-800'
                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-red-300'
                                                        }`}
                                                >
                                                    <AlertTriangle size={11} />
                                                    Requis
                                                </button>
                                                <button
                                                    onClick={() => updateChecklistItem(idx, { requiresSignature: !item.requiresSignature })}
                                                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-black transition-all whitespace-nowrap ${item.requiresSignature
                                                        ? 'bg-violet-100 dark:bg-violet-900/20 text-violet-600 border border-violet-200 dark:border-violet-800'
                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-violet-300'
                                                        }`}
                                                >
                                                    <PenTool size={11} />
                                                    Signature
                                                </button>
                                                <button
                                                    onClick={() => removeChecklistItem(idx)}
                                                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex items-center gap-6 pt-1 text-[10px] text-slate-400 font-bold uppercase">
                                    <div className="flex items-center gap-1.5">
                                        <AlertTriangle size={10} className="text-red-500" />
                                        Requis = bloque la soumission
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <PenTool size={10} className="text-violet-500" />
                                        Signature = génère un document signable
                                    </div>
                                </div>
                            </div>

                            {/* Summary */}
                            <div className="mt-4 p-6 bg-emerald-50 dark:bg-emerald-900/10 rounded-xl border border-emerald-200 dark:border-emerald-900/30">
                                <div className="flex items-center gap-3 mb-4">
                                    <CheckCircle2 size={24} className="text-emerald-600" />
                                    <h3 className="text-xs font-bold text-emerald-900 dark:text-emerald-400 uppercase tracking-wider">Récapitulatif</h3>
                                </div>
                                <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <span className="text-slate-500">Nom :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">{name || '—'}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">Valeur UR :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">{unitValue} {currency}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">Statuts Lead :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">{leadStatuses.length}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">Étapes Production :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">{productionSteps.length}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">SLA :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">{slaDeadlineHours}h</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">Critères validation :</span>
                                        <span className="ml-2 font-bold text-slate-900 dark:text-white">
                                            {globalChecklist.length} ({globalChecklist.filter(i => i.required).length} requis)
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </Card>

                {/* Navigation */}
                <div className="flex items-center justify-between">
                    <Button
                        variant="outline"
                        onClick={handlePrev}
                        disabled={currentStep === 1}
                        className="flex items-center gap-2"
                    >
                        <ArrowLeft size={16} />
                        Précédent
                    </Button>

                    {currentStep < 4 ? (
                        <Button
                            variant="primary"
                            onClick={handleNext}
                            disabled={!canProceed()}
                            className="flex items-center gap-2"
                        >
                            Suivant
                            <ArrowRight size={16} />
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            onClick={handleSubmit}
                            disabled={loading || !canProceed() || user?.role !== 'SUPER_ADMIN'}
                            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700"
                        >
                            {loading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                            Créer le Blueprint
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
