import React, { memo, useMemo, useCallback, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, 
  Filter, 
  Calendar, 
  User, 
  Building2, 
  FileText, 
  CheckCircle, 
  Clock, 
  Loader2, 
  AlertCircle,
  Eye,
  Plus,
  Download,
  Upload,
  Share2,
  RefreshCw
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

import { useCdoManagement } from './hooks/useCdoManagement';
import { ResultUnit, ResultUnitStatus } from '../../services/api';
import VirtualizedResultUnitsTable from './VirtualizedResultUnitsTable';

interface ResultUnitsSectionProps {
  onToggleChecklist: (unitId: string, itemId: string, status: boolean) => void;
  onSyncChecklist: (unitId: string) => void;
  onSubmitUR: (unitId: string) => void;
  onValidateUR: (unitId: string) => void;
  onRejectUR: (params: { unitId: string, reason: string }) => void;
  onDeleteUR: (params: { unitId: string, reason: string }) => void;
  onViewLead: (ur: ResultUnit) => void;
  className?: string;
}

export const ResultUnitsSection = memo<ResultUnitsSectionProps>(({ 
  onToggleChecklist, 
  onSyncChecklist, 
  onSubmitUR, 
  onValidateUR, 
  onRejectUR, 
  onDeleteUR, 
  onViewLead, 
  className = '' 
}) => {
  const [state, actions] = useCdoManagement();
  const [filters, setFilters] = useState({
    status: [] as ResultUnitStatus[],
    leadName: '',
    company: '',
    dateRange: { start: '', end: '' },
    sortBy: 'createdAt',
    sortOrder: 'desc' as 'asc' | 'desc'
  });
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Optimisation: calculer les stats des URs
  const urStats = useMemo(() => {
    const stats = {
      [ResultUnitStatus.DRAFT]: 0,
      [ResultUnitStatus.IN_PROGRESS]: 0,
      [ResultUnitStatus.SUBMITTED]: 0,
      [ResultUnitStatus.VALIDATED]: 0,
      [ResultUnitStatus.REJECTED]: 0,
      [ResultUnitStatus.CANCELLED]: 0
    };

    state.resultUnits.forEach(ur => {
      stats[ur.status]++;
    });

    return stats;
  }, [state.resultUnits]);

  // Optimisation: calculer les filtres appliqués
  const appliedFiltersCount = useMemo(() => {
    let count = 0;
    if (filters.status.length > 0) count++;
    if (filters.leadName) count++;
    if (filters.company) count++;
    if (filters.dateRange.start || filters.dateRange.end) count++;
    return count;
  }, [filters]);

  // Gestion optimisée des filtres
  const handleFilterChange = useCallback((key: string, value: any) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    (actions as any).setFilters({ [key]: value });
  }, [actions]);

  const handleStatusFilter = useCallback((status: ResultUnitStatus) => {
    setFilters(prev => ({
      ...prev,
      status: prev.status.includes(status) 
        ? prev.status.filter(s => s !== status)
        : [...prev.status, status]
    }));
    (actions as any).setFilters({ status: filters.status.includes(status) 
      ? filters.status.filter(s => s !== status)
      : [...filters.status, status]
    });
  }, [actions, filters.status]);

  const clearFilters = useCallback(() => {
    setFilters({
      status: [],
      leadName: '',
      company: '',
      dateRange: { start: '', end: '' },
      sortBy: 'createdAt',
      sortOrder: 'desc'
    });
    (actions as any).setFilters({
      status: undefined,
      leadName: '',
      company: '',
      dateRange: { start: undefined, end: undefined },
      sortBy: 'createdAt',
      sortOrder: 'desc'
    });
  }, [actions]);

  const exportData = useCallback(async () => {
    setIsExporting(true);
    try {
      // Logique d'export à implémenter
      console.log('Exporting data with filters:', filters);
      // actions.exportData(filters);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setIsExporting(false);
    }
  }, [filters]);

  const refreshData = useCallback(() => {
    actions.refreshResultUnits();
  }, [actions]);

  // Vérification de sélection
  const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl">
              <FileText size={20} />
            </div>
            <div>
              <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Unités de Résultat
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-bold">
                {selectedCdo ? selectedCdo.name : 'Sélectionnez un dossier'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Export */}
            <Button
              onClick={exportData}
              disabled={isExporting || state.resultUnits.length === 0}
              variant="outline"
              className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isExporting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}
              <span>Exporter</span>
            </Button>

            {/* Rafraîchir */}
            <Button
              onClick={refreshData}
              disabled={state.loading.actions}
              variant="outline"
              className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw size={16} className={state.loading.actions ? 'animate-spin' : ''} />
              <span>Rafraîchir</span>
            </Button>

            {/* Filtres */}
            <Button
              onClick={() => setIsFiltersExpanded(!isFiltersExpanded)}
              variant="outline"
              className="flex items-center gap-2 px-3 py-2 border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Filter size={16} />
              <span>Filtres</span>
              {appliedFiltersCount > 0 && (
                <Badge variant="secondary" className="text-xs font-bold">
                  {appliedFiltersCount}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-2 md:grid-cols-6 gap-4"
        >
          <div className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-700 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-slate-500 text-white rounded-xl flex items-center justify-center">
                <FileText size={20} />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">Total</p>
                <p className="text-base font-black text-slate-900 dark:text-white">{state.resultUnits.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 rounded-xl p-4 border border-amber-200 dark:border-amber-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500 text-white rounded-xl flex items-center justify-center">
                <Clock size={20} />
              </div>
              <div>
                <p className="text-xs text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wide">En Cours</p>
                <p className="text-base font-black text-slate-900 dark:text-white">{urStats.IN_PROGRESS}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-800/20 rounded-xl p-4 border border-emerald-200 dark:border-emerald-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-500 text-white rounded-xl flex items-center justify-center">
                <CheckCircle size={20} />
              </div>
              <div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wide">Validées</p>
                <p className="text-base font-black text-slate-900 dark:text-white">{urStats.VALIDATED}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 rounded-xl p-4 border border-blue-200 dark:border-blue-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-500 text-white rounded-xl flex items-center justify-center">
                <User size={20} />
              </div>
              <div>
                <p className="text-xs text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wide">Leads</p>
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {new Set(state.resultUnits.map(ur => ur.leadId)).size}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-indigo-50 to-indigo-100 dark:from-indigo-900/20 dark:to-indigo-800/20 rounded-xl p-4 border border-indigo-200 dark:border-indigo-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-500 text-white rounded-xl flex items-center justify-center">
                <Building2 size={20} />
              </div>
              <div>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wide">Entreprises</p>
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {new Set(state.resultUnits.map(ur => ur.lead?.company)).size}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-rose-50 to-rose-100 dark:from-rose-900/20 dark:to-rose-800/20 rounded-xl p-4 border border-rose-200 dark:border-rose-500/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-rose-500 text-white rounded-xl flex items-center justify-center">
                <AlertCircle size={20} />
              </div>
              <div>
                <p className="text-xs text-rose-600 dark:text-rose-400 font-bold uppercase tracking-wide">Rejetées</p>
                <p className="text-base font-black text-slate-900 dark:text-white">{urStats.REJECTED}</p>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Filtres avancés */}
      <AnimatePresence>
        {isFiltersExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
              {/* Recherche par nom */}
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide mb-2">
                  Nom du contact
                </label>
                <Input
                  type="text"
                  placeholder="Rechercher un contact..."
                  value={filters.leadName}
                  onChange={(e) => handleFilterChange('leadName', e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                />
              </div>

              {/* Recherche par entreprise */}
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide mb-2">
                  Entreprise
                </label>
                <Input
                  type="text"
                  placeholder="Rechercher une entreprise..."
                  value={filters.company}
                  onChange={(e) => handleFilterChange('company', e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                />
              </div>

              {/* Statuts */}
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide mb-2">
                  Statuts
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(ResultUnitStatus).map(status => (
                    <Button
                      key={status}
                      onClick={() => handleStatusFilter(status)}
                      variant={filters.status.includes(status) ? "default" as any : "outline" as any}
                      className={`text-xs font-bold capitalize ${
                        filters.status.includes(status) 
                          ? 'bg-indigo-500 text-white hover:bg-indigo-600' 
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {status.toLowerCase().replace('_', ' ')}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Dates */}
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide mb-2">
                  Période
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="date"
                    value={filters.dateRange.start}
                    onChange={(e) => handleFilterChange('dateRange', { ...filters.dateRange, start: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                  />
                  <Input
                    type="date"
                    value={filters.dateRange.end}
                    onChange={(e) => handleFilterChange('dateRange', { ...filters.dateRange, end: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Actions filtres */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                  {appliedFiltersCount} filtre(s) appliqué(s)
                </span>
                {appliedFiltersCount > 0 && (
                  <Button
                    onClick={clearFilters}
                    variant="ghost"
                    className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    Effacer
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={filters.sortBy}
                  onChange={(e) => handleFilterChange('sortBy', e.target.value)}
                  className="text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 rounded-lg px-3 py-2"
                >
                  <option value="createdAt">Date de création</option>
                  <option value="status">Statut</option>
                  <option value="leadName">Nom du contact</option>
                  <option value="company">Entreprise</option>
                </select>
                
                <select
                  value={filters.sortOrder}
                  onChange={(e) => handleFilterChange('sortOrder', e.target.value)}
                  className="text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 rounded-lg px-3 py-2"
                >
                  <option value="desc">Décroissant</option>
                  <option value="asc">Croissant</option>
                </select>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tableau des URs */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden"
      >
        {state.loading.resultUnits && state.resultUnits.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <Loader2 className="animate-spin text-indigo-600 mx-auto mb-4" size={40} />
              <p className="text-sm text-slate-500 dark:text-slate-400 font-bold">Chargement des URs...</p>
            </div>
          </div>
        ) : (
          <VirtualizedResultUnitsTable
            resultUnits={state.resultUnits}
            loading={state.loading.resultUnits}
            userRole="MANAGER"
            onToggleChecklist={onToggleChecklist}
            onSyncChecklist={onSyncChecklist}
            onSyncPrice={() => {}}
            onSubmitUR={onSubmitUR}
            onValidateUR={onValidateUR}
            onRejectUR={onRejectUR}
            onDeleteUR={onDeleteUR}
            onViewLead={onViewLead}
          />
        )}
      </motion.div>
    </div>
  );
});

ResultUnitsSection.displayName = 'ResultUnitsSection';