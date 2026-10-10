import React, { useState, lazy, Suspense, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Building2, Eye, Pencil, Zap, ArrowRight, ShieldAlert, AlertCircle, Loader2,
    Search, Plus, Filter, FileText, ShieldCheck, CloudLightning, FileCheck
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import { useDossiersResultats } from '../hooks/useDossiersResultats';
import { CdoStatsGrid } from '../components/dossiers/CdoStatsGrid';
import VirtualizedResultUnitsTable from '../components/dossiers/VirtualizedResultUnitsTable';
import { LeadDetailsDrawer } from '../components/LeadDetailsDrawer';
import { PartnerInvitationModal } from '../components/PartnerInvitationModal';
import { WorkspaceDocumentsModal } from '../components/dossiers/WorkspaceDocumentsModal';
const EditCdoModal = lazy(() => import('../components/dossiers/EditCdoModal').then(m => ({ default: m.EditCdoModal })));
const FlowDetailsModal = lazy(() => import('../components/dossiers/FlowDetailsModal').then(m => ({ default: m.FlowDetailsModal })));
import { FilterBar } from '../components/dossiers/FilterBar';
import ErrorBoundary from '../components/ErrorBoundary';
import { cn } from '../lib/utils';
import apiService from '../services/api';
import { useToast } from '../components/ui/Toast';
import { ErrorState } from '../components/ui/ErrorState';
import {
    EditingCdoData,
    SelectedLeadForDrawer,
    CdoWithProcess,
    ModalState
} from './DossiersResultats.types';

import { PageHeader } from '../components/PageHeader';

export const DossiersResultats = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isSuperAdmin = user?.role === 'SUPER_ADMIN';
    const isAdmin = user?.role === 'ADMIN' || isSuperAdmin;
    const isManager = user?.role === 'MANAGER';
    const isValidator = user?.role === 'VALIDATOR';
    const isAgent = user?.role === 'AGENT';
    const isManagerOrAdmin = isManager || isAdmin;

    const { success, error: toastError } = useToast();

    // Custom Hook Usage
    const {
        cdos,
        selectedCdoId,
        setSelectedCdoId,
        selectedCdo,
        resultUnits,
        totalResults,
        search,
        setSearch,
        statusFilter,
        setStatusFilter,
        loading,
        error,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        toggleChecklist,
        syncChecklist,
        syncPrice,
        submitUR,
        validateUR,
        rejectUR,
        deleteUR,
        deleteCdo,
        refreshData,
        fetchURHistory
    } = useDossiersResultats();

    // Local State for Modals & Drawers
    const [modalState, setModalState] = useState<ModalState>({
        isLeadDrawerOpen: false,
        isFlowDetailsOpen: false,
        isEditCdoOpen: false,
        isWizardOpen: false
    });
    const [selectedLeadForDrawer, setSelectedLeadForDrawer] = useState<SelectedLeadForDrawer | null>(null);
    const [editingCdoData, setEditingCdoData] = useState<EditingCdoData | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [inviteLeadForModal, setInviteLeadForModal] = useState<any | null>(null);
    const [isDocsModalOpen, setIsDocsModalOpen] = useState(false);
    // API is always connected now via Backend
    const isPappersActive = true;


    // Calculate Sirene verification stats
    const pappersStats = useMemo(() => {
        const total = resultUnits.length;
        const verified = resultUnits.filter(ur => ur.lead?.enrichmentStatus === 'COMPLETED').length;
        const pending = resultUnits.filter(ur => ur.lead?.enrichmentStatus === 'PENDING').length;
        return { total, verified, pending };
    }, [resultUnits]);

    // Calculate Compliance and Risk stats
    const globalComplianceStats = useMemo(() => {
        if (resultUnits.length === 0) return { rate: 0, workRisk: 0 };

        let totalItems = 0;
        let validatedItems = 0;
        let leadsWithRisk = 0;

        resultUnits.forEach(ur => {
            const items = ur.checklistItems || [];
            totalItems += items.length;
            validatedItems += items.filter(i => i.isValid).length;

            // Risk based on Pappers procedures
            if (ur.lead?.enrichedData?.procedures_collectives_existantes) {
                leadsWithRisk++;
            }
        });

        const rate = totalItems > 0 ? Math.round((validatedItems / totalItems) * 100) : 0;

        return { rate, workRisk: leadsWithRisk };
    }, [resultUnits]);

    // Helper functions to update modal state
    const updateModalState = (updates: Partial<ModalState>) => {
        setModalState(prev => ({ ...prev, ...updates }));
    };

    // Handlers
    const handleViewLead = (ur: any) => {
        if (ur.lead) {
            setSelectedLeadForDrawer(ur.lead);
            updateModalState({ isLeadDrawerOpen: true });
        }
    };

    const handleExportCertificate = async () => {
        setIsSaving(true);
        try {
            const blob = await apiService.exportComplianceCertificate({
                recruiterName: selectedCdo?.name || 'Artilink',
                complianceRate: globalComplianceStats.rate,
                totalDossiers: resultUnits.length,
                workRisk: globalComplianceStats.workRisk
            });

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Certificat_Conformite_${(selectedCdo?.name || 'Artilink').replace(/\s+/g, '_')}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            success('Certificat exporté avec succès');
        } catch (error) {
            console.error('Export error:', error);
            toastError("Erreur lors de l'export du certificat");
        } finally {
            setIsSaving(false);
        }
    };

    const handleLeadUpdate = async () => {
        // Optimistic update handled by hook invalidation
    };

    const handleDeleteCdo = (id: string) => {
        if (window.confirm("Êtes-vous sûr de vouloir supprimer ce CDO ? Cette action supprimera également les processus et checklists associés.")) {
            deleteCdo(id);
        }
    };

    const openEditCdo = () => {
        if (!selectedCdo) return;
        const process = selectedCdo.processes?.[0];
        setEditingCdoData({
            name: selectedCdo.name,
            type: process?.type || 'RECRUITMENT' as any,
            unitPriceHT: (process as any)?.unitPriceHT || 0,
            triggerStatus: (process as any)?.triggerStatus || null,
            step2TriggerStatus: (process as any)?.step2TriggerStatus || null,
            stage1Statuses: (process as any)?.stage1Statuses || [],
            stage1Name: (process as any)?.stage1Name || null,
            productionSteps: (process as any)?.productionSteps || [],
            customStatuses: process?.customStatuses || [],
            checklistItems: (process as any)?.checklistTemplates?.[0]?.items?.map((i: any) => ({
                id: i.id,
                code: i.code,
                label: i.label,
                required: i.required,
                requiresSignature: i.requiresSignature,
                documentTemplatePath: i.documentTemplatePath
            })) || []
        });
        updateModalState({ isEditCdoOpen: true });
    };

    const handleSaveCdo = async () => {
        if (!editingCdoData || !selectedCdo) return;

        setIsSaving(true);
        try {
            // Additional validation
            if (!editingCdoData.name?.trim()) {
                toastError("Le nom du dossier est requis");
                return;
            }

            if (editingCdoData.unitPriceHT < 0) {
                toastError("Le prix unitaire doit être positif");
                return;
            }

            const process = selectedCdo.processes?.[0];
            await apiService.updateCdo(selectedCdo.id, {
                name: editingCdoData.name,
                process: {
                    id: process?.id,
                    name: `Process ${editingCdoData.name}`,
                    unitPriceHT: parseFloat(editingCdoData.unitPriceHT.toString()),
                    type: editingCdoData.type || 'RECRUITMENT',
                    triggerStatus: editingCdoData.triggerStatus,
                    step2TriggerStatus: editingCdoData.step2TriggerStatus,
                    stage1Statuses: editingCdoData.stage1Statuses,
                    stage1Name: editingCdoData.stage1Name,
                    productionSteps: editingCdoData.productionSteps,
                    stage2Statuses: editingCdoData.productionSteps.map(s => s.name),
                    customStatuses: [
                        ...editingCdoData.stage1Statuses,
                        ...editingCdoData.productionSteps.flatMap(s => s.customStatuses || [])
                    ],
                    checklist: editingCdoData.checklistItems
                }
            });
            success("Dossier mis à jour avec succès !");
            updateModalState({ isEditCdoOpen: false });
            refreshData();
        } catch (error: any) {
            console.error('Error updating CDO:', error);
            const errorMessage = error?.response?.data?.message || error?.message || "Erreur lors de la mise à jour du dossier";
            toastError(errorMessage);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <ErrorBoundary
            onError={(error, errorInfo) => {
                console.error('DossiersResultats Error:', error, errorInfo);
            }}
        >
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-4 pb-12 relative"
            >

                <PageHeader
                    left={
                        <div className="flex items-center gap-2">
                            <Building2 size={16} className="text-primary-500" />
                            <div>
                                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                    Salle de contrôle
                                </h1>
                                <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                                    Objets contractuels et facturables
                                </p>
                            </div>
                        </div>
                    }
                    right={
                        isManagerOrAdmin && (
                            <div className="flex items-center gap-2">
                                {isAdmin && (
                                    <Button variant="outline" size="sm" onClick={() => setIsDocsModalOpen(true)}>
                                        <FileText size={13} className="mr-1" /> Documents partagés
                                    </Button>
                                )}
                                {isAdmin && (
                                    <>
                                        <Button onClick={() => navigate('/dossiers/new')} size="sm">
                                            <Zap size={13} className="mr-1" /> Nouveau flux
                                        </Button>
                                        <Button
                                            onClick={openEditCdo}
                                            variant="outline"
                                            size="sm"
                                            className="border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                                        >
                                            <Pencil size={13} className="mr-1" /> Modifier flux
                                        </Button>
                                    </>
                                )}
                            </div>
                        )
                    }
                />

                {/* CDO Selector */}
                <div className="max-w-7xl mx-auto px-4 w-full mt-4">
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide z-10 relative">
                        {cdos.map(cdo => (
                            <motion.div
                                key={cdo.id}
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => setSelectedCdoId(cdo.id)}
                                className={cn(
                                    "px-3 py-1.5 rounded-xl text-[10px] font-black whitespace-nowrap transition-all duration-300 flex items-center gap-2 cursor-pointer uppercase tracking-wide border",
                                    selectedCdoId === cdo.id
                                        ? 'bg-white dark:bg-slate-800 shadow-sm text-primary-600 border-primary-500/20'
                                        : 'bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 border-transparent hover:bg-white dark:hover:bg-slate-800'
                                )}
                            >
                                {cdo.name}
                                {isSuperAdmin && cdo.workspace && (
                                    <span className="ml-1 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-[8px] text-slate-500 rounded font-bold uppercase">
                                        {cdo.workspace.name}
                                    </span>
                                )}
                                {selectedCdoId === cdo.id && isSuperAdmin && (
                                    <div
                                        onClick={(e) => { e.stopPropagation(); handleDeleteCdo(cdo.id); }}
                                        className="ml-1 w-4 h-4 rounded-full flex items-center justify-center hover:bg-rose-100 text-slate-300 hover:text-rose-500 transition-colors"
                                    >
                                        <Plus size={10} className="rotate-45" strokeWidth={3} />
                                    </div>
                                )}
                            </motion.div>
                        ))}
                        {cdos.length === 0 && !loading && (
                            <div className="px-3 py-1.5 rounded-xl text-[10px] font-bold text-slate-400 border border-dashed border-slate-300">
                                Aucun dossier configuré
                            </div>
                        )}
                    </div>
                </div>

                {/* Main Content Area */}
                <AnimatePresence mode="wait">
                    {selectedCdo ? (
                        <motion.div
                            key={selectedCdo.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="space-y-4 max-w-7xl mx-auto px-4"
                        >
                            {/* Top Stats Grid - Visible only to Managers and Admins */}
                            {isManagerOrAdmin && (
                                <ErrorBoundary>
                                    <CdoStatsGrid selectedCdo={selectedCdo} />
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                                        <Card className="border-none shadow-lg shadow-slate-200/50 dark:shadow-none bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl flex flex-col items-center justify-center p-6 relative overflow-hidden">
                                            <div className="absolute -right-4 -top-4 w-16 h-16 bg-emerald-50 dark:bg-emerald-900/20 rounded-full blur-xl" />
                                            <ShieldCheck size={28} className={cn(
                                                "mb-3",
                                                globalComplianceStats.rate >= 90 ? "text-emerald-500" :
                                                    globalComplianceStats.rate >= 50 ? "text-amber-500" : "text-rose-500"
                                            )} />
                                            <div className="text-2xl font-black text-slate-800 dark:text-white">{globalComplianceStats.rate}%</div>
                                            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1 text-center">
                                                Conformité Globale {selectedCdo?.name || 'Artilink'}
                                            </h3>
                                            <div className={cn(
                                                "mt-2 px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wide",
                                                globalComplianceStats.workRisk > 0
                                                    ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
                                                    : "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                                            )}>
                                                Risque Travail Dissimulé: {globalComplianceStats.workRisk}
                                            </div>
                                        </Card>
                                        <Card className="border-none shadow-lg shadow-slate-200/50 dark:shadow-none bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl flex flex-col p-5 relative overflow-hidden">
                                            <div className="absolute -right-4 -top-4 w-16 h-16 bg-primary-50 dark:bg-primary-900/20 rounded-full blur-xl" />
                                            <div className="flex items-center gap-2 mb-3">
                                                <CloudLightning size={16} className="text-primary-500" />
                                                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Connecteurs API Actifs</h3>
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">Sirene / INSEE (Légal/NAF-APE)</span>
                                                    <span className={cn(
                                                        "text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
                                                        isPappersActive
                                                            ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400"
                                                            : "bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400"
                                                    )}>
                                                        {isPappersActive ? 'CONNECTÉ' : 'À CONFIGURER'}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">Fiches entreprises</span>
                                                    <span className={cn(
                                                        "text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
                                                        pappersStats.verified === pappersStats.total && pappersStats.total > 0
                                                            ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400"
                                                            : "bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-400"
                                                    )}>
                                                        {pappersStats.verified} / {pappersStats.total} VÉRIFIÉES
                                                    </span>
                                                </div>
                                            </div>
                                            <p className="text-[9px] text-slate-400 mt-3 font-medium border-t border-slate-100 dark:border-slate-800 pt-2">
                                                Contrôle d'authenticité de la validité + codes NAF/APE synchronisés via Sirene/INSEE
                                            </p>
                                        </Card>
                                        <Card className="border-none shadow-lg shadow-slate-200/50 dark:shadow-none bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl flex flex-col items-center justify-center p-5">
                                            <div className="w-12 h-12 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-3 shadow-inner">
                                                <FileCheck size={20} className="text-slate-600 dark:text-slate-400" />
                                            </div>
                                            <Button
                                                variant="outline"
                                                className="w-full text-xs font-bold border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                onClick={handleExportCertificate}
                                                isLoading={isSaving}
                                            >
                                                Exporter Certificat
                                            </Button>
                                            <p className="text-[9px] text-slate-400 mt-2 text-center font-medium leading-tight">
                                                Décharge de responsabilité juridique<br />En cas de contrôle (Inspection travail)
                                            </p>
                                        </Card>
                                    </div>
                                </ErrorBoundary>
                            )}

                            {/* Result Units Table */}
                            <ErrorBoundary>
                                <Card noPadding className="border-none shadow-2xl shadow-slate-200/50 dark:shadow-none bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl overflow-hidden relative min-h-[400px]">
                                    {/* Filters Bar */}
                                    <FilterBar
                                        search={search}
                                        onSearchChange={setSearch}
                                        statusFilter={statusFilter}
                                        onStatusChange={setStatusFilter}
                                        totalResults={totalResults}
                                        onExport={() => apiService.exportResultUnits({
                                            cdoId: selectedCdoId || undefined,
                                            status: statusFilter || undefined,
                                            search: search || undefined
                                        })}
                                    />

                                    {loading && (
                                        <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm z-20 flex items-center justify-center">
                                            <div className="flex flex-col items-center gap-3">
                                                <Loader2 className="animate-spin text-primary-500" size={40} />
                                                <p className="text-xs font-bold text-slate-500 uppercase tracking-widest animate-pulse">Chargement...</p>
                                            </div>
                                        </div>
                                    )}

                                    {error && !loading ? (
                                        <ErrorState
                                            error={error as Error}
                                            onRetry={refreshData}
                                            title="Erreur de chargement des données"
                                        />
                                    ) : resultUnits.length === 0 && !loading ? (
                                        <div className="flex flex-col items-center justify-center py-20 text-center">
                                            <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-3xl flex items-center justify-center mb-6 shadow-inner">
                                                <AlertCircle size={32} className="opacity-20 text-slate-400" />
                                            </div>
                                            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Aucun dossier partenaire</h3>
                                            <p className="text-xs text-slate-400 max-w-sm">
                                                Les dossiers partenaires seront générés automatiquement quand un Lead atteindra le statut <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{(selectedCdo?.processes?.[0] as any)?.triggerStatus || 'RDV_OK'}</span>
                                            </p>
                                        </div>
                                    ) : (
                                        <VirtualizedResultUnitsTable
                                            resultUnits={resultUnits}
                                            loading={loading}
                                            userRole={user?.role}
                                            onToggleChecklist={(unitId, itemId, status) => toggleChecklist({ unitId, itemId, status })}
                                            onSyncChecklist={syncChecklist}
                                            onSyncPrice={syncPrice}
                                            onSubmitUR={submitUR}
                                            onValidateUR={validateUR}
                                            onRejectUR={rejectUR}
                                            onDeleteUR={deleteUR}
                                            onViewLead={handleViewLead}
                                            onInvitePartner={(ur) => {
                                                if (ur.lead) setInviteLeadForModal(ur.lead);
                                            }}
                                            hasNextPage={hasNextPage}
                                            isFetchingNextPage={isFetchingNextPage}
                                            onLoadMore={fetchNextPage}
                                            totalResults={totalResults}
                                            fetchURHistory={fetchURHistory}
                                        />
                                    )}
                                </Card>
                            </ErrorBoundary>
                        </motion.div>
                    ) : (
                        !loading && (
                            <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                                <div className="w-12 h-12 bg-slate-50 dark:bg-slate-800/50 rounded-2xl flex items-center justify-center mb-4 shadow-inner">
                                    <Search size={20} className="opacity-20" />
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-widest bg-clip-text text-transparent bg-gradient-to-r from-slate-400 to-slate-500">
                                    Sélectionnez un dossier pour voir les résultats
                                </p>
                            </div>
                        )
                    )}
                </AnimatePresence>

                {/* Drawers & Modals */}
                {(() => {
                    const proc = selectedCdo?.processes?.[0] as any;
                    const availableStatuses = proc ? Array.from(new Set([
                        ...(proc.stage1Statuses || []),
                        ...(proc.productionSteps?.flatMap((s: any) => s.customStatuses || []) || []),
                        ...(proc.stage2Statuses || []),
                        ...(proc.customStatuses || [])
                    ])).filter(Boolean) as string[] : [];

                    return (
                        <ErrorBoundary>
                            <LeadDetailsDrawer
                                isOpen={modalState.isLeadDrawerOpen}
                                onClose={() => updateModalState({ isLeadDrawerOpen: false })}
                                lead={selectedLeadForDrawer}
                                onLeadUpdate={handleLeadUpdate}
                                availableStatuses={availableStatuses}
                            />
                        </ErrorBoundary>
                    );
                })()}

                <ErrorBoundary>
                    <Suspense fallback={null}>
                        <FlowDetailsModal
                            isOpen={modalState.isFlowDetailsOpen}
                            onClose={() => updateModalState({ isFlowDetailsOpen: false })}
                            selectedCdo={selectedCdo as CdoWithProcess}
                        />

                        {isManagerOrAdmin && (
                            <>
                                <EditCdoModal
                                    isOpen={modalState.isEditCdoOpen}
                                    onClose={() => updateModalState({ isEditCdoOpen: false })}
                                    editingCdoData={editingCdoData}
                                    setEditingCdoData={setEditingCdoData}
                                    onSave={handleSaveCdo}
                                    loading={isSaving}
                                />
                            </>
                        )}

                        {inviteLeadForModal && (
                            <PartnerInvitationModal
                                isOpen={!!inviteLeadForModal}
                                onClose={() => setInviteLeadForModal(null)}
                                lead={inviteLeadForModal}
                                onSuccess={() => {
                                    success('Invitation envoyée avec succès !');
                                    setInviteLeadForModal(null);
                                    refreshData();
                                }}
                            />
                        )}
                    </Suspense>
                </ErrorBoundary>

                {/* Workspace Documents Modal */}
                {isAdmin && (
                    <WorkspaceDocumentsModal
                        isOpen={isDocsModalOpen}
                        onClose={() => setIsDocsModalOpen(false)}
                        selectedCdo={selectedCdo}
                    />
                )}

            </motion.div>
        </ErrorBoundary>
    );
};