import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import debounce from 'lodash.debounce';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import {
    Trash2,
    Edit2,
    Search,
    Filter,
    ChevronDown,
    ArrowUp,
    ArrowDown,
    X,
    Check,
    ArrowUpDown,
    Database,
    FileSpreadsheet,
    Columns,
    Save,
    View as ViewIcon,
    CheckCircle2,
    GripVertical,
    Sparkles,
    Ban,
    Mail,
    MessageSquare,
    Phone,
    Calendar,
    ChevronsLeft,
    ChevronsRight,
    Zap,
    Loader2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TaskDrawer } from '../components/TaskDrawer';
import { useToast } from '../components/ui/Toast';
import { Lead } from '../types';
import api, { CreateLeadRequest, View } from '../services/api'; // Direct import for file upload
import { useLeads } from '../hooks/useLeads';
import { useCampaigns } from '../hooks/useCampaigns';
import { useViews } from '../hooks/useViews';
import { useAuth } from '../hooks/useAuth';
import { LeadModal } from '../components/LeadModal';
import { SolarBatchBar } from '../components/leads/SolarBatchBar';

import { LeadTableService, ColumnDef, Campaign as CampaignType, SortConfig, FilterState } from '../services/LeadTableService';
import { LeadColumnManager } from '../services/LeadColumnManager';
import { CopilotSidebar } from '../components/ai/CopilotSidebar';
import { useSessionStorage } from '../hooks/useSessionStorage';
import { PageHeader } from '../components/PageHeader';
import { useProcess } from '../contexts/ProcessContext';
import { LeadTableRow } from '../components/LeadTableRow';

// Quick Actions
import { ActionEmailModal } from '../components/ActionEmailModal';
import { ActionSmsModal } from '../components/ActionSmsModal';
import { ActionCallModal } from '../components/ActionCallModal';
import { ScheduleAppointmentModal } from '../components/ScheduleAppointmentModal';
import { LeadDetailsDrawer } from '@/components/LeadDetailsDrawer';
import { getWorkflowTerm } from '../lib/workflowTerms';

// Extension locale du type Lead pour inclure l'ID de campagne pour la démo
interface ExtendedLead extends Lead {
    campaignId?: string;
}



export const Leads: React.FC = () => {
    const { t } = useTranslation();
    const [selectedCampaignId, setSelectedCampaignId] = useSessionStorage<string>('leads_selectedCampaignId', '');
    const [discoveredCustomKeys, setDiscoveredCustomKeys] = useState<string[]>([]);
    const [searchQuery, setSearchQuery] = useSessionStorage<string>('leads_searchQuery', '');
    const [currentPage, setCurrentPage] = useSessionStorage<number>('leads_currentPage', 1);
    const [pageSize, setPageSize] = useSessionStorage<number>('leads_pageSize', 20);
    const [sortConfig, setSortConfig] = useSessionStorage<{ key: keyof ExtendedLead | null, direction: 'asc' | 'desc' }>('leads_sortConfig', { key: null, direction: 'asc' });

    const { activeProcessId } = useProcess();
    const queryClient = useQueryClient();
    const { campaigns, loading: campaignsLoading } = useCampaigns();
    const { user: currentUser } = useAuth();
    const { views, createView, updateView, deleteView: deleteViewHook } = useViews();

    const [activePhaseIdx, setActivePhaseIdx] = useSessionStorage<number>('leads_activePhaseIdx', 0);
    const prevCampaignRef = useRef<string | null>(null);

    // Get selected campaign and its process/phases
    const selectedCampaign = useMemo(() =>
        campaigns.find(c => c.id === selectedCampaignId),
        [campaigns, selectedCampaignId]);

    const phases = useMemo(() => {
        if (!selectedCampaign?.process) return [];
        const proc = selectedCampaign.process as any;
        const result: { name: string; statuses: string[]; triggerToNext?: string }[] = [];

        // Phase 1 (Prospection par défaut)
        const rawPhase1 = (proc.stage1Statuses as string[]) || [];
        const step2Trigger = proc.step2TriggerStatus;
        const phase1Statuses: string[] = Array.from(new Set(rawPhase1))
            .filter(s => !step2Trigger || s !== step2Trigger);
            
        result.push({
            name: proc.stage1Name || getWorkflowTerm(proc.type).phase1,
            statuses: phase1Statuses,
            triggerToNext: step2Trigger || undefined
        });

        // Phase 2 (Qualification / Production)
        const prodSteps = proc.productionSteps || [];
        if (prodSteps.length > 0) {
            prodSteps.forEach((step: any, idx: number) => {
                const stepStatuses = new Set<string>(step.customStatuses || [step.name]);
                stepStatuses.add('REJETE');

                result.push({
                    name: step.name,
                    statuses: Array.from(stepStatuses),
                    triggerToNext: proc.triggerStatus || undefined
                });
            });
        } else if (proc.stage2Name || (proc.stage2Statuses && proc.stage2Statuses.length > 0)) {
            // Phase 2 classique (si pas d'étapes de production détaillées)
            const rawPhase2 = (proc.stage2Statuses as string[]) || [];
            const phase2Set = new Set<string>(rawPhase2);
            phase2Set.add('REJETE');
            result.push({
                name: proc.stage2Name || getWorkflowTerm(proc.type).phase2,
                statuses: Array.from(phase2Set),
                triggerToNext: proc.triggerStatus || undefined
            });
        }

        return result;
    }, [selectedCampaign]);

    // Nom de la phase suivante (pour le message de la modale)
    const nextPhaseName = useMemo(() => {
        if (phases.length > activePhaseIdx + 1) {
            return phases[activePhaseIdx + 1].name;
        }
        return 'Phase suivante';
    }, [phases, activePhaseIdx]);

    // Active statuses based on current phase
    const activeStatuses = useMemo(() => {
        if (phases.length > 0 && phases[activePhaseIdx]) {
            return phases[activePhaseIdx].statuses;
        }
        return undefined;
    }, [phases, activePhaseIdx]);

    const [filters, setFilters] = useSessionStorage<Record<string, string | string[]>>('leads_filters', {});
    const [columns, setColumns] = useSessionStorage<ColumnDef[]>('leads_columns_v3', LeadTableService.getInitialColumns());

    // Libellés solaires localisés (les colonnes solar lisent enrichedData.solar — tri/affichage client only)
    const SOLAR_COLUMN_LABELS = useMemo<Record<string, string>>(() => ({
        solarPower: t('solar.power'),
        solarProduction: t('solar.production'),
        solarPayback: t('solar.payback'),
        solarScore: t('solar.score'),
    }), [t]);
    const localizedColumns = useMemo<ColumnDef[]>(() => (
        columns.map(c => SOLAR_COLUMN_LABELS[c.key as string]
            ? { ...c, label: SOLAR_COLUMN_LABELS[c.key as string] }
            : c)
    ), [columns, SOLAR_COLUMN_LABELS]);

    // Clé de tri envoyée à l'API : pour les colonnes import (mapping), les données sont en customFields sous originalKey.
    // Les colonnes solaires sont dérivées de enrichedData.solar (non indexées en SQL) → tri client uniquement, pas de sortBy backend.
    const sortByForApi = useMemo(() => {
        if (!sortConfig.key) return undefined;
        if (LeadTableService.SOLAR_KEYS.includes(sortConfig.key as string)) return undefined;
        const col = columns.find(c => c.key === sortConfig.key);
        return (col?.originalKey ?? sortConfig.key)?.toString();
    }, [sortConfig.key, columns]);

    // Filtres normalisés pour l'API (toujours string[] par colonne)
    const filtersForApi = useMemo(() => {
        const out: Record<string, string[]> = {};
        Object.entries(filters).forEach(([k, v]) => {
            const arr = Array.isArray(v) ? v : (v !== undefined && v !== null ? [String(v)] : []);
            if (arr.length) out[k] = arr;
        });
        return out;
    }, [filters]);

    const {
        leads,
        total,
        page,
        limit,
        totalPages,
        loading,
        error,
        createLead,
        updateLead,
        deleteLeadsBulk,
        excludeLeadsBulk,
        fetchLeads
    } = useLeads({
        campaignId: selectedCampaignId || undefined,
        processId: activeProcessId ?? undefined,
        page: currentPage,
        limit: pageSize,
        search: searchQuery || undefined,
        sortBy: sortByForApi,
        sortDir: sortConfig.direction,
        status: activeStatuses ? activeStatuses.join(',') : undefined,
        filters: Object.keys(filtersForApi).length ? JSON.stringify(filtersForApi) : undefined
    });

    // Compteurs de leads par phase (requêtes légères limit:1 pour avoir juste le total)
    const phaseCountQueries = useQueries({
        queries: phases.map((phase, idx) => ({
            queryKey: ['leads-count', selectedCampaignId, activeProcessId, phase.statuses.join(',')],
            queryFn: () => api.getLeads({
                campaignId: selectedCampaignId || undefined,
                processId: activeProcessId ?? undefined,
                page: 1,
                limit: 1,
                status: phase.statuses.join(',')
            }),
            enabled: phases.length > 0,
            staleTime: 30_000,
        }))
    });
    const phaseCounts = phaseCountQueries.map(q => (q.data as any)?.total ?? 0);
    const [selectedLeads, setSelectedLeads] = useState<string[]>([]);
    const [activeMenu, setActiveMenu] = useState<string | null>(null);

    // Filtres sans la colonne courante pour charger les options (contexte des autres filtres)
    const filtersForFilterOptions = useMemo(() => {
        const o = { ...filtersForApi };
        if (activeMenu) delete o[activeMenu];
        return o;
    }, [filtersForApi, activeMenu]);

    // Options de filtre pour la colonne dont le menu est ouvert (valeurs distinctes + effectifs)
    const filterOptionsQuery = useQuery({
        queryKey: ['lead-filter-options', activeMenu, selectedCampaignId, activeProcessId, activeStatuses?.join(','), filtersForFilterOptions, searchQuery],
        queryFn: () => api.getLeadFilterOptions({
            columnKey: activeMenu!,
            campaignId: selectedCampaignId || undefined,
            processId: activeProcessId ?? undefined,
            status: activeStatuses?.join(','),
            filters: Object.keys(filtersForFilterOptions).length ? JSON.stringify(filtersForFilterOptions) : undefined,
            search: searchQuery || undefined,
        }),
        enabled: !!activeMenu && !!selectedCampaignId,
    });
    const filterOptions = filterOptionsQuery.data ?? [];

    const setFiltersAndResetPage = useCallback((updater: (prev: Record<string, string | string[]>) => Record<string, string | string[]>) => {
        setFilters(updater);
        setCurrentPage(1);
    }, [setFilters, setCurrentPage]);

    // Logique de tri via services (le filtrage est désormais côté serveur)
    const processedLeads = useMemo(() => {
        if (!leads.length) return [];

        // Les filtres et la recherche sont appliqués par le backend
        // Tri local (colonnes SQL + colonnes custom JSON via originalKey)
        const columnForSort = sortConfig.key ? columns.find(c => c.key === sortConfig.key) : undefined;
        return LeadTableService.sortLeads(leads, sortConfig, columnForSort);
    }, [leads, sortConfig, columns]);


    // View management state
    const [isViewsMenuOpen, setIsViewsMenuOpen] = useState(false);
    const [isSaveViewModalOpen, setIsSaveViewModalOpen] = useState(false);
    const [newViewName, setNewViewName] = useState('');
    const [isPublicView, setIsPublicView] = useState(false);
    const [editingView, setEditingView] = useState<View | null>(null);
    const [activeView, setActiveView] = useSessionStorage<View | null>('leads_activeView', null);
    const [isExcludeModalOpen, setIsExcludeModalOpen] = useState(false);
    const [isExcluding, setIsExcluding] = useState(false);



    // Filtrer les campagnes par process actif
    const availableCampaigns = useMemo(() => {
        return campaigns.filter(c =>
            c.status !== 'ARCHIVED' &&
            (!activeProcessId || c.processId === activeProcessId)
        );
    }, [campaigns, activeProcessId]);

    // Auto-select first campaign if none selected OR if current selection doesn't match active process
    useEffect(() => {
        if (campaignsLoading || availableCampaigns.length === 0) {
            if (!campaignsLoading && availableCampaigns.length === 0 && selectedCampaignId) {
                setSelectedCampaignId('');
            }
            return;
        }

        const isValidSync = availableCampaigns.some(c => c.id === selectedCampaignId);
        if (!selectedCampaignId || !isValidSync) {
            setSelectedCampaignId(availableCampaigns[0].id);
        }
    }, [availableCampaigns, selectedCampaignId, setSelectedCampaignId, campaignsLoading]);

    // Validate activeView against available views
    useEffect(() => {
        if (activeView && views.length > 0) {
            const exists = views.some(v => v.id === activeView.id);
            if (!exists) {
                setActiveView(null);
            }
        } else if (activeView && views.length === 0 && !loading) {
            setActiveView(null);
        }
    }, [views, activeView, loading, setActiveView]);

    // Reset page when campaign changes, EXCEPT on initial mount when loading from storage
    useEffect(() => {
        // On ne reset QUE si on change réellement de campagne (pas au premier montage si on a déjà une valeur)
        if (prevCampaignRef.current !== null && prevCampaignRef.current !== '' && prevCampaignRef.current !== selectedCampaignId) {
            setCurrentPage(1);
            setActivePhaseIdx(0); // Reset to first phase when campaign changes
            setDiscoveredCustomKeys([]); // Reset discovery for new campaign context
            setActiveView(null); // Clear active view as it's likely campaign-specific
            setFilters({}); // Reset all filters
            setSortConfig({ key: null as any, direction: 'asc' }); // Reset sort
        }
        prevCampaignRef.current = selectedCampaignId;
    }, [selectedCampaignId, setActiveView, setDiscoveredCustomKeys, setFilters, setSortConfig, setCurrentPage, setActivePhaseIdx]);

    // Import Modal State (désactivé - utiliser le wizard Production)
    // const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    // const [importFile, setImportFile] = useState<File | null>(null);
    // const [isImporting, setIsImporting] = useState(false);

    // Lead Modal State (Create/Edit)
    const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
    const [editingLead, setEditingLead] = useState<ExtendedLead | null>(null);
    const [isLeadSubmitting, setIsLeadSubmitting] = useState(false);

    // Task Drawer State
    const [isTaskDrawerOpen, setIsTaskDrawerOpen] = useState(false);
    const [taskInitialLeadId, setTaskInitialLeadId] = useState<string | undefined>(undefined);
    const [taskBulkLeadIds, setTaskBulkLeadIds] = useState<string[] | undefined>(undefined);

    const { success, error: showError, info } = useToast();
    const navigate = useNavigate();

    // Confirm Modal State
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        onConfirm: () => void;
        variant?: 'danger' | 'warning' | 'info';
        confirmText?: string;
        extraActionText?: string;
        onExtraAction?: () => void;
    }>({ isOpen: false, title: '', message: '', onConfirm: () => { } });

    // Pending Status Change 
    const [pendingStatusChange, setPendingStatusChange] = useState<{ leadId: string; newStatus: string } | null>(null);
    const [isBulkStatusMenuOpen, setIsBulkStatusMenuOpen] = useState(false);
    const bulkStatusMenuRef = useRef<HTMLDivElement>(null);

    const { updateLeadsStatusBulk } = useLeads({
        campaignId: selectedCampaignId || undefined,
        processId: activeProcessId ?? undefined,
        page: currentPage,
        limit: pageSize,
    });

    // Menu Position state for portal
    const [menuPosition, setMenuPosition] = useState<{ top: number, left: number } | null>(null);

    // Lead Details Drawer State
    const [isDetailsDrawerOpen, setIsDetailsDrawerOpen] = useSessionStorage<boolean>('leads_isDetailsDrawerOpen', false);
    const [viewingLead, setViewingLead] = useSessionStorage<ExtendedLead | null>('leads_viewingLead', null);

    // UR Created Notification State
    const [urCreatedNotification, setUrCreatedNotification] = useState<{
        urId: string;
        leadCompany: string;
        cdoId: string;
    } | null>(null);

    // AI Copilot State
    const [isCopilotOpen, setIsCopilotOpen] = useState(false);

    // Quick Action State
    const [actionModalLead, setActionModalLead] = useState<ExtendedLead | null>(null);
    const [activeActionModal, setActiveActionModal] = useState<'email' | 'sms' | 'call' | 'schedule' | null>(null);

    // Prospecting State

    // Enrichment State
    const [isEnriching, setIsEnriching] = useState(false);
    const [enrichingLeadIds, setEnrichingLeadIds] = useState<Set<string>>(new Set());


    const handleViewLead = (lead: ExtendedLead) => {
        setViewingLead(lead);
        setIsDetailsDrawerOpen(true);
    };

    // Helper to check if a status is a trigger status for any process
    const isTriggerStatusForLead = (lead: any, status: string): boolean => {
        const campaignData = lead.campaigns?.[0]?.campaign;
        const process = campaignData?.process
            || campaignData?.order?.process
            || campaignData?.cdo?.processes?.[0]
            || lead.cdo?.processes?.[0]
            || selectedCampaign?.process;

        if (!process) return false;

        return process.triggerStatus === status;
    };

    // Détecte si un statut est le step2TriggerStatus (Phase 1→Phase 2)
    const isStep2TriggerForLead = (lead: any, status: string): boolean => {
        const campaignData = lead.campaigns?.[0]?.campaign;
        const process = campaignData?.process
            || campaignData?.order?.process
            || campaignData?.cdo?.processes?.[0]
            || lead.cdo?.processes?.[0];

        if (!process) return false;

        return process.step2TriggerStatus === status;
    };

    // Helper to get CDO ID for a lead
    const getCdoIdForLead = (lead: any): string => {
        const campaignData = lead.campaigns?.[0]?.campaign;
        return lead.cdoId
            || campaignData?.cdoId
            || campaignData?.order?.cdoId
            || selectedCampaign?.cdoId
            || '';
    };

    // Use backend ProcessResolutionService via pre-loaded data
    // The statuses are already included in the lead response from selectForList
    const getLeadStatuses = (lead: any): string[] => {
        // Access campaign data through the many-to-many relationship
        const campaignData = lead.campaigns?.[0]?.campaign;

        // Try to get process from various sources (same logic as backend ProcessResolutionService)
        let process = campaignData?.process
            || campaignData?.order?.process
            || campaignData?.cdo?.processes?.[0]
            || lead.cdo?.processes?.[0];

        if (process?.customStatuses && Array.isArray(process.customStatuses)) {
            return process.customStatuses;
        }
        return [];
    };

    // --- Column Reordering & Resizing ---
    const [draggedColKey, setDraggedColKey] = useState<string | null>(null);
    const resizingColRef = useRef<{ key: string, startX: number, startWidth: number } | null>(null);

    const handleDragStart = (e: React.DragEvent, col: ColumnDef) => {
        setDraggedColKey(col.key);
        e.dataTransfer.effectAllowed = 'move';
        // Optional: can set a drag image here if needed
    };

    const handleDragOver = (e: React.DragEvent, targetColKey: string) => {
        e.preventDefault();
        // If sorting, do not reorder? Usually orthogonal.
        if (!draggedColKey || draggedColKey === targetColKey) return;

        // Live reordering
        setColumns(prev => {
            const newCols = [...prev];
            const draggedIdx = newCols.findIndex(c => c.key === draggedColKey);
            const targetIdx = newCols.findIndex(c => c.key === targetColKey);

            if (draggedIdx !== -1 && targetIdx !== -1) {
                const [moved] = newCols.splice(draggedIdx, 1);
                newCols.splice(targetIdx, 0, moved);
                return newCols;
            }
            return prev;
        });
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDraggedColKey(null);
    };

    // Resizing Handlers - Define these first to reference in Start/End
    const handleResizeMove = useCallback((e: MouseEvent) => {
        if (!resizingColRef.current) return;
        const { key, startX, startWidth } = resizingColRef.current;
        const diff = e.clientX - startX;
        const newWidth = Math.max(60, startWidth + diff); // Minimum width 60px

        setColumns(prev => prev.map(col =>
            col.key === key ? { ...col, width: newWidth } : col
        ));
    }, []);

    const handleResizeEnd = useCallback(() => {
        resizingColRef.current = null;
        document.removeEventListener('mousemove', handleResizeMove);
        document.removeEventListener('mouseup', handleResizeEnd);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    }, [handleResizeMove]);

    const handleResizeStart = (e: React.MouseEvent, colKey: string, currentWidth: number) => {
        e.preventDefault();
        e.stopPropagation();
        resizingColRef.current = { key: colKey, startX: e.clientX, startWidth: currentWidth };

        document.addEventListener('mousemove', handleResizeMove);
        document.addEventListener('mouseup', handleResizeEnd);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    // handleImportSubmit désactivé - utiliser le wizard Production
    // const handleImportSubmit = async () => {
    //     if (!importFile) return;

    //     setIsImporting(true);
    //     try {
    //         const result = await api.importLeads(importFile, selectedCampaignId || undefined);

    //         if (result.success) {
    //             toast.success(`${result.imported} leads importés avec succès`);
    //             if (result.errors?.length > 0) {
    //                 toast.warning(`${result.errors.length} erreurs rencontrées`);
    //             }
    //             // Rafraîchir les données
    //             queryClient.invalidateQueries({ queryKey: ['leads'] });
    //             setIsImportModalOpen(false);
    //             setImportFile(null);
    //         } else {
    //             toast.error('Erreur lors de l\'import');
    //         }
    //     } catch (error) {
    //         console.error('Import error:', error);
    //         toast.error('Erreur lors de l\'import des leads');
    //     } finally {
    //         setIsImporting(false);
    //     }
    // };


    // --- Gestion des Leads (Create/Edit/Delete) ---

    const handleOpenCreateModal = () => {
        setEditingLead(null);
        setIsLeadModalOpen(true);
    };

    const handleOpenEditModal = (lead: ExtendedLead) => {
        setEditingLead(lead);
        setIsLeadModalOpen(true);
    };

    const handleLeadSubmit = async (data: CreateLeadRequest) => {
        setIsLeadSubmitting(true);
        try {
            if (editingLead) {
                await updateLead(editingLead.id, data);
                success("Lead modifié avec succès");
            } else {
                await createLead(data);
                success("Lead créé avec succès");
            }
            setIsLeadModalOpen(false);
            setEditingLead(null);
        } catch (error) {
            console.error("Erreur lead submit", error);
            showError("Une erreur est survenue lors de la sauvegarde.");
        } finally {
            setIsLeadSubmitting(false);
        }
    };

    const handleDeleteLead = async (id: string) => {
        setConfirmModal({
            isOpen: true,
            title: 'Supprimer le lead',
            message: 'Êtes-vous sûr de vouloir supprimer ce lead ? Cette action est irréversible.',
            variant: 'danger',
            onConfirm: async () => {
                try {
                    await deleteLeadsBulk([id]);
                    setSelectedLeads(prev => prev.filter(leadId => leadId !== id));
                    success("Lead supprimé avec succès");
                } catch (err) {
                    console.error("Erreur suppression", err);
                    showError("Erreur lors de la suppression.");
                } finally {
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
    };

    const handleBulkDelete = async () => {
        if (selectedLeads.length === 0) return;

        setConfirmModal({
            isOpen: true,
            title: 'Supprimer les leads sélectionnés',
            message: `Êtes-vous sûr de vouloir supprimer ${selectedLeads.length} lead${selectedLeads.length > 1 ? 's' : ''} ? Cette action est irréversible.`,
            variant: 'danger',
            onConfirm: async () => {
                setIsLeadSubmitting(true);
                try {
                    await deleteLeadsBulk(selectedLeads);
                    setSelectedLeads([]);
                    success(`${selectedLeads.length} leads supprimés avec succès.`);
                } catch (err) {
                    console.error("Erreur suppression en masse", err);
                    showError("Une erreur est survenue lors de la suppression en masse.");
                } finally {
                    setIsLeadSubmitting(false);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
    };

    const handleSingleStatusUpdate = async (lead: Lead, newStatus: string) => {
        const isStep2Trigger = phases[activePhaseIdx]?.triggerToNext === newStatus;

        if (isStep2Trigger) {
            const nextPhase = (phases.length > activePhaseIdx + 1) ? phases[activePhaseIdx + 1] : null;
            const phase2EntryStatus = nextPhase?.statuses?.find(s => s !== 'REJETE') || newStatus;

            try {
                await updateLead(lead.id, { status: phase2EntryStatus as any });
                success(`Lead transféré vers la phase suivante`);
                // Ouvre automatiquement la planification de RDV puisque c'est un transfert !
                setActionModalLead(lead);
                setActiveActionModal('schedule');
            } catch (error) {
                showError('Erreur lors du transfert.');
            }
            return;
        }

        try {
            await updateLead(lead.id, { status: newStatus as any });
            success("Statut mis à jour");
        } catch (err) {
            showError("Erreur lors de la mise à jour");
        }
    };

    const handleBulkStatusChange = async (status: string) => {
        if (selectedLeads.length === 0) return;

        const isStep2Trigger = phases[activePhaseIdx]?.triggerToNext === status;
        // Si c'est un transfert Phase 1→Phase 2, on envoie le premier statut de Phase 2 au backend
        const nextPhase = (isStep2Trigger && phases.length > activePhaseIdx + 1) ? phases[activePhaseIdx + 1] : null;
        const phase2EntryStatus = nextPhase?.statuses?.find(s => s !== 'REJETE') || status;
        const actualStatus = isStep2Trigger ? phase2EntryStatus : status;

        const confirmMsg = status === 'HORS_CIBLE'
            ? `Êtes-vous sûr de vouloir marquer ${selectedLeads.length} leads comme "Hors Cible" ? Ils seront exclus des vues standards.`
            : isStep2Trigger
                ? `Vous allez transférer ${selectedLeads.length} leads vers la phase suivante (${nextPhaseName}).\n\nIls recevront le statut "${phase2EntryStatus}".`
                : `Voulez-vous changer le statut de ${selectedLeads.length} leads vers "${status}" ?`;

        setConfirmModal({
            isOpen: true,
            title: 'Qualification en masse',
            message: confirmMsg,
            variant: status === 'HORS_CIBLE' ? 'warning' : 'info',
            confirmText: 'Confirmer la qualification',
            onConfirm: async () => {
                try {
                    await updateLeadsStatusBulk(selectedLeads, actualStatus);
                    success(`${selectedLeads.length} leads qualifiés avec succès.`);
                    setSelectedLeads([]);
                } catch (err) {
                    showError("Erreur lors de la qualification en masse.");
                } finally {
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                }
            }
        });
        setIsBulkStatusMenuOpen(false);
    };


    const toggleSelectAll = useCallback(() => {
        if (selectedLeads.length === processedLeads.length) {
            setSelectedLeads([]);
        } else {
            setSelectedLeads(processedLeads.map(l => l.id));
        }
    }, [selectedLeads.length, processedLeads]);

    const toggleSelectLead = useCallback((id: string) => {
        setSelectedLeads(prev =>
            prev.includes(id) ? prev.filter(leadId => leadId !== id) : [...prev, id]
        );
    }, []);

    // --- Dynamic Column Discovery (Fallback) ---

    useEffect(() => {
        if (leads && leads.length > 0) {
            const keys = LeadColumnManager.discoverKeysFromLeads(leads);
            if (keys.length > 0) {
                setDiscoveredCustomKeys(prev => {
                    const merged = Array.from(new Set([...prev, ...keys])).sort();
                    if (merged.length !== prev.length || merged.some((val, idx) => val !== prev[idx])) {
                        return merged;
                    }
                    return prev;
                });
            }
        } else if (leads && leads.length === 0 && !loading) {
            // Reset discovered keys if no leads are found in the current context
            setDiscoveredCustomKeys([]);
        }
    }, [leads, loading]);

    // handleExportCSV removed

    // --- Gestion du Tableur Avancé (Tri, Filtres, Edition Colonnes) ---


    // Save column settings to localStorage on change
    useEffect(() => {
        LeadTableService.saveColumnSettings(columns, selectedCampaignId);
    }, [columns, selectedCampaignId]);


    // Update columns when selected campaign changes or new keys are discovered
    useEffect(() => {
        setColumns(prev => {
            let baseColumns = [...prev];

            // Si pas de vue active, on peut vouloir rafraîchir complètement selon la campagne
            if (!activeView) {
                const campaign = campaigns.find(c => c.id === selectedCampaignId);
                baseColumns = LeadTableService.getColumnsForCampaign(campaign as CampaignType, []);
            }

            // Enrichir avec les découvertes dynamiques (sans écraser l'existant)
            const next = [...baseColumns];
            discoveredCustomKeys.forEach(key => {
                if (!next.some(c => c.key === key) && !LeadTableService.CORE_KEYS.includes(key)) {
                    next.push({
                        key: key,
                        label: LeadTableService.formatDiscoveryLabel(key),
                        visible: false
                    });
                }
            });

            // On ne déclenche un update que si le contenu change réellement
            if (JSON.stringify(next) === JSON.stringify(prev)) return prev;
            return next;
        });
    }, [selectedCampaignId, campaigns, discoveredCustomKeys, activeView]);

    const menuRef = useRef<HTMLDivElement>(null);
    const viewsMenuRef = useRef<HTMLDivElement>(null);
    const [isColumnSelectorOpen, setIsColumnSelectorOpen] = useState(false);
    const columnSelectorRef = useRef<HTMLDivElement>(null);

    // Fermeture du menu au clic extérieur
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setActiveMenu(null);
            }
            if (viewsMenuRef.current && !viewsMenuRef.current.contains(event.target as Node)) {
                setIsViewsMenuOpen(false);
            }
            if (columnSelectorRef.current && !columnSelectorRef.current.contains(event.target as Node)) {
                setIsColumnSelectorOpen(false);
            }
            if (bulkStatusMenuRef.current && !bulkStatusMenuRef.current.contains(event.target as Node)) {
                setIsBulkStatusMenuOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);


    // Inline rename feature removed in favor of direct sorting on header click
    // Enrichment Functions
    const enrichSingleLead = async (lead: ExtendedLead) => {
        if (enrichingLeadIds.has(lead.id)) return;

        setEnrichingLeadIds(prev => new Set(prev).add(lead.id));

        try {
            info(`Lancement de l'enrichissement IA pour ${lead.company}...`);

            const result = await api.enrichLeadFull(lead.id);
            if (result.success) {
                success(`✅ Enrichissement IA multi-sources lancé pour ${lead.company} !`);
            } else {
                error(`Erreur : ${result.message || "Impossible de démarrer l'enrichissement"}`);
            }

            // Rafraîchir les données
            queryClient.invalidateQueries({ queryKey: ['leads'] });

        } catch (err: any) {
            console.error(`Erreur enrichissement ${lead.company}:`, err);
            error(`Erreur lors de l'enrichissement de ${lead.company}: ${err.message}`);
        } finally {
            setEnrichingLeadIds(prev => {
                const newSet = new Set(prev);
                newSet.delete(lead.id);
                return newSet;
            });
        }
    };

    const handleBulkEnrich = async () => {
        if (selectedLeads.length === 0) return;

        setIsEnriching(true);
        const leadsToEnrich = selectedLeads;

        try {
            info(`Démarrage de l'enrichissement de ${leadsToEnrich.length} leads...`);

            let successCount = 0;
            let errorCount = 0;

            // Enrichir les leads un par un
            for (const leadId of leadsToEnrich) {
                try {
                    const result = await api.enrichLeadFull(leadId);
                    if (result.success) {
                        successCount++;
                    } else {
                        errorCount++;
                    }
                } catch (err) {
                    console.error(`Erreur enrichissement lead ${leadId}:`, err);
                    errorCount++;
                }
            }

            // Toast de résultats détaillés
            success(`✅ Enrichissement IA multi-sources lancé pour ${successCount} leads ! Les données s'actualiseront en arrière-plan.`);
            if (errorCount > 0) {
                error(`❌ Échec du lancement de l'enrichissement pour ${errorCount} leads.`);
            }

            // Rafraîchir les données
            queryClient.invalidateQueries({ queryKey: ['leads'] });

        } catch (err: any) {
            console.error('Erreur enrichissement groupé:', err);
            error(`Erreur lors de l'enrichissement groupé: ${err.message}`);
        } finally {
            setIsEnriching(false);
            setSelectedLeads([]);
        }
    };


    const handleApplyView = (view: View) => {
        try {
            const config = typeof view.configuration === 'string' ? JSON.parse(view.configuration) : view.configuration;

            if (config.columns) setColumns(config.columns);
            if (config.filters) setFilters(config.filters);
            if (config.sortConfig) setSortConfig(config.sortConfig);
            if (config.pageSize) setPageSize(config.pageSize);
            if (config.selectedCampaignId) {
                // Vérifier que la campagne sélectionnée n'est pas archivée
                const selectedCampaign = campaigns.find(c => c.id === config.selectedCampaignId);
                if (selectedCampaign && selectedCampaign.status !== 'ARCHIVED') {
                    setSelectedCampaignId(config.selectedCampaignId);
                } else {
                    // Si la campagne est archivée ou n'existe plus, utiliser "all"
                    setSelectedCampaignId('all');
                }
            }

            setActiveView(view);
            setIsViewsMenuOpen(false);
        } catch (err) {
            console.error("Erreur application de vue", err);
            showError("Erreur lors de l'application de la vue.");
        }
    };

    const handleSaveView = async () => {
        if (!newViewName.trim()) {
            showError("Veuillez entrer un nom pour la vue.");
            return;
        }

        const configuration = {
            columns,
            filters,
            sortConfig,
            pageSize,
            selectedCampaignId
        };

        try {
            if (editingView) {
                await updateView(editingView.id, {
                    name: newViewName,
                    configuration,
                    isPublic: isPublicView
                });
                success("Vue mise à jour avec succès");
            } else {
                await createView({
                    name: newViewName,
                    configuration,
                    isPublic: isPublicView
                });
                success("Vue créée avec succès");
            }
            setIsSaveViewModalOpen(false);
            setNewViewName('');
            setIsPublicView(false);
            setEditingView(null);
        } catch (err) {
            console.error("Failed to save view", err);
            showError("Erreur lors de la sauvegarde de la vue.");
        }
    };

    return (
        <>
            <PageHeader
                left={
                    <div className="flex items-center gap-3">
                        <Database size={16} className="text-primary-600 dark:text-primary-400" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                {getWorkflowTerm(selectedCampaign?.process?.type).pipelineLabel}
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                                Pilotage des flux de données.
                            </p>
                        </div>
                    </div>
                }
                right={
                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <FileSpreadsheet size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <select
                                value={selectedCampaignId}
                                onChange={(e) => setSelectedCampaignId(e.target.value)}
                                className="pl-8 pr-7 py-1.5 bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:ring-1 focus:ring-primary-500 outline-none cursor-pointer w-48 appearance-none h-8 transition-all"
                            >
                                {!selectedCampaignId && <option value="">Choisir une campagne</option>}
                                {availableCampaigns.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                            <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        </div>
                    </div>
                }
            />


            <div className="relative flex-1 bg-slate-50 dark:bg-[#020617]">
                <div className="sticky top-0 z-20 bg-white/80 dark:bg-[#020617]/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/50">
                    <div className="max-w-7xl mx-auto px-4">
                        {/* Onglets des Phases de Production */}
                        {phases.length > 0 && (
                            <div className="flex items-center gap-1 border-b border-transparent">
                                {phases.map((phase, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => {
                                            setActivePhaseIdx(idx);
                                            setCurrentPage(1);
                                        }}
                                        className={`px-3 py-2.5 text-[11px] font-bold transition-all relative ${activePhaseIdx === idx
                                            ? 'text-primary-600 dark:text-primary-400 border-b-2 border-primary-600 dark:border-primary-400'
                                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                            }`}
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <span className={`flex items-center justify-center min-w-4 h-4 px-1 rounded-sm text-[9px] font-black ${activePhaseIdx === idx ? 'bg-primary-600 text-white shadow-sm' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                                }`}>
                                                {phaseCounts[idx] ?? 0}
                                            </span>
                                            {phase.name.toUpperCase()}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Content */}
                <div className="max-w-7xl mx-auto px-4 pt-4 pb-8 space-y-4">

                    <Card noPadding className="overflow-hidden shadow-sm border-slate-200/60 dark:border-slate-800">
                        <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-2 justify-between bg-slate-50/50 dark:bg-slate-900/50 transition-colors">

                            <div className="relative max-w-sm w-full">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={14} />
                                <input
                                    type="text"
                                    placeholder="Recherche dans le fichier..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-900 dark:text-slate-200 focus:ring-1 focus:ring-primary-500 transition-colors outline-none h-8"
                                />
                            </div>
                            <div className="flex gap-2">
                                {selectedLeads.length > 0 && (
                                    <div className="flex gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={handleBulkEnrich}
                                            className="text-purple-600 border-purple-200 hover:bg-purple-50 dark:border-purple-900/50 dark:hover:bg-purple-900/20 h-8 text-[11px] px-2"
                                            disabled={isEnriching}
                                        >
                                            {isEnriching ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Zap size={14} className="mr-1.5" />} Enrichir ({selectedLeads.length})
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setTaskBulkLeadIds(selectedLeads);
                                                setTaskInitialLeadId(undefined);
                                                setIsTaskDrawerOpen(true);
                                            }}
                                            className="text-primary-600 border-primary-200 hover:bg-primary-50 dark:border-primary-900/50 dark:hover:bg-primary-900/20 h-8 text-[11px] px-2"
                                        >
                                            <CheckCircle2 size={14} className="mr-1.5" /> Créer tâche ({selectedLeads.length})
                                        </Button>
                                        <Button variant="outline" size="sm" onClick={handleBulkDelete} className="text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20 h-8 text-[11px] px-2">
                                            <Trash2 size={14} className="mr-1.5" /> Supprimer ({selectedLeads.length})
                                        </Button>
                                        <div className="relative" ref={bulkStatusMenuRef}>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setIsBulkStatusMenuOpen(prev => !prev)}
                                                className="text-primary-600 border-primary-200 hover:bg-primary-50 dark:border-primary-900/50 dark:hover:bg-primary-900/20 h-8 text-[11px] px-2"
                                            >
                                                <CheckCircle2 size={14} className="mr-1.5" /> Qualifier ({selectedLeads.length})
                                            </Button>
                                            {isBulkStatusMenuOpen && (
                                                <div className="absolute left-0 mt-1 w-48 bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-slate-200 dark:border-slate-800 z-50 py-1">
                                                    <p className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Changer le statut</p>
                                                    {/* Statut de transition (Phase suivante) */}
                                                    {phases[activePhaseIdx]?.triggerToNext && (
                                                        <button
                                                            onClick={() => handleBulkStatusChange(phases[activePhaseIdx]!.triggerToNext!)}
                                                            className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-between gap-2"
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                                                <span className="font-medium text-green-600 dark:text-green-400">{phases[activePhaseIdx]?.triggerToNext}</span>
                                                            </div>
                                                            <span className="text-[9px] bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-1 rounded uppercase font-bold">Phase suivante</span>
                                                        </button>
                                                    )}

                                                    {/* Autres statuts dédoublonnés */}
                                                    {activeStatuses?.filter(s => s !== 'HORS_CIBLE' && s !== phases[activePhaseIdx]?.triggerToNext).map(status => (
                                                        <button
                                                            key={status}
                                                            onClick={() => handleBulkStatusChange(status)}
                                                            className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-2"
                                                        >
                                                            <div className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                                                            {status}
                                                        </button>
                                                    ))}
                                                    <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                                                    <button
                                                        onClick={() => handleBulkStatusChange('HORS_CIBLE')}
                                                        className="w-full text-left px-3 py-1.5 text-[11px] text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors flex items-center gap-2"
                                                    >
                                                        <Ban size={12} /> Hors Cible / Exclure
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <SolarBatchBar
                                            selectedIds={selectedLeads}
                                            onDone={() => {
                                                fetchLeads();
                                                queryClient.invalidateQueries({ queryKey: ['leads'] });
                                            }}
                                        />
                                    </div>
                                )}


                                <div className="relative" ref={viewsMenuRef}>
                                    <Button variant="secondary" size="sm" onClick={() => setIsViewsMenuOpen(prev => !prev)} className="h-8 text-[11px] px-2">
                                        <ViewIcon size={14} className="mr-1.5" /> {activeView ? activeView.name : 'Vues'}
                                    </Button>
                                    {isViewsMenuOpen && (
                                        <div className="absolute right-0 mt-1 w-64 bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-slate-200 dark:border-slate-800 z-50">
                                            <div className="p-1.5">
                                                <div className="flex justify-between items-center p-1.5">
                                                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Vues de tableau</p>
                                                    <Button size="sm" onClick={() => { setIsSaveViewModalOpen(true); setEditingView(null); setNewViewName(''); setIsPublicView(false); }} className="h-6 text-[10px] px-2">
                                                        <Save size={12} className="mr-1" /> Enregistrer vue
                                                    </Button>
                                                </div>
                                                <div className="mt-1 space-y-0.5">
                                                    <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 py-1">Mes Vues</p>
                                                    {views.filter(v => v.userId === currentUser?.id).map(view => (
                                                        <div key={view.id} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 group">
                                                            <button className="text-[11px] text-left flex-grow font-medium text-slate-700 dark:text-slate-300" onClick={() => handleApplyView(view)}>{view.name}</button>
                                                            <div className="hidden group-hover:flex items-center gap-0.5">
                                                                <button onClick={() => { setEditingView(view); setIsSaveViewModalOpen(true); setNewViewName(view.name); setIsPublicView(view.isPublic); }} className="p-1 text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 rounded transition-colors"><Edit2 size={12} /></button>
                                                                <button onClick={() => deleteViewHook(view.id)} className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"><Trash2 size={12} /></button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                    <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 py-1 mt-1">Vues Publiques</p>
                                                    {views.filter(v => v.isPublic && v.userId !== currentUser?.id).map(view => (
                                                        <div key={view.id} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 group">
                                                            <button className="text-[11px] text-left flex-grow font-medium text-slate-700 dark:text-slate-300" onClick={() => handleApplyView(view)}>{view.name}</button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="relative" ref={columnSelectorRef}>
                                    <Button variant="secondary" size="sm" onClick={() => setIsColumnSelectorOpen(prev => !prev)} className="h-8 text-[11px] px-2">
                                        <Columns size={14} className="mr-1.5" /> Colonnes
                                    </Button>
                                    {isColumnSelectorOpen && (
                                        <div className="absolute right-0 mt-1 w-52 bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-slate-200 dark:border-slate-800 z-50">
                                            <div className="p-1.5 overflow-visible">
                                                <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2 pt-1">Afficher les colonnes</p>
                                                <p className="text-[9px] text-slate-400 dark:text-slate-500 px-2 pb-1.5">Glissez pour réorganiser</p>

                                                <div className="flex gap-1 mb-2 px-2">
                                                    <button
                                                        onClick={() => setColumns(prev => prev.map(c => ({ ...c, visible: true })))}
                                                        className="h-6 text-[9px] font-bold flex-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:text-primary-600 transition-colors border border-transparent hover:border-primary-200 dark:hover:border-primary-800"
                                                    >
                                                        Tout cocher
                                                    </button>
                                                    <button
                                                        onClick={() => setColumns(prev => prev.map(c => ({ ...c, visible: false })))}
                                                        className="h-6 text-[9px] font-bold flex-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-transparent"
                                                    >
                                                        Tout décocher
                                                    </button>
                                                </div>

                                                <div className="max-h-64 overflow-y-auto space-y-0.5">
                                                    {columns.map((col, index) => (
                                                        <div
                                                            key={col.key}
                                                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-grab ${draggedColKey === col.key ? 'opacity-50 bg-primary-100 dark:bg-primary-900/30' : ''}`}
                                                            draggable
                                                            onDragStart={(e) => handleDragStart(e, col)}
                                                            onDragOver={(e) => handleDragOver(e, col.key)}
                                                            onDrop={handleDrop}
                                                            onDragEnd={() => setDraggedColKey(null)}
                                                        >
                                                            <GripVertical size={12} className="text-slate-400 dark:text-slate-500 flex-shrink-0" />
                                                            <input
                                                                type="checkbox"
                                                                checked={col.visible}
                                                                onChange={() => {
                                                                    setColumns(prev =>
                                                                        prev.map(c =>
                                                                            c.key === col.key ? { ...c, visible: !c.visible } : c
                                                                        )
                                                                    );
                                                                }}
                                                                className="rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-primary-600 focus:ring-primary-500"
                                                            />
                                                            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex-1 truncate">{col.label}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Tableau Avancé */}
                        <div className="w-full overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700 transition-all duration-300">

                            <table className="w-full text-xs text-left text-slate-500 dark:text-slate-400">
                                <thead className="text-xs text-slate-500 dark:text-slate-400 uppercase bg-slate-100/50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                                    <tr>
                                        <th className="p-2 w-4">
                                            <input
                                                type="checkbox"
                                                checked={processedLeads.length > 0 && selectedLeads.length === processedLeads.length}
                                                onChange={toggleSelectAll}
                                                className="rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-primary-600 focus:ring-primary-500 focus:ring-offset-white dark:focus:ring-offset-slate-900 cursor-pointer"
                                            />
                                        </th>
                                        {localizedColumns.filter(c => c.visible).map((col) => (
                                            <th
                                                key={col.key}
                                                className={`px-3 py-2 relative group select-none whitespace-nowrap cursor-grab font-bold tracking-wider ${draggedColKey === col.key ? 'opacity-50 bg-primary-100 dark:bg-primary-900/30' : ''}`}
                                                style={{ width: col.width, minWidth: col.width }}
                                                draggable
                                                onDragStart={(e) => handleDragStart(e, col)}
                                                onDragOver={(e) => handleDragOver(e, col.key)}
                                                onDrop={handleDrop}
                                                onDragEnd={() => setDraggedColKey(null)}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    {/* Titre Clickable pour le Tri */}
                                                    <div
                                                        className="flex items-center gap-1 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700/50 px-1 -ml-1 rounded transition-colors flex-grow overflow-hidden"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (sortConfig.key === col.key) {
                                                                if (sortConfig.direction === 'asc') {
                                                                    setSortConfig({ key: col.key as any, direction: 'desc' });
                                                                } else {
                                                                    setSortConfig({ key: null as any, direction: 'asc' });
                                                                }
                                                            } else {
                                                                setSortConfig({ key: col.key as any, direction: 'asc' });
                                                            }
                                                        }}
                                                        title="Cliquez pour trier (Asc, Desc, Aucun)"
                                                    >
                                                        <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white uppercase tracking-wider truncate">
                                                            {col.label}
                                                        </span>
                                                        <div className="flex items-center ml-1 flex-shrink-0">
                                                            {sortConfig.key === col.key ? (
                                                                sortConfig.direction === 'asc' ? (
                                                                    <ArrowUp size={12} strokeWidth={3} className="text-emerald-500" />
                                                                ) : (
                                                                    <ArrowDown size={12} strokeWidth={3} className="text-red-500" />
                                                                )
                                                            ) : (
                                                                <ArrowUpDown size={12} className="opacity-0 group-hover:opacity-40 text-slate-400 transition-opacity" />
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Filtre / Indicateurs */}
                                                    <div className="flex items-center gap-1 flex-shrink-0">
                                                        {(() => {
                                                            const filterValue = filters[col.key] as any;
                                                            const hasFilter = Array.isArray(filterValue)
                                                                ? filterValue.length > 0
                                                                : filterValue != null && filterValue !== '' && filterValue !== 0;

                                                            return hasFilter ? (
                                                                <span className="inline-flex items-center justify-center w-5 h-5 text-primary-600 dark:text-primary-400 bg-primary-100 dark:bg-primary-900/30 rounded-full" title={`Filtre: ${Array.isArray(filterValue) ? filterValue.join(', ') : filterValue}`}>
                                                                    <Filter size={10} />
                                                                </span>
                                                            ) : null;
                                                        })()}

                                                        {/* Bouton Menu */}
                                                        <button
                                                            onMouseDown={(e) => {
                                                                e.stopPropagation();
                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                if (activeMenu === col.key) {
                                                                    setActiveMenu(null);
                                                                } else {
                                                                    setMenuPosition({ top: rect.bottom + window.scrollY, left: rect.right - 208 + window.scrollX });
                                                                    setActiveMenu(col.key as string);
                                                                }
                                                            }}
                                                            className={`p-1 rounded transition-all duration-200 ${activeMenu === col.key ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 opacity-100' : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500 opacity-0 group-hover:opacity-100'}`}
                                                        >
                                                            <ChevronDown size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                                {activeMenu === col.key && menuPosition && createPortal(
                                                    <div
                                                        ref={menuRef}
                                                        className="fixed w-52 bg-white dark:bg-slate-900 rounded-lg shadow-xl border border-slate-200 dark:border-slate-800 z-[9999] overflow-hidden animate-fadeIn"
                                                        style={{
                                                            top: `${menuPosition.top - window.scrollY}px`,
                                                            left: `${menuPosition.left - window.scrollX}px`,
                                                        }}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="p-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Options de colonne</span>
                                                            <button onClick={() => setActiveMenu(null)} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={12} /></button>
                                                        </div>
                                                        <div className="p-2 space-y-2.5">
                                                            {/* Section Tri */}
                                                            <div>
                                                                <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                                                                    <ArrowUpDown size={10} className="text-primary-500" /> Tri Sélectif
                                                                </div>
                                                                <div className="grid grid-cols-2 gap-1.5">
                                                                    <button
                                                                        onClick={() => { setSortConfig({ key: col.key as any, direction: 'asc' }); setActiveMenu(null); }}
                                                                        className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] font-bold transition-colors border ${sortConfig.key === col.key && sortConfig.direction === 'asc' ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border-primary-200 dark:border-primary-800' : 'bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 transition-colors'}`}
                                                                    >
                                                                        <ArrowUp size={10} /> Ascendant
                                                                    </button>
                                                                    <button
                                                                        onClick={() => { setSortConfig({ key: col.key as any, direction: 'desc' }); setActiveMenu(null); }}
                                                                        className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[10px] font-bold transition-colors border ${sortConfig.key === col.key && sortConfig.direction === 'desc' ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border-primary-200 dark:border-primary-800' : 'bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 transition-colors'}`}
                                                                    >
                                                                        <ArrowDown size={10} /> Descendant
                                                                    </button>
                                                                </div>
                                                                {sortConfig.key === col.key && (
                                                                    <button
                                                                        onClick={() => { setSortConfig({ key: null as any, direction: 'asc' }); setActiveMenu(null); }}
                                                                        className="w-full mt-1.5 py-1 rounded text-[9px] font-medium text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors flex items-center justify-center gap-1"
                                                                    >
                                                                        <X size={10} /> Désactiver le tri
                                                                    </button>
                                                                )}
                                                            </div>
                                                            <div className="h-px bg-slate-100 dark:bg-slate-800 my-1"></div>
                                                            {/* Section Filtre */}
                                                            <div>
                                                                <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                                                                    <Filter size={10} className="text-primary-500" /> Filtre
                                                                </div>
                                                                {filterOptionsQuery.isLoading ? (
                                                                    <div className="py-3 text-center text-[10px] text-slate-500">Chargement…</div>
                                                                ) : (
                                                                    <>
                                                                        <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded mb-2">
                                                                            {filterOptions.length === 0 ? (
                                                                                <div className="py-2 px-2 text-[10px] text-slate-500">Aucune valeur</div>
                                                                            ) : (
                                                                                <>
                                                                                    {(() => {
                                                                                        const allValues = filterOptions.map(opt => opt.value);
                                                                                        const selectedForCol = filters[col.key] === undefined
                                                                                            ? allValues
                                                                                            : (Array.isArray(filters[col.key]) ? (filters[col.key] as string[]) : (filters[col.key] ? [String(filters[col.key])] : []));
                                                                                        const isAllSelected = filters[col.key] === undefined || (allValues.length > 0 && allValues.every(val => selectedForCol.includes(val)));
                                                                                        return (
                                                                                            <>
                                                                                                <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-[10px] border-b border-slate-100 dark:border-slate-800 mb-1 sticky top-0 bg-white dark:bg-slate-900 z-10">
                                                                                                    <input
                                                                                                        type="checkbox"
                                                                                                        checked={isAllSelected}
                                                                                                        onChange={() => {
                                                                                                            if (isAllSelected) {
                                                                                                                setFiltersAndResetPage(prev => ({ ...prev, [col.key]: [] }));
                                                                                                            } else {
                                                                                                                setFiltersAndResetPage(prev => {
                                                                                                                    const n = { ...prev };
                                                                                                                    delete n[col.key];
                                                                                                                    return n;
                                                                                                                });
                                                                                                            }
                                                                                                        }}
                                                                                                        className="rounded border-slate-300 text-primary-600"
                                                                                                    />
                                                                                                    <span className="font-bold flex-1">Tout sélectionner</span>
                                                                                                </label>
                                                                                                {filterOptions.map((opt) => {
                                                                                                    const checked = selectedForCol.includes(opt.value);
                                                                                                    return (
                                                                                                        <label
                                                                                                            key={opt.value || '(vide)'}
                                                                                                            className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-[10px]"
                                                                                                        >
                                                                                                            <input
                                                                                                                type="checkbox"
                                                                                                                checked={checked}
                                                                                                                onChange={() => {
                                                                                                                    const next = checked
                                                                                                                        ? selectedForCol.filter((v) => v !== opt.value)
                                                                                                                        : [...selectedForCol, opt.value];
                                                                                                                    setFiltersAndResetPage(prev => {
                                                                                                                        const n = { ...prev };
                                                                                                                        const isCurrentExhaustive = allValues.length > 0 && allValues.every(v => next.includes(v));
                                                                                                                        if (isCurrentExhaustive) {
                                                                                                                            delete n[col.key];
                                                                                                                        } else {
                                                                                                                            n[col.key] = next;
                                                                                                                        }
                                                                                                                        return n;
                                                                                                                    });
                                                                                                                }}
                                                                                                                className="rounded border-slate-300 text-primary-600"
                                                                                                            />
                                                                                                            <span className="flex-1 truncate" title={opt.value || '(vide)'}>{opt.value || '(vide)'}</span>
                                                                                                            <span className="text-slate-400 tabular-nums">({opt.count})</span>
                                                                                                        </label>
                                                                                                    );
                                                                                                })}
                                                                                            </>
                                                                                        );
                                                                                    })()}
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                        <div className="flex gap-1">
                                                                            <Button size="sm" className="h-6 flex-1 text-[9px] font-bold" onClick={() => setActiveMenu(null)}>Appliquer</Button>
                                                                            {((Array.isArray(filters[col.key]) ? (filters[col.key] as string[]).length : Number(filters[col.key] || 0)) > 0) && (
                                                                                <Button variant="ghost" size="sm" className="h-6 px-2 text-[9px] font-bold text-red-500" onClick={() => { setFiltersAndResetPage(prev => { const n = { ...prev }; delete n[col.key]; return n; }); setActiveMenu(null); }}>Vider</Button>
                                                                            )}
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>,
                                                    document.body
                                                )}
                                                <div
                                                    className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary-500 transition-colors z-10"
                                                    onMouseDown={(e) => handleResizeStart(e, col.key as string, col.width || 150)}
                                                />
                                            </th>
                                        ))}
                                        <th className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-slate-100/50 dark:bg-slate-800/90 z-10 backdrop-blur-sm shadow-l-md text-[10px] font-bold tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={columns.filter(c => c.visible).length + 2} className="px-3 py-12 text-center">
                                                <div className="flex flex-col items-center justify-center">
                                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mb-4"></div>
                                                    <span className="text-sm text-slate-400">Chargement des données...</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={columns.filter(c => c.visible).length + 2} className="px-3 py-12 text-center">
                                                <div className="flex flex-col items-center justify-center">
                                                    <div className="p-3 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full mb-4">
                                                        <Database size={24} />
                                                    </div>
                                                    <p className="text-red-500 text-sm font-medium mb-3">{error}</p>
                                                    <Button size="sm" onClick={() => fetchLeads()} className="h-9 px-4">Réessayer</Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : processedLeads.length > 0 ? (
                                        processedLeads.map((lead) => (
                                            <LeadTableRow
                                                key={lead.id}
                                                lead={lead}
                                                columns={localizedColumns}
                                                isSelected={selectedLeads.includes(lead.id)}
                                                toggleSelect={toggleSelectLead}
                                                activePhaseIdx={activePhaseIdx}
                                                phases={phases}
                                                currentUser={currentUser}
                                                updateLead={updateLead}
                                                handleViewLead={handleViewLead}
                                                onAction={(lead: any, type: string) => {
                                                    if (type === 'enrich') {
                                                        enrichSingleLead(lead);
                                                    } else {
                                                        setActionModalLead(lead);
                                                        setActiveActionModal(type as any);
                                                    }
                                                }}
                                                isTriggerStatusForLead={isTriggerStatusForLead}
                                                isStep2TriggerForLead={isStep2TriggerForLead}
                                                getLeadStatuses={getLeadStatuses}
                                                nextPhaseName={nextPhaseName}
                                                setConfirmModal={setConfirmModal}
                                                getCdoIdForLead={getCdoIdForLead}
                                                setUrCreatedNotification={setUrCreatedNotification}
                                                setActionModalLead={setActionModalLead}
                                                setActiveActionModal={setActiveActionModal}
                                                success={success}
                                                showError={showError}
                                                enrichingLeadIds={enrichingLeadIds}
                                            />
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={columns.filter(c => c.visible).length + 2} className="px-3 py-20 text-center">
                                                <div className="flex flex-col items-center justify-center max-w-md mx-auto py-10">
                                                    <div className="relative mb-6">
                                                        <div className="w-20 h-20 bg-primary-50 dark:bg-primary-900/10 rounded-full flex items-center justify-center animate-pulse">
                                                            <Search size={40} className="text-primary-600/30 dark:text-primary-400/30" />
                                                        </div>
                                                        <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-white dark:bg-slate-900 rounded-lg shadow-sm flex items-center justify-center border border-slate-100 dark:border-slate-800">
                                                            <Filter size={16} className="text-primary-600" />
                                                        </div>
                                                    </div>
                                                    <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2 uppercase tracking-tight">Aucun lead trouvé</h3>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-8 px-6 leading-relaxed font-medium">
                                                        Votre recherche ou vos filtres actuels ne retournent aucun résultat.
                                                        Vérifiez vos critères ou essayez une autre campagne.
                                                    </p>
                                                    <div className="flex flex-wrap items-center justify-center gap-3">
                                                        {Object.keys(filters).length > 0 && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => { setFilters({}); setCurrentPage(1); }}
                                                                className="h-9 text-[11px] px-4 font-black border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all uppercase tracking-wider"
                                                            >
                                                                Vider les filtres
                                                            </Button>
                                                        )}
                                                        {selectedCampaignId && selectedCampaignId !== 'all' && (
                                                            <Button
                                                                variant="primary"
                                                                size="sm"
                                                                onClick={() => setSelectedCampaignId('all')}
                                                                className="h-9 text-[11px] px-4 font-black bg-primary-600 hover:bg-primary-700 shadow-md shadow-primary-600/20 active:scale-95 transition-all uppercase tracking-wider"
                                                            >
                                                                Toutes les campagnes
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/50 dark:bg-slate-900/30 transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <span className="text-slate-400">Afficher</span>
                                    <select
                                        value={pageSize}
                                        onChange={(e) => {
                                            setPageSize(Number(e.target.value));
                                            setCurrentPage(1);
                                        }}
                                        className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-1.5 py-0.5 text-[10px] outline-none focus:ring-1 focus:ring-primary-500"
                                    >
                                        <option value={10}>10</option>
                                        <option value={20}>20</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                    </select>
                                    <span className="text-slate-400">pistes</span>
                                </div>
                                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                                <span>
                                    Affichage de <span className="font-medium text-slate-700 dark:text-slate-300">{(page - 1) * limit + 1}</span> à <span className="font-medium text-slate-700 dark:text-slate-300">{Math.min(page * limit, total)}</span> sur <span className="font-medium text-slate-700 dark:text-slate-300">{total}</span> résultats
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1 || loading}
                                    onClick={() => setCurrentPage(1)}
                                    className="h-6 px-1.5 min-w-[32px] text-[10px]"
                                    title="Première page"
                                >
                                    <ChevronsLeft size={14} />
                                </Button>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1 || loading}
                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                    className="h-6 px-2 text-[10px]"
                                >
                                    Précédent
                                </Button>

                                <div className="flex items-center gap-0.5 mx-1">
                                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                        // Simple page list logic: show pages around current page
                                        let pageNum = page;
                                        if (totalPages <= 5) {
                                            pageNum = i + 1;
                                        } else if (page <= 3) {
                                            pageNum = i + 1;
                                        } else if (page >= totalPages - 2) {
                                            pageNum = totalPages - 4 + i;
                                        } else {
                                            pageNum = page - 2 + i;
                                        }

                                        return (
                                            <button
                                                key={pageNum}
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`w-6 h-6 rounded flex items-center justify-center text-[10px] transition-all ${page === pageNum
                                                    ? 'bg-primary-600 text-white font-bold shadow-sm shadow-primary-200 dark:shadow-none'
                                                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                            >
                                                {pageNum}
                                            </button>
                                        );
                                    })}
                                </div>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= totalPages || loading}
                                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                    className="h-6 px-2 text-[10px]"
                                >
                                    Suivant
                                </Button>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= totalPages || loading}
                                    onClick={() => setCurrentPage(totalPages)}
                                    className="h-6 px-1.5 min-w-[32px] text-[10px]"
                                    title="Dernière page"
                                >
                                    <ChevronsRight size={14} />
                                </Button>
                            </div>
                        </div>
                    </Card>

                    {/* MODAL IMPORT REMOVED */}

                    {
                        isSaveViewModalOpen && createPortal(
                            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setIsSaveViewModalOpen(false)}></div>
                                <div className="relative bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-sm">
                                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{editingView ? 'Modifier la vue' : 'Enregistrer la vue'}</h3>
                                    </div>
                                    <div className="p-4 space-y-3">
                                        <input
                                            type="text"
                                            placeholder="Nom de la vue"
                                            value={newViewName}
                                            onChange={(e) => setNewViewName(e.target.value)}
                                            className="w-full px-3 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md outline-none focus:ring-1 focus:ring-primary-500"
                                        />
                                        <label className="flex items-center gap-2">
                                            <input type="checkbox" checked={isPublicView} onChange={(e) => setIsPublicView(e.target.checked)} className="rounded border-slate-300 dark:border-slate-600 scale-90" />
                                            <span className="text-[11px] text-slate-700 dark:text-slate-300">Vue publique (accessible à tous)</span>
                                        </label>
                                        <div className="flex justify-end gap-2 mt-4">
                                            <Button variant="ghost" size="sm" onClick={() => setIsSaveViewModalOpen(false)} className="h-7 text-[11px] px-3 text-slate-500">Annuler</Button>
                                            <Button size="sm" onClick={handleSaveView} className="h-7 text-[11px] px-3">{editingView ? 'Mettre à jour' : 'Enregistrer'}</Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            , document.body)
                    }

                    <TaskDrawer
                        isOpen={isTaskDrawerOpen}
                        onClose={() => setIsTaskDrawerOpen(false)}
                        initialLeadId={taskInitialLeadId}
                        bulkLeadIds={taskBulkLeadIds}
                        onSuccess={() => {
                            setSelectedLeads([]);
                        }}
                    />

                    <LeadDetailsDrawer
                        isOpen={isDetailsDrawerOpen}
                        onClose={() => setIsDetailsDrawerOpen(false)}
                        lead={viewingLead as any}
                        onLeadUpdate={() => {
                            // Rafraîchissement global des données TanStack Query
                            queryClient.invalidateQueries({ queryKey: ['leads'] });
                            queryClient.invalidateQueries({ queryKey: ['leads-count'] });
                            queryClient.invalidateQueries({ queryKey: ['lead-filter-options'] });
                        }}
                        onLeadDelete={() => {
                            queryClient.invalidateQueries({ queryKey: ['leads'] });
                            setIsDetailsDrawerOpen(false);
                            setViewingLead(null);
                        }}
                        availableStatuses={[...(activeStatuses || []), ...(phases[activePhaseIdx]?.triggerToNext ? [phases[activePhaseIdx]!.triggerToNext!] : [])]}
                    />





                    {/* MODAL LEAD (CREATE/EDIT) */}
                    <LeadModal
                        isOpen={isLeadModalOpen}
                        onClose={() => setIsLeadModalOpen(false)}
                        onSubmit={handleLeadSubmit}
                        initialData={editingLead || undefined}
                        isEditing={!!editingLead}
                        isLoading={isLeadSubmitting}
                        statuses={editingLead ? getLeadStatuses(editingLead) : (selectedCampaignId !== 'all' ? getLeadStatuses({ campaign: campaigns.find(c => c.id === selectedCampaignId) }) : undefined)}
                    />

                    {/* CONFIRM MODAL (DELETE / WARNING) */}
                    <ConfirmModal
                        isOpen={confirmModal.isOpen}
                        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                        onConfirm={confirmModal.onConfirm}
                        title={confirmModal.title}
                        message={confirmModal.message}
                        variant={confirmModal.variant}
                        confirmText={confirmModal.confirmText || (confirmModal.variant === 'warning' ? 'Confirmer' : confirmModal.variant === 'danger' ? 'Supprimer' : 'Confirmer')}
                        cancelText="Annuler"
                        extraActionText={confirmModal.extraActionText}
                        onExtraAction={confirmModal.onExtraAction}
                    />

                    {/* UR CREATED NOTIFICATION */}
                    {
                        urCreatedNotification && (
                            <div className="fixed bottom-4 right-4 z-50 animate-fadeIn">
                                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-primary-200 dark:border-primary-800 p-3 max-w-sm">
                                    <div className="flex items-start gap-2.5">
                                        <div className="p-1.5 bg-primary-100 dark:bg-primary-900/30 rounded-lg">
                                            <CheckCircle2 size={16} className="text-primary-600" />
                                        </div>
                                        <div className="flex-1">
                                            <h4 className="font-bold text-xs text-slate-900 dark:text-white">Unité de Résultat créée</h4>
                                            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-tight">
                                                Le dossier <strong>{urCreatedNotification.leadCompany}</strong> a été déplacé vers la Salle de Contrôle.
                                            </p>
                                            <div className="flex gap-2 mt-2.5">
                                                <Button
                                                    size="sm"
                                                    onClick={() => navigate(`/dossiers${urCreatedNotification.cdoId ? `?cdoId=${urCreatedNotification.cdoId}` : ''}`)}
                                                    className="bg-primary-600 hover:bg-primary-700 text-white h-6 text-[10px] px-2.5"
                                                >
                                                    Consulter
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => setUrCreatedNotification(null)}
                                                    className="h-6 text-[10px] px-2.5 text-slate-500"
                                                >
                                                    Plus tard
                                                </Button>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => setUrCreatedNotification(null)}
                                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )
                    }
                </div>
            </div>

            {/* AI Copilot Sidebar */}
            <CopilotSidebar
                isOpen={isCopilotOpen}
                onClose={() => setIsCopilotOpen(false)}
                selectedLeadsData={leads.filter((l) => selectedLeads.includes(l.id))}
                onEnrichSuccess={(updatedLead) => {
                    fetchLeads(); // Rafraîchir la liste après enregistrement
                }}
            />
            {/* Quick Actions Modals */}
            {actionModalLead && activeActionModal === 'email' && (
                <ActionEmailModal
                    isOpen={true}
                    onClose={() => { setActiveActionModal(null); setActionModalLead(null); }}
                    lead={actionModalLead!}
                    onSuccess={() => { fetchLeads(); }}
                />
            )}
            {actionModalLead && activeActionModal === 'sms' && (
                <ActionSmsModal
                    isOpen={true}
                    onClose={() => { setActiveActionModal(null); setActionModalLead(null); }}
                    lead={actionModalLead!}
                    onSuccess={() => { fetchLeads(); }}
                />
            )}
            {actionModalLead && activeActionModal === 'call' && (
                <ActionCallModal
                    isOpen={true}
                    onClose={() => { setActiveActionModal(null); setActionModalLead(null); }}
                    lead={actionModalLead!}
                    onSuccess={(newStatus?: string) => {
                        if (newStatus && actionModalLead) {
                            handleSingleStatusUpdate(actionModalLead, newStatus);
                        }
                        fetchLeads();
                    }}
                    availableStatuses={[...(activeStatuses || []), ...(phases[activePhaseIdx]?.triggerToNext ? [phases[activePhaseIdx]!.triggerToNext!] : [])]}
                />
            )}
            {actionModalLead && activeActionModal === 'schedule' && (
                <ScheduleAppointmentModal
                    isOpen={true}
                    onClose={() => { setActiveActionModal(null); setActionModalLead(null); }}
                    lead={actionModalLead!}
                    onSuccess={() => { fetchLeads(); }}
                />
            )}
        </>
    );
};


