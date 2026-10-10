import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { ColumnDef, SortConfig } from '../services/LeadTableService';
import { View } from '../services/api';

interface LeadsUIState {
    selectedCampaignId: string;
    setSelectedCampaignId: (id: string) => void;

    searchQuery: string;
    setSearchQuery: (query: string) => void;

    currentPage: number;
    setCurrentPage: (page: number) => void;

    pageSize: number;
    setPageSize: (size: number) => void;

    sortConfig: SortConfig;
    setSortConfig: (config: SortConfig) => void;

    filters: Record<string, string>;
    setFilters: (filters: Record<string, string>) => void;

    columns: ColumnDef[];
    setColumns: (columns: ColumnDef[]) => void;

    // Tabs state
    activeTab: 'tab1' | 'tab2';
    setActiveTab: (tab: 'tab1' | 'tab2') => void;

    // Active View
    activeView: View | null;
    setActiveView: (view: View | null) => void;

    // Actions to reset specific parts or all
    resetPagination: () => void;
    resetAll: () => void;
}

export const useLeadsUIStore = create<LeadsUIState>()(
    persist(
        (set) => ({
            selectedCampaignId: '',
            setSelectedCampaignId: (id) => set({ selectedCampaignId: id }),

            searchQuery: '',
            setSearchQuery: (query) => set({ searchQuery: query }),

            currentPage: 1,
            setCurrentPage: (page) => set({ currentPage: page }),

            pageSize: 20,
            setPageSize: (size) => set({ pageSize: size }),

            sortConfig: { key: null, direction: 'asc' },
            setSortConfig: (config) => set({ sortConfig: config }),

            filters: {},
            setFilters: (filters) => set({ filters }),

            columns: [], // Will be initialized by the component if empty
            setColumns: (columns) => set({ columns }),

            activeTab: 'tab1',
            setActiveTab: (tab) => set({ activeTab: tab }),

            activeView: null,
            setActiveView: (view) => set({ activeView: view }),

            resetPagination: () => set({ currentPage: 1 }),

            resetAll: () => set({
                selectedCampaignId: '',
                searchQuery: '',
                currentPage: 1,
                pageSize: 20,
                sortConfig: { key: null, direction: 'asc' },
                filters: {},
                activeTab: 'tab1',
                activeView: null
                // We might want to keep columns or let them be reset separately
            })
        }),
        {
            name: 'leads-ui-storage', // unique name
            storage: createJSONStorage(() => sessionStorage), // use sessionStorage to persist during session but clear on close
        }
    )
);
