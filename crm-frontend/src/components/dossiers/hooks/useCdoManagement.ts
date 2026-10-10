import { useState, useCallback, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../ui/Toast';
import { useAuth } from '../../../hooks/useAuth';
import apiService from '../../../services/api';
import {
  CdoManagementState,
  CdoManagementActions,
  Cdo,
  ResultUnit,
  ResultUnitStatus,
  CreateCdoRequest,
  UpdateCdoRequest,
  UpdateLeadRequest,
  ResultUnitsFilter,
  PaginatedResultUnits,
  ValidationResult,
  CdoValidationRules
} from '../types/cdo-management';

// Règles de validation par défaut
const DEFAULT_VALIDATION_RULES: CdoValidationRules = {
  name: {
    required: true,
    minLength: 2,
    maxLength: 100,
    pattern: /^[a-zA-Z0-9\s\-_]+$/ // Autorise lettres, chiffres, espaces, tirets et underscores
  },
  process: {
    unitPriceHT: {
      min: 0,
      max: 999999.99
    },
    triggerStatus: {
      required: true,
      allowedValues: ['RDV_OK', 'RDV_PLANIFIE', 'A_FAIRE', 'NOUVEAU', 'EN_COURS']
    },
    checklist: {
      minItems: 1,
      maxItems: 50,
      requiredItems: ['IDENTITE', 'DOCUMENTS', 'VALIDATION']
    }
  }
};

export const useCdoManagement = (validationRules: CdoValidationRules = DEFAULT_VALIDATION_RULES): [CdoManagementState, CdoManagementActions] => {
  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();
  const { user } = useAuth();

  // État local pour la gestion avancée
  const [state, setState] = useState<CdoManagementState>({
    cdos: [],
    selectedCdoId: null,
    selectedCdo: null,
    resultUnits: [],
    loading: {
      cdos: false,
      cdoDetails: false,
      resultUnits: false,
      actions: false
    },
    error: null
  });

  const [filters, setFilters] = useState<ResultUnitsFilter>({
    status: undefined,
    leadName: '',
    company: '',
    dateRange: { start: undefined, end: undefined },
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 50
  });

  // Queries avec TanStack Query
  const { data: cdosData, isLoading: isLoadingCdos, error: cdosError } = useQuery({
    queryKey: ['cdos'],
    queryFn: () => apiService.getCdos(),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const { data: selectedCdoData, isLoading: isLoadingCdoDetails, error: cdoError } = useQuery({
    queryKey: ['cdo', state.selectedCdoId],
    queryFn: () => state.selectedCdoId ? apiService.getCdoById(state.selectedCdoId) : Promise.resolve(null),
    enabled: !!state.selectedCdoId,
  });

  const { data: resultUnitsData, isLoading: isLoadingResultUnits, error: resultUnitsError } = useQuery({
    queryKey: ['resultUnits', state.selectedCdoId, filters],
    queryFn: async () => {
      if (!state.selectedCdoId) return { data: [], total: 0, page: 1, limit: 50, totalPages: 1, filters };

      const response = await apiService.getResultUnits({
        limit: filters.limit || 50,
        cdoId: state.selectedCdoId,
        page: filters.page,
        status: filters.status?.join(','),
        search: filters.leadName || filters.company || undefined
      } as any);

      return {
        data: response.data || [],
        total: response.total || 0,
        page: response.page || 1,
        limit: response.limit || 50,
        totalPages: response.totalPages || 1,
        filters
      };
    },
    enabled: !!state.selectedCdoId,
    refetchInterval: 30000, // Refresh every 30s
  });

  // Fonction d'obtention des messages d'erreur
  const getErrorMessage = useCallback((error: any): string => {
    if (error?.response?.data?.message) {
      return error.response.data.message;
    }
    if (error?.message) {
      return error.message;
    }
    return 'Une erreur inattendue est survenue';
  }, []);

  // Sync states on query success/error
  useEffect(() => {
    if (cdosData) {
      setState(prev => {
        let nextSelectedId = prev.selectedCdoId;
        if (cdosData.length > 0 && !nextSelectedId) {
          nextSelectedId = cdosData[0].id;
        }
        return { ...prev, cdos: cdosData, selectedCdoId: nextSelectedId, loading: { ...prev.loading, cdos: false } };
      });
    }
  }, [cdosData]);

  useEffect(() => {
    if (cdosError) {
      const errorMessage = getErrorMessage(cdosError);
      setState(prev => ({ ...prev, error: errorMessage, loading: { ...prev.loading, cdos: false } }));
      toastError(errorMessage);
    }
  }, [cdosError, getErrorMessage, toastError]);

  useEffect(() => {
    if (selectedCdoData) {
      setState(prev => ({ ...prev, selectedCdo: selectedCdoData, loading: { ...prev.loading, cdoDetails: false } }));
    }
  }, [selectedCdoData]);

  useEffect(() => {
    if (cdoError) {
      const errorMessage = getErrorMessage(cdoError);
      setState(prev => ({ ...prev, error: errorMessage, loading: { ...prev.loading, cdoDetails: false } }));
      toastError(errorMessage);
    }
  }, [cdoError, getErrorMessage, toastError]);

  useEffect(() => {
    if (resultUnitsData) {
      setState(prev => ({
        ...prev,
        resultUnits: resultUnitsData.data as ResultUnit[],
        loading: { ...prev.loading, resultUnits: false }
      }));
    }
  }, [resultUnitsData]);

  useEffect(() => {
    if (resultUnitsError) {
      const errorMessage = getErrorMessage(resultUnitsError);
      setState(prev => ({ ...prev, error: errorMessage, loading: { ...prev.loading, resultUnits: false } }));
      toastError(errorMessage);
    }
  }, [resultUnitsError, getErrorMessage, toastError]);

  // Mise à jour de l'état lors des chargements
  useEffect(() => {
    setState(prev => ({
      ...prev,
      loading: {
        ...prev.loading,
        cdos: isLoadingCdos,
        cdoDetails: isLoadingCdoDetails,
        resultUnits: isLoadingResultUnits
      }
    }));
  }, [isLoadingCdos, isLoadingCdoDetails, isLoadingResultUnits]);

  // Mémoïsation des actions pour éviter les rendus inutiles
  const actions = useMemo(() => ({
    // Sélection et navigation
    selectCdo: (cdoId: string) => {
      setState(prev => ({ ...prev, selectedCdoId: cdoId, selectedCdo: null, resultUnits: [] }));
      setFilters(prev => ({ ...prev, page: 1 })); // Reset pagination
    },

    clearSelection: () => {
      setState(prev => ({ ...prev, selectedCdoId: null, selectedCdo: null, resultUnits: [] }));
    },

    // Gestion des filtres
    setFilters: (newFilters: Partial<ResultUnitsFilter>) => {
      setFilters(prev => ({ ...prev, ...newFilters, page: 1 })); // Reset to page 1 when filters change
    },

    // Gestion des CDOs
    createCdo: async (data: CreateCdoRequest) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        const validationResult = validateCdoData(data);
        if (!validationResult.isValid) {
          throw new Error(validationResult.errors.join(', '));
        }

        const newCdo = await apiService.createCdo(data);
        success('CDO créé avec succès');

        // Invalidate queries to refresh data
        queryClient.invalidateQueries({ queryKey: ['cdos'] });
        setState(prev => ({ ...prev, selectedCdoId: newCdo.id, selectedCdo: null, resultUnits: [] }));
        setFilters(prev => ({ ...prev, page: 1 }));
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    updateCdo: async (cdoId: string, data: UpdateCdoRequest) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        const validationResult = validateCdoData(data);
        if (!validationResult.isValid) {
          throw new Error(validationResult.errors.join(', '));
        }

        await apiService.updateCdo(cdoId, data);
        success('CDO mis à jour avec succès');

        queryClient.invalidateQueries({ queryKey: ['cdos'] });
        queryClient.invalidateQueries({ queryKey: ['cdo', cdoId] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    deleteCdo: async (cdoId: string) => {
      try {
        if (!window.confirm("Êtes-vous sûr de vouloir supprimer ce CDO ? Cette action supprimera également les processus et checklists associés.")) {
          return;
        }

        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.deleteCdo(cdoId);
        success('CDO supprimé avec succès');

        queryClient.invalidateQueries({ queryKey: ['cdos'] });

        if (state.selectedCdoId === cdoId) {
          setState(prev => ({ ...prev, selectedCdoId: null, selectedCdo: null, resultUnits: [] }));
        }
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    // Gestion des URs
    toggleChecklistItem: async (unitId: string, itemId: string, status: boolean) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.toggleResultUnitChecklistItem(itemId, status);
        success('Point de contrôle mis à jour');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    syncChecklist: async (unitId: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.syncResultUnitChecklist(unitId);
        success('Checklist synchronisée');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    submitUR: async (unitId: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.submitResultUnit(unitId);
        success('Dossier soumis pour validation');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    validateUR: async (unitId: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.validateResultUnit(unitId);
        success('Dossier validé et certifié');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    rejectUR: async (unitId: string, reason: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.rejectResultUnit(unitId, reason);
        success('Dossier rejeté');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    deleteUR: async (unitId: string, reason: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.deleteResultUnit(unitId, reason);
        success('UR supprimée - Lead accessible en production');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    // Actions sur les leads
    viewLead: (ur: ResultUnit) => {
      // Cette action est gérée par le composant parent
      console.log('View lead:', ur.lead);
    },

    updateLead: async (leadId: string, data: any) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.updateLead(leadId, data);
        success('Lead mis à jour avec succès');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    // Gestion des partenaires
    invitePartner: async (leadId: string, email: string) => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await apiService.invitePartner(leadId, email);
        success('Invitation envoyée');

        queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    // Rafraîchissement des données
    refreshData: async () => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['cdos'] }),
          queryClient.invalidateQueries({ queryKey: ['cdo', state.selectedCdoId] }),
          queryClient.invalidateQueries({ queryKey: ['resultUnits'] })
        ]);

        success('Données rafraîchies');
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    },

    refreshResultUnits: async () => {
      try {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: true } }));

        await queryClient.invalidateQueries({ queryKey: ['resultUnits'] });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        toastError(errorMessage);
        throw err;
      } finally {
        setState(prev => ({ ...prev, loading: { ...prev.loading, actions: false } }));
      }
    }
  }), [state.selectedCdoId, queryClient, success, toastError]);

  // Fonctions de validation
  const validateCdoData = useCallback((data: CreateCdoRequest | UpdateCdoRequest): ValidationResult => {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validation du nom
    if (data.name) {
      if (data.name.length < validationRules.name.minLength) {
        errors.push(`Le nom doit contenir au moins ${validationRules.name.minLength} caractères`);
      }
      if (data.name.length > validationRules.name.maxLength) {
        errors.push(`Le nom ne doit pas dépasser ${validationRules.name.maxLength} caractères`);
      }
      if (!validationRules.name.pattern.test(data.name)) {
        errors.push('Le nom contient des caractères non autorisés');
      }
    }

    // Validation du processus
    if (data.process) {
      if (data.process.unitPriceHT !== undefined) {
        if (data.process.unitPriceHT < validationRules.process.unitPriceHT.min) {
          errors.push(`Le prix unitaire doit être supérieur à ${validationRules.process.unitPriceHT.min}€`);
        }
        if (data.process.unitPriceHT > validationRules.process.unitPriceHT.max) {
          errors.push(`Le prix unitaire doit être inférieur à ${validationRules.process.unitPriceHT.max}€`);
        }
      }

      if (data.process.triggerStatus) {
        if (!validationRules.process.triggerStatus.allowedValues.includes(data.process.triggerStatus)) {
          errors.push(`Statut déclencheur invalide. Valeurs autorisées: ${validationRules.process.triggerStatus.allowedValues.join(', ')}`);
        }
      }

      if (data.process.checklist) {
        if (data.process.checklist.length < validationRules.process.checklist.minItems) {
          errors.push(`La checklist doit contenir au moins ${validationRules.process.checklist.minItems} items`);
        }
        if (data.process.checklist.length > validationRules.process.checklist.maxItems) {
          errors.push(`La checklist ne doit pas dépasser ${validationRules.process.checklist.maxItems} items`);
        }

        // Vérification des items requis
        const requiredItems = validationRules.process.checklist.requiredItems;
        const checklistCodes = data.process.checklist.map(item => item.code);
        const missingRequired = requiredItems.filter(code => !checklistCodes.includes(code));

        if (missingRequired.length > 0) {
          warnings.push(`Items requis manquants: ${missingRequired.join(', ')}`);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }, [validationRules]);



  // Retour de l'état et des actions
  return [
    {
      ...state,
      resultUnits: (resultUnitsData as PaginatedResultUnits)?.data || state.resultUnits,
      loading: {
        ...state.loading,
        resultUnits: isLoadingResultUnits
      }
    },
    actions
  ];
};