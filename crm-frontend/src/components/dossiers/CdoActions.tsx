import React, { memo, useCallback, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Edit, 
  Trash2, 
  Eye, 
  Share2, 
  Download, 
  Upload, 
  RefreshCw, 
  Filter, 
  Settings, 
  AlertCircle,
  CheckCircle,
  Clock,
  UserPlus,
  FileText,
  Zap
} from 'lucide-react';
import { Button, Badge, Tooltip } from '../ui';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo, ProcessType } from '../../services/api';

// Lazy loading des composants lourds
const EditCdoModal = React.lazy(() => import('./EditCdoModal'));
const FlowDetailsModal = React.lazy(() => import('./FlowDetailsModal'));

interface CdoActionsProps {
  onEdit?: () => void;
  onViewFlow?: () => void;
  onShare?: () => void;
  onExport?: () => void;
  onImport?: () => void;
  onRefresh?: () => void;
  className?: string;
}

export const CdoActions = memo<CdoActionsProps>(({ 
  onEdit, 
  onViewFlow, 
  onShare, 
  onExport, 
  onImport, 
  onRefresh, 
  className = '' 
}) => {
  const [state, actions] = useCdoManagement();
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [modals, setModals] = React.useState({
    edit: false,
    flow: false
  });

  // Optimisation: calculer les actions disponibles
  const availableActions = React.useMemo(() => {
    const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);
    const process = selectedCdo?.processes?.[0];
    
    return {
      hasProcess: !!process,
      hasChecklist: !!(process?.checklistTemplates?.[0]?.items?.length),
      hasURs: state.resultUnits.length > 0,
      isComplete: state.resultUnits.some(ur => ur.status === 'VALIDATED'),
      canEdit: !!onEdit,
      canViewFlow: !!onViewFlow,
      canShare: !!onShare,
      canExport: !!onExport,
      canImport: !!onImport,
      canRefresh: !!onRefresh
    };
  }, [state.selectedCdoId, state.cdos, state.resultUnits, onEdit, onViewFlow, onShare, onExport, onImport, onRefresh]);

  // Gestion optimisée des événements
  const handleAction = useCallback((action: string, handler?: () => void) => {
    switch (action) {
      case 'edit':
        setModals(prev => ({ ...prev, edit: true }));
        break;
      case 'flow':
        setModals(prev => ({ ...prev, flow: true }));
        break;
      case 'share':
        onShare?.();
        break;
      case 'export':
        onExport?.();
        break;
      case 'import':
        onImport?.();
        break;
      case 'refresh':
        onRefresh?.();
        break;
      default:
        handler?.();
    }
  }, [onShare, onExport, onImport, onRefresh]);

  const closeModal = useCallback((modal: keyof typeof modals) => {
    setModals(prev => ({ ...prev, [modal]: false }));
  }, []);

  const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);
  const process = selectedCdo?.processes?.[0];

  return (
    <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl">
            <Settings size={20} />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest">
              Actions Rapides
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
              {selectedCdo ? selectedCdo.name : 'Sélectionnez un dossier'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectedCdo && (
            <Badge variant="secondary" className="text-xs font-bold border-indigo-200 text-indigo-600">
              {availableActions.hasProcess ? 'Processus configuré' : 'Processus manquant'}
            </Badge>
          )}
          
          <Button
            variant="ghost"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            {isExpanded ? (
              <Clock size={18} className="text-slate-500" />
            ) : (
              <Zap size={18} className="text-slate-500" />
            )}
          </Button>
        </div>
      </div>

      {/* Actions principales */}
      <div className="p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Créer UR */}
          <Tooltip content="Créer une nouvelle UR">
            <Button
              onClick={() => handleAction('create')}
              disabled={!selectedCdo || !availableActions.hasProcess}
              className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-500/30"
            >
              <Plus size={14} />
              <span>Nouvelle UR</span>
            </Button>
          </Tooltip>

          {/* Modifier Processus */}
          {availableActions.canEdit && (
            <Tooltip content="Modifier le processus">
              <Button
                onClick={() => handleAction('edit')}
                disabled={!selectedCdo}
                className="flex items-center gap-2 px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Edit size={14} />
                <span>Modifier</span>
              </Button>
            </Tooltip>
          )}

          {/* Voir Flux */}
          {availableActions.canViewFlow && (
            <Tooltip content="Voir le flux de production">
              <Button
                onClick={() => handleAction('flow')}
                disabled={!selectedCdo || !availableActions.hasProcess}
                className="flex items-center gap-2 px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Eye size={14} />
                <span>Flux</span>
              </Button>
            </Tooltip>
          )}

          {/* Rafraîchir */}
          {availableActions.canRefresh && (
            <Tooltip content="Rafraîchir les données">
              <Button
                onClick={() => handleAction('refresh')}
                disabled={state.loading.actions}
                className="flex items-center gap-2 px-3 py-2 bg-slate-500 hover:bg-slate-600 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {state.loading.actions ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                <span>Rafraîchir</span>
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Actions secondaires */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="border-t border-slate-100 dark:border-slate-800"
          >
            <div className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* Partager */}
                {availableActions.canShare && (
                  <Tooltip content="Partager le dossier">
                    <Button
                      onClick={() => handleAction('share')}
                      disabled={!selectedCdo}
                      variant="outline"
                      className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Share2 size={14} />
                      <span>Partager</span>
                    </Button>
                  </Tooltip>
                )}

                {/* Exporter */}
                {availableActions.canExport && (
                  <Tooltip content="Exporter les données">
                    <Button
                      onClick={() => handleAction('export')}
                      disabled={!selectedCdo || !availableActions.hasURs}
                      variant="outline"
                      className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Download size={14} />
                      <span>Exporter</span>
                    </Button>
                  </Tooltip>
                )}

                {/* Importer */}
                {availableActions.canImport && (
                  <Tooltip content="Importer des données">
                    <Button
                      onClick={() => handleAction('import')}
                      disabled={!selectedCdo}
                      variant="outline"
                      className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Upload size={14} />
                      <span>Importer</span>
                    </Button>
                  </Tooltip>
                )}

                {/* Filtrer */}
                <Tooltip content="Filtrer les URs">
                  <Button
                    onClick={() => console.log('Filter URs')}
                    variant="outline"
                    className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Filter size={14} />
                    <span>Filtrer</span>
                  </Button>
                </Tooltip>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Statut et informations */}
      {selectedCdo && (
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Statut du processus */}
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${availableActions.hasProcess ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="font-bold text-slate-600 dark:text-slate-300">
                Processus: {availableActions.hasProcess ? 'Configuré' : 'À configurer'}
              </span>
            </div>

            {/* Checklist */}
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${availableActions.hasChecklist ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="font-bold text-slate-600 dark:text-slate-300">
                Checklist: {availableActions.hasChecklist ? 'Complète' : 'À compléter'}
              </span>
            </div>

            {/* URs générées */}
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${availableActions.hasURs ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              <span className="font-bold text-slate-600 dark:text-slate-300">
                URs: {state.resultUnits.length} générées
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Lazy loaded modals */}
      <Suspense fallback={<div className="p-4 text-center">Chargement...</div>}>
        {modals.edit && selectedCdo && (
          <EditCdoModal
            isOpen={modals.edit}
            onClose={() => closeModal('edit')}
            editingCdoData={{
              name: selectedCdo.name,
              type: process?.type || ProcessType.RECRUITMENT,
              unitPriceHT: process?.unitPriceHT || 0,
              triggerStatus: process?.triggerStatus || 'RDV_OK',
              step2TriggerStatus: process?.step2TriggerStatus || 'RDV_PLANIFIE',
              stage1Statuses: process?.stage1Statuses || [],
              stage1Name: process?.stage1Name || 'Phase 1',
              productionSteps: process?.productionSteps || [],
              customStatuses: process?.customStatuses || [],
              checklistItems: process?.checklistTemplates?.[0]?.items || []
            }}
            setEditingCdoData={(data) => console.log('Update data:', data)}
            onSave={async () => {
              console.log('Save CDO');
              closeModal('edit');
            }}
          />
        )}

        {modals.flow && selectedCdo && (
          <FlowDetailsModal
            isOpen={modals.flow}
            onClose={() => closeModal('flow')}
            selectedCdo={selectedCdo}
          />
        )}
      </Suspense>
    </div>
  );
});

CdoActions.displayName = 'CdoActions';