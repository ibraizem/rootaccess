import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CdoSelector } from '../CdoSelector';
import { useCdoManagement } from '../hooks/useCdoManagement';

// Mock du hook
jest.mock('../hooks/useCdoManagement');
const mockUseCdoManagement = useCdoManagement as jest.MockedFunction<typeof useCdoManagement>;

describe('CdoSelector', () => {
  const mockOnCdoSelect = jest.fn();
  const mockOnCreateCdo = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('devrait afficher le message par défaut quand aucun CDO n\'est chargé', () => {
    mockUseCdoManagement.mockReturnValue([
      {
        cdos: [],
        selectedCdoId: null,
        selectedCdo: null,
        resultUnits: [],
        loading: { cdos: false, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    expect(screen.getByText('Sélectionnez un dossier')).toBeInTheDocument();
    expect(screen.getByText('Aucun dossier disponible')).toBeInTheDocument();
  });

  it('devrait afficher la liste des CDOs chargés', () => {
    const mockCdos = [
      {
        id: 'cdo-1',
        name: 'Dossier Test 1',
        createdAt: new Date('2023-01-01'),
        updatedAt: new Date('2023-01-01'),
        _count: { leads: 5, processes: 1 },
        processes: [],
        orders: []
      },
      {
        id: 'cdo-2',
        name: 'Dossier Test 2',
        createdAt: new Date('2023-01-02'),
        updatedAt: new Date('2023-01-02'),
        _count: { leads: 3, processes: 1 },
        processes: [],
        orders: []
      }
    ];

    mockUseCdoManagement.mockReturnValue([
      {
        cdos: mockCdos,
        selectedCdoId: null,
        selectedCdo: null,
        resultUnits: [],
        loading: { cdos: false, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    expect(screen.getByText('Dossier Test 1')).toBeInTheDocument();
    expect(screen.getByText('Dossier Test 2')).toBeInTheDocument();
    expect(screen.getByText('5 leads')).toBeInTheDocument();
    expect(screen.getByText('3 leads')).toBeInTheDocument();
  });

  it('devrait appeler onCdoSelect lorsqu\'un CDO est sélectionné', () => {
    const mockCdos = [
      {
        id: 'cdo-1',
        name: 'Dossier Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { leads: 5, processes: 1 },
        processes: [],
        orders: []
      }
    ];

    mockUseCdoManagement.mockReturnValue([
      {
        cdos: mockCdos,
        selectedCdoId: null,
        selectedCdo: null,
        resultUnits: [],
        loading: { cdos: false, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    const cdoButton = screen.getByText('Dossier Test');
    fireEvent.click(cdoButton);

    expect(mockOnCdoSelect).toHaveBeenCalledWith(mockCdos[0]);
  });

  it('devrait afficher l\'état de chargement', () => {
    mockUseCdoManagement.mockReturnValue([
      {
        cdos: [],
        selectedCdoId: null,
        selectedCdo: null,
        resultUnits: [],
        loading: { cdos: true, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    expect(screen.getByText('Chargement des dossiers...')).toBeInTheDocument();
  });

  it('devrait afficher le CDO sélectionné', () => {
    const mockCdos = [
      {
        id: 'cdo-1',
        name: 'Dossier Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { leads: 5, processes: 1 },
        processes: [],
        orders: []
      }
    ];

    mockUseCdoManagement.mockReturnValue([
      {
        cdos: mockCdos,
        selectedCdoId: 'cdo-1',
        selectedCdo: mockCdos[0],
        resultUnits: [],
        loading: { cdos: false, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    expect(screen.getByText('Dossier Test')).toBeInTheDocument();
    expect(screen.getByText('Sélectionné')).toBeInTheDocument();
  });

  it('devrait appeler onCreateCdo lorsqu\'on clique sur le bouton de création', () => {
    mockUseCdoManagement.mockReturnValue([
      {
        cdos: [],
        selectedCdoId: null,
        selectedCdo: null,
        resultUnits: [],
        loading: { cdos: false, resultUnits: false, actions: false },
        filters: {
          status: [],
          leadName: '',
          company: '',
          dateRange: { start: undefined, end: undefined },
          sortBy: 'createdAt',
          sortOrder: 'desc'
        }
      },
      {
        loadCdos: jest.fn(),
        selectCdo: jest.fn(),
        loadCdosSuccess: jest.fn(),
        loadCdosFailure: jest.fn(),
        loadResultUnits: jest.fn(),
        loadResultUnitsSuccess: jest.fn(),
        loadResultUnitsFailure: jest.fn(),
        refreshData: jest.fn(),
        setFilters: jest.fn(),
        toggleChecklistItem: jest.fn(),
        syncChecklist: jest.fn(),
        submitUR: jest.fn(),
        validateUR: jest.fn(),
        rejectUR: jest.fn(),
        deleteUR: jest.fn(),
        updateCdo: jest.fn()
      }
    ]);

    render(
      <CdoSelector
        onCdoSelect={mockOnCdoSelect}
        onCreateCdo={mockOnCreateCdo}
      />
    );

    const createButton = screen.getByText('Créer un nouveau dossier');
    fireEvent.click(createButton);

    expect(mockOnCreateCdo).toHaveBeenCalled();
  });
});