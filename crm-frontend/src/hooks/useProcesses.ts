import { useState, useEffect, useCallback } from 'react';
import { apiService, Process } from '../services/api';
import { useAuth } from './useAuth';

export const useProcesses = (workspaceId?: string) => {
    const { user: currentUser } = useAuth();
    const [processes, setProcesses] = useState<Process[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchProcesses = useCallback(async () => {
        try {
            setLoading(true);
            // SuperAdmin ne voit que son propre workspace (pas les autres workspaces)
            const workspaceId = currentUser?.workspaceId || '';
            const data = await apiService.getProcesses(workspaceId);
            setProcesses(data);
            setError(null);
        } catch (err: any) {
            setError(apiService.getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [currentUser]);

    useEffect(() => {
        fetchProcesses();
    }, [fetchProcesses]);

    return { processes, loading, error, fetchProcesses };
};
