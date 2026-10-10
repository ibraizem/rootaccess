import { useQuery, useMutation, useQueryClient, useInfiniteQuery, InfiniteData } from '@tanstack/react-query';
import { useState, useEffect, useMemo } from 'react';
import apiService, { Cdo, ResultUnit, PaginatedResponse } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { useProcess } from '../contexts/ProcessContext';
import { useAuth } from './useAuth';

export const useDossiersResultats = (workspaceId?: string) => {
  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();
  const { activeProcessId } = useProcess();
  const { user: currentUser } = useAuth();
  const [selectedCdoId, setSelectedCdoId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Déterminer le workspaceId cible
  const targetWorkspaceId = useMemo(() => {
    if (workspaceId) return workspaceId;
    if (currentUser?.role === 'SUPER_ADMIN') return 'all';
    return currentUser?.workspaceId;
  }, [workspaceId, currentUser]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  // 1. Fetch CDOs
  const { data: cdos = [], isLoading: isLoadingCdos, error: cdosError } = useQuery({
    queryKey: ['cdos', activeProcessId, targetWorkspaceId],
    queryFn: () => apiService.getCdos({
      processId: activeProcessId,
      workspaceId: targetWorkspaceId === 'all' ? undefined : targetWorkspaceId
    }),
    staleTime: 5 * 60 * 1000,
  });

  // Auto-select first CDO if none selected
  useEffect(() => {
    if (cdos.length > 0 && !selectedCdoId) {
      setSelectedCdoId(cdos[0].id);
    }
  }, [cdos, selectedCdoId]);

  // 2. Fetch Selected CDO Details
  const { data: selectedCdo, isLoading: isLoadingCdoDetails, error: cdoDetailsError } = useQuery({
    queryKey: ['cdo', selectedCdoId],
    queryFn: () => apiService.getCdoById(selectedCdoId!),
    enabled: !!selectedCdoId,
  });

  // 3. Fetch Result Units for Selected CDO with Infinite Query & Filters
  const {
    data: infiniteData,
    isLoading: isLoadingResultUnits,
    error: resultUnitsError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['resultUnits', selectedCdoId, activeProcessId, debouncedSearch, statusFilter],
    queryFn: async ({ pageParam = 1 }) => {
      return apiService.getResultUnits({
        page: pageParam as number,
        limit: 50,
        cdoId: selectedCdoId!,
        processId: activeProcessId,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined
      });
    },
    getNextPageParam: (lastPage) => {
      return lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined;
    },
    initialPageParam: 1,
    enabled: !!selectedCdoId,
    refetchInterval: 60000,
  });

  const resultUnits = useMemo(() => {
    return infiniteData?.pages.flatMap(page => page.data) || [];
  }, [infiniteData]);

  const totalResults = infiniteData?.pages[0]?.total || 0;

  // Mutations

  // Toggle Checklist Item
  const toggleChecklistMutation = useMutation({
    mutationFn: ({ unitId, itemId, status }: { unitId: string, itemId: string, status: boolean }) =>
      apiService.toggleResultUnitChecklistItem(itemId, status),
    onMutate: async ({ unitId, itemId, status }) => {
      const queryKey = ['resultUnits', selectedCdoId, activeProcessId, debouncedSearch, statusFilter];
      await queryClient.cancelQueries({ queryKey });
      const previousUnits = queryClient.getQueryData(queryKey);

      queryClient.setQueryData(queryKey, (old: InfiniteData<PaginatedResponse<ResultUnit>> | undefined) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map(page => ({
            ...page,
            data: page.data.map(ur =>
              ur.id === unitId
                ? {
                  ...ur,
                  checklistItems: ur.checklistItems?.map(item =>
                    item.id === itemId ? { ...item, isValid: status } : item
                  )
                }
                : ur
            )
          }))
        };
      });

      return { previousUnits };
    },
    onError: (err, variables, context) => {
      const queryKey = ['resultUnits', selectedCdoId, activeProcessId, debouncedSearch, statusFilter];
      if (context?.previousUnits) {
        queryClient.setQueryData(queryKey, context.previousUnits);
      }
      toastError("Erreur lors de la mise à jour");
    },
    onSuccess: () => {
      success("Point de contrôle mis à jour");
      queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
    },
  });

  // Sync Checklist
  const syncChecklistMutation = useMutation({
    mutationFn: (unitId: string) => apiService.syncResultUnitChecklist(unitId),
    onSuccess: () => {
      success("Checklist synchronisée");
      queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
    },
    onError: () => toastError("Erreur lors de la synchronisation"),
  });

  // Sync Price from CDO/Process
  const syncPriceMutation = useMutation({
    mutationFn: (unitId: string) => apiService.syncResultUnitPrice(unitId),
    onSuccess: (data) => {
      success(data.message || "Prix synchronisé");
      queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
    },
    onError: () => toastError("Erreur lors de la synchronisation du prix"),
  });

  // Submit UR
  const submitURMutation = useMutation({
    mutationFn: (unitId: string) => apiService.submitResultUnit(unitId),
    onSuccess: () => {
      success("Dossier soumis pour validation");
      queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
    },
    onError: () => toastError("Erreur lors de la soumission"),
  });

  // Validate UR
  const validateURMutation = useMutation({
    mutationFn: (unitId: string) => apiService.validateResultUnit(unitId),
    onSuccess: () => {
      success("Dossier validé et certifié");
      queryClient.invalidateQueries({ queryKey: ['resultUnits', selectedCdoId] });
    },
    onError: () => toastError("Erreur lors de la validation"),
  });

  // Reject UR
  const rejectURMutation = useMutation({
    mutationFn: ({ unitId, reason }: { unitId: string, reason: string }) =>
      apiService.rejectResultUnit(unitId, reason),
    onSuccess: () => {
      success("Dossier rejeté");
      queryClient.invalidateQueries({ queryKey: ['resultUnits', selectedCdoId] });
    },
    onError: () => toastError("Erreur lors du rejet"),
  });

  // Delete UR
  const deleteURMutation = useMutation({
    mutationFn: ({ unitId, reason }: { unitId: string, reason: string }) =>
      apiService.deleteResultUnit(unitId, reason),
    onSuccess: () => {
      success("UR supprimée - Lead accessible en production");
      queryClient.invalidateQueries({ queryKey: ['resultUnits', selectedCdoId] });
    },
    onError: () => toastError("Erreur lors de la suppression de l'UR"),
  });

  // Delete CDO
  const deleteCdoMutation = useMutation({
    mutationFn: (cdoId: string) => apiService.deleteCdo(cdoId),
    onSuccess: () => {
      success("CDO supprimé avec succès");
      setSelectedCdoId(null);
      queryClient.invalidateQueries({ queryKey: ['cdos'] });
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || "Erreur lors de la suppression";
      toastError(message);
    },
  });

  // Refresh function
  const refreshData = () => {
    queryClient.invalidateQueries({ queryKey: ['cdos'] });
    queryClient.invalidateQueries({ queryKey: ['cdo', selectedCdoId] });
    queryClient.invalidateQueries({ queryKey: ['resultUnits', selectedCdoId] });
  };

  const fetchURHistory = async (unitId: string) => {
    return apiService.getResultUnitEvents(unitId);
  };

  return {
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
    loading: isLoadingCdos || isLoadingCdoDetails || isLoadingResultUnits,
    error: cdosError || cdoDetailsError || resultUnitsError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    toggleChecklist: toggleChecklistMutation.mutate,
    syncChecklist: syncChecklistMutation.mutate,
    syncPrice: syncPriceMutation.mutate,
    submitUR: submitURMutation.mutate,
    validateUR: validateURMutation.mutate,
    rejectUR: rejectURMutation.mutate,
    deleteUR: deleteURMutation.mutate,
    deleteCdo: deleteCdoMutation.mutate,
    refreshData,
    fetchURHistory,
  };
};