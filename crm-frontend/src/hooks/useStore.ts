import { create } from 'zustand';
import { cleanWorkspaceId } from '../lib/utils';

interface WorkspaceState {
    currentWorkspaceId: string | null;
    setCurrentWorkspaceId: (id: string | null) => void;
    isSidebarOpen: boolean;
    toggleSidebar: () => void;
    setSidebarOpen: (open: boolean) => void;
}

export const useStore = create<WorkspaceState>((set) => ({
    currentWorkspaceId: cleanWorkspaceId(localStorage.getItem('currentWorkspaceId')),
    setCurrentWorkspaceId: (id) => {
        const cleanedId = cleanWorkspaceId(id);
        if (cleanedId) {
            localStorage.setItem('currentWorkspaceId', cleanedId);
        } else {
            localStorage.removeItem('currentWorkspaceId');
        }
        set({ currentWorkspaceId: cleanedId });
    },
    isSidebarOpen: true,
    toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
    setSidebarOpen: (open) => set({ isSidebarOpen: open }),
}));
