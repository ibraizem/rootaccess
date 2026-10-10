import { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiService, Cdo } from '../services/api';

export const useCdos = (params?: { processId?: string | null }) => {
  const queryClient = useQueryClient();

  const { data: cdos = [], isLoading, error, refetch } = useQuery({
    queryKey: ['cdos', params?.processId],
    queryFn: () => apiService.getCdos(params),
    staleTime: 30000,
  });

  const refreshCdos = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['cdos', params?.processId] });
  }, [queryClient, params?.processId]);

  return { 
    cdos, 
    loading: isLoading, 
    error: error ? (error as any).message : null, 
    fetchCdos: refetch,
    refreshCdos 
  };
};