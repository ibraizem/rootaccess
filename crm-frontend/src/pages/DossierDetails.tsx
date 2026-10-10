import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    X, CheckCircle, FileText, AlertCircle, ShieldCheck, Download, 
    ExternalLink, Loader2, FileSpreadsheet, Image as ImageIcon, MinusCircle, ChevronLeft
} from 'lucide-react';
import apiService, { ResultUnit, ResultUnitChecklistItem, ResultUnitStatus } from '../services/api';
import { Button } from '../components/ui/Button';
import { RejectionModal } from '../components/dossiers/RejectionModal';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';
import { useToast } from '../components/ui/Toast';

const OCRAnalysisCard: React.FC<{ analysis: any }> = ({ analysis }) => {
    if (!analysis) return null;
    const expiryDate = analysis.expiryDate ? new Date(analysis.expiryDate) : null;
    const isExpired = expiryDate && expiryDate < new Date();
    
    return (
        <div className="absolute bottom-4 right-4 max-w-[280px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-4 z-20 animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2 mb-3">
                <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 rounded-lg">
                    <ShieldCheck size={16} />
                </div>
                <h4 className="font-black text-[10px] uppercase tracking-wider text-slate-900 dark:text-white">Analyse OCR</h4>
            </div>
            
            <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Échéance détectée</span>
                    <span className={cn(
                        "text-[10px] font-black px-1.5 py-0.5 rounded",
                        isExpired ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
                    )}>
                        {expiryDate ? expiryDate.toLocaleDateString('fr-FR') : 'Absente'}
                    </span>
                </div>
                
                {analysis.foundActivities && (
                    <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Activités reconnues :</span>
                        <div className="flex flex-wrap gap-1">
                            {analysis.foundActivities.length > 0 ? (
                                analysis.foundActivities.map((act: string, idx: number) => (
                                    <span key={idx} className="px-1 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[8px] font-bold rounded">
                                        {act}
                                    </span>
                                ))
                            ) : (
                                <span className="text-[8px] font-bold text-orange-600 uppercase italic">Aucune activité matchée</span>
                            )}
                        </div>
                    </div>
                )}
                
                {analysis.policyNumber && (
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">N° Police</span>
                        <span className="text-[10px] font-mono font-bold text-slate-900 dark:text-white">{analysis.policyNumber}</span>
                    </div>
                )}
            </div>
        </div>
    );
};

const IntegratedDocumentViewer: React.FC<{ item: ResultUnitChecklistItem | null, leadId?: string, lead?: any }> = ({ item, leadId, lead }) => {
    const [loading, setLoading] = useState(false);
    const [url, setUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [mimeType, setMimeType] = useState<string>('');

    useEffect(() => {
        let active = true;
        if (!item || !item.id || !item.documentName) {
            setUrl(null);
            setError(null);
            return;
        }

        const loadDoc = async () => {
            setLoading(true);
            setError(null);
            try {
                let blob;
                if (item.id === 'SELFIE' && leadId) {
                    blob = await apiService.getPartnerSelfieBlobAdmin(leadId);
                } else {
                    blob = await apiService.getChecklistDocumentBlob(item.id);
                }
                
                if (!active) return;
                if (!blob || blob.size === 0) throw new Error('Document vide');

                const objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);
                setMimeType(blob.type);
            } catch (err: any) {
                if (!active) return;
                console.error('Error loading document:', err);
                const status = err.response?.status;
                const message = err.message || 'Erreur inconnue';
                setError(`Échec du chargement ${status ? `(Erreur ${status})` : ''}: ${message}`);
            } finally {
                if (active) setLoading(false);
            }
        };

        loadDoc();

        return () => {
            active = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [item?.id]);

    if (!item || !item.documentName) {
        return (
            <div className="h-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400">
                <FileText size={48} className="mb-4 opacity-50 relative top-10" />
                <p className="font-bold relative top-10">Sélectionnez un document à gauche pour l'afficher</p>
            </div>
        );
    }

    const documentName = item.documentName;
    const isPdf = mimeType === 'pdf' || mimeType === 'application/pdf' || documentName.toLowerCase().endsWith('.pdf');
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'image/png', 'image/jpeg', 'image/webp'].includes(mimeType.toLowerCase());
    const isSpreadsheet = ['csv', 'xls', 'xlsx', 'spreadsheet'].includes(mimeType.toLowerCase());

    const handleDownload = () => {
        if (!url) return;
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', documentName);
        document.body.appendChild(link);
        link.click();
        link.remove();
    };

    const handleDownloadEidas = async () => {
        if (!item?.id) return;
        try {
            const blob = await apiService.getEidasProofBlobAdmin(item.id);
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.setAttribute('download', `Preuve_eIDAS_${item.code}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (err) {
            console.error("Failed to download EIDAS proof", err);
        }
    };

    return (
         <div className="h-full flex flex-col bg-white dark:bg-slate-900 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
                <div className="flex items-center gap-3 truncate">
                     <div className={cn(
                        "p-1.5 rounded-md",
                        isPdf ? "bg-red-50 text-red-600 dark:bg-red-900/20" :
                        isImage ? "bg-green-50 text-green-600 dark:bg-green-900/20" :
                        isSpreadsheet ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20" :
                        "bg-blue-50 text-blue-600 dark:bg-blue-900/20"
                    )}>
                        {isPdf ? <FileText size={16} /> :
                            isImage ? <ImageIcon size={16} /> :
                                isSpreadsheet ? <FileSpreadsheet size={16} /> :
                                    <FileText size={16} />}
                    </div>
                    <div className="truncate">
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm truncate">
                            {documentName}
                        </h3>
                    </div>
                </div>
                <div className="flex gap-2 shrink-0 items-center">
                    {item?.externalSignatureId?.includes('eidas_proof') && (
                        <button onClick={handleDownloadEidas} title="Télécharger la preuve auditable (eIDAS)" className="flex items-center gap-1.5 px-2 py-1 rounded border border-blue-600/30 text-blue-600 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400 font-bold text-[10px] uppercase tracking-wider hover:bg-blue-600 hover:text-white dark:hover:bg-blue-500 transition-colors">
                            <ShieldCheck size={14} /> Piste d'audit
                        </button>
                    )}
                    <button onClick={handleDownload} disabled={!url} title="Télécharger" className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><Download size={16} /></button>
                    <button onClick={() => url && window.open(url, '_blank')} disabled={!url} title="Ouvrir dans un nouvel onglet" className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><ExternalLink size={16} /></button>
                </div>
            </div>

            <div className="flex-1 relative bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center gap-3">
                        <Loader2 className="animate-spin text-blue-600" size={32} />
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Chargement...</p>
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center gap-4 text-center px-4">
                        <AlertCircle size={48} className="text-red-500 opacity-50" />
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{error}</p>
                    </div>
                ) : url ? (
                    isPdf ? (
                        <iframe src={`${url}#toolbar=0`} className="w-full h-full border-none" title="Aperçu PDF" />
                    ) : isImage ? (
                        <div className="w-full h-full overflow-auto p-4 flex items-center justify-center">
                            <img src={url} alt={documentName} className="max-w-full max-h-full object-contain shadow-sm rounded bg-white" />
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-4 text-center p-6">
                            <FileSpreadsheet size={48} className="text-emerald-500 mx-auto" />
                            <h4 className="font-black text-slate-900 dark:text-white uppercase">Aperçu non disponible</h4>
                            <p className="text-xs text-slate-500">Ce fichier ({mimeType}) ne peut pas être visualisé directement.</p>
                            <button onClick={handleDownload} className="mt-4 px-6 py-2 bg-emerald-600 text-white font-bold text-xs rounded-xl hover:bg-emerald-500 transition-colors">Télécharger</button>
                        </div>
                    )
                ) : null}

                {/* Overlay OCR pour les assurances */}
                {url && item?.code && lead?.customFields?.ocrAnalysis?.[item.code] && (
                    <OCRAnalysisCard analysis={lead.customFields.ocrAnalysis[item.code]} />
                )}
            </div>
        </div>
    );
};

const CompactChecklistItem: React.FC<{
    item: ResultUnitChecklistItem;
    unitId: string;
    isSelected: boolean;
    onSelect: () => void;
    onToggle?: (unitId: string, itemId: string, status: boolean) => void;
    lead?: any;
}> = ({ item, unitId, isSelected, onSelect, onToggle, lead }) => {
    const isValidated = item.isValid;
    const hasDocument = !!item.documentName;
    const isSigned = item.isSigned || !!item.signedAt;
    
    // Expiry status
    const expiryDate = item.validUntil ? new Date(item.validUntil) : null;
    const isExpired = expiryDate && expiryDate < new Date();
    const isNearingExpiry = expiryDate && !isExpired && (expiryDate.getTime() - new Date().getTime()) < (30 * 24 * 60 * 60 * 1000); // 30 jours

    return (
        <div
            onClick={onSelect}
            className={`group p-3 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex flex-col gap-2 ${
                isSelected 
                    ? 'border-blue-500 shadow-md ring-1 ring-blue-500 dark:ring-blue-500/50 ' + (isValidated ? 'bg-green-50 dark:bg-green-900/20' : 'bg-blue-50 dark:bg-blue-900/20')
                    : isValidated
                        ? 'bg-green-50/30 border-green-200 dark:bg-green-900/10 dark:border-green-800'
                        : hasDocument
                            ? 'bg-white border-slate-200 dark:bg-slate-800 dark:border-slate-700 hover:border-slate-300'
                            : 'bg-slate-50 border-slate-100 dark:bg-slate-800/50 dark:border-slate-800 opacity-60'
            }`}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                    <div className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                        isValidated ? 'bg-green-600 border-green-600 text-white shadow-sm' : 
                        hasDocument ? (isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-slate-100 border-slate-200 text-slate-500') : 
                        'bg-slate-100 border-slate-200 text-slate-300'
                    }`}>
                        {isValidated ? <ShieldCheck size={12} /> : <FileText size={12} />}
                    </div>
                    <div className="min-w-0">
                        <h4 className="font-bold text-xs text-slate-900 dark:text-white uppercase leading-tight">
                            {item.label}
                        </h4>
                        {item.requiresSignature && (
                            <span className={`inline-block mt-1 px-1.5 py-0.5 text-[8px] font-black uppercase rounded ${isSigned ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                                {isSigned ? 'Signé' : 'À signer'}
                            </span>
                        )}
                        {expiryDate && (
                            <div className="flex items-center gap-1.5 mt-1">
                                <span className={cn(
                                    "px-1.5 py-0.5 text-[8px] font-black uppercase rounded",
                                    isExpired ? "bg-red-100 text-red-700 animate-pulse" : 
                                    isNearingExpiry ? "bg-orange-100 text-orange-700 shadow-sm border border-orange-200" :
                                    "bg-slate-100 text-slate-500"
                                )}>
                                    {isExpired ? 'Expiré' : isNearingExpiry ? 'Renouvellement requis' : 'Valide jusqu\'au'}
                                </span>
                                <span className={cn(
                                    "text-[9px] font-bold",
                                    isExpired ? "text-red-600" : isNearingExpiry ? "text-orange-600" : "text-slate-500"
                                )}>
                                    {expiryDate.toLocaleDateString('fr-FR')}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
                {onToggle && hasDocument && (
                    <div className="shrink-0" onClick={e => e.stopPropagation()}>
                        {isValidated ? (
                            <button
                                onClick={() => onToggle(unitId, item.id, false)}
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                title="Invalider"
                            >
                                <MinusCircle size={16} />
                            </button>
                        ) : (
                            <button
                                onClick={() => onToggle(unitId, item.id, true)}
                                className="px-2 py-1 bg-green-600 hover:bg-green-500 text-white text-[10px] uppercase font-black rounded-lg shadow-sm transition-colors"
                                title="Valider ce document"
                            >
                                Valider
                            </button>
                        )}
                    </div>
                )}
            </div>
            {hasDocument && (
                <div className="pl-8 flex items-center gap-1.5 text-[10px]">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                    <span className="text-blue-600 font-bold truncate tracking-tight">{item.documentName}</span>
                </div>
            )}
            {lead?.customFields?.ocrAnalysis?.[`${item.code}_alert`] && (
                <div className="pl-8 mt-1 flex items-start gap-1.5 text-[9px]">
                    <AlertCircle size={10} className="text-red-500 shrink-0 mt-0.5" />
                    <span className="text-red-600 font-bold leading-tight">
                        {lead.customFields.ocrAnalysis[`${item.code}_alert`]}
                    </span>
                </div>
            )}
        </div>
    );
};

export const DossierDetails = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const { success, error: toastError } = useToast();

    const [isRejectionModalOpen, setIsRejectionModalOpen] = useState(false);
    const [actionSuccess, setActionSuccess] = useState<{ type: 'validated' | 'rejected' | 'submitted'; message: string } | null>(null);
    const [selectedItem, setSelectedItem] = useState<ResultUnitChecklistItem | null>(null);

    const { data: resultUnit, isLoading, error } = useQuery({
        queryKey: ['resultUnit', id],
        queryFn: async () => {
            if (!id) throw new Error('No ID');
            return apiService.getResultUnitById(id);
        },
        enabled: !!id,
    });

    // Auto-select first item with document
    useEffect(() => {
        if (resultUnit?.checklistItems && selectedItem === null) {
            const firstWithDoc = resultUnit.checklistItems.find(i => i.documentName);
            if (firstWithDoc) setSelectedItem(firstWithDoc);
            else if (resultUnit.checklistItems.length > 0) setSelectedItem(resultUnit.checklistItems[0]);
        }
    }, [resultUnit, selectedItem]);

    const handleToggleChecklist = async (unitId: string, itemId: string, status: boolean) => {
        try {
            await apiService.toggleResultUnitChecklistItem(itemId, status);
            queryClient.invalidateQueries({ queryKey: ['resultUnit', id] });
            success(status ? 'Document validé' : 'Document invalidé');
        } catch (err) {
            toastError("Erreur lors du changement de statut");
        }
    };

    const handleValidate = async () => {
        if (!id) return;
        try {
            await apiService.validateResultUnit(id);
            queryClient.invalidateQueries({ queryKey: ['resultUnit', id] });
            setActionSuccess({ type: 'validated', message: 'Dossier certifié et validé !' });
            setTimeout(() => {
                setActionSuccess(null);
            }, 1500);
        } catch (err) {
            toastError("Erreur lors de la validation");
        }
    };

    const handleSubmit = async () => {
        if (!id) return;
        try {
            await apiService.submitResultUnit(id);
            queryClient.invalidateQueries({ queryKey: ['resultUnit', id] });
            setActionSuccess({ type: 'submitted', message: 'Dossier soumis pour validation !' });
            setTimeout(() => {
                setActionSuccess(null);
            }, 1500);
        } catch (err) {
            toastError("Erreur lors de la soumission");
        }
    };

    const handleRejectConfirm = async (reason: string) => {
        if (!id) return;
        try {
            await apiService.rejectResultUnit(id, reason);
            queryClient.invalidateQueries({ queryKey: ['resultUnit', id] });
            setIsRejectionModalOpen(false);
            setActionSuccess({ type: 'rejected', message: 'Dossier rejeté' });
            setTimeout(() => {
                setActionSuccess(null);
            }, 1500);
        } catch (err) {
            toastError("Erreur lors du rejet");
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-20">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 size={32} className="animate-spin text-primary-500" />
                    <p className="text-slate-500 font-bold uppercase text-xs tracking-widest">Chargement du dossier...</p>
                </div>
            </div>
        );
    }

    if (error || !resultUnit) {
        return (
            <div className="p-8">
                <Button variant="outline" onClick={() => navigate(-1)} className="mb-4">
                    <ChevronLeft size={16} className="mr-2" /> Retour
                </Button>
                <div className="flex flex-col items-center justify-center bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm">
                    <AlertCircle size={48} className="text-rose-500 mb-4 opacity-80" />
                    <h2 className="text-xl font-black text-slate-800 dark:text-white mb-2">Erreur ou introuvable</h2>
                    <p className="text-slate-500 max-w-sm">Impossible de charger les données de ce dossier. Il a peut-être été supprimé.</p>
                </div>
            </div>
        );
    }

    const role = user?.role?.toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    const isValidator = role === 'VALIDATOR';
    const isManager = role === 'MANAGER';
    const canValidateOrReject = isAdmin || isValidator;

    const validatedCount = resultUnit.checklistItems?.filter(i => i.isValid).length || 0;
    const uploadedCount = resultUnit.checklistItems?.filter(i => i.documentName).length || 0;
    const totalCount = resultUnit.checklistItems?.length || 0;
    const isComplete = totalCount > 0 && validatedCount === totalCount;

    const isSubmitted = resultUnit.status === ResultUnitStatus.SUBMITTED;
    const isInProgress = resultUnit.status === ResultUnitStatus.IN_PROGRESS;
    const displayValidationButtons = canValidateOrReject && (isSubmitted || (isInProgress && isComplete));

    return (
        <AnimatePresence>
            <div className="flex flex-col h-[calc(100vh-64px)] w-full relative bg-slate-50/50 dark:bg-slate-950/50 p-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden h-full">
                    {/* Header */}
                    <div className="px-5 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900/80">
                        <div className="flex items-center gap-4">
                            <button 
                                onClick={() => navigate(-1)} 
                                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 transition-colors"
                                title="Retour"
                            >
                                <ChevronLeft size={20} />
                            </button>
                            <div className="p-2 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-500 rounded-lg">
                                <FileText size={20} />
                            </div>
                            <div>
                                <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                                    Revue des Documents
                                </h2>
                                <p className="text-xs text-slate-500 font-bold tracking-widest flex items-center gap-1.5 mt-0.5">
                                    {[resultUnit.lead?.company, resultUnit.lead?.contactName].filter(Boolean).join(' • ') || 'Dossier sans nom'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="px-4 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-black uppercase tracking-wider shadow-inner">
                                {resultUnit.status}
                            </div>
                        </div>
                    </div>

                    {/* Split Content Body */}
                    <div className="flex-1 flex overflow-hidden min-h-0 bg-slate-50 dark:bg-slate-950/30">
                        
                        {/* LEFT PANE: Checklist / Documents List */}
                        <div className="w-[420px] shrink-0 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 z-10 shadow-[2px_0_8px_-4px_rgba(0,0,0,0.1)]">
                            <div className="p-5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                                 <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-3">Progression Globale</div>
                                 <div className="flex items-center justify-between mb-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                                    <span>Validation: {validatedCount}/{totalCount}</span>
                                    <span className={validatedCount === totalCount ? 'text-green-600' : 'text-blue-600'}>{Math.round((validatedCount/totalCount)*100 || 0)}%</span>
                                 </div>
                                 <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1.5">
                                     <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${(validatedCount/totalCount)*100 || 0}%`}} />
                                 </div>
                            </div>
                            
                            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                                {totalCount === 0 ? (
                                    <div className="text-center py-12 opacity-50">
                                        <AlertCircle size={40} className="mx-auto text-slate-400 mb-3" />
                                        <p className="text-xs font-bold text-slate-500 uppercase">Aucun document requis</p>
                                    </div>
                                ) : (
                                    <>
                                        {(resultUnit?.lead as any)?.customFields?.selfiePath && (
                                            <div 
                                                onClick={() => setSelectedItem({
                                                    id: 'SELFIE',
                                                    label: 'Selfie de vérification',
                                                    documentName: `selfie_${resultUnit.lead?.id}.jpg`,
                                                    isValid: true,
                                                    requiresSignature: false,
                                                    isSigned: false
                                                } as any)}
                                                className={`group p-3 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex flex-col gap-2 ${
                                                    selectedItem?.id === 'SELFIE' 
                                                        ? 'border-blue-500 shadow-md ring-1 ring-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                                                        : 'bg-white border-slate-200 dark:bg-slate-800 dark:border-slate-700 hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-start gap-2 min-w-0 flex-1">
                                                        <div className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${selectedItem?.id === 'SELFIE' ? 'bg-blue-600 border-blue-600 text-white' : 'bg-slate-100 border-slate-200 text-slate-500'}`}>
                                                            <ImageIcon size={12} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h4 className="font-bold text-xs text-slate-900 dark:text-white uppercase leading-tight">
                                                                Selfie Partenaire
                                                            </h4>
                                                            <span className="inline-block mt-1 px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-blue-100 text-blue-700">
                                                                Horodaté : {new Date((resultUnit.lead as any).customFields.selfieTimestamp).toLocaleString('fr-FR')}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                        {/* URSSAF Card */}
                                        {(resultUnit?.lead as any)?.customFields?.urssafData && (
                                            <div className="group p-3 rounded-xl border border-blue-100 dark:border-blue-900/30 bg-blue-50/50 dark:bg-blue-900/10 flex flex-col gap-2 relative overflow-hidden shadow-sm">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-start gap-2 min-w-0 flex-1">
                                                        <div className="mt-0.5 w-6 h-6 rounded-md flex items-center justify-center shrink-0 border bg-blue-100 border-blue-200 text-blue-600 dark:bg-blue-900 dark:border-blue-800">
                                                            <ShieldCheck size={12} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h4 className="font-bold text-xs text-slate-900 dark:text-white uppercase leading-tight">
                                                                Contrôle URSSAF API
                                                            </h4>
                                                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                                <span className={`inline-block px-1.5 py-0.5 text-[8px] font-black uppercase rounded ${(resultUnit.lead as any).customFields.urssafData.status === 'À JOUR' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                                                    {(resultUnit.lead as any).customFields.urssafData.status || 'VERIFIÉ'}
                                                                </span>
                                                                {(resultUnit.lead as any)?.urssafSecurityCode && (
                                                                    <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 font-mono bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded shadow-sm">
                                                                        {(resultUnit.lead as any).urssafSecurityCode}
                                                                    </span>
                                                                )}
                                                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tight">
                                                                    Valide {new Date((resultUnit.lead as any).customFields.urssafData.validUntil || Date.now()).toLocaleDateString('fr-FR')}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                        {resultUnit.checklistItems?.map((item) => (
                                            <CompactChecklistItem
                                                key={item.id}
                                                item={item}
                                                unitId={resultUnit.id}
                                                isSelected={selectedItem?.id === item.id}
                                                onSelect={() => setSelectedItem(item)}
                                                onToggle={(uId, iId, status) => handleToggleChecklist(uId, iId, status)}
                                                lead={resultUnit.lead}
                                            />
                                        ))}
                                    </>
                                )}
                            </div>

                            {/* Action Footer for Left Pane */}
                            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2.5 shadow-[0_-2px_8px_-4px_rgba(0,0,0,0.1)]">
                                {isManager && isInProgress && isComplete && (
                                    <Button onClick={handleSubmit} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-wide text-[11px] py-2.5">
                                        Soumettre le dossier
                                    </Button>
                                )}
                                {displayValidationButtons && (
                                    <div className="flex gap-2">
                                        <Button onClick={() => setIsRejectionModalOpen(true)} className="flex-1 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 border-none font-black uppercase tracking-wide text-[11px] py-2.5">
                                            Rejeter
                                        </Button>
                                        <Button onClick={handleValidate} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wide text-[11px] py-2.5 shadow-sm">
                                            Tout Valider
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* RIGHT PANE: Document Viewer */}
                        <div className="flex-1 p-6 overflow-hidden flex flex-col">
                            <IntegratedDocumentViewer item={selectedItem} leadId={resultUnit.lead?.id} lead={resultUnit.lead} />
                        </div>

                    </div>
                </div>

                <RejectionModal
                    isOpen={isRejectionModalOpen}
                    onClose={() => setIsRejectionModalOpen(false)}
                    onConfirm={handleRejectConfirm}
                />

                {actionSuccess && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`absolute inset-0 z-[300] flex items-center justify-center rounded-xl bg-opacity-90 backdrop-blur-sm ${
                            actionSuccess.type === 'rejected' ? 'bg-rose-900/90' : 
                            actionSuccess.type === 'submitted' ? 'bg-blue-900/90' : 'bg-emerald-900/90'
                        }`}
                    >
                        <div className="text-center text-white bg-slate-900/50 p-8 rounded-2xl shadow-2xl backdrop-blur-md">
                            <CheckCircle size={80} className="mx-auto mb-6 text-white" />
                            <h2 className="text-lg font-black uppercase tracking-widest leading-tight">{actionSuccess.message}</h2>
                        </div>
                    </motion.div>
                )}
            </div>
        </AnimatePresence>
    );
};

export default DossierDetails;
