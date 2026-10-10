import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Compass, Database, History, Plug, Sun, Store, ShoppingCart,
  Target, CheckSquare, MessageCircle, Calendar, Users, Shield, Settings,
  Mail, CreditCard, Gauge, KeyRound, Package, FileSpreadsheet, ArrowRightLeft,
  Loader2, Send,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { getWorkflowTerm } from '../lib/workflowTerms';
import { useProcess } from '../contexts/ProcessContext';
import apiService from '../services/api';
import { buyerApi, CatalogArtisan } from '../services/buyer-api';
import type { Lead, Campaign, Task } from '../types';

interface CommandPaletteProps {
  onClose: () => void;
}

const NAV_ITEMS = [
  { label: 'Supervision', path: '/', icon: FileSpreadsheet, category: 'Supervision' },
  { label: 'Salle de contrôle', path: '/dossiers', icon: FileSpreadsheet, category: 'Supervision' },
  { label: 'Campagnes', path: '/campaigns', icon: Target, category: 'Opérations' },
  { label: 'Tâches', path: '/tasks', icon: CheckSquare, category: 'Opérations' },
  { label: 'Communications', path: '/communications', icon: MessageCircle, category: 'Opérations' },
  { label: 'Rendez-vous', path: '/appointments', icon: Calendar, category: 'Opérations' },
  { label: 'Prospection', path: '/lead/prospection', icon: Compass, category: 'Allax Lead' },
  { label: 'Pipeline', path: '/leads', icon: Database, category: 'Allax Lead' },
  { label: 'Historique', path: '/lead/history', icon: History, category: 'Allax Lead' },

  { label: 'Catalogue artisans', path: '/buyer/catalog', icon: Store, category: 'Allax Artisans' },
  { label: 'Mes lots', path: '/buyer/lots', icon: ShoppingCart, category: 'Allax Artisans' },
  { label: 'Calendrier', path: '/social/calendar', icon: Calendar, category: 'Social Media' },
  { label: 'Publier', path: '/social/new', icon: Send, category: 'Social Media' },
  { label: 'Média', path: '/social/media', icon: Mail, category: 'Social Media' },
  { label: 'Utilisateurs', path: '/team', icon: Users, category: 'Administration' },
  { label: 'Paramètres', path: '/settings', icon: Settings, category: 'Administration' },
  { label: 'Facturation', path: '/allax/billing', icon: CreditCard, category: 'Administration' },
  { label: 'Consommation Allax', path: '/allax/usage', icon: Gauge, category: 'Administration' },
] as const;

type ResultItem =
  | { type: 'navigation'; label: string; path: string; icon: React.ElementType; category: string }
  | { type: 'lead'; item: Lead }
  | { type: 'artisan'; item: CatalogArtisan }
  | { type: 'campaign'; item: Campaign }
  | { type: 'task'; item: Task };

export function CommandPalette({ onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [artisans, setArtisans] = useState<CatalogArtisan[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const { processes, activeProcessId } = useProcess();
  const activeProcess = processes.find(p => p.id === activeProcessId);
  const pipelineLabel = getWorkflowTerm(activeProcess?.type).pipelineLabel;

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Navigation items filtered by query
  const navResults = useMemo(() => {
    if (!query.trim()) return NAV_ITEMS.slice(0, 8);
    const q = query.toLowerCase();
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    ).slice(0, 5);
  }, [query]);

  // All flat results for keyboard navigation
  const allResults: ResultItem[] = useMemo(() => {
    const items: ResultItem[] = [];
    navResults.forEach((n) => items.push({ type: 'navigation', ...n }));
    leads.forEach((l) => items.push({ type: 'lead', item: l }));
    artisans.forEach((a) => items.push({ type: 'artisan', item: a }));
    campaigns.forEach((c) => items.push({ type: 'campaign', item: c }));
    tasks.forEach((t) => items.push({ type: 'task', item: t }));
    return items;
  }, [navResults, leads, artisans, campaigns, tasks]);

  // Debounced search
  useEffect(() => {
    if (!query.trim()) {
      setLeads([]);
      setArtisans([]);
      setCampaigns([]);
      setTasks([]);
      setActiveIndex(0);
      return;
    }

    setLoading(true);
    setActiveIndex(0);
    const timer = setTimeout(async () => {
      try {
        const [searchRes, catalogRes] = await Promise.all([
          apiService.aiSearch(query).catch(() => null),
          buyerApi.catalog({ search: query, pageSize: 5 }).catch(() => ({ items: [], total: 0, page: 1, pageSize: 5 })),
        ]);
        if (searchRes) {
          setLeads(searchRes.results.leads.slice(0, 5));
          setCampaigns(searchRes.results.campaigns.slice(0, 3));
          setTasks(searchRes.results.tasks.slice(0, 3));
        }
        setArtisans(catalogRes.items.slice(0, 5));
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = useCallback((item: ResultItem) => {
    switch (item.type) {
      case 'navigation':
        navigate(item.path);
        break;
      case 'lead':
        navigate('/leads');
        break;
      case 'artisan':
        navigate('/buyer/catalog');
        break;
      case 'campaign':
        navigate('/campaigns');
        break;
      case 'task':
        navigate('/tasks');
        break;
    }
    onClose();
  }, [navigate, onClose]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIndex((i) => (i + 1) % Math.max(allResults.length, 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIndex((i) => (i - 1 + allResults.length) % Math.max(allResults.length, 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (allResults[activeIndex]) handleSelect(allResults[activeIndex]);
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [allResults, activeIndex, handleSelect, onClose]
  );

  // Scroll active item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const hasResults = navResults.length > 0 || leads.length > 0 || artisans.length > 0 || campaigns.length > 0 || tasks.length > 0;

  let globalIndex = -1;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={onClose}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className="relative w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-2xl shadow-2xl border border-slate-200/60 dark:border-slate-800/50 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200/60 dark:border-slate-800/50">
          <Search size={18} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Rechercher pages, leads, artisans, campagnes..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none"
          />
          {loading && <Loader2 size={16} className="text-blue-500 animate-spin shrink-0" />}
          <kbd className="text-[10px] font-black px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded border border-slate-200 dark:border-slate-700">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto p-2">
          {!hasResults && !loading && query.trim() && (
            <p className="text-center text-sm text-slate-400 py-8">Aucun résultat pour "{query}"</p>
          )}

          {!hasResults && !loading && !query.trim() && (
            <p className="text-center text-sm text-slate-400 py-8">Tapez pour rechercher...</p>
          )}

          {/* Navigation */}
          {navResults.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Navigation
              </p>
              {navResults.map((item) => {
                globalIndex++;
                const idx = globalIndex;
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    data-index={idx}
                    onClick={() => handleSelect({ type: 'navigation', ...item })}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm transition-colors",
                      idx === activeIndex
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="truncate">{item.path === '/leads' ? pipelineLabel : item.label}</span>
                    <span className="ml-auto text-[10px] text-slate-400 shrink-0">{item.category}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Leads */}
          {leads.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Leads ({leads.length})
              </p>
              {leads.map((lead) => {
                globalIndex++;
                const idx = globalIndex;
                return (
                  <button
                    key={lead.id}
                    data-index={idx}
                    onClick={() => handleSelect({ type: 'lead', item: lead })}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm transition-colors",
                      idx === activeIndex
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <Database size={16} className="shrink-0" />
                    <div className="flex-1 min-w-0 text-left">
                      <p className="truncate font-medium">{lead.company || lead.contactName || 'Sans nom'}</p>
                      <p className="truncate text-xs text-slate-400">{lead.email || lead.phone || lead.address || ''}</p>
                    </div>
                    <span className="ml-auto text-[10px] text-slate-400 shrink-0">Lead</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Artisans */}
          {artisans.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Artisans ({artisans.length})
              </p>
              {artisans.map((artisan) => {
                globalIndex++;
                const idx = globalIndex;
                return (
                  <button
                    key={artisan.id}
                    data-index={idx}
                    onClick={() => handleSelect({ type: 'artisan', item: artisan })}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm transition-colors",
                      idx === activeIndex
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <Store size={16} className="shrink-0" />
                    <div className="flex-1 min-w-0 text-left">
                      <p className="truncate font-medium">{artisan.company || artisan.contactName || 'Sans nom'}</p>
                      <p className="truncate text-xs text-slate-400">
                        {artisan.metiers?.join(', ')}{artisan.department ? ` · ${artisan.department}` : ''}
                      </p>
                    </div>
                    {artisan.isRge && (
                      <span className="text-[10px] font-bold text-green-600 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded shrink-0">RGE</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Campagnes */}
          {campaigns.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Campagnes ({campaigns.length})
              </p>
              {campaigns.map((camp) => {
                globalIndex++;
                const idx = globalIndex;
                return (
                  <button
                    key={camp.id}
                    data-index={idx}
                    onClick={() => handleSelect({ type: 'campaign', item: camp })}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm transition-colors",
                      idx === activeIndex
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <Target size={16} className="shrink-0" />
                    <span className="truncate">{camp.name || 'Sans nom'}</span>
                    {camp.status && (
                      <span className="ml-auto text-[10px] text-slate-400 shrink-0">{camp.status}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Tâches */}
          {tasks.length > 0 && (
            <div className="mb-2">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tâches ({tasks.length})
              </p>
              {tasks.map((task) => {
                globalIndex++;
                const idx = globalIndex;
                return (
                  <button
                    key={task.id}
                    data-index={idx}
                    onClick={() => handleSelect({ type: 'task', item: task })}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm transition-colors",
                      idx === activeIndex
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <CheckSquare size={16} className="shrink-0" />
                    <span className="truncate">{task.title || 'Sans titre'}</span>
                    {task.status && (
                      <span className="ml-auto text-[10px] text-slate-400 shrink-0">{task.status}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-slate-200/60 dark:border-slate-800/50 flex items-center gap-4 text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><kbd className="font-bold">↑↓</kbd> naviguer</span>
          <span className="flex items-center gap-1"><kbd className="font-bold">↵</kbd> ouvrir</span>
          <span className="flex items-center gap-1"><kbd className="font-bold">esc</kbd> fermer</span>
        </div>
      </div>
    </div>
  );
}
