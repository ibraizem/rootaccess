import React, { useState, useCallback, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo, ResultUnit, ResultUnitStatus } from '../../services/api';
import ErrorBoundary from '../ErrorBoundary';
import { useToast } from '../ui/Toast';

// Lazy loading des composants lourds
const CdoSelector = React.lazy(() => import('./CdoSelector') as any);
const CdoHeader = React.lazy(() => import('./CdoHeader') as any);
const CdoActions = React.lazy(() => import('./CdoActions') as any);
const OptimizedActionBar = React.lazy(() => import('./OptimizedActionBar') as any);
const OptimizedCdoStatsGrid = React.lazy(() => import('./OptimizedCdoStatsGrid') as any);
const ResultUnitsSection = React.lazy(() => import('./ResultUnitsSection') as any);
const ModalsManager = React.lazy(() => import('./ModalsManager') as any);
const LeadDetailsDrawer = React.lazy(() => import('../LeadDetailsDrawer') as any);

interface RefactoredDossiersResultatsProps {
  className?: string;
}

export const RefactoredDossiersResultats: React.FC<RefactoredDossiersResultatsProps> = ({ className = '' }) => {
  const { user } = useAuth();
  const [state, actions] = useCdoManagement();
  const { success, error: toastError } = useToast();

  // État local pour les modals et les actions
  const [modalState, setModalState] = useState({
    leadDrawer: false,
    modalsManager: false
  });

  const [modalData, setModalData] = useState<{
    type: 'edit' | 'flow' | 'checklist' | 'lead' | null;
    data?: any;
  }>({ type: null });

  const [isCreatingCdo, setIsCreatingCdo] = useState(false);

  // Vérification des permissions
  const isManagerOrAdmin = user?.role === 'MANAGER' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  // Gestion optimisée des événements
  const handleToggleChecklist = useCallback(async (unitId: string, itemId: string, status: boolean) => {
    try {
      await actions.toggleChecklistItem(unitId, itemId, status);
      success('Point de contrôle mis à jour');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de la mise à jour';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleSyncChecklist = useCallback(async (unitId: string) => {
    try {
      await actions.syncChecklist(unitId);
      success('Checklist synchronisée');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de la synchronisation';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleSubmitUR = useCallback(async (unitId: string) => {
    try {
      await actions.submitUR(unitId);
      success('Dossier soumis pour validation');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de la soumission';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleValidateUR = useCallback(async (unitId: string) => {
    try {
      await actions.validateUR(unitId);
      success('Dossier validé et certifié');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de la validation';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleRejectUR = useCallback(async (params: { unitId: string, reason: string }) => {
    try {
      await actions.rejectUR(params.unitId, params.reason);
      success('Dossier rejeté');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors du rejet';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleDeleteUR = useCallback(async (params: { unitId: string, reason: string }) => {
    try {
      await actions.deleteUR(params.unitId, params.reason);
      success('UR supprimée - Lead accessible en production');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de la suppression';
      toastError(errorMessage);
    }
  }, [actions, success, toastError]);

  const handleViewLead = useCallback((ur: ResultUnit) => {
    setModalData({ type: 'lead', data: { lead: ur.lead, resultUnit: ur } });
    setModalState(prev => ({ ...prev, leadDrawer: true }));
  }, []);

  const handleCreateCdo = useCallback(() => {
    setIsCreatingCdo(true);
    // Logique de création de CDO à implémenter
    console.log('Create CDO');
  }, []);

  const handleEditCdo = useCallback(() => {
    setModalData({ type: 'edit' });
    setModalState(prev => ({ ...prev, modalsManager: true }));
  }, []);

  const handleViewFlow = useCallback(() => {
    setModalData({ type: 'flow' });
    setModalState(prev => ({ ...prev, modalsManager: true }));
  }, []);

  const handleCloseModals = useCallback(() => {
    setModalState({ leadDrawer: false, modalsManager: false });
    setModalData({ type: null });
    setIsCreatingCdo(false);
  }, []);

  return (
    <ErrorBoundary>
      <div className={`space-y-6 ${className}`}>
        {/* En-tête principal */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Sélecteur de CDO */}
          <Suspense fallback={
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
              <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400 font-bold">Chargement du sélecteur...</p>
            </div>
          }>
            <CdoSelector
              onCdoSelect={(cdo) => actions.selectCdo(cdo.id)}
              onCreateCdo={handleCreateCdo}
            />
          </Suspense>

          {/* Header du CDO sélectionné */}
          {state.selectedCdo && (
            <Suspense fallback={
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
                <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400 font-bold">Chargement du header...</p>
              </div>
            }>
              <CdoHeader
                onEdit={handleEditCdo}
                onViewFlow={handleViewFlow}
                onShare={() => console.log('Share CDO')}
                onExport={() => console.log('Export CDO')}
              />
            </Suspense>
          )}
        </motion.div>

        {/* Actions et statistiques */}
        {state.selectedCdo && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            {/* Actions principales */}
            <div className="lg:col-span-1 space-y-6">
              <Suspense fallback={
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
                  <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400 font-bold">Chargement des actions...</p>
                </div>
              }>
                <CdoActions
                  onEdit={handleEditCdo}
                  onViewFlow={handleViewFlow}
                  onShare={() => console.log('Share CDO')}
                  onExport={() => console.log('Export CDO')}
                  onImport={() => console.log('Import data')}
                  onRefresh={() => actions.refreshData()}
                />
              </Suspense>

              {/* Barre d'actions optimisée */}
              <Suspense fallback={
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mx-auto" />
                </div>
              }>
                <OptimizedActionBar
                  onViewFlow={handleViewFlow}
                  onEdit={handleEditCdo}
                  onShare={() => console.log('Share CDO')}
                  onExport={() => console.log('Export CDO')}
                  onRefresh={() => actions.refreshData()}
                />
              </Suspense>
            </div>

            {/* Statistiques */}
            <div className="lg:col-span-2">
              <Suspense fallback={
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mx-auto" />
                    </div>
                  ))}
                </div>
              }>
                <OptimizedCdoStatsGrid />
              </Suspense>
            </div>
          </motion.div>
        )}

        {/* Section des Unités de Résultat */}
        {state.selectedCdo && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Suspense fallback={
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
                <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400 font-bold">Chargement des URs...</p>
              </div>
            }>
              <ResultUnitsSection
                onToggleChecklist={handleToggleChecklist}
                onSyncChecklist={handleSyncChecklist}
                onSubmitUR={handleSubmitUR}
                onValidateUR={handleValidateUR}
                onRejectUR={handleRejectUR}
                onDeleteUR={handleDeleteUR}
                onViewLead={handleViewLead}
              />
            </Suspense>
          </motion.div>
        )}

        {/* Gestion centralisée des modals */}
        <Suspense fallback={null}>
          <ModalsManager
            isOpen={modalState.modalsManager}
            onClose={handleCloseModals}
            type={modalData.type}
            data={modalData.data}
          />
        </Suspense>

        {/* Drawer des leads */}
        {LeadDetailsDrawer && (
          <Suspense fallback={null}>
            <LeadDetailsDrawer
              isOpen={modalState.leadDrawer}
              onClose={() => setModalState(prev => ({ ...prev, leadDrawer: false }))}
              lead={modalData.data?.lead}
              resultUnit={modalData.data?.resultUnit}
            />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
};

RefactoredDossiersResultats.displayName = 'RefactoredDossiersResultats';