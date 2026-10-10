import React, { memo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, Plus, X, Search, Filter, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import { useCdoManagement } from './hooks/useCdoManagement';
import { Cdo } from '../../services/api';

interface CdoSelectorProps {
  onCdoSelect?: (cdo: Cdo) => void;
  onCreateCdo?: () => void;
  className?: string;
}

export const CdoSelector = memo<CdoSelectorProps>(({ onCdoSelect, onCreateCdo, className = '' }) => {
  const [state, actions] = useCdoManagement();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [isExpanded, setIsExpanded] = React.useState(true);
  const [isCreating, setIsCreating] = React.useState(false);

  // Filtrage optimisé avec memo
  const filteredCdos = React.useMemo(() => {
    if (!state.cdos) return [];
    
    return state.cdos.filter(cdo =>
      cdo.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      cdo.id.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [state.cdos, searchTerm]);

  // Gestion optimisée des événements
  const handleCdoSelect = useCallback((cdo: Cdo) => {
    actions.selectCdo(cdo.id);
    onCdoSelect?.(cdo);
  }, [actions, onCdoSelect]);

  const handleCreateCdo = useCallback(async () => {
    if (!onCreateCdo) return;
    
    setIsCreating(true);
    try {
      onCreateCdo();
    } finally {
      setIsCreating(false);
    }
  }, [onCreateCdo]);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchTerm('');
  }, []);

  const toggleExpanded = useCallback(() => {
    setIsExpanded(!isExpanded);
  }, [isExpanded]);

  // Styles optimisés
  const containerClasses = `
    ${className}
    bg-white dark:bg-slate-900
    border border-slate-200 dark:border-slate-800
    rounded-2xl
    shadow-sm
    hover:shadow-md
    transition-all
    duration-300
    overflow-hidden
  `;

  const selectedCdo = state.cdos.find(cdo => cdo.id === state.selectedCdoId);

  return (
    <div className={containerClasses}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl shadow-sm border border-indigo-200/50 dark:border-indigo-500/20">
            <Building2 size={20} />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest">
              Sélection du Dossier
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
              {state.cdos.length} dossier(s) disponible(s)
            </p>
          </div>
          {selectedCdo && (
            <Badge variant="secondary" className="ml-2">
              Actif: {selectedCdo.name}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onCreateCdo && (
            <Button
              onClick={handleCreateCdo}
              disabled={isCreating}
              className="flex items-center gap-2 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-all disabled:opacity-50"
            >
              {isCreating ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Création...
                </>
              ) : (
                <>
                  <Plus size={14} />
                  Nouveau
                </>
              )}
            </Button>
          )}
          
          <Button
            variant="ghost"
            onClick={toggleExpanded}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            {isExpanded ? (
              <ChevronUp size={18} className="text-slate-500" />
            ) : (
              <ChevronDown size={18} className="text-slate-500" />
            )}
          </Button>
        </div>
      </div>

      {/* Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            {/* Search Bar */}
            <div className="p-4 border-b border-slate-50 dark:border-slate-800/50">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Rechercher un dossier..."
                  value={searchTerm}
                  onChange={handleSearchChange}
                  className="pl-10 pr-10 bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 focus:border-indigo-400 dark:focus:border-indigo-500"
                />
                {searchTerm && (
                  <button
                    onClick={clearSearch}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* CDO List */}
            <div className="max-h-96 overflow-y-auto">
              {state.loading.cdos ? (
                <div className="p-6 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-bold">Chargement...</p>
                </div>
              ) : filteredCdos.length === 0 ? (
                <div className="p-6 text-center">
                  <Filter size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-bold">
                    {searchTerm ? 'Aucun dossier correspondant à votre recherche' : 'Aucun dossier disponible'}
                  </p>
                  {searchTerm && (
                    <button
                      onClick={clearSearch}
                      className="mt-2 text-xs text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-bold"
                    >
                      Effacer la recherche
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-50 dark:divide-slate-800/50">
                  {filteredCdos.map((cdo, index) => {
                    const isSelected = state.selectedCdoId === cdo.id;
                    const process = cdo.processes?.[0];
                    
                    return (
                      <motion.button
                        key={cdo.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05 }}
                        onClick={() => handleCdoSelect(cdo)}
                        className={`
                          w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all duration-200
                          ${isSelected 
                            ? 'bg-indigo-50 dark:bg-indigo-900/20 border-l-4 border-indigo-500' 
                            : 'hover:translate-x-1'
                          }
                        `}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            {/* Avatar */}
                            <div className={`
                              w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm flex-shrink-0
                              ${isSelected 
                                ? 'bg-indigo-600' 
                                : 'bg-slate-400 dark:bg-slate-600'
                              }
                            `}>
                              {cdo.name.slice(0, 2).toUpperCase()}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className={`
                                  font-black text-sm truncate
                                  ${isSelected 
                                    ? 'text-indigo-900 dark:text-indigo-100' 
                                    : 'text-slate-900 dark:text-white'
                                  }
                                `}>
                                  {cdo.name}
                                </h4>
                                {isSelected && (
                                  <Badge variant="outline" className="text-xs font-bold border-indigo-200 text-indigo-600">
                                    Actif
                                  </Badge>
                                )}
                              </div>
                              
                              <div className="flex items-center gap-3 mt-1">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                  {cdo.id.slice(-6).toUpperCase()}
                                </span>
                                {process && (
                                  <span className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono">
                                    {process.code}
                                  </span>
                                )}
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  {new Date(cdo.createdAt).toLocaleDateString('fr-FR')}
                                </span>
                              </div>

                              {/* Process Info */}
                              {process && (
                                <div className="flex items-center gap-4 mt-2 text-xs">
                                  <span className="text-slate-600 dark:text-slate-300 font-bold">
                                    {process.unitPriceHT || 0}€ HT
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {process.triggerStatus || 'RDV_OK'}
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {process.checklistTemplates?.[0]?.items?.length || 0} critères
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {isSelected && (
                              <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
                            )}
                            <span className={`text-xs font-bold px-2 py-1 rounded ${
                              isSelected 
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300' 
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}>
                              {cdo._count?.leads || 0} leads
                            </span>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            {filteredCdos.length > 0 && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800/50">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold">
                  <span>
                    {filteredCdos.length} sur {state.cdos.length} dossier(s)
                  </span>
                  {searchTerm && (
                    <button
                      onClick={clearSearch}
                      className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                    >
                      Effacer filtre
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

CdoSelector.displayName = 'CdoSelector';