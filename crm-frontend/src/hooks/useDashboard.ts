import { useQuery } from '@tanstack/react-query';
import { apiService, type CockpitStats } from '../services/api';
import { useStore } from './useStore';
import { useState } from 'react';
import { cleanWorkspaceId } from '../lib/utils';

export type DashboardPeriod = '7d' | '30d' | 'year';

export const useDashboard = (initialPeriod: DashboardPeriod = '30d', workspaceIdHeader: string = 'default') => {
    const [period, setPeriod] = useState<DashboardPeriod>(initialPeriod);
    const { currentWorkspaceId } = useStore();
    let workspaceId = workspaceIdHeader !== 'default' ? workspaceIdHeader : (currentWorkspaceId || '');
    // Nettoyer l'ID de workspace
    workspaceId = cleanWorkspaceId(workspaceId) || '';

    // Query pour les stats du cockpit
    const cockpitQuery = useQuery({
        queryKey: ['cockpit-stats', period, workspaceId],
        queryFn: () => apiService.getCockpitStats(period, workspaceId),
        refetchInterval: 60000, // Rafraîchissement automatique toutes les 60s
    });

    // Query pour la timeline
    const timelineQuery = useQuery({
        queryKey: ['leads-timeline', period, workspaceId],
        queryFn: () => apiService.getLeadsTimeline(period, workspaceId || undefined),
    });

    // Query pour les top campagnes
    const topCampaignsQuery = useQuery({
        queryKey: ['top-campaigns', 4, workspaceId],
        queryFn: () => apiService.getTopCampaigns(4, workspaceId || undefined),
    });

    // Query pour les leads récents
    const recentLeadsQuery = useQuery({
        queryKey: ['recent-leads', 5, workspaceId],
        queryFn: () => apiService.getRecentLeads(5, workspaceId || undefined),
    });

    // Query pour les tâches à venir
    const upcomingTasksQuery = useQuery({
        queryKey: ['upcoming-tasks', 5, workspaceId],
        queryFn: () => apiService.getUpcomingTasks(5, workspaceId || undefined),
    });

    const loading = cockpitQuery.isLoading || timelineQuery.isLoading;
    const error = cockpitQuery.error || timelineQuery.error;

    return {
        cockpit: cockpitQuery.data || null,
        timeline: timelineQuery.data || [],
        topCampaigns: topCampaignsQuery.data || [],
        recentLeads: recentLeadsQuery.data || [],
        upcomingTasks: upcomingTasksQuery.data || [],
        loading,
        error: error ? (error as any).message || 'Erreur lors du chargement des données' : null,
        period,
        setPeriod,
        refetchAll: () => {
            cockpitQuery.refetch();
            timelineQuery.refetch();
            topCampaignsQuery.refetch();
            recentLeadsQuery.refetch();
            upcomingTasksQuery.refetch();
        }
    };
};
