import { renderHook, act } from '@testing-library/react';
import { useCdoManagement } from '../hooks/useCdoManagement';
import { api } from '../../../services/api';

// Mock de l'API
jest.mock('../../../src/services/api');
const mockApi = api as jest.Mocked<typeof api>;

describe('useCdoManagement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('devrait initialiser avec l\'état par défaut', () => {
    const { result } = renderHook(() => useCdoManagement());

    expect(result.current[0]).toEqual({
      cdos: [],
      selectedCdoId: null,
      selectedCdo: null,
      resultUnits: [],
      loading: {
        cdos: false,
        resultUnits: false,
        actions: false
      },
      filters: {
        status: [],
        leadName: '',
        company: '',
        dateRange: { start: undefined, end: undefined },
        sortBy: 'createdAt',
        sortOrder: 'desc'
      }
    });
  });

  it('devrait charger les CDOs', async () => {
    const mockCdos = [
      {
        id: 'cdo-1',
        name: 'Test CDO',
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { leads: 5, processes: 1 },
        processes: [{
          id: 'proc-1',
          name: 'Test Process',
          code: 'TEST',
          unitPriceHT: 100,
          triggerStatus: 'RDV_OK',
          step2TriggerStatus: 'RDV_PLANIFIE',
          stage1Statuses: ['RDV_OK'],
          stage2Statuses: ['RDV_PLANIFIE'],
          slaTargetMin: 30,
          checklistTemplates: [{
            id: 'check-1',
            items: [
              { id: 'item-1', name: 'Test Item', description: 'Test Description' }
            ]
          }]
        }],
        orders: []
      }
    ];

    mockApi.getCdos.mockResolvedValue(mockCdos);

    const { result } = renderHook(() => useCdoManagement());

    await act(async () => {
      await result.current[1].loadCdos();
    });

    expect(result.current[0].cdos).toEqual(mockCdos);
    expect(result.current[0].loading.cdos).toBe(false);
  });

  it('devrait sélectionner un CDO', () => {
    const mockCdos = [
      { id: 'cdo-1', name: 'CDO 1', createdAt: new Date(), updatedAt: new Date(), _count: { leads: 0, processes: 0 }, processes: [], orders: [] },
      { id: 'cdo-2', name: 'CDO 2', createdAt: new Date(), updatedAt: new Date(), _count: { leads: 0, processes: 0 }, processes: [], orders: [] }
    ];

    const { result } = renderHook(() => useCdoManagement());

    act(() => {
      result.current[1].loadCdosSuccess(mockCdos);
      result.current[1].selectCdo('cdo-1');
    });

    expect(result.current[0].selectedCdoId).toBe('cdo-1');
    expect(result.current[0].selectedCdo).toEqual(mockCdos[0]);
  });

  it('devrait charger les URs pour un CDO', async () => {
    const mockResultUnits = [
      {
        id: 'ur-1',
        status: 'VALIDATED' as const,
        createdAt: new Date(),
        updatedAt: new Date(),
        leadId: 'lead-1',
        lead: {
          id: 'lead-1',
          name: 'Test Lead',
          company: 'Test Company',
          email: 'test@example.com',
          phone: '123456789',
          createdAt: new Date(),
          updatedAt: new Date(),
          status: 'RDV_OK' as const,
          source: 'TEST' as const,
          campaignId: 'camp-1',
          campaign: { id: 'camp-1', name: 'Test Campaign' },
          createdBy: 'user-1',
          frozenAt: null,
          _count: { resultUnits: 1 }
        },
        checklist: [
          {
            id: 'check-1',
            name: 'Test Checklist',
            items: [
              {
                id: 'item-1',
                name: 'Test Item',
                description: 'Test Description',
                status: 'COMPLETED' as const,
                createdAt: new Date(),
                updatedAt: new Date()
              }
            ],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        ],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    mockApi.getResultUnits.mockResolvedValue(mockResultUnits);

    const { result } = renderHook(() => useCdoManagement());

    await act(async () => {
      await result.current[1].loadResultUnits('cdo-1');
    });

    expect(mockApi.getResultUnits).toHaveBeenCalledWith('cdo-1');
    expect(result.current[0].resultUnits).toEqual(mockResultUnits);
    expect(result.current[0].loading.resultUnits).toBe(false);
  });

  it('devrait gérer les erreurs de chargement', async () => {
    const error = new Error('Erreur de chargement');
    mockApi.getCdos.mockRejectedValue(error);

    const { result } = renderHook(() => useCdoManagement());

    await act(async () => {
      await result.current[1].loadCdos();
    });

    expect(result.current[0].loading.cdos).toBe(false);
    // L'erreur devrait être gérée par le composant parent
  });

  it('devrait mettre à jour les filtres', () => {
    const { result } = renderHook(() => useCdoManagement());

    act(() => {
      result.current[1].setFilters({
        status: ['VALIDATED'],
        leadName: 'Test',
        company: 'Company',
        dateRange: { start: new Date('2023-01-01'), end: new Date('2023-12-31') },
        sortBy: 'status',
        sortOrder: 'asc'
      });
    });

    expect(result.current[0].filters).toEqual({
      status: ['VALIDATED'],
      leadName: 'Test',
      company: 'Company',
      dateRange: { start: new Date('2023-01-01'), end: new Date('2023-12-31') },
      sortBy: 'status',
      sortOrder: 'asc'
    });
  });

  it('devrait rafraîchir les données', async () => {
    const mockCdos = [{ id: 'cdo-1', name: 'CDO 1', createdAt: new Date(), updatedAt: new Date(), _count: { leads: 0, processes: 0 }, processes: [], orders: [] }];
    const mockResultUnits = [{ id: 'ur-1', status: 'VALIDATED' as const, createdAt: new Date(), updatedAt: new Date(), leadId: 'lead-1', lead: {} as any, checklist: [], documents: [] }];

    mockApi.getCdos.mockResolvedValue(mockCdos);
    mockApi.getResultUnits.mockResolvedValue(mockResultUnits);

    const { result } = renderHook(() => useCdoManagement());

    act(() => {
      result.current[1].selectCdo('cdo-1');
    });

    await act(async () => {
      await result.current[1].refreshData();
    });

    expect(mockApi.getCdos).toHaveBeenCalled();
    expect(mockApi.getResultUnits).toHaveBeenCalledWith('cdo-1');
  });
});