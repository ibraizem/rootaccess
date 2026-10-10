import React, { memo, useCallback, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo } from '../../services/api';

// Lazy loading des modals
const EditCdoModal = React.lazy(() => import('./EditCdoModal'));
const FlowDetailsModal = React.lazy(() => import('./FlowDetailsModal'));
const ChecklistDetailModal = React.lazy(() => import('./ChecklistDetailModal') as any);
const LeadDetailsDrawer = React.lazy(() => import('../LeadDetailsDrawer') as any);

interface ModalsManagerProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'edit' | 'flow' | 'checklist' | 'lead' | null;
  data?: any;
}

export const ModalsManager = memo<ModalsManagerProps>(({ isOpen, onClose, type, data }) => {
  const [state, actions] = useCdoManagement();

  // Gestion centralisée des données selon le type de modal
  const modalData = React.useMemo(() => {
    switch (type) {
      case 'edit':
        const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);
        const process = selectedCdo?.processes?.[0];
        return {
          name: selectedCdo?.name || '',
          unitPriceHT: process?.unitPriceHT || 0,
          triggerStatus: process?.triggerStatus || 'RDV_OK',
          step2TriggerStatus: process?.step2TriggerStatus || 'RDV_PLANIFIE',
          stage1Statuses: process?.stage1Statuses || [],
          stage2Statuses: process?.stage2Statuses || [],
          checklistItems: process?.checklistTemplates?.[0]?.items || []
        };

      case 'flow':
        return state.cdos.find(cdo => cdo.id === state.selectedCdoId);

      case 'checklist':
        return data?.resultUnit;

      case 'lead':
        return data?.lead || data?.resultUnit?.lead;

      default:
        return null;
    }
  }, [type, state.selectedCdoId, state.cdos, data]);

  // Gestion centralisée des actions
  const handleSave = useCallback(async (modalType: string, formData: any) => {
    try {
      switch (modalType) {
        case 'edit':
          if (state.selectedCdoId) {
            await actions.updateCdo(state.selectedCdoId, formData);
          }
          break;
        
        case 'flow':
          // Actions spécifiques au flux
          break;

        case 'checklist':
          // Actions spécifiques à la checklist
          break;

        case 'lead':
          // Actions spécifiques au lead
          break;
      }
    } catch (error) {
      console.error(`Error saving ${modalType}:`, error);
    }
  }, [actions, state.selectedCdoId]);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  return (
    <AnimatePresence>
      {isOpen && type && (
        <Suspense fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 shadow-2xl">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400 text-center font-bold">Chargement...</p>
            </div>
          </div>
        }>
          {type === 'edit' && (
            <EditCdoModal
              isOpen={isOpen}
              onClose={handleClose}
              editingCdoData={modalData}
              setEditingCdoData={(data) => console.log('Update data:', data)}
              onSave={async () => {
                await handleSave('edit', modalData);
                handleClose();
              }}
            />
          )}

          {type === 'flow' && (
            <FlowDetailsModal
              isOpen={isOpen}
              onClose={handleClose}
              selectedCdo={modalData}
            />
          )}

          {type === 'checklist' && (
            <ChecklistDetailModal
              isOpen={isOpen}
              onClose={handleClose}
              resultUnit={modalData}
            />
          )}

          {type === 'lead' && LeadDetailsDrawer && (
            <LeadDetailsDrawer
              isOpen={isOpen}
              onClose={handleClose}
              lead={modalData}
            />
          )}
        </Suspense>
      )}
    </AnimatePresence>
  );
});

ModalsManager.displayName = 'ModalsManager';