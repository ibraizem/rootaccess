import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiService, Lead, CreateLeadRequest, UpdateLeadRequest } from '../services/api';
import { useAuth } from './useAuth';

interface UpdateLeadResponse {
  lead: Lead;
  urCreated?: {
    urId: string;
    cdoId: string;
  };
}

export const useLeads = (params?: { campaignId?: string; processId?: string | null; page?: number; limit?: number; search?: string; sortBy?: string; sortDir?: string; status?: string | string[]; filters?: string }) => {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  // Add workspaceId to params - pour SuperAdmin, ne pas envoyer workspaceId pour vue globale
  const paramsWithWorkspace = {
    ...params,
    ...(currentUser?.role !== 'SUPER_ADMIN' && { workspaceId: currentUser?.workspaceId }),
  };

  // Queries
  const leadsQuery = useQuery({
    queryKey: ['leads', paramsWithWorkspace],
    queryFn: () => apiService.getLeads(paramsWithWorkspace),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (leadData: CreateLeadRequest) => apiService.createLead(leadData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string; leadData: UpdateLeadRequest }) =>
      apiService.updateLead(data.id, data.leadData) as Promise<UpdateLeadResponse>,
    onMutate: async ({ id, leadData }) => {
      await queryClient.cancelQueries({ queryKey: ['leads', paramsWithWorkspace] });
      const snapshot = queryClient.getQueryData(['leads', paramsWithWorkspace]);
      queryClient.setQueryData(['leads', paramsWithWorkspace], (old: any) => {
        if (!old?.data) return old;
        return { ...old, data: old.data.map((l: Lead) => l.id === id ? { ...l, ...leadData } : l) };
      });
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      if (context?.snapshot) queryClient.setQueryData(['leads', paramsWithWorkspace], context.snapshot);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiService.deleteLead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => apiService.deleteLeadsBulk(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const bulkExcludeMutation = useMutation({
    mutationFn: (ids: string[]) => apiService.excludeLeadsBulk(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const bulkUpdateStatusMutation = useMutation({
    mutationFn: (data: { ids: string[]; status: string }) => apiService.updateLeadsStatusBulk(data.ids, data.status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['leads-count'] });
    },
  });

  return {
    leads: leadsQuery.data?.data || [],
    total: leadsQuery.data?.total || 0,
    page: leadsQuery.data?.page || 1,
    limit: leadsQuery.data?.limit || 50,
    totalPages: leadsQuery.data?.totalPages || 0,
    loading: leadsQuery.isLoading,
    error: leadsQuery.error ? (leadsQuery.error as any).message : null,

    fetchLeads: leadsQuery.refetch,
    createLead: createMutation.mutateAsync,
    updateLead: (id: string, leadData: UpdateLeadRequest) => updateMutation.mutateAsync({ id, leadData }),
    deleteLead: deleteMutation.mutateAsync,
    deleteLeadsBulk: bulkDeleteMutation.mutateAsync,
    excludeLeadsBulk: bulkExcludeMutation.mutateAsync,
    updateLeadsStatusBulk: (ids: string[], status: string) => bulkUpdateStatusMutation.mutateAsync({ ids, status }),
    clearError: () => { }, // Handled by React Query internally or through local state if needed
  };
};