import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/Toast';
import {
    Building2,
    ShoppingCart,
    Megaphone,
    X,
    Loader2,
    ChevronLeft,
    ChevronRight,
    Upload,
    Zap,
    Plus,
    Target,
    Calendar,
    CheckCircle2,
    ArrowRight,
    AlertCircle,
    FileText,
    Table,
    PenTool,
    FileUp,
    Wand2,
    Phone,
    MessageSquare,
    MessageCircle,
    Video,
    Brain,
    FileAudio,
    FileSpreadsheet,
    Trash2
} from 'lucide-react';
import apiService from '../services/api';
import * as XLSX from 'xlsx';
import { ProcessBlueprint, ProductionStepConfig, BlueprintRole, BlueprintTool, BLUEPRINT_TOOL_META, CdoConfig, ChecklistItemConfig, ProcessType } from '../types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../components/PageHeader';
import { useProcess } from '../contexts/ProcessContext';
import { useAuth } from '../hooks/useAuth';
import { getWorkflowTerm } from '../lib/workflowTerms';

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

const ROLES: { value: BlueprintRole; label: string }[] = [
    { value: 'AGENT', label: 'Agent' },
    { value: 'MANAGER', label: 'Manager' },
    { value: 'VALIDATOR', label: 'Validateur' },
    { value: 'ADMIN', label: 'Admin' },
    { value: 'PARTNER', label: 'Partenaire' },
];

export const ProductionWizardPage: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const initialBlueprintId = location.state?.initialBlueprintId || null;
    const { refreshProcesses, setActiveProcessId } = useProcess();
    const queryClient = useQueryClient();

    const onClose = () => navigate('/dossiers');
    const onSuccess = () => navigate('/dossiers');
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const { success, error: toastError, info } = useToast();
    const { user } = useAuth();

    // === ETAPE 1: CDO (Donneur d'Ordre) & WORKFLOWS ===
    const [cdoName, setCdoName] = useState('');
    const [processes, setProcesses] = useState<any[]>([{
        id: Math.floor(1000 + Math.random() * 9000).toString(),
        blueprintId: initialBlueprintId || null,
        type: 'RECRUITMENT',
        name: "PRODUCTION",
        unitPriceHT: 0,
        stage1Statuses: ["NEW"],
        stage1Name: "Prospection",
        stage2Name: "Qualification",
        productionSteps: [
            { name: "PRODUCTION", allowedRoles: ["AGENT"], enabledTools: [], checklist: [], isUrCreationTrigger: true, customStatuses: ["EN_ATTENTE", "A_TRAITER", "REJETE"] }
        ],
        triggerStatus: "A_TRAITER",
        step2TriggerStatus: "RDV_PLANIFIE",
        checklistItems: [
            { label: "Carte Identité (CI)", required: true, code: "CI", requiresSignature: false, documentTemplatePath: '' },
            { label: "Contrat Signé", required: true, code: "CONTRACT", requiresSignature: true, documentTemplatePath: '' }
        ]
    }]);
    const [activeProcessIdx, setActiveProcessIdx] = useState(0);

    const terms = getWorkflowTerm(processes[activeProcessIdx]?.type);
    const [uploadingItems, setUploadingItems] = useState<Record<number, boolean>>({});

    // === WORKSPACE SELECTION (SUPER_ADMIN ONLY) ===
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(user?.workspaceId || '');

    // === BLUEPRINT INTEGRATION ===
    const [selectedBlueprintId, setSelectedBlueprintId] = useState<string | null>(initialBlueprintId || null);

    // Fetch available workspaces for superadmins
    const { data: workspaces = [] } = useQuery({
        queryKey: ['workspaces', 'all'],
        queryFn: () => apiService.getWorkspaces(),
        enabled: user?.role === 'SUPER_ADMIN'
    });

    // Fetch available blueprints
    const { data: blueprints = [] } = useQuery({
        queryKey: ['blueprints', 'public'],
        queryFn: () => apiService.getBlueprints({ publicOnly: false }),
    });

    // Reset wizard when blueprint changes or initialBlueprintId is provided
    useEffect(() => {
        if (initialBlueprintId) {
            setSelectedBlueprintId(initialBlueprintId);
        }
    }, [initialBlueprintId]);

    const applyBlueprint = (blueprint: ProcessBlueprint) => {
        const config = blueprint.config;
        if (!config) return;

        const updates: any = {
            blueprintId: blueprint.id,
            name: blueprint.name.toUpperCase(),
            type: blueprint.type || 'RECRUITMENT'
        };

        // Apply Economics
        if (config.economics) {
            updates.unitPriceHT = config.economics.unitValue || 0;
        }

        // Apply Lead Flow
        if (config.leadFlow) {
            updates.stage1Statuses = config.leadFlow.statuses || ["NEW"];
            updates.stage1Name = config.leadFlow.name || "Prospection";
            updates.step2TriggerStatus = config.leadFlow.productionTriggerStatus || "RDV_PLANIFIE";
        }

        // Apply Production Flow
        if (config.productionFlow && config.productionFlow.steps && config.productionFlow.steps.length > 0) {
            updates.stage2Name = config.productionFlow.steps[0]?.name || "Qualification";
            updates.productionSteps = config.productionFlow.steps.map(s => ({
                ...s,
                customStatuses: s.customStatuses && s.customStatuses.length > 0 ? s.customStatuses : ["EN_ATTENTE", "A_TRAITER", "REJETE"]
            }));

            // Resolve trigger status from blueprint validation or fallback
            const triggerStatus = config.validation?.urCreationTriggerStatus;
            if (triggerStatus) {
                updates.triggerStatus = triggerStatus;
            } else {
                const triggerStep = config.productionFlow.steps.find(s => s.isUrCreationTrigger) || config.productionFlow.steps[config.productionFlow.steps.length - 1];
                updates.triggerStatus = triggerStep.customStatuses?.[0] || triggerStep.name;
            }
        }

        // Apply Validation/Checklist
        if (config.validation && config.validation.checklist) {
            updates.checklistItems = config.validation.checklist.map(item => ({
                label: item.label,
                required: item.required,
                code: item.code || `DOC_${Math.floor(1000 + Math.random() * 9000)}`,
                requiresSignature: item.requiresSignature || false,
                documentTemplatePath: ''
            }));
        }

        updateCurr(updates);
        success(`Modèle "${blueprint.name}" appliqué avec succès.`);
    };

    useEffect(() => {
        const currentActiveBlueprintId = processes[activeProcessIdx]?.blueprintId;
        if (currentActiveBlueprintId && blueprints.length > 0) {
            const blueprint = blueprints.find(b => b.id === currentActiveBlueprintId);
            if (blueprint) {
                // Check if we already applied this blueprint name to the process name
                if (processes[activeProcessIdx].name === "PRODUCTION") {
                    applyBlueprint(blueprint);
                }
            }
        }
    }, [processes[activeProcessIdx]?.blueprintId, blueprints]);

    // === ETAPE 2: COMMANDE ===
    const [orderName, setOrderName] = useState('');
    const [productionLines, setProductionLines] = useState<{ metier: string; department: string; candidates: number }[]>([
        { metier: '', department: '', candidates: 0 }
    ]);
    const [orderDeadline, setOrderDeadline] = useState('');

    const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data = XLSX.utils.sheet_to_json(ws);

                if (data && data.length > 0) {
                    const newLines = data.map((row: any) => {
                        const keys = Object.keys(row);
                        const getVal = (possibleKeys: string[]) => {
                            const key = keys.find(k => possibleKeys.some(pk => k.toLowerCase().includes(pk)));
                            return key ? row[key] : '';
                        };

                        const metier = getVal(['métier', 'metier', 'job', 'poste']) || '';
                        const dept = getVal(['département', 'departement', 'dép', 'dep', 'cp', 'postal']) || '';
                        const count = getVal(['nombre', 'candidats', 'quantité', 'quantite', 'nb', 'volume']) || 0;

                        return {
                            metier: String(metier),
                            department: String(dept),
                            candidates: parseInt(String(count)) || 0
                        };
                    }).filter(line => line.metier || line.department || line.candidates > 0);

                    if (newLines.length > 0) {
                        setProductionLines(newLines);
                        success(`${newLines.length} lignes importées avec succès.`);
                    }
                }
            } catch (error) {
                console.error("Erreur lors de l'import Excel", error);
            }
        };
        reader.readAsBinaryString(file);
        e.target.value = '';
    };

    // === ETAPE 3: CAMPAGNE ===
    const [campaignName, setCampaignName] = useState('');
    const [campaignType, setCampaignType] = useState('EMAIL');
    const [campaignDates, setCampaignDates] = useState({ start: '', end: '' });

    // === ETAPE 4: IMPORT & PREVIEW ===
    const [file, setFile] = useState<File | null>(null);
    const [previewData, setPreviewData] = useState<any[]>([]);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [fileName, setFileName] = useState('');

    // === ETAPE 5: MAPPING & RENAMING ===
    interface MappingField {
        source: string;
        target: string;
        isCustom: boolean;
        status: 'matched' | 'unmapped' | 'warning';
    }
    const [mappingFields, setMappingFields] = useState<MappingField[]>([]);

    const handleTemplateUpload = async (index: number, file: File) => {
        setUploadingItems(prev => ({ ...prev, [index]: true }));
        try {
            const result = await apiService.uploadCdoTemplate(file);
            const items = [...curr.checklistItems];
            items[index] = { ...items[index], documentTemplatePath: result.path };
            updateCurr({ checklistItems: items });
            success("Template PDF chargé avec succès.");
        } catch (error) {
            console.error('Failed to upload template', error);
            toastError("Erreur lors de l'upload du template PDF.");
        } finally {
            setUploadingItems(prev => ({ ...prev, [index]: false }));
        }
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        setFile(selectedFile);
        setFileName(selectedFile.name);

        const reader = new FileReader();
        reader.onload = (evt) => {
            const bstr = evt.target?.result;
            const wb = XLSX.read(bstr, { type: 'binary' });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws);
            if (data.length > 0) {
                setPreviewData(data.slice(0, 5));
                const headers = Object.keys(data[0] as object);
                setCsvHeaders(headers);

                const initialMapping = headers.map(header => {
                    let target = 'unmapped';
                    const h = String(header).toLowerCase();

                    // === CORE FIELDS ===
                    if (h.includes('id') || h === 'uuid') target = 'id';
                    else if (h.includes('email') || h.includes('mail')) target = 'email';
                    else if (h.includes('nom') || h.includes('name') || h.includes('contact') || h.includes('prénom')) target = 'contactName';
                    else if (h.includes('entreprise') || h.includes('company') || h.includes('société') || h.includes('societe') || h.includes('raison sociale')) target = 'company';
                    else if (h.includes('siren')) target = 'siren';
                    else if (h.includes('siret')) target = 'siret';
                    else if (h.includes('adresse') || h.includes('address') || h.includes('rue')) target = 'address';
                    else if (h.includes('ville') || h.includes('city')) target = 'city';
                    else if (h.includes('postal') || h.includes('cp') || h.includes('zip') || h.includes('codepostal')) target = 'postalCode';
                    else if (h.includes('dept') || h.includes('département') || h.includes('departement')) target = 'department';
                    
                    // === EXTENDED FIELDS ===
                    else if (h.includes('manager')) target = 'manager';
                    else if (h.includes('activit')) target = 'activite';
                    else if (h.includes('site web') || h.includes('website')) target = 'siteWeb';
                    else if (h.includes('territoire')) target = 'territoire';
                    else if (h.includes('naf') || h.includes('ape')) target = 'codeNafApe';
                    else if (h.includes('création') || h.includes('creation')) target = 'dateCreationSirene';
                    else if (h.includes('catégorie') || h.includes('categorie')) target = 'categorieEntreprise';
                    else if (h.includes('gérant') || h.includes('gerant')) target = 'gerant';
                    else if (h.includes('note google')) target = 'noteGoogle';
                    else if (h.includes('avis')) target = 'nombreAvis';
                    else if (h.includes('maps')) target = 'lienGoogleMaps';
                    else if (h.includes('rge')) target = 'statutRge';
                    else if (h.includes('qualification')) target = 'typeQualification';
                    else if (h.includes('artisan')) target = 'qualiteArtisanale';
                    else if (h.includes('convention') || h.includes('idcc')) target = 'conventionsCollectives';
                    
                    // === LEGACY FIELDS ===
                    else if (h.includes('valeur') || h.includes('value') || h.includes('montant')) target = 'value';
                    else if (
                        h.includes('tel') || h.includes('phone') || h.includes('mobile') ||
                        h.includes('portable') || h.includes('numéro') || h.includes('numero') ||
                        h.includes('téléphone') || h.includes('telephone')
                    ) {
                        target = 'phone';
                    }

                    if (target === 'unmapped' && data && data.length > 0) {
                        // === SMART DETECTION BY CONTENT ===
                        
                        // Phone detection (French numbers)
                        const phoneRegex = /^(?:(?:\+|00)33|0)\s*[1-79](?:[\s.-]*\d{2}){4}$/;
                        const isPhoneData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim();
                            return val && phoneRegex.test(val);
                        });
                        if (isPhoneData) {
                            target = 'phone';
                        }
                        
                        // SIREN detection (9 digits)
                        const sirenRegex = /^\d{9}$/;
                        const isSirenData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim().replace(/\s/g, '');
                            return val && sirenRegex.test(val);
                        });
                        if (isSirenData) {
                            target = 'siren';
                        }
                        
                        // SIRET detection (14 digits)
                        const siretRegex = /^\d{14}$/;
                        const isSiretData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim().replace(/\s/g, '');
                            return val && siretRegex.test(val);
                        });
                        if (isSiretData) {
                            target = 'siret';
                        }
                        
                        // Postal Code detection (5 digits)
                        const postalRegex = /^[0-9]{5}$/;
                        const isPostalData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim();
                            return val && postalRegex.test(val);
                        });
                        if (isPostalData) {
                            target = 'postalCode';
                        }
                        
                        // Email detection
                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        const isEmailData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim();
                            return val && emailRegex.test(val);
                        });
                        if (isEmailData) {
                            target = 'email';
                        }
                        
                        // NAF/APE code detection (5 digits + letter)
                        const nafRegex = /^\d{2}[A-Z]$/;
                        const isNafData = data.slice(0, 5).some((row: any) => {
                            const val = String(row[header] || '').trim().toUpperCase();
                            return val && nafRegex.test(val);
                        });
                        if (isNafData) {
                            target = 'codeNafApe';
                        }
                    }

                    return {
                        source: header,
                        target,
                        status: target !== 'unmapped' ? 'matched' : 'warning',
                        isCustom: false
                    };
                });
                setMappingFields(initialMapping as MappingField[]);
            }
        };
        reader.readAsBinaryString(selectedFile);
    };

    const nextStep = () => {
        if (step === 1) {
            if (!cdoName) {
                toastError("Le nom du CDO est obligatoire.");
                return;
            }
            // Validate all processes
            for (let i = 0; i < processes.length; i++) {
                const p = processes[i];
                if (p.stage1Statuses.length === 0 || p.productionSteps.length === 0) {
                    toastError(`Les statuts sont obligatoires pour le processus : ${p.name}`);
                    return;
                }
                if (!p.stage1Statuses.includes(p.step2TriggerStatus)) {
                    toastError(`Le déclencheur RDV doit faire partie des statuts Étape 1 (${p.name}).`);
                    return;
                }
                const allProdStatusNames = p.productionSteps.map(s => s.name);
                const allCustomStatuses = p.productionSteps.flatMap(s => s.customStatuses || []);
                const validTriggerStatuses = [...allProdStatusNames, ...allCustomStatuses];

                if (!validTriggerStatuses.includes(p.triggerStatus)) {
                    toastError(`Le déclencheur UR doit correspondre à une étape ou un statut de production (${p.name}).`);
                    return;
                }
            }
        }
        setStep(prev => prev + 1);
    };
    const prevStep = () => setStep(prev => prev - 1);

    const handleFinalSubmit = async () => {
        setLoading(true);
        try {
            // 1. Create CDO with its multiple processes
            const targetWorkspaceId = selectedWorkspaceId || user?.workspaceId || '';
            const cdo = await apiService.createCdo({
                name: cdoName,
                workspaceId: targetWorkspaceId,
                processes: processes.map(p => ({
                    name: p.name,
                    unitPriceHT: p.unitPriceHT,
                    stage1Statuses: p.stage1Statuses,
                    stage1Name: p.stage1Name,
                    stage2Name: p.stage2Name,
                    stage2Statuses: p.productionSteps.map((s: any) => s.name),
                    productionSteps: p.productionSteps, // Send full config for dynamic UI
                    customStatuses: Array.from(new Set([
                        ...p.stage1Statuses,
                        ...p.productionSteps.map((s: any) => s.name),
                        ...p.productionSteps.flatMap((s: any) => s.customStatuses || [])
                    ])),
                    triggerStatus: p.triggerStatus,
                    step2TriggerStatus: p.step2TriggerStatus,
                    checklist: p.checklistItems,
                    type: p.type
                }))
            });

            // For now, we link the first Order & Campaign to the FIRST process
            const createdProcesses = (cdo as any).processes || [];
            const mainProcessId = createdProcesses[0]?.id;
            if (!mainProcessId) throw new Error("Erreur : Aucun processus généré.");

            const orderTotalUR = productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0);
            const order = await apiService.createOrder({
                name: orderName || `Commande ${cdoName}`,
                cdoId: cdo.id,
                processId: mainProcessId,
                targetUR: orderTotalUR,
                agentAssignments: productionLines,
                startDate: new Date().toISOString(),
                endDate: orderDeadline ? new Date(orderDeadline).toISOString() : new Date().toISOString(),
                status: 'ACTIVE',
                workspaceId: targetWorkspaceId
            });

            const finalMapping: Record<string, string> = {};
            mappingFields.forEach(field => {
                if (field.target !== 'unmapped') {
                    finalMapping[field.source] = field.target;
                }
            });

            const campaign = await apiService.createCampaign({
                name: campaignName || `Campagne ${cdoName}`,
                type: campaignType,
                cdoId: cdo.id,
                orderId: order.id,
                processId: mainProcessId,
                workspaceId: targetWorkspaceId, // ADDED: Critical for visibility
                startDate: campaignDates.start || new Date().toISOString(),
                endDate: campaignDates.end || new Date().toISOString(),
                status: 'ACTIVE',
                columnMapping: finalMapping
            });

            if (file) {
                info(`Importation en cours... (Processus: ${processes[0].name})`);
                try {
                    const result: any = await apiService.importLeads(file, campaign.id, finalMapping, mainProcessId, targetWorkspaceId);
                    const count = result.count || result.imported || 0;
                    await apiService.createNotification({
                        title: "Import de Leads Réussi",
                        message: `${count} leads ont été importés dans le CDO "${cdoName}".`,
                        type: "success",
                        link: `/dossiers?cdoId=${cdo.id}`
                    });
                    success(`Importation terminée : ${count} leads ajoutés.`);
                } catch (err: any) {
                    console.error("Erreur Import:", err);
                    await apiService.createNotification({
                        title: "Échec de l'Import",
                        message: `Une erreur est survenue lors de l'import des leads pour le CDO "${cdoName}".`,
                        type: "error",
                        link: `/dossiers`
                    });
                    toastError(`Échec de l'importation : ${err.response?.data?.message || err.message}`);
                }
            }

            success("Production lancée avec succès ! CDO et processus créés.");
            await refreshProcesses();
            setActiveProcessId(mainProcessId);
            queryClient.invalidateQueries({ queryKey: ['cdos'] });
            onSuccess();
        } catch (err: any) {
            console.error(err);
            toastError("Erreur lors du lancement : " + (err.response?.data?.message || err.message));
        } finally {
            setLoading(false);
        }
    };

    const curr = processes[activeProcessIdx];

    const updateCurr = (data: Partial<any>) => {
        setProcesses(prev => {
            const news = [...prev];
            news[activeProcessIdx] = { ...news[activeProcessIdx], ...data };
            return news;
        });
    };

    const renderStep = () => {
        switch (step) {
            case 1:
                return (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-blue-600">
                                <Building2 size={20} />
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                    <h3 className="text-[13px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Configuration {terms.cdoLabel} & Workflows</h3>
                                </div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Identité de l'entreprise et isolation des métiers.</p>
                            </div>
                        </div>

                        {/* WORKSPACE SELECTION FOR SUPERADMINS */}
                        {user?.role === 'SUPER_ADMIN' && (
                            <div className="space-y-2 mb-4 p-3 bg-blue-50/30 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800 rounded-lg">
                                <h4 className="text-[10px] font-bold uppercase text-blue-600 tracking-widest flex items-center gap-2">
                                    <Target size={14} /> Assignation Client
                                </h4>
                                <select
                                    value={selectedWorkspaceId}
                                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                                    className="w-full h-10 px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md font-bold text-sm outline-none focus:ring-2 focus:ring-blue-600 text-slate-700 dark:text-slate-300 transition-all"
                                >
                                    {workspaces.length === 1 ? (
                                        <option value={workspaces[0].id}>-- M'assigner ce flux ({workspaces[0].name}) --</option>
                                    ) : (
                                        <>
                                            <option value={user?.workspaceId || ''}>-- M'assigner ce flux (Mon Workspace) --</option>
                                            {workspaces.filter((ws: any) => ws.id !== user?.workspaceId).map((ws: any) => (
                                                <option key={ws.id} value={ws.id}>{ws.name}</option>
                                            ))}
                                        </>
                                    )}
                                </select>
                            </div>
                        )}

                        <div className="flex flex-wrap gap-2 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg mb-4">
                            {processes.map((p, idx) => (
                                <button
                                    key={p.id}
                                    onClick={() => setActiveProcessIdx(idx)}
                                    className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all ${activeProcessIdx === idx
                                        ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-700'
                                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                                >
                                    <div className={`w-1.5 h-1.5 rounded-full ${activeProcessIdx === idx ? 'bg-blue-600' : 'bg-slate-300'}`} />
                                    {p.name}
                                    {processes.length > 1 && (
                                        <div
                                            className="ml-1 p-0.5 rounded-md hover:bg-red-50 dark:hover:bg-red-900/10 hover:text-red-600 cursor-pointer"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                const news = processes.filter((_, i) => i !== idx);
                                                setProcesses(news);
                                                if (activeProcessIdx >= news.length) setActiveProcessIdx(Math.max(0, news.length - 1));
                                            }}
                                        >
                                            <Trash2 size={10} />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>

                        <div className="space-y-2">
                            <Input
                                label={terms.cdoName}
                                type="text"
                                value={cdoName}
                                onChange={(e) => setCdoName(e.target.value)}
                                placeholder="ex: EDF"
                                className="font-bold placeholder:text-[9px] placeholder:uppercase placeholder:tracking-widest text-xs"
                            />
                        </div>

                        {/* ACTIVE PROCESS CONFIGURATION - Refonte Design */}
                        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-6">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                                <h4 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-3">
                                    <Zap size={16} className="text-blue-600" />
                                    Configuration Métier : <span className="text-blue-600">{curr.name}</span>
                                </h4>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-bold uppercase text-slate-500 tracking-widest ml-1">Modèle Métier ({terms.cdoLabel})</label>
                                <select
                                    value={curr.blueprintId || ''}
                                    onChange={(e) => {
                                        const bp = blueprints.find(b => b.id === e.target.value);
                                        if (bp) applyBlueprint(bp);
                                        else updateCurr({ blueprintId: null });
                                    }}
                                    className="w-full h-10 px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md font-bold text-sm outline-none focus:ring-2 focus:ring-blue-600"
                                >
                                    <option value="">--- Configuration manuelle ---</option>
                                    {blueprints.map(bp => (
                                        <option key={bp.id} value={bp.id}>{bp.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label="Nom du Processus"
                                    type="text"
                                    value={curr.name}
                                    onChange={(e) => updateCurr({ name: e.target.value.toUpperCase() })}
                                    placeholder="RECRUTEMENT ARTISANS DÉPANNAGE"
                                    className="font-bold placeholder:text-[9px] placeholder:uppercase placeholder:tracking-widest text-xs"
                                />
                                <Input
                                    label={`${getWorkflowTerm(ProcessType.UR).unitPrice || 'Tarif UR'} (€ HT)`}
                                    type="number"
                                    value={curr.unitPriceHT}
                                    onChange={(e) => updateCurr({ unitPriceHT: Number(e.target.value) })}
                                    placeholder="80"
                                    className="font-bold placeholder:text-[9px] text-xs"
                                />
                            </div>


                            <div className="space-y-4 pt-4">
                                <div className="flex items-center justify-between p-3 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded-lg">
                                    <div className="flex items-center gap-3">
                                        <Wand2 size={18} className="text-blue-600" />
                                        <h4 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Phase 1 : <span className="text-blue-600">{curr.stage1Name || getWorkflowTerm(curr.type).stage1 || 'Sourcing'}</span></h4>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Passage Phase 2 :</span>
                                        <Badge variant="outline" className="bg-blue-600 text-white border-blue-600 text-[10px] font-bold">{curr.step2TriggerStatus}</Badge>
                                    </div>
                                </div>
                                
                                <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex-1 max-w-xs">
                                            <label className="text-[10px] font-bold uppercase text-slate-400 ml-1 tracking-widest mb-1 block">Renommer la Phase</label>
                                            <input
                                                type="text"
                                                value={curr.stage1Name}
                                                onChange={(e) => updateCurr({ stage1Name: e.target.value.toUpperCase() })}
                                                className="w-full h-8 px-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-bold uppercase outline-none focus:ring-1 focus:ring-blue-600 placeholder:text-[9px] placeholder:tracking-widest"
                                                placeholder="NOM DE LA PHASE"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-bold uppercase text-slate-500 tracking-widest">Statuts de l'étape</label>
                                        <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            onClick={() => updateCurr({ stage1Statuses: [...curr.stage1Statuses, "NEW_" + (curr.stage1Statuses.length + 1)] })}
                                            className="h-7 text-[10px] font-bold uppercase tracking-widest"
                                        >
                                            <Plus size={12} className="mr-1" /> Ajouter
                                        </Button>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {curr.stage1Statuses.map((s: string, idx: number) => (
                                            <div key={idx} className={`flex items-center gap-2 px-3 py-1.5 rounded-md border transition-all ${curr.step2TriggerStatus === s ? 'bg-blue-50 border-blue-600 text-blue-700' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700'}`}>
                                                <button title="Déclencher Phase 2" onClick={() => updateCurr({ step2TriggerStatus: s })} className={`p-1 rounded ${curr.step2TriggerStatus === s ? 'text-blue-600' : 'text-slate-300 hover:text-blue-600'}`}><Target size={14} /></button>
                                                <input 
                                                    type="text" 
                                                    value={s} 
                                                    onChange={(e) => {
                                                        const news = [...curr.stage1Statuses];
                                                        const old = news[idx];
                                                        news[idx] = e.target.value.toUpperCase();
                                                        updateCurr({
                                                            stage1Statuses: news,
                                                            step2TriggerStatus: curr.step2TriggerStatus === old ? news[idx] : curr.step2TriggerStatus
                                                        });
                                                    }} 
                                                    className="bg-transparent border-none outline-none font-bold text-[10px] w-28 uppercase placeholder-slate-300 placeholder:text-[10px] placeholder:tracking-widest" 
                                                    placeholder="statut..."
                                                />
                                                {curr.stage1Statuses.length > 1 && <button onClick={() => updateCurr({ stage1Statuses: curr.stage1Statuses.filter((_: any, i: number) => i !== idx) })} className="p-1 text-slate-300 hover:text-red-600"><X size={12} /></button>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {curr.productionSteps.map((pStep: any, sIdx: number) => (
                                <div key={sIdx} className="space-y-4">
                                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 rounded-lg mt-2">
                                        <div className="flex items-center gap-3">
                                            <div className="w-2 h-2 rounded-full bg-blue-600" />
                                            <h4 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Phase {sIdx + 2} : <span className="text-blue-600">{pStep.name}</span></h4>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {pStep.isUrCreationTrigger && (
                                                <Badge className="bg-emerald-600 text-white border-emerald-600 text-[10px] font-bold">
                                                    UR TRIGGER : {curr.triggerStatus}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                    <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex-1 max-w-xs">
                                                <label className="text-[10px] font-bold uppercase text-slate-400 ml-1 tracking-widest mb-1 block">Renommer la Phase</label>
                                                <input
                                                    type="text"
                                                    value={pStep.name}
                                                    onChange={(e) => {
                                                        const news = [...curr.productionSteps];
                                                        news[sIdx].name = e.target.value.toUpperCase();
                                                        updateCurr({ productionSteps: news });
                                                    }}
                                                    className="w-full h-8 px-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-bold uppercase outline-none focus:ring-1 focus:ring-blue-600 placeholder:text-[9px] placeholder:tracking-widest"
                                                    placeholder="NOM DE LA PHASE"
                                                />
                                            </div>
                                            {curr.productionSteps.length > 1 && (
                                                <Button 
                                                    variant="ghost" 
                                                    size="sm" 
                                                    onClick={() => updateCurr({ productionSteps: curr.productionSteps.filter((_: any, i: number) => i !== sIdx) })}
                                                    className="text-slate-400 hover:text-red-600"
                                                >
                                                    <X size={16} />
                                                </Button>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold uppercase text-slate-500 tracking-widest block">Statuts de l'étape</label>
                                            <div className="flex flex-wrap gap-2">
                                                {(pStep.customStatuses || []).map((s: string, idx: number) => (
                                                    <div key={idx} className={`flex items-center gap-2 px-3 py-1.5 rounded-md border transition-all ${curr.triggerStatus === s && pStep.isUrCreationTrigger ? 'bg-emerald-50 border-emerald-600 text-emerald-700' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700'}`}>
                                                        <button
                                                            onClick={() => {
                                                                const news = [...curr.productionSteps];
                                                                news.forEach((step, i) => step.isUrCreationTrigger = (i === sIdx));
                                                                updateCurr({ productionSteps: news, triggerStatus: s });
                                                            }}
                                                            className={`p-1 rounded ${curr.triggerStatus === s && pStep.isUrCreationTrigger ? 'text-emerald-600' : 'text-slate-300 hover:text-emerald-600'}`}
                                                            title="Définir comme déclencheur UR"
                                                        >
                                                            <Zap size={14} />
                                                        </button>
                                                        <input
                                                            type="text"
                                                            value={s}
                                                            onChange={(e) => {
                                                                const news = [...curr.productionSteps];
                                                                const stepStatuses = [...(news[sIdx].customStatuses || [])];
                                                                const old = stepStatuses[idx];
                                                                stepStatuses[idx] = e.target.value.toUpperCase();
                                                                news[sIdx].customStatuses = stepStatuses;
                                                                const extra: any = { productionSteps: news };
                                                                if (curr.triggerStatus === old && pStep.isUrCreationTrigger) extra.triggerStatus = stepStatuses[idx];
                                                                updateCurr(extra);
                                                            }}
                                                            className="bg-transparent border-none outline-none font-bold text-[10px] w-28 uppercase placeholder:text-[10px] placeholder:tracking-widest"
                                                            placeholder="STATUT"
                                                        />
                                                        <button
                                                            onClick={() => {
                                                                const news = [...curr.productionSteps];
                                                                const stepStatuses = [...(news[sIdx].customStatuses || [])];
                                                                news[sIdx].customStatuses = stepStatuses.filter((_, i) => i !== idx);
                                                                updateCurr({ productionSteps: news });
                                                            }}
                                                            className={`text-slate-400 hover:text-red-500 ${curr.triggerStatus === s && pStep.isUrCreationTrigger ? 'text-white/70 hover:text-white' : ''}`}
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </div>
                                                ))}
                                                <button
                                                    onClick={() => {
                                                        const news = [...curr.productionSteps];
                                                        const stepStatuses = [...(news[sIdx].customStatuses || [])];
                                                        news[sIdx].customStatuses = [...stepStatuses, `${pStep.name || 'ETAPE'}_STATUT_${stepStatuses.length + 1}`];
                                                        updateCurr({ productionSteps: news });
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
                                                    const isActive = (pStep.enabledTools || []).includes(tool);
                                                    return (
                                                        <button
                                                            key={tool}
                                                            onClick={e => {
                                                                e.preventDefault();
                                                                const news = [...curr.productionSteps];
                                                                const step = news[sIdx];
                                                                step.enabledTools = isActive
                                                                    ? step.enabledTools.filter((t: any) => t !== tool)
                                                                    : [...(step.enabledTools || []), tool];
                                                                updateCurr({ productionSteps: news });
                                                            }}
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
                                                    const isActive = (pStep.allowedRoles || []).includes(role.value);
                                                    return (
                                                        <button
                                                            key={role.value}
                                                            onClick={e => {
                                                                e.preventDefault();
                                                                const news = [...curr.productionSteps];
                                                                const step = news[sIdx];
                                                                step.allowedRoles = isActive
                                                                    ? step.allowedRoles.filter((r: any) => r !== role.value)
                                                                    : [...(step.allowedRoles || []), role.value];
                                                                updateCurr({ productionSteps: news });
                                                            }}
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
                                </div>
                            ))}

                            <button
                                onClick={() => updateCurr({ productionSteps: [...curr.productionSteps, { name: "PHASE_" + (curr.productionSteps.length + 1), allowedRoles: ["AGENT"], enabledTools: [], checklist: [], isUrCreationTrigger: false, customStatuses: ["A_TRAITER"] }] })}
                                className="w-full py-2 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-slate-400 text-[10px] font-black hover:border-emerald-600 hover:text-emerald-600 transition-all flex items-center justify-center gap-2 uppercase tracking-tight"
                            >
                                <Plus size={14} /> Ajouter une Étape de Production
                            </button>

                            {/* CHECKLIST / SLA */}
                            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                                <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">SLA (Documents & Validation)</label>
                                    <button
                                        onClick={() => updateCurr({ checklistItems: [...curr.checklistItems, { label: "Nouveau Critère", required: true, code: `DOC_${Date.now()}`, requiresSignature: false, documentTemplatePath: '' }] })}
                                        className="text-[9px] font-black text-primary-600 uppercase hover:underline"
                                    >
                                        + Ajouter
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                    {curr.checklistItems.map((item: any, idx: number) => (
                                        <div key={idx} className="flex flex-col gap-2 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <input
                                                    type="text"
                                                    value={item.label}
                                                    onChange={(e) => {
                                                        const news = [...curr.checklistItems];
                                                        news[idx].label = e.target.value;
                                                        updateCurr({ checklistItems: news });
                                                    }}
                                                    className="bg-transparent border-none outline-none text-[10px] font-bold text-slate-700 dark:text-slate-300 flex-1 placeholder:text-[9px] placeholder:uppercase placeholder:tracking-widest"
                                                    placeholder="Nouveau Critère"
                                                />
                                                <label className="flex items-center gap-1 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={item.required}
                                                        onChange={(e) => {
                                                            const news = [...curr.checklistItems];
                                                            news[idx].required = e.target.checked;
                                                            updateCurr({ checklistItems: news });
                                                        }}
                                                        className="w-3 h-3 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                    />
                                                    <span className="text-[8px] font-black uppercase text-slate-400">Requis</span>
                                                </label>
                                                <label className="flex items-center gap-1 cursor-pointer ml-2">
                                                    <input
                                                        type="checkbox"
                                                        checked={item.requiresSignature}
                                                        onChange={(e) => {
                                                            const news = [...curr.checklistItems];
                                                            news[idx].requiresSignature = e.target.checked;
                                                            updateCurr({ checklistItems: news });
                                                        }}
                                                        className="w-3 h-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                                    />
                                                    <span className="text-[8px] font-black uppercase text-emerald-600/70">À Signer</span>
                                                </label>
                                                <button onClick={() => updateCurr({ checklistItems: curr.checklistItems.filter((_: any, i: number) => i !== idx) })} className="text-slate-300 hover:text-red-500 transition-colors ml-2"><X size={12} /></button>
                                            </div>
                                            {item.requiresSignature && (
                                                <div className="flex items-center gap-2 pl-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                    <div className="relative">
                                                        <input
                                                            type="file"
                                                            accept=".pdf"
                                                            onChange={(e) => {
                                                                if (e.target.files?.[0]) handleTemplateUpload(idx, e.target.files[0]);
                                                            }}
                                                            className="absolute inset-0 opacity-0 cursor-pointer w-full"
                                                        />
                                                        <button className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase transition-colors pointer-events-none">
                                                            {uploadingItems[idx] ? <Loader2 size={10} className="animate-spin" /> : <FileUp size={10} />}
                                                            {item.documentTemplatePath ? "Remplacer le PDF" : "Importer le modèle PDF"}
                                                        </button>
                                                    </div>
                                                    {item.documentTemplatePath && (
                                                        <span className="text-[9px] font-bold text-emerald-600 flex items-center gap-1">
                                                            <CheckCircle2 size={10} /> Modèle chargé
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 2:
                return (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 p-4 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <div className="p-2 bg-blue-600 rounded-md text-white">
                                <ShoppingCart size={20} />
                            </div>
                            <div>
                                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">{terms.order || 'Plan de marche'}</h3>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Objectif de production et lignes géographiques.</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                            {/* Colonne Gauche: Infos Générales (2/5) */}
                            <div className="xl:col-span-2 space-y-6 flex flex-col">
                                <div className="p-4 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
                                    <div className="flex items-center gap-3">
                                        <FileText size={16} className="text-blue-600" />
                                        <h4 className="text-[10px] font-bold uppercase text-slate-500 tracking-widest">Informations Générales</h4>
                                    </div>
                                    <div className="space-y-4">
                                        <Input
                                            label={`Libellé ${terms.pdm || 'PDM'}`}
                                            type="text"
                                            value={orderName}
                                            onChange={(e) => setOrderName(e.target.value)}
                                            placeholder="ex: Production S24"
                                            className="font-bold"
                                        />
                                        <div>
                                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-2">
                                                <Calendar size={14} className="text-red-500" />
                                                Date limite (Deadline)
                                            </label>
                                            <input
                                                type="date"
                                                value={orderDeadline}
                                                onChange={(e) => setOrderDeadline(e.target.value)}
                                                min={new Date().toISOString().split('T')[0]}
                                                className="w-full px-3 py-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-red-500 outline-none transition-colors font-bold"
                                                placeholder="JJ/MM/AAAA"
                                            />
                                            {orderDeadline && new Date(orderDeadline) < new Date() && (
                                                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                                                    <AlertCircle size={10} />
                                                    La date limite est antérieure à aujourd'hui
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 bg-blue-600 rounded-lg text-white text-center space-y-1">
                                    <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">Capacité de Production</div>
                                    <div className="text-3xl font-bold">
                                        {productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0)}
                                    </div>
                                    <div className="text-[10px] font-bold uppercase tracking-widest opacity-90">{terms.produced || 'Unités de Résultat (UR)'}</div>
                                </div>
                            </div>

                            {/* Colonne Droite: Lignes de Production (3/5) */}
                            <div className="xl:col-span-3 flex flex-col bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                                <div className="flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 p-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
                                    <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-3">
                                        Lignes de Production
                                        <Badge variant="outline" className="bg-blue-600 text-white border-blue-600 text-[10px]">{productionLines.length}</Badge>
                                    </h4>
                                    <div className="flex items-center gap-2">
                                        <div className="relative">
                                            <input
                                                type="file"
                                                accept=".xlsx,.xls,.csv"
                                                onChange={handleExcelImport}
                                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                                title="Importer Excel/CSV"
                                            />
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="text-[10px] font-bold uppercase tracking-wider h-8"
                                            >
                                                <FileSpreadsheet size={14} className="mr-2" /> Importer
                                            </Button>
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setProductionLines([...productionLines, { metier: '', department: '', candidates: 0 }])}
                                            className="text-[10px] font-bold uppercase tracking-wider h-8"
                                        >
                                            <Plus size={14} className="mr-2" /> Ajouter
                                        </Button>
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[250px] min-h-[180px] scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
                                    {productionLines.map((line, idx) => (
                                        <div key={idx} className="flex gap-2 items-center bg-white dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm relative group">
                                            <div className="w-8 flex justify-center opacity-50 font-black text-slate-400 text-xs">#{idx + 1}</div>
                                            <div className="flex-1">
                                                <input
                                                    type="text"
                                                    value={line.metier}
                                                    placeholder="Métier (Plombier)"
                                                    onChange={(e) => {
                                                        const newLines = [...productionLines];
                                                        newLines[idx].metier = e.target.value;
                                                        setProductionLines(newLines);
                                                    }}
                                                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-[10px] placeholder:uppercase placeholder:tracking-widest"
                                                />
                                            </div>
                                            <div className="flex-1">
                                                <input
                                                    type="text"
                                                    value={line.department}
                                                    placeholder="Dép (75, 92)"
                                                    onChange={(e) => {
                                                        const newLines = [...productionLines];
                                                        newLines[idx].department = e.target.value;
                                                        setProductionLines(newLines);
                                                    }}
                                                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 placeholder:text-[10px] placeholder:uppercase placeholder:tracking-widest"
                                                />
                                            </div>
                                            <div className="w-24">
                                                <input
                                                    type="number"
                                                    value={line.candidates || ''}
                                                    placeholder="UR"
                                                    onChange={(e) => {
                                                        const newLines = [...productionLines];
                                                        newLines[idx].candidates = parseInt(e.target.value) || 0;
                                                        setProductionLines(newLines);
                                                    }}
                                                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 font-bold text-primary-700 dark:text-primary-400 text-center placeholder:text-[9px] placeholder:tracking-tighter"
                                                />
                                            </div>
                                            <button
                                                onClick={() => {
                                                    if (productionLines.length > 1) {
                                                        setProductionLines(productionLines.filter((_, i) => i !== idx));
                                                    }
                                                }}
                                                className={`p-2 rounded-lg transition-all ${productionLines.length <= 1 ? 'opacity-30 cursor-not-allowed text-slate-400' : 'text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'}`}
                                                disabled={productionLines.length <= 1}
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 3:
                return (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 p-4 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <div className="p-2 bg-blue-600 rounded-md text-white">
                                <Megaphone size={20} />
                            </div>
                            <div>
                                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Campagne Initiale</h3>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Canal d'activation et période.</p>
                            </div>
                        </div>
                        <div className="space-y-4">
                            <Input
                                label="Nom Campagne"
                                type="text"
                                value={campaignName}
                                onChange={(e) => setCampaignName(e.target.value)}
                                placeholder="ex: Relance IDF"
                                className="font-bold"
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Canal</label>
                                    <select
                                        value={campaignType}
                                        onChange={(e) => setCampaignType(e.target.value)}
                                        className="w-full h-10 px-3 py-2 border border-slate-300 dark:border-slate-800 bg-transparent rounded-md text-sm font-bold focus:ring-2 focus:ring-primary-500 outline-none"
                                    >
                                        <option value="EMAIL">EMAIL</option>
                                        <option value="CALL">PHONING</option>
                                        <option value="SMS">SMS</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-2">
                                        <Calendar size={14} className="text-blue-500" />
                                        Début
                                    </label>
                                    <input
                                        type="date"
                                        value={campaignDates.start}
                                        onChange={(e) => setCampaignDates(prev => ({ ...prev, start: e.target.value }))}
                                        min={new Date().toISOString().split('T')[0]}
                                        className="w-full px-3 py-2 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none transition-colors font-bold"
                                        placeholder="JJ/MM/AAAA"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-2">
                                        <Calendar size={14} className="text-blue-500" />
                                        Fin
                                    </label>
                                    <input
                                        type="date"
                                        value={campaignDates.end}
                                        onChange={(e) => setCampaignDates(prev => ({ ...prev, end: e.target.value }))}
                                        min={campaignDates.start || new Date().toISOString().split('T')[0]}
                                        className="w-full px-3 py-2 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none transition-colors font-bold"
                                        placeholder="JJ/MM/AAAA"
                                    />
                                    {campaignDates.start && campaignDates.end && new Date(campaignDates.end) < new Date(campaignDates.start) && (
                                        <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                                            <AlertCircle size={10} />
                                            La date de fin est antérieure à la date de début
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 4:
                return (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 p-4 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <div className="p-2 bg-blue-600 rounded-md text-white">
                                <Upload size={20} />
                            </div>
                            <div>
                                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Importation de Données</h3>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Chargement du fichier source.</p>
                            </div>
                        </div>
                        {!fileName ? (
                            <div className="relative border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center bg-slate-50/20 hover:border-blue-600 hover:bg-blue-50/20 transition-all group">
                                <input type="file" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer z-10" />
                                <div className="space-y-2">
                                    <Upload size={32} className="mx-auto text-slate-300 group-hover:text-blue-500 transition-colors" />
                                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Choisir un fichier (XLSX, CSV)</p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 rounded-xl">
                                    <div className="flex items-center gap-3"><FileText size={18} className="text-primary-600" /><span className="text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">{fileName}</span></div>
                                    <button onClick={() => { setFileName(''); setFile(null); }} className="p-1 hover:text-red-500 transition-colors"><X size={16} /></button>
                                </div>
                                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                                    <div className="bg-slate-50 dark:bg-slate-900 px-4 py-1.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center text-[9px] font-bold uppercase text-slate-400 tracking-widest">
                                        <span>Aperçu interactif</span>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[10px]">
                                            <thead>
                                                <tr className="bg-slate-50/50">
                                                    {csvHeaders.map(h => <th key={h} className="px-4 py-2 border-r border-slate-100 dark:border-slate-800 text-left font-bold uppercase text-slate-400 truncate max-w-[120px]">{h}</th>)}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {previewData.map((row, i) => (
                                                    <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                                                        {csvHeaders.map(h => <td key={h} className="px-4 py-2 border-r border-slate-100 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300 truncate max-w-[120px]">{row[h]}</td>)}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                );
            case 5:
                return (
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 p-4 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <div className="p-2 bg-blue-600 rounded-md text-white">
                                <Table size={20} />
                            </div>
                            <div>
                                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Mapping Intelligence</h3>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Associez les colonnes aux champs métiers.</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[10px] font-bold uppercase text-slate-500 tracking-widest">Configuration des colonnes</h4>
                                    <Badge variant="outline" className="text-[10px] font-bold uppercase">
                                        {csvHeaders.length} colonnes
                                    </Badge>
                                </div>

                                <div className="space-y-3 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                                    {mappingFields.map((field, idx) => (
                                        <div key={idx} className="flex items-center gap-4 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                <div className={`w-2 h-2 rounded-full ${field.status === 'matched' ? 'bg-emerald-500' : 'bg-slate-400'}`}></div>
                                                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate" title={field.source}>
                                                    {field.source}
                                                </span>
                                            </div>
                                            <ArrowRight size={16} className="text-slate-400 flex-shrink-0" />
                                            <select
                                                className={`px-3 py-2 text-sm border rounded-lg outline-none focus:border-primary-600 focus:ring-1 focus:ring-primary-500 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors flex-1 max-h-36 overflow-y-auto ${field.status === 'warning' ? 'border-orange-200 dark:border-orange-900/50' : 'border-slate-200 dark:border-slate-800'
                                                    }`}
                                                value={field.isCustom ? 'create_new' : field.target}
                                                onChange={(e) => {
                                                    const newFields = [...mappingFields];
                                                    if (e.target.value === 'create_new') {
                                                        newFields[idx].isCustom = true;
                                                        newFields[idx].target = `custom_${field.source.toLowerCase().replace(/\\s+/g, '_')}`;
                                                        newFields[idx].status = 'matched';
                                                    } else {
                                                        newFields[idx].target = e.target.value;
                                                        newFields[idx].status = e.target.value !== 'unmapped' ? 'matched' : 'warning';
                                                        newFields[idx].isCustom = false;
                                                    }
                                                    setMappingFields(newFields);
                                                }}
                                            >
                                                {/* === CORE FIELDS === */}
                                                <option value="id">🆔 ID (Lead ID pour update)</option>
                                                <option value="contactName">👤 Nom du contact</option>
                                                <option value="company">🏢 Raison Sociale</option>
                                                <option value="email">� Email</option>
                                                <option value="phone">📞 Téléphone (Click to Call)</option>
                                                <option value="siren">🔢 SIREN (9 chiffres)</option>
                                                <option value="siret">� SIRET (14 chiffres)</option>
                                                <option value="address">🏠 Adresse</option>
                                                <option value="city">🌆 Ville</option>
                                                <option value="postalCode">📍 Code Postal</option>
                                                <option value="department">🗺️ Département</option>
                                                
                                                {/* === EXTENDED FIELDS === */}
                                                <option value="manager">👨‍💼 Manager</option>
                                                <option value="activite">🏭 Activité</option>
                                                <option value="siteWeb">🌐 Site Web</option>
                                                <option value="territoire">📍 Territoire</option>
                                                <option value="codeNafApe">📋 Code NAF/APE</option>
                                                <option value="dateCreationSirene">📅 Date Création SIRENE</option>
                                                <option value="categorieEntreprise">🏢 Catégorie Entreprise</option>
                                                <option value="gerant">👤 Gérant</option>
                                                <option value="noteGoogle">⭐ Note Google</option>
                                                <option value="nombreAvis">� Nombre d'Avis</option>
                                                <option value="lienGoogleMaps">🗺️ Lien Google Maps</option>
                                                <option value="statutRge">✅ Statut RGE</option>
                                                <option value="typeQualification">🔧 Type Qualification</option>
                                                <option value="qualiteArtisanale">🎨 Qualité Artisanale</option>
                                                <option value="conventionsCollectives">📄 Conventions Collectives</option>
                                                
                                                {/* === LEGACY FIELDS === */}
                                                <option value="value">💰 Valeur potentielle</option>
                                                <option value="create_new">
                                                    {field.isCustom ? `🔧 ${field.source} (personnalisé)` : '➕ Créer un champ personnalisé'}
                                                </option>
                                                <option value="unmapped">🚫 Ignorer</option>
                                            </select>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {!mappingFields.some(f => f.target === 'phone') && (
                                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900/50 rounded-lg p-4">
                                    <div className="flex items-start gap-3">
                                        <Phone size={20} className="text-blue-500 flex-shrink-0 mt-0.5" />
                                        <div>
                                            <h5 className="font-medium text-blue-900 dark:text-blue-200">Conseil Onoff</h5>
                                            <p className="text-blue-700 dark:text-blue-400/80 text-sm mt-1">
                                                Mappez une colonne vers <b>Téléphone</b> pour lier ce champ natif au flux et permettre le click to call.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {mappingFields.some(f => f.target === 'unmapped') && (
                                <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-900/50 rounded-lg p-4">
                                    <div className="flex items-start gap-3">
                                        <AlertCircle size={20} className="text-orange-500 flex-shrink-0 mt-0.5" />
                                        <div>
                                            <h5 className="font-medium text-orange-900 dark:text-orange-200">Colonnes non mappées</h5>
                                            <p className="text-orange-700 dark:text-orange-400/80 text-sm mt-1">
                                                {mappingFields.filter(f => f.target === 'unmapped').length} colonnes seront ignorées lors de l'import.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                        </div>
                    </div>
                );
            case 6:
                return (
                    <div className="space-y-8 text-center py-6">
                        <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/10 rounded-lg flex items-center justify-center mx-auto text-blue-600 border border-blue-100 dark:border-blue-800">
                            <CheckCircle2 size={32} />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Prêt au déploiement</h3>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Validation de la chaîne de production terminée</p>
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-left">
                            <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                                <label className="text-[8px] font-bold text-slate-400 uppercase block mb-1">{terms.cdoLabel}</label>
                                <div className="font-bold text-slate-900 dark:text-white uppercase text-sm">{cdoName}</div>
                            </div>
                            <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                                <label className="text-[8px] font-bold text-slate-400 uppercase block mb-1">Objectif {terms.pdm || 'PDM'}</label>
                                <div className="font-bold text-slate-900 dark:text-white uppercase text-sm">{productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0)}</div>
                            </div>
                        </div>
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/10 rounded-lg flex items-start gap-3 text-left border border-blue-100 dark:border-blue-800">
                            <AlertCircle size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                            <p className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase leading-normal">Le système va initialiser l'ensemble du workflow et importer {previewData.length > 0 ? "les données" : "le fichier"}.</p>
                        </div>
                    </div>
                );
            default:
                return null;
        }
    };

    return (
        <div className="space-y-6 pb-12 px-4 md:px-6 relative">
            {/* Background Decorative Element */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/5 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

            <PageHeader
                left={
                    <div className="flex items-center gap-4">
                        <Wand2 size={24} className="text-blue-600" />
                        <div>
                            <h1 className="text-[12px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                                Nouveau Flux de Production
                            </h1>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                                Paramétrage métier étape par étape
                            </p>
                        </div>
                    </div>
                }
                right={
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        className="!text-red-600 hover:!text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20 font-bold"
                    >
                        <X size={13} className="mr-1" /> Annuler
                    </Button>
                }
            />

            <div className="max-w-5xl mx-auto pt-4">
                <Card className="p-6 md:p-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg">
                    <div className="flex justify-between mb-8 relative px-4">
                        <div className="absolute top-1/2 left-0 w-full h-px bg-slate-100 dark:bg-slate-800 -translate-y-1/2 z-0" />
                        {[1, 2, 3, 4, 5, 6].map(s => (
                            <div key={s} className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition-all z-10 border ${step >= s ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-300 border-slate-200 dark:border-slate-800'}`}>
                                {step > s ? <CheckCircle2 size={16} /> : s}
                            </div>
                        ))}
                    </div>

                    <div className="min-h-[400px]">{renderStep()}</div>

                    <div className="flex gap-4 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
                        {step > 1 && (
                            <Button variant="outline" onClick={prevStep} className="flex-1 uppercase text-[10px] tracking-widest font-bold">
                                <ChevronLeft size={16} className="mr-2" /> Précédent
                            </Button>
                        )}
                        <Button
                            variant="primary"
                            onClick={step === 6 ? handleFinalSubmit : nextStep}
                            disabled={
                                loading ||
                                (step === 1 && !cdoName) ||
                                (step === 2 && (!orderName || productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0) === 0))
                            }
                            className="flex-[2] uppercase text-[10px] tracking-widest font-bold"
                        >
                            {loading ? <Loader2 size={16} className="animate-spin mr-2" /> : step === 6 ? 'Lancer la Production' : 'Étape Suivante'}
                            {step < 6 && !loading && <ChevronRight size={16} className="ml-2" />}
                        </Button>
                    </div>
                </Card>
            </div>
        </div>
    );
};
