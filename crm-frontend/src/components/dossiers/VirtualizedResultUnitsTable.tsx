import React, { useMemo, useCallback, useState, memo, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Building2, Mail, Zap, Check, CheckCircle, Clock, Loader2,
    ArrowRight, Trash2, UserPlus, Send, Upload, Eye, Calendar, Video, RefreshCw, AlertCircle
} from 'lucide-react';
import { ResultUnit, ResultUnitStatus } from '../../services/api';
import apiService from '../../services/api';
import { useToast } from '../ui/Toast';
import { useNavigate } from 'react-router-dom';
const RejectionModal = lazy(() => import('./RejectionModal').then(m => ({ default: m.RejectionModal })));
const CompanyFileDrawer = lazy(() => import('./CompanyFileDrawer').then(m => ({ default: m.CompanyFileDrawer })));

// ============================================
// MEMOIZED SUB-COMPONENTS FOR PERFORMANCE
// ============================================

// Status Badge - Memoized to prevent re-renders
const StatusBadge = memo(({ status }: { status: ResultUnitStatus }) => {
    const statusConfig = {
        [ResultUnitStatus.DRAFT]: { color: 'bg-gray-100 text-gray-700 border-gray-300', label: 'Brouillon', icon: Clock },
        [ResultUnitStatus.IN_PROGRESS]: { color: 'bg-blue-50 text-blue-700 border-blue-200', label: 'En cours', icon: Loader2 },
        [ResultUnitStatus.SUBMITTED]: { color: 'bg-orange-50 text-orange-700 border-orange-200', label: 'Soumis', icon: Send },
        [ResultUnitStatus.VALIDATED]: { color: 'bg-green-50 text-green-700 border-green-200', label: 'Validé', icon: CheckCircle },
        [ResultUnitStatus.REJECTED]: { color: 'bg-red-50 text-red-700 border-red-200', label: 'Rejeté', icon: Trash2 },
        [ResultUnitStatus.CANCELLED]: { color: 'bg-gray-50 text-gray-600 border-gray-200', label: 'Annulé', icon: Clock }
    };

    const config = statusConfig[status] || statusConfig[ResultUnitStatus.DRAFT];
    const Icon = config.icon;

    return (
        <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${config.color}`}>
            <Icon size={14} className={status === ResultUnitStatus.IN_PROGRESS ? 'animate-spin' : ''} />
            {config.label}
        </div>
    );
});
StatusBadge.displayName = 'StatusBadge';

// Checklist Progress - Memoized with custom comparison
interface ChecklistProgressProps {
    validatedCount: number;
    uploadedCount: number;
    totalCount: number;
}

const ChecklistProgress = memo(({ validatedCount, uploadedCount, totalCount }: ChecklistProgressProps) => {
    const percentage = totalCount > 0 ? Math.round((validatedCount / totalCount) * 100) : 0;

    return (
        <div className="space-y-2">
            <div className="flex items-center gap-3">
                <div className="flex-1 bg-gray-200 rounded-full h-2.5 overflow-hidden">
                    <div
                        className={`h-2.5 rounded-full transition-all duration-500 ${percentage === 100 ? 'bg-green-500' : 'bg-blue-600'}`}
                        style={{ width: `${percentage}%` }}
                    />
                </div>
                <span className={`text-sm font-black min-w-[48px] text-right ${percentage === 100 ? 'text-green-600' : 'text-blue-600'}`}>
                    {percentage}%
                </span>
            </div>

            <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1 text-green-600 font-medium">
                    <Check size={12} />
                    {validatedCount} validés
                </span>
                <span className="flex items-center gap-1 text-blue-600 font-medium">
                    <Upload size={12} />
                    {uploadedCount} uploadés
                </span>
                <span className="text-slate-400">
                    sur {totalCount}
                </span>
            </div>
        </div>
    );
});
ChecklistProgress.displayName = 'ChecklistProgress';

interface ResultUnitsTableProps {
    resultUnits: ResultUnit[];
    loading: boolean;
    userRole?: string;
    onToggleChecklist: (unitId: string, itemId: string, status: boolean) => void;
    onSyncChecklist: (unitId: string) => void;
    onSyncPrice: (unitId: string) => void;
    onSubmitUR: (unitId: string) => void;
    onValidateUR: (unitId: string) => void;
    onRejectUR: (params: { unitId: string, reason: string }) => void;
    onDeleteUR: (params: { unitId: string, reason: string }) => void;
    onViewLead: (ur: ResultUnit) => void;
    onInvitePartner?: (ur: ResultUnit) => void;
    hasNextPage?: boolean;
    isFetchingNextPage?: boolean;
    onLoadMore?: () => void;
    totalResults?: number;
    fetchURHistory?: (id: string) => Promise<any[]>;
}

const ITEM_HEIGHT = 115;
const BUFFER_SIZE = 5;

const VirtualizedResultUnitsTable: React.FC<ResultUnitsTableProps> = ({
    resultUnits,
    loading,
    userRole,
    onToggleChecklist,
    onSyncChecklist,
    onSyncPrice,
    onSubmitUR,
    onValidateUR,
    onRejectUR,
    onDeleteUR,
    onViewLead,
    onInvitePartner,
    hasNextPage,
    isFetchingNextPage,
    onLoadMore,
    totalResults,
    fetchURHistory
}) => {
    const navigate = useNavigate();
    const [containerHeight, setContainerHeight] = useState(600);
    const [scrollTop, setScrollTop] = useState(0);
    const [selectedURId, setSelectedURId] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isRejectionModalOpen, setIsRejectionModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isCompanyDrawerOpen, setIsCompanyDrawerOpen] = useState(false);
    const [selectedLeadForPappers, setSelectedLeadForPappers] = useState<any | null>(null);
    const [pendingUnitId, setPendingUnitId] = useState<string | null>(null);

    const role = userRole?.toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    const isManager = role === 'MANAGER';
    const isValidator = role === 'VALIDATOR';
    const canValidateOrReject = isAdmin || isValidator;

    // Définir la hauteur du conteneur en fonction de la taille de l'écran (approximatif pour laisser la vue dense)
    React.useEffect(() => {
        const updateHeight = () => {
            const viewport = window.innerHeight;
            // On calcule une hauteur qui prend presque tout l'écran moins le header (approx 280px top elements)
            const calculated = Math.max(400, viewport - 300);
            setContainerHeight(calculated);
        };
        updateHeight();
        window.addEventListener('resize', updateHeight);
        return () => window.removeEventListener('resize', updateHeight);
    }, []);

    const derivedSelectedUR = useMemo(() => {
        if (!selectedURId) return null;
        return resultUnits.find(ur => ur.id === selectedURId) || null;
    }, [selectedURId, resultUnits]);

    const handleViewChecklist = (ur: ResultUnit) => {
        navigate(`/dossiers/${ur.id}`);
    };

    const handleViewCompanyFile = (ur: ResultUnit) => {
        if (ur.lead) {
            setSelectedLeadForPappers(ur.lead);
            setIsCompanyDrawerOpen(true);
        }
    };

    const handleRejectClick = (unitId: string) => {
        setPendingUnitId(unitId);
        setIsRejectionModalOpen(true);
    };

    const handleDeleteClick = (unitId: string) => {
        setPendingUnitId(unitId);
        setIsDeleteModalOpen(true);
    };

    const handleRejectConfirm = (reason: string) => {
        if (pendingUnitId) {
            onRejectUR({ unitId: pendingUnitId, reason });
            setPendingUnitId(null);
        }
    };

    const handleDeleteConfirm = (reason: string) => {
        if (pendingUnitId) {
            onDeleteUR({ unitId: pendingUnitId, reason });
            setPendingUnitId(null);
        }
    };

    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const target = e.currentTarget;
        setScrollTop(target.scrollTop);

        // Infinite Scroll trigger
        if (
            hasNextPage &&
            !isFetchingNextPage &&
            onLoadMore &&
            target.scrollHeight - target.scrollTop - target.clientHeight < 300
        ) {
            onLoadMore();
        }
    };

    const visibleItems = useMemo(() => {
        const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - BUFFER_SIZE);
        const endIndex = Math.min(
            resultUnits.length,
            Math.ceil((scrollTop + containerHeight) / ITEM_HEIGHT) + BUFFER_SIZE
        );

        return resultUnits.slice(startIndex, endIndex).map((ur, index) => ({
            ur,
            index: startIndex + index,
            top: (startIndex + index) * ITEM_HEIGHT
        }));
    }, [resultUnits, scrollTop, containerHeight]);

    if (loading && resultUnits.length === 0) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="animate-spin text-blue-600" size={40} />
            </div>
        );
    }

    return (
        <div className="relative">
            {/* Header */}
            <div className="sticky top-0 bg-white dark:bg-slate-900 z-10 border-b-2 border-slate-200 dark:border-slate-700">
                <div className="grid grid-cols-[1.4fr_1fr_110px_220px] items-center gap-4 px-4 py-2 text-[11px] text-slate-500 uppercase tracking-widest font-bold bg-slate-50/50 dark:bg-slate-900/50">
                    <div>Identité</div>
                    <div>Checklist</div>
                    <div className="text-center">Status</div>
                    <div className="text-right">Actions</div>
                </div>
            </div>

            {/* Virtual scrolling container */}
            <div
                className="relative overflow-y-auto"
                style={{ height: containerHeight }}
                onScroll={handleScroll}
            >
                <div style={{ height: resultUnits.length * ITEM_HEIGHT, position: 'relative' }}>
                    <AnimatePresence>
                        {visibleItems.map(({ ur, index, top }) => {
                            const completedCount = ur.checklistItems?.filter(i => i.isValid).length || 0;
                            const uploadedCount = ur.checklistItems?.filter(i => i.documentName).length || 0;
                            const totalCount = ur.checklistItems?.length || 0;
                            const isComplete = totalCount > 0 && completedCount === totalCount;
                            const hasEmptyChecklist = totalCount === 0;

                            const siren = ur.lead?.siren || ur.lead?.siret || '';
                            const contactName = ur.lead?.contactName || 'Contact Inconnu';
                            const company = ur.lead?.company || 'Dossier';

                            // Risk detection
                            const hasExpiredDoc = ur.checklistItems?.some(i => i.validUntil && new Date(i.validUntil) < new Date());
                            const hasOcrAlert = ur.lead?.customFields?.ocrAnalysis && Object.keys(ur.lead.customFields.ocrAnalysis).some(k => k.endsWith('_alert') && ur.lead.customFields.ocrAnalysis[k]);
                            const hasRisk = !!(hasExpiredDoc || hasOcrAlert);

                            return (
                                <motion.div
                                    key={ur.id ? `ur-${ur.id}` : `ur-idx-${index}`}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    transition={{ delay: index * 0.01, duration: 0.2 }}
                                    className="absolute inset-x-0 group"
                                    style={{ top, height: ITEM_HEIGHT }}
                                >
                                    <div className="grid grid-cols-[1.4fr_1fr_110px_220px] items-center gap-4 px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors h-full">

                                        {/* Identité */}
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0 shadow-sm">
                                                {contactName.slice(0, 2).toUpperCase()}
                                            </div>
                                            <div className="flex flex-col gap-1 min-w-0 flex-1">
                                                <div className="font-black text-slate-900 dark:text-white text-base truncate">
                                                    {contactName}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                                                    <Building2 size={14} className="text-blue-600 flex-shrink-0" />
                                                    <span className="font-semibold truncate">{company}</span>
                                                </div>
                                                {ur.lead?.email && (
                                                    <div className="flex items-center gap-1.5 text-xs">
                                                        <Mail size={12} className="text-slate-400 flex-shrink-0" />
                                                        <span className="text-blue-600 font-medium truncate">{ur.lead.email}</span>
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                                    {siren && (
                                                        <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                                            {siren}
                                                        </span>
                                                    )}
                                                    <span className="flex items-center gap-1">
                                                        <Calendar size={10} />
                                                        {new Date(ur.createdAt).toLocaleDateString('fr-FR')}
                                                    </span>
                                                    {hasRisk && (
                                                        <span className="flex items-center gap-1.5 px-1.5 py-0.5 bg-red-50 text-red-600 rounded text-[9px] font-black animate-pulse" title={hasExpiredDoc ? "Document expiré détecté" : "Alerte de conformité OCR"}>
                                                            <AlertCircle size={10} />
                                                            RISQUE
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Checklist */}
                                        <div className="flex-1 flex flex-col justify-center gap-2 min-w-0">
                                            {hasEmptyChecklist ? (
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        onClick={() => onSyncChecklist(ur.id)}
                                                        className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors flex items-center gap-2 text-sm font-bold"
                                                    >
                                                        <Zap size={16} />
                                                        Synchroniser
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                    <ChecklistProgress
                                                        validatedCount={completedCount}
                                                        uploadedCount={uploadedCount}
                                                        totalCount={totalCount}
                                                    />
                                                    <div className="grid grid-cols-2 gap-2 mt-1">
                                                        <button
                                                            onClick={() => handleViewChecklist(ur)}
                                                            className="w-full px-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-tight rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm hover:shadow-md h-8"
                                                        >
                                                            <Eye size={14} />
                                                            Checklist
                                                        </button>
                                                        <button
                                                            onClick={() => handleViewCompanyFile(ur)}
                                                            className="w-full px-2 py-1.5 bg-white border-2 border-primary-100 hover:border-primary-600 hover:bg-primary-50 text-primary-600 text-[10px] font-black uppercase tracking-tight rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm h-8"
                                                        >
                                                            <Building2 size={14} />
                                                            Entreprise
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>

                                        {/* Status */}
                                        <div className="flex justify-center">
                                            <StatusBadge status={ur.status} />
                                        </div>

                                        {/* Actions */}
                                        <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
                                            <button
                                                onClick={() => onViewLead(ur)}
                                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                title="Voir le lead"
                                            >
                                                <ArrowRight size={16} />
                                            </button>

                                            {/* Inviter Partenaire : seulement si DRAFT ou IN_PROGRESS et pas encore de documents */}
                                            {(isAdmin || isManager) && ur.lead?.email && (ur.status === ResultUnitStatus.DRAFT || ur.status === ResultUnitStatus.IN_PROGRESS) && (ur.checklistItems?.filter(i => i.documentName).length || 0) === 0 && onInvitePartner && (
                                                <button
                                                    onClick={() => onInvitePartner(ur)}
                                                    className="px-2.5 py-2 bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5"
                                                    title="Inviter partenaire"
                                                >
                                                    <UserPlus size={14} />
                                                    Inviter
                                                </button>
                                            )}


                                            {/* Planifier Formation : pour le manager si déjà validé */}
                                            {isManager && ur.status === ResultUnitStatus.VALIDATED && (
                                                <button
                                                    onClick={() => alert('Ouverture du calendrier de formation...')}
                                                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                                                >
                                                    <Video size={14} />
                                                    Plannifier Visio
                                                </button>
                                            )}

                                            {/* Soumettre : pour le manager */}
                                            {isManager && ur.status === ResultUnitStatus.IN_PROGRESS && isComplete && (
                                                <button
                                                    onClick={() => onSubmitUR(ur.id)}
                                                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                                                >
                                                    <Send size={14} />
                                                    Soumettre
                                                </button>
                                            )}

                                            {/* Valider / Rejeter : pour Admin / Validateur */}
                                            {/* Ajout de la possibilité de valider dès que c'est complet, même si pas encore 'SUBMITTED' */}
                                            {canValidateOrReject && (ur.status === ResultUnitStatus.SUBMITTED || (ur.status === ResultUnitStatus.IN_PROGRESS && isComplete)) && (
                                                <>
                                                    <button
                                                        onClick={() => onValidateUR(ur.id)}
                                                        className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
                                                    >
                                                        Valider
                                                    </button>
                                                    <button
                                                        onClick={() => handleRejectClick(ur.id)}
                                                        className="px-3 py-2 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
                                                    >
                                                        Rejeter
                                                    </button>
                                                </>
                                            )}

                                            {(isAdmin || isManager) && ur.status === ResultUnitStatus.DRAFT && (
                                                <button
                                                    onClick={() => handleDeleteClick(ur.id)}
                                                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </div>

                {isFetchingNextPage && (
                    <div className="py-8 flex flex-col items-center gap-3 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky bottom-0 border-t border-slate-100 dark:border-slate-800 z-30">
                        <Loader2 className="animate-spin text-blue-600" size={24} />
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Chargement de la suite...</p>
                    </div>
                )}

                {!hasNextPage && resultUnits.length > 0 && (
                    <div className="py-8 text-center bg-slate-50/50 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                            Fin des résultats ({totalResults} dossiers au total)
                        </p>
                    </div>
                )}
            </div>

            <Suspense fallback={null}>
                <RejectionModal
                    isOpen={isRejectionModalOpen}
                    onClose={() => {
                        setIsRejectionModalOpen(false);
                        setPendingUnitId(null);
                    }}
                    onConfirm={handleRejectConfirm}
                    title="Rejet du Dossier Partenaire"
                    description="Veuillez indiquer la raison précise pour laquelle ce dossier est rejeté."
                />

                <RejectionModal
                    isOpen={isDeleteModalOpen}
                    onClose={() => {
                        setIsDeleteModalOpen(false);
                        setPendingUnitId(null);
                    }}
                    onConfirm={handleDeleteConfirm}
                    title="Suppression de l'UR"
                    description="Veuillez indiquer la raison de la suppression."
                />

                {isCompanyDrawerOpen && (
                    <CompanyFileDrawer
                        isOpen={isCompanyDrawerOpen}
                        onClose={() => setIsCompanyDrawerOpen(false)}
                        lead={selectedLeadForPappers}
                    />
                )}
            </Suspense>
        </div>
    );
};

export default VirtualizedResultUnitsTable;