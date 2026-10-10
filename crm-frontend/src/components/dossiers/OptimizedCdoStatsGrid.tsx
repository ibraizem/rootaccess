import React, { memo, useMemo } from 'react';
import { motion } from 'framer-motion';
import { 
  FileCheck, 
  DollarSign, 
  Clock, 
  Users, 
  Building2, 
  CheckCircle, 
  TrendingUp, 
  AlertCircle,
  Calendar,
  FileText
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo } from '../../services/api';

interface OptimizedCdoStatsGridProps {
  className?: string;
}

export const OptimizedCdoStatsGrid = memo<OptimizedCdoStatsGridProps>(({ className = '' }) => {
  const [state] = useCdoManagement();

  // Optimisation: calculer toutes les stats en une seule passe
  const stats = useMemo(() => {
    const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);
    const process = selectedCdo?.processes?.[0];
    
    if (!selectedCdo || !process) {
      return {
        cdo: null,
        process: null,
        totalLeads: 0,
        totalProcesses: 0,
        totalOrders: 0,
        totalURs: 0,
        validatedURs: 0,
        inProgressURs: 0,
        draftURs: 0,
        potentialRevenue: 0,
        validatedRevenue: 0,
        checklistItems: 0,
        completionRate: 0,
        isComplete: false,
        hasIssues: false
      };
    }

    // Calcul des URs par statut
    const urStats = state.resultUnits.reduce((acc, ur) => {
      acc[ur.status] = (acc[ur.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const totalURs = state.resultUnits.length;
    const validatedURs = urStats['VALIDATED'] || 0;
    const inProgressURs = urStats['IN_PROGRESS'] || 0;
    const draftURs = urStats['DRAFT'] || 0;

    // Calcul du CA
    const unitPrice = process.unitPriceHT || 0;
    const potentialRevenue = totalURs * unitPrice;
    const validatedRevenue = validatedURs * unitPrice;

    // Calcul de la checklist
    const checklistItems = process.checklistTemplates?.[0]?.items?.length || 0;
    const completionRate = totalURs > 0 ? (validatedURs / totalURs) * 100 : 0;

    // Détection des problèmes
    const hasIssues = draftURs > 0 || inProgressURs > 0;

    return {
      cdo: selectedCdo,
      process,
      totalLeads: selectedCdo._count?.leads || 0,
      totalProcesses: selectedCdo._count?.processes || 0,
      totalOrders: selectedCdo.orders?.length || 0,
      totalURs,
      validatedURs,
      inProgressURs,
      draftURs,
      potentialRevenue,
      validatedRevenue,
      checklistItems,
      completionRate,
      isComplete: validatedURs > 0,
      hasIssues
    };
  }, [state.selectedCdoId, state.cdos, state.resultUnits]);

  if (!stats.cdo || !stats.process) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`grid grid-cols-1 md:grid-cols-4 gap-4 ${className}`}
      >
        <Card className="p-6 bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="text-center py-8">
            <AlertCircle size={48} className="mx-auto text-slate-400 dark:text-slate-600 mb-4" />
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Aucun dossier sélectionné
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Veuillez sélectionner un dossier pour afficher ses statistiques.
            </p>
          </div>
        </Card>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`grid grid-cols-1 md:grid-cols-4 gap-4 ${className}`}
    >
      {/* Processus */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="p-5 bg-gradient-to-br from-indigo-50 to-indigo-100 dark:from-indigo-900/20 dark:to-indigo-800/20 border border-indigo-200 dark:border-indigo-500/30 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-2 h-2 rounded-full bg-indigo-500"></div>
            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">Processus</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500 text-white rounded-xl shadow-sm">
              <FileCheck size={20} />
            </div>
            <div className="overflow-hidden">
              <div className="text-base font-bold text-slate-900 dark:text-white truncate" title={stats.process.name}>
                {stats.process.name}
              </div>
              <div className="text-xs text-slate-500 font-mono truncate" title={stats.process.code}>
                {stats.process.code}
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-bold">Créé le</span>
            <span className="font-bold text-slate-600 dark:text-slate-300">
              {new Date(stats.cdo.createdAt).toLocaleDateString('fr-FR')}
            </span>
          </div>
        </Card>
      </motion.div>

      {/* Tarification */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2 }}
      >
        <Card className="p-5 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-800/20 border border-emerald-200 dark:border-emerald-500/30 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">Tarification</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500 text-white rounded-xl shadow-sm">
              <DollarSign size={20} />
            </div>
            <div>
              <div className="text-base font-black text-slate-900 dark:text-white">
                {stats.process.unitPriceHT?.toLocaleString() || '0'} <span className="text-sm font-normal text-slate-500">€ HT</span>
              </div>
              <div className="text-xs text-slate-500 font-bold">Par Unité de Résultat</div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-bold">CA Potentiel</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {stats.potentialRevenue.toLocaleString()}€
            </span>
          </div>
        </Card>
      </motion.div>

      {/* Déclencheur */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.3 }}
      >
        <Card className="p-5 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 border border-amber-200 dark:border-amber-500/30 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-2 h-2 rounded-full bg-amber-500"></div>
            <span className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-wide">Déclencheur</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-sm">
              <Clock size={20} />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {stats.process.triggerStatus || 'RDV_OK'}
              </div>
              <div className="text-xs text-slate-500 font-bold">Statut requis pour UR</div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-bold">SLA Cible</span>
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {stats.process.slaTargetMin} min
            </span>
          </div>
        </Card>
      </motion.div>

      {/* Conformité */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.4 }}
      >
        <Card className="p-5 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 border border-blue-200 dark:border-blue-500/30 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
            <span className="text-xs font-black text-blue-600 dark:text-blue-400 uppercase tracking-wide">Conformité</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-500 text-white rounded-xl shadow-sm">
              <FileText size={20} />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {stats.checklistItems}
              </div>
              <div className="text-xs text-slate-500 font-bold">Critères de validation</div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-bold">Taux de complétion</span>
            <span className={`font-bold ${stats.completionRate === 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-600 dark:text-blue-400'}`}>
              {Math.round(stats.completionRate)}%
            </span>
          </div>
        </Card>
      </motion.div>

      {/* Statistiques avancées */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5 }}
        className="md:col-span-2"
      >
        <Card className="p-5 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-slate-500"></div>
              <span className="text-xs font-black text-slate-600 dark:text-slate-300 uppercase tracking-wide">Statistiques</span>
            </div>
            {stats.hasIssues && (
              <Badge variant="outline" className="text-xs font-bold border-amber-200 text-amber-600">
                En cours de production
              </Badge>
            )}
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Leads */}
            <div className="text-center">
              <div className="flex items-center justify-center w-10 h-10 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl mx-auto mb-2">
                <Users size={20} />
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white">{stats.totalLeads}</div>
              <div className="text-xs text-slate-500 font-bold">Leads</div>
            </div>

            {/* URs Validées */}
            <div className="text-center">
              <div className="flex items-center justify-center w-10 h-10 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl mx-auto mb-2">
                <CheckCircle size={20} />
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white">{stats.validatedURs}</div>
              <div className="text-xs text-slate-500 font-bold">Validées</div>
            </div>

            {/* URs en cours */}
            <div className="text-center">
              <div className="flex items-center justify-center w-10 h-10 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 rounded-xl mx-auto mb-2">
                <Clock size={20} />
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white">{stats.inProgressURs}</div>
              <div className="text-xs text-slate-500 font-bold">En cours</div>
            </div>

            {/* CA Réalisé */}
            <div className="text-center">
              <div className="flex items-center justify-center w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-xl mx-auto mb-2">
                <TrendingUp size={20} />
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white">
                {stats.validatedRevenue.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 font-bold">€ CA Réalisé</div>
            </div>
          </div>

          {/* Informations complémentaires */}
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500 font-bold border-t border-slate-200 dark:border-slate-700 pt-3">
            <div className="flex items-center gap-4">
              <span>{stats.totalURs} URs générées</span>
              <span>•</span>
              <span>{stats.draftURs} brouillons</span>
              <span>•</span>
              <span>{stats.totalOrders} commandes</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar size={12} />
              <span>{new Date(stats.cdo.updatedAt).toLocaleDateString('fr-FR')}</span>
            </div>
          </div>
        </Card>
      </motion.div>
    </motion.div>
  );
});

OptimizedCdoStatsGrid.displayName = 'OptimizedCdoStatsGrid';