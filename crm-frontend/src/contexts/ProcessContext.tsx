import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import apiService from '../services/api';
import { useAuth } from '../hooks/useAuth';

interface Process {
    id: string;
    name: string;
    code: string;
    cdoId: string;
    type: string;
}

interface ProcessContextType {
    activeProcessId: string | null;
    setActiveProcessId: (id: string | null) => void;
    processes: Process[];
    isLoading: boolean;
    refreshProcesses: () => Promise<void>;
}

const ProcessContext = createContext<ProcessContextType | undefined>(undefined);

export const ProcessProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { user: currentUser } = useAuth();
    const [activeProcessId, setActiveProcessId] = useState<string | null>(() => {
        return localStorage.getItem('activeProcessId');
    });
    const [processes, setProcesses] = useState<Process[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const refreshProcesses = async () => {
        setIsLoading(true);
        try {
            const workspaceId = currentUser?.workspaceId;

            // Fetch processes from dedicated endpoint (returns type field reliably)
            const rawProcesses = await apiService.getProcesses(workspaceId || '');

            // Also fetch CDOs to get cdoId mapping
            const cdos = await apiService.getCdos({ workspaceId });
            const cdoProcessMap = new Map<string, string>();
            cdos.forEach((cdo: any) => {
                if (cdo.processes) {
                    cdo.processes.forEach((p: any) => {
                        cdoProcessMap.set(p.id, cdo.id);
                    });
                }
            });

            const allProcesses: Process[] = rawProcesses.map((p: any) => ({
                id: p.id,
                name: p.name,
                code: p.code,
                cdoId: cdoProcessMap.get(p.id) || '',
                type: p.type || 'RECRUITMENT'
            }));
            setProcesses(allProcesses);

            // If activeProcessId is not in the list, reset it or set to first one
            if (activeProcessId && !allProcesses.find(p => p.id === activeProcessId)) {
                // Keep it if it might be valid but just not loaded yet? 
                // Better to reset if we have processes and it's not there.
                if (allProcesses.length > 0) {
                    //setActiveProcessId(null);
                }
            }
        } catch (error) {
            console.error('Failed to fetch processes:', error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        refreshProcesses();
    }, [currentUser?.role, currentUser?.workspaceId]);

    useEffect(() => {
        if (activeProcessId) {
            localStorage.setItem('activeProcessId', activeProcessId);
        } else {
            localStorage.removeItem('activeProcessId');
        }
    }, [activeProcessId]);

    return (
        <ProcessContext.Provider value={{
            activeProcessId,
            setActiveProcessId,
            processes,
            isLoading,
            refreshProcesses
        }}>
            {children}
        </ProcessContext.Provider>
    );
};

export const useProcess = () => {
    const context = useContext(ProcessContext);
    if (context === undefined) {
        throw new Error('useProcess must be used within a ProcessProvider');
    }
    return context;
};
