import { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/api';
import type { Campaign, CreateCampaignRequest, CampaignDetails, EmailEvent, DashboardStats, CampaignStatus } from '../services/api';
import { useProcess } from '../contexts/ProcessContext';
import { useAuth } from './useAuth';

interface CampaignsState {
    campaigns: Campaign[];
    stats: DashboardStats | null;
    loading: boolean;
    error: string | null;
    selectedCampaignDetails: CampaignDetails | null;
    campaignEvents: EmailEvent[];
}

export const useCampaigns = () => {
    const { activeProcessId } = useProcess();
    const { user: currentUser } = useAuth();
    const [state, setState] = useState<CampaignsState>({
        campaigns: [],
        stats: null,
        loading: true,
        error: null,
        selectedCampaignDetails: null,
        campaignEvents: [],
    });

    // Charger toutes les campagnes
    const fetchCampaigns = useCallback(async (includeArchived: boolean = false) => {
        try {
            setState(prev => ({ ...prev, loading: true, error: null }));
            const workspaceId = currentUser?.workspaceId;

            const campaigns = await apiService.getCampaigns({
                includeArchived,
                processId: activeProcessId,
                workspaceId,
            });
            setState(prev => ({ ...prev, campaigns, loading: false, error: null }));
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                loading: false,
                error: `Erreur lors du chargement des campagnes: ${errorMessage}`
            }));
        }
    }, [activeProcessId, currentUser?.role, currentUser?.workspaceId]);

    // Charger les stats globales
    const fetchGlobalStats = useCallback(async (channel?: string) => {
        try {
            const stats = await apiService.getDashboardStats('30d', channel);
            setState(prev => ({ ...prev, stats }));
        } catch (error) {
            console.error('Erreur lors du chargement des stats globales:', apiService.getErrorMessage(error));
        }
    }, []);

    // Créer une campagne
    const createCampaign = useCallback(async (campaignData: CreateCampaignRequest) => {
        try {
            const newCampaign = await apiService.createCampaign(campaignData);
            setState(prev => ({
                ...prev,
                campaigns: [newCampaign, ...prev.campaigns],
                error: null
            }));
            return newCampaign;
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                error: `Erreur lors de la création de la campagne: ${errorMessage}`
            }));
            throw error;
        }
    }, []);

    // Mettre à jour une campagne
    const updateCampaign = useCallback(async (id: string, campaignData: Partial<CreateCampaignRequest>) => {
        try {
            const updatedCampaign = await apiService.updateCampaign(id, campaignData);
            setState(prev => ({
                ...prev,
                campaigns: prev.campaigns.map(c => c.id === id ? updatedCampaign : c),
                selectedCampaignDetails: prev.selectedCampaignDetails?.id === id ? { ...prev.selectedCampaignDetails, ...updatedCampaign } : prev.selectedCampaignDetails,
                error: null
            }));
            return updatedCampaign;
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                error: `Erreur lors de la mise à jour de la campagne: ${errorMessage}`
            }));
            throw error;
        }
    }, []);

    // Supprimer une campagne
    const deleteCampaign = useCallback(async (id: string) => {
        try {
            await apiService.deleteCampaign(id);
            setState(prev => ({
                ...prev,
                campaigns: prev.campaigns.filter(c => c.id !== id),
                error: null
            }));
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                error: `Erreur lors de la suppression de la campagne: ${errorMessage}`
            }));
            throw error;
        }
    }, []);

    // Obtenir les stats et les événements d'une campagne
    const fetchSelectedCampaignDetails = useCallback(async (id: string) => {
        try {
            setState(prev => ({ ...prev, loading: true, error: null, selectedCampaignDetails: null, campaignEvents: [] }));
            // Assuming getCampaignStats now returns CampaignDetails which includes stats and potentially leads
            const details = await apiService.getCampaignStats(id); // This already includes leads for stats calculations
            const events = await apiService.getCampaignEvents(id);

            setState(prev => ({
                ...prev,
                selectedCampaignDetails: details,
                campaignEvents: events,
                loading: false,
            }));
            return details;
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                loading: false,
                error: `Erreur lors du chargement des détails de la campagne: ${errorMessage}`,
                selectedCampaignDetails: null,
                campaignEvents: [],
            }));
            throw error;
        }
    }, []);

    // Envoyer une campagne test
    const sendTestCampaign = useCallback(async (id: string, email: string) => {
        try {
            const result = await apiService.sendTestCampaign(id, email);
            // Optionally refetch campaign details or update state if needed
            return result;
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            console.error('Erreur envoi test campagne:', errorMessage);
            throw error;
        }
    }, []);

    // Archiver une campagne
    const archiveCampaign = useCallback(async (id: string) => {
        try {
            const archived = await apiService.archiveCampaign(id);
            setState(prev => ({
                ...prev,
                campaigns: prev.campaigns.map(c => c.id === id ? { ...c, status: 'ARCHIVED' as CampaignStatus } : c),
                error: null
            }));
            return archived;
        } catch (error) {
            const errorMessage = apiService.getErrorMessage(error);
            setState(prev => ({
                ...prev,
                error: `Erreur lors de l'archivage de la campagne: ${errorMessage}`
            }));
            throw error;
        }
    }, []);

    // Effacer les erreurs
    const clearError = useCallback(() => {
        setState(prev => ({ ...prev, error: null }));
    }, []);

    // Charger les campagnes au montage du composant
    useEffect(() => {
        fetchCampaigns();
        fetchGlobalStats();
    }, [fetchCampaigns, fetchGlobalStats, activeProcessId]);

    return {
        ...state,
        fetchCampaigns,
        createCampaign,
        updateCampaign,
        deleteCampaign,
        fetchSelectedCampaignDetails,
        sendTestCampaign,
        archiveCampaign,
        clearError,
        fetchGlobalStats,
    };
};
