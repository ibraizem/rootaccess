import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle, FileText, AlertCircle, Eye, Check, MinusCircle, ShieldCheck, Download, ExternalLink, Loader2, FileSpreadsheet, Image as ImageIcon } from 'lucide-react';
import { ResultUnit, ResultUnitChecklistItem, ResultUnitStatus } from '../../services/api';
import apiService from '../../services/api';
import { Button } from '../ui/Button';
import { RejectionModal } from './RejectionModal';
import { AuditHistory } from './AuditHistory';
import { useQuery } from '@tanstack/react-query';
import { cn } from '../../lib/utils';

interface ChecklistDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    resultUnit: ResultUnit | null;
    userRole?: string;
    onToggleChecklist?: (unitId: string, itemId: string, status: boolean) => void;
    onSubmitUR?: (unitId: string) => void;
    onValidateUR?: (unitId: string) => void;
    onRejectUR?: (params: { unitId: string, reason: string }) => void;
    fetchURHistory?: (id: string) => Promise<any[]>;
}

// Integrated Document Viewer Component for the Right Pane
const IntegratedDocumentViewer: React.FC<{ item: ResultUnitChecklistItem | null }> = ({ item }) => {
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
                const blob = await apiService.getChecklistDocumentBlob(item.id);
                if (!active) return;
                if (blob.size === 0) throw new Error('Document vide');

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
    }, [item?.id]); // Only reload if ID changes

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

    return (
         <div className="h-full flex flex-col bg-white dark:bg-slate-900 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
            {/* Header */}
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
                <div className="flex gap-2 shrink-0">
                    <button onClick={handleDownload} disabled={!url} title="Télécharger" className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><Download size={16} /></button>
                    <button onClick={() => url && window.open(url, '_blank')} disabled={!url} title="Ouvrir dans un nouvel onglet" className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><ExternalLink size={16} /></button>
                </div>
            </div>

            {/* Content */}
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
            </div>
        </div>
    );
};


export const ChecklistDetailModal: React.FC<ChecklistDetailModalProps> = ({
    isOpen,
    onClose,
    resultUnit,
    userRole,
    onToggleChecklist,
    onSubmitUR,
    onValidateUR,
    onRejectUR
}) => {
    const [isRejectionModalOpen, setIsRejectionModalOpen] = useState(false);
    const [actionSuccess, setActionSuccess] = useState<{ type: 'validated' | 'rejected' | 'submitted'; message: string } | null>(null);
    const [selectedItem, setSelectedItem] = useState<ResultUnitChecklistItem | null>(null);

    // Auto-select first item with document
    useEffect(() => {
        if (isOpen && resultUnit?.checklistItems && selectedItem === null) {
            const firstWithDoc = resultUnit.checklistItems.find(i => i.documentName);
            if (firstWithDoc) setSelectedItem(firstWithDoc);
            else if (resultUnit.checklistItems.length > 0) setSelectedItem(resultUnit.checklistItems[0]);
        }
    }, [isOpen, resultUnit]);

    if (!resultUnit) return null;

    const role = userRole?.toUpperCase();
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

    const handleValidate = async () => {
        if (onValidateUR) {
            await onValidateUR(resultUnit.id);
            setActionSuccess({ type: 'validated', message: 'Dossier certifié et validé !' });
            setTimeout(() => {
                setActionSuccess(null);
                onClose();
            }, 1500);
        }
    };

    const handleSubmit = async () => {
        if (onSubmitUR) {
            await onSubmitUR(resultUnit.id);
            setActionSuccess({ type: 'submitted', message: 'Dossier soumis pour validation !' });
            setTimeout(() => {
                setActionSuccess(null);
                onClose();
            }, 1500);
        }
    };

    const handleRejectConfirm = async (reason: string) => {
        if (onRejectUR) {
            await onRejectUR({ unitId: resultUnit.id, reason });
            setIsRejectionModalOpen(false);
            setActionSuccess({ type: 'rejected', message: 'Dossier rejeté' });
            setTimeout(() => {
                setActionSuccess(null);
                onClose();
            }, 1500);
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100]"
                    />

                    {/* Modal SPLIT VIEW */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98, y: 10 }}
                        className="fixed inset-4 z-[100] flex items-center justify-center pointer-events-none"
                    >
                        <div
                            className="bg-white dark:bg-[#020617] rounded-2xl shadow-2xl w-full h-[95vh] max-w-[1600px] flex flex-col pointer-events-auto border border-slate-200 dark:border-slate-800 overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Header */}
                            <div className="px-5 py-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="p-1.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-500 rounded-lg">
                                        <FileText size={18} />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                                            Revue des Documents
                                        </h2>
                                        <p className="text-[11px] text-slate-500 font-bold tracking-widest flex items-center gap-1.5">
                                            {resultUnit.lead?.company || 'Dossier'} • {resultUnit.lead?.contactName}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-md text-[10px] font-black uppercase">
                                        {resultUnit.status}
                                    </div>
                                    <button onClick={onClose} className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-all text-slate-500">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            {/* Split Content Body */}
                            <div className="flex-1 flex overflow-hidden min-h-0">
                                
                                {/* LEFT PANE: Checklist / Documents List */}
                                <div className="w-[400px] shrink-0 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/30 dark:bg-slate-900/20">
                                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                                         <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-3">Progression Globale</div>
                                         <div className="flex items-center justify-between mb-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                                            <span>Validation: {validatedCount}/{totalCount}</span>
                                            <span className={validatedCount === totalCount ? 'text-green-600' : 'text-blue-600'}>{Math.round((validatedCount/totalCount)*100 || 0)}%</span>
                                         </div>
                                         <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                             <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${(validatedCount/totalCount)*100 || 0}%`}} />
                                         </div>
                                    </div>
                                    
                                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                        {totalCount === 0 ? (
                                            <div className="text-center py-10 opacity-50">
                                                <AlertCircle size={32} className="mx-auto text-slate-400 mb-2" />
                                                <p className="text-xs font-bold text-slate-500 uppercase">Aucun document requis</p>
                                            </div>
                                        ) : (
                                            resultUnit.checklistItems?.map((item) => (
                                                <CompactChecklistItem
                                                    key={item.id}
                                                    item={item}
                                                    unitId={resultUnit.id}
                                                    isSelected={selectedItem?.id === item.id}
                                                    onSelect={() => setSelectedItem(item)}
                                                    onToggle={onToggleChecklist}
                                                />
                                            ))
                                        )}
                                    </div>

                                    {/* Action Footer for Left Pane */}
                                    <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
                                        {isManager && isInProgress && isComplete && (
                                            <Button onClick={handleSubmit} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-[11px] py-2">
                                                Soumettre le dossier
                                            </Button>
                                        )}
                                        {displayValidationButtons && (
                                            <div className="flex gap-2">
                                                <Button onClick={() => setIsRejectionModalOpen(true)} className="flex-1 bg-red-50 text-red-600 hover:bg-red-100 font-black uppercase text-[11px] py-2">
                                                    Rejeter
                                                </Button>
                                                <Button onClick={handleValidate} className="flex-1 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-[11px] py-2 shadow-sm">
                                                    Tout Valider
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* RIGHT PANE: Document Viewer */}
                                <div className="flex-1 p-4 bg-slate-100 dark:bg-slate-950/50 overflow-hidden flex flex-col">
                                    <IntegratedDocumentViewer item={selectedItem} />
                                </div>

                            </div>
                        </div>
                    </motion.div>
                </>
            )}

            {/* Rejection Modal (Stays external floating) */}
            <RejectionModal
                isOpen={isRejectionModalOpen}
                onClose={() => setIsRejectionModalOpen(false)}
                onConfirm={handleRejectConfirm}
            />

            {/* Success Feedback Overlay */}
            {actionSuccess && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className={`fixed inset-0 z-[300] flex items-center justify-center ${
                        actionSuccess.type === 'rejected' ? 'bg-red-600' : 
                        actionSuccess.type === 'submitted' ? 'bg-blue-600' : 'bg-green-600'
                    }`}
                >
                    <div className="text-center text-white">
                        <CheckCircle size={64} className="mx-auto mb-4" />
                        <h2 className="text-sm font-bold uppercase tracking-wider">{actionSuccess.message}</h2>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

// Compact format for left sidebar item
const CompactChecklistItem: React.FC<{
    item: ResultUnitChecklistItem;
    unitId: string;
    isSelected: boolean;
    onSelect: () => void;
    onToggle?: (unitId: string, itemId: string, status: boolean) => void;
}> = ({ item, unitId, isSelected, onSelect, onToggle }) => {
    const isValidated = item.isValid;
    const hasDocument = !!item.documentName;
    const isSigned = item.isSigned || !!item.signedAt;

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
                    </div>
                </div>

                {/* Validation Actions (Stop propagation to not trigger selection) */}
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
        </div>
    );
};

