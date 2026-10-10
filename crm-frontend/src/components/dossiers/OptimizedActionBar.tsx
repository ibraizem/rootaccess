import React, { memo, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Eye, Pencil, Share2, Download, RefreshCw, AlertCircle } from 'lucide-react';
import { Button, Badge, Tooltip } from '../ui';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo } from '../../services/api';

interface OptimizedActionBarProps {
  onViewFlow?: () => void;
  onEdit?: () => void;
  onShare?: () => void;
  onExport?: () => void;
  onRefresh?: () => void;
  className?: string;
}

export const OptimizedActionBar = memo<OptimizedActionBarProps>(({ 
  onViewFlow, 
  onEdit, 
  onShare, 
  onExport, 
  onRefresh, 
  className = '' 
}) => {
  const [state, actions] = useCdoManagement();

  // Optimisation: calculer les informations du CDO sélectionné
  const selectedCdoInfo = useMemo(() => {
    const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);
    const process = selectedCdo?.processes?.[0];
    
    return {
      cdo: selectedCdo,
      process,
      hasProcess: !!process,
      hasURs: state.resultUnits.length > 0,
      isComplete: state.resultUnits.some(ur => ur.status === 'VALIDATED'),
      urCount: state.resultUnits.length,
      validatedCount: state.resultUnits.filter(ur => ur.status === 'VALIDATED').length
    };
  }, [state.selectedCdoId, state.cdos, state.resultUnits]);

  // Gestion optimisée des événements
  const handleAction = useCallback((action: string, handler?: () => void) => {
    switch (action) {
      case 'viewFlow':
        onViewFlow?.();
        break;
      case 'edit':
        onEdit?.();
        break;
      case 'share':
        onShare?.();
        break;
      case 'export':
        onExport?.();
        break;
      case 'refresh':
        onRefresh?.();
        break;
    }
  }, [onViewFlow, onEdit, onShare, onExport, onRefresh]);

  const selectedCdo = selectedCdoInfo.cdo;
  const process = selectedCdoInfo.process;

  if (!selectedCdo) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 ${className}`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-200 dark:bg-slate-700 rounded-xl">
              <AlertCircle size={20} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest">
                Aucun dossier sélectionné
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                Veuillez sélectionner un dossier pour afficher ses actions.
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-bold border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
              {state.cdos.length} dossiers disponibles
            </Badge>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm ${className}`}
    >
      <div className="flex items-center justify-between">
        {/* Informations principales */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl shadow-sm border border-indigo-200/50 dark:border-indigo-500/20">
              <Eye size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider italic flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                {selectedCdo.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-bold">
                <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                  {selectedCdo.id.slice(-6).toUpperCase()}
                </span>
                {process && (
                  <>
                    <span>•</span>
                    <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono">
                      {process.code}
                    </span>
                    <span>•</span>
                    <span>{process.unitPriceHT || 0}€ HT</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Statut et badges */}
          <div className="flex items-center gap-2">
            {selectedCdoInfo.hasProcess ? (
              <Badge variant="secondary" className="text-xs font-bold border-indigo-200 text-indigo-600">
                Processus configuré
              </Badge>
            ) : (
              <Badge variant="outline" className="text-xs font-bold border-amber-200 text-amber-600">
                Processus manquant
              </Badge>
            )}
            
            {selectedCdoInfo.hasURs && (
              <Badge variant="outline" className="text-xs font-bold border-emerald-200 text-emerald-600">
                {selectedCdoInfo.urCount} URs générées
              </Badge>
            )}
            
            {selectedCdoInfo.isComplete && (
              <Badge variant="outline" className="text-xs font-bold border-emerald-200 text-emerald-600">
                Production terminée
              </Badge>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          {/* Voir Flux */}
          <Tooltip content="Voir le flux de production">
            <Button
              onClick={() => handleAction('viewFlow')}
              disabled={!selectedCdoInfo.hasProcess}
              variant="outline"
              size="sm"
              className="gap-1.5 border-indigo-200 text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-400 dark:hover:bg-indigo-900/20"
            >
              <Eye size={12} />
              Flux
            </Button>
          </Tooltip>

          {/* Modifier */}
          <Tooltip content="Modifier le processus">
            <Button
              onClick={() => handleAction('edit')}
              disabled={!selectedCdoInfo.hasProcess}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Pencil size={12} />
              Modifier
            </Button>
          </Tooltip>

          {/* Partager */}
          <Tooltip content="Partager le dossier">
            <Button
              onClick={() => handleAction('share')}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Share2 size={12} />
              Partager
            </Button>
          </Tooltip>

          {/* Exporter */}
          <Tooltip content="Exporter les données">
            <Button
              onClick={() => handleAction('export')}
              disabled={!selectedCdoInfo.hasURs}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download size={12} />
              Exporter
            </Button>
          </Tooltip>

          {/* Rafraîchir */}
          <Tooltip content="Rafraîchir les données">
            <Button
              onClick={() => handleAction('refresh')}
              disabled={state.loading.actions}
              variant="outline"
              size="sm"
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw size={12} className={state.loading.actions ? 'animate-spin' : ''} />
              Rafraîchir
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Informations complémentaires */}
      {process && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          transition={{ delay: 0.1 }}
          className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
        >
          <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400 font-bold">
            <span>Statut déclencheur: {process.triggerStatus || '-'}</span>
            <span>•</span>
            <span>SLA cible: {process.slaTargetMin} min</span>
            <span>•</span>
            <span>{process.checklistTemplates?.[0]?.items?.length || 0} critères de validation</span>
          </div>
          
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-bold">Créé le:</span>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {new Date(selectedCdo.createdAt).toLocaleDateString('fr-FR')}
            </span>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
});

OptimizedActionBar.displayName = 'OptimizedActionBar';