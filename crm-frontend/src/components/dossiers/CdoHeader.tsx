import React, { memo, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Building2, 
  Calendar, 
  User, 
  Users, 
  DollarSign, 
  CheckCircle, 
  Clock, 
  Eye, 
  Pencil, 
  Share2, 
  Download, 
  AlertCircle,
  TrendingUp,
  FileText
} from 'lucide-react';
import { Button, Badge, Tooltip } from '../ui';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo } from '../../services/api';

interface CdoHeaderProps {
  onEdit?: () => void;
  onViewFlow?: () => void;
  onShare?: () => void;
  onExport?: () => void;
  className?: string;
}

export const CdoHeader = memo<CdoHeaderProps>(({ 
  onEdit, 
  onViewFlow, 
  onShare, 
  onExport, 
  className = '' 
}) => {
  const [state, actions] = useCdoManagement();

  // Optimisation: calculer les stats une seule fois
  const cdoStats = useMemo(() => {
    if (!state.selectedCdo) return null;

    const process = state.selectedCdo.processes?.[0];
    const leadsCount = state.selectedCdo._count?.leads || 0;
    const processesCount = state.selectedCdo._count?.processes || 0;
    const ordersCount = state.selectedCdo.orders?.length || 0;

    // Calcul des URs par statut
    const urStats = state.resultUnits.reduce((acc, ur) => {
      acc[ur.status] = (acc[ur.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const totalURs = state.resultUnits.length;
    const validatedURs = urStats['VALIDATED'] || 0;
    const inProgressURs = urStats['IN_PROGRESS'] || 0;
    const draftURs = urStats['DRAFT'] || 0;

    // Calcul du CA potentiel
    const potentialRevenue = totalURs * (process?.unitPriceHT || 0);
    const validatedRevenue = validatedURs * (process?.unitPriceHT || 0);

    return {
      leadsCount,
      processesCount,
      ordersCount,
      totalURs,
      validatedURs,
      inProgressURs,
      draftURs,
      potentialRevenue,
      validatedRevenue,
      process
    };
  }, [state.selectedCdo, state.resultUnits]);

  // Gestion optimisée des événements
  const handleEdit = useCallback(() => {
    onEdit?.();
  }, [onEdit]);

  const handleViewFlow = useCallback(() => {
    onViewFlow?.();
  }, [onViewFlow]);

  const handleShare = useCallback(() => {
    onShare?.();
  }, [onShare]);

  const handleExport = useCallback(() => {
    onExport?.();
  }, [onExport]);

  // Vérification de l'état du CDO sélectionné
  const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);

  if (!selectedCdo) {
    return (
      <div className={`bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 ${className}`}>
        <div className="text-center py-8">
          <AlertCircle size={48} className="mx-auto text-slate-400 dark:text-slate-600 mb-4" />
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Aucun dossier sélectionné
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Veuillez sélectionner un dossier dans la liste pour afficher ses informations.
          </p>
        </div>
      </div>
    );
  }

  const process = selectedCdo.processes?.[0];
  const isComplete = cdoStats && cdoStats.validatedURs > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`bg-gradient-to-r from-white via-indigo-50/50 to-white dark:from-slate-900 dark:via-indigo-900/20 dark:to-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-sm ${className}`}
    >
      {/* Header Principal */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          {/* Logo/Avatar */}
          <div className="relative">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-2xl shadow-lg flex items-center justify-center">
              <Building2 size={32} className="text-white" />
            </div>
            {isComplete && (
              <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center shadow-lg">
                <CheckCircle size={16} className="text-white" />
              </div>
            )}
          </div>

          {/* Informations principales */}
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                {selectedCdo.name}
              </h1>
              <Badge variant="secondary" className="text-xs font-bold border-indigo-200 text-indigo-600">
                {selectedCdo.id.slice(-6).toUpperCase()}
              </Badge>
              {process && (
                <Badge variant="outline" className="text-xs font-bold border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {process.code}
                </Badge>
              )}
            </div>
            
            <div className="flex items-center gap-4 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1">
                <Calendar size={16} className="text-slate-400" />
                <span>Créé le {new Date(selectedCdo.createdAt).toLocaleDateString('fr-FR')}</span>
              </div>
              {process && (
                <div className="flex items-center gap-1">
                  <Clock size={16} className="text-slate-400" />
                  <span>SLA: {process.slaTargetMin} min</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions principales */}
        <div className="flex items-center gap-3">
          {onViewFlow && (
            <Tooltip content="Voir le flux de production">
              <Button
                onClick={handleViewFlow}
                variant="outline"
                className="flex items-center gap-2 px-4 py-2 border-indigo-200 text-indigo-600 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-400 dark:hover:bg-indigo-900/20"
              >
                <Eye size={16} />
                <span className="text-sm font-bold">Voir le flux</span>
              </Button>
            </Tooltip>
          )}

          {onEdit && (
            <Tooltip content="Modifier le dossier">
              <Button
                onClick={handleEdit}
                variant="outline"
                className="flex items-center gap-2 px-4 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil size={16} />
                <span className="text-sm font-bold">Modifier</span>
              </Button>
            </Tooltip>
          )}

          {onShare && (
            <Tooltip content="Partager le dossier">
              <Button
                onClick={handleShare}
                variant="outline"
                className="flex items-center gap-2 px-4 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Share2 size={16} />
                <span className="text-sm font-bold">Partager</span>
              </Button>
            </Tooltip>
          )}

          {onExport && (
            <Tooltip content="Exporter les données">
              <Button
                onClick={handleExport}
                variant="outline"
                className="flex items-center gap-2 px-4 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Download size={16} />
                <span className="text-sm font-bold">Exporter</span>
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Stats principales */}
      {cdoStats && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="grid grid-cols-1 md:grid-cols-4 gap-4"
        >
          {/* Leads */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center">
                  <Users size={20} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">Leads</p>
                  <p className="text-base font-black text-slate-900 dark:text-white">{cdoStats.leadsCount}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-bold">Total</p>
              </div>
            </div>
          </div>

          {/* URs en cours */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center">
                  <Clock size={20} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">En Production</p>
                  <p className="text-base font-black text-slate-900 dark:text-white">{cdoStats.inProgressURs}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-bold">URs</p>
              </div>
            </div>
          </div>

          {/* URs Validées */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                  <CheckCircle size={20} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">Validées</p>
                  <p className="text-base font-black text-slate-900 dark:text-white">{cdoStats.validatedURs}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-bold">URs</p>
              </div>
            </div>
          </div>

          {/* CA Potentiel */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">CA Potentiel</p>
                  <p className="text-base font-black text-slate-900 dark:text-white">
                    {cdoStats.potentialRevenue.toLocaleString()}€
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-bold">HT</p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Informations du processus */}
      {process && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.3 }}
          className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {/* Prix unitaire */}
          <div className="bg-gradient-to-r from-indigo-50 to-indigo-100 dark:from-indigo-900/20 dark:to-indigo-800/20 rounded-xl p-4 border border-indigo-200 dark:border-indigo-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-500 text-white rounded-xl flex items-center justify-center">
                <DollarSign size={20} />
              </div>
              <div>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wide">Prix Unitaire</p>
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {process.unitPriceHT || 0}€ HT
                </p>
              </div>
            </div>
          </div>

          {/* Statut déclencheur */}
          <div className="bg-gradient-to-r from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 rounded-xl p-4 border border-amber-200 dark:border-amber-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500 text-white rounded-xl flex items-center justify-center">
                <FileText size={20} />
              </div>
              <div>
                <p className="text-xs text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wide">Déclencheur</p>
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {process.triggerStatus || '-'}
                </p>
              </div>
            </div>
          </div>

          {/* Checklist */}
          <div className="bg-gradient-to-r from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-800/20 rounded-xl p-4 border border-emerald-200 dark:border-emerald-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center">
                <CheckCircle size={20} />
              </div>
              <div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wide">Checklist</p>
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {process.checklistTemplates?.[0]?.items?.length || 0} critères
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Statut global */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.3 }}
        className="mt-6 flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700"
      >
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${isComplete ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
              {isComplete ? 'Production terminée' : 'En cours de production'}
            </span>
          </div>
          
          {cdoStats && (
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-bold">
              <span>{cdoStats.totalURs} URs générées</span>
              <span>•</span>
              <span>{cdoStats.draftURs} brouillons</span>
              <span>•</span>
              <span>{cdoStats.inProgressURs} en cours</span>
            </div>
          )}
        </div>

        {cdoStats && cdoStats.validatedURs > 0 && (
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">CA Réalisé</p>
            <p className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {cdoStats.validatedRevenue.toLocaleString()}€ HT
            </p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
});

CdoHeader.displayName = 'CdoHeader';