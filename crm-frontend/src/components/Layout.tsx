import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Target,
  Settings,
  LogOut,
  Database,
  Search,
  Bell,
  Mail,
  CheckSquare,
  Calendar,
  Command,
  CreditCard,
  FileSpreadsheet,
  Menu,
  X,
  Package,
  MessageCircle,
  Shield,
  ArrowRightLeft,
  Compass,
  History,
  Plug,
  Sun,
  BookOpen,
  Download,
  Gauge,
  KeyRound,
  ChevronDown,
  Share2,
  Image,
  BarChart3,
  Bot,
  Send,
  Store,
  ShoppingCart,
} from 'lucide-react';
import { NavigationItem, User, Notification } from '../types';
import { ThemeToggle } from './ui/ThemeToggle';
import { useTheme } from '@/hooks/ThemeContext';
import { NotificationCenter } from './NotificationCenter';

import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePushNotifications } from '../hooks/usePushNotifications';
import apiService from '../services/api';
import { ChatBubble } from './chat/ChatBubble';
import { useToast } from './ui/Toast';
import { cn } from '../lib/utils';
import { getWorkflowTerm } from '../lib/workflowTerms';
import { AnimatePresence, motion } from 'framer-motion';
import { ProcessSelector } from './ui/ProcessSelector';
import { useProcess } from '../contexts/ProcessContext';
import { AllaxLogo } from './ui/AllaxLogo';
import { CommandPalette } from './CommandPalette';
import { ConfirmModal } from './ui/ConfirmModal';


interface LayoutProps {
  children: React.ReactNode;
  user: User | null;
  onLogout: () => void;
}

interface ExtendedNavigationItem extends NavigationItem {
  category?: 'SUPERVISION' | 'OPERATIONS' | 'LEAD' | 'RENO' | 'SOCIAL' | 'ADMINISTRATION';
}

const NAV_ITEMS: ExtendedNavigationItem[] = [
  { label: 'Supervision', path: '/', icon: LayoutDashboard, category: 'SUPERVISION' },
  { label: 'Salle de contrôle', path: '/dossiers', icon: FileSpreadsheet, category: 'SUPERVISION' },

  { label: 'Campagnes', path: '/campaigns', icon: Target, category: 'OPERATIONS' },
  { label: 'Tâches', path: '/tasks', icon: CheckSquare, category: 'OPERATIONS' },
  { label: 'Communications', path: '/communications', icon: MessageCircle, category: 'OPERATIONS' },
  { label: 'Rendez-vous', path: '/appointments', icon: Calendar, category: 'OPERATIONS' },

  // Allax Lead — extraction de prospects (backend Rust /v1/leads/*)
  { label: 'Prospection', path: '/lead/prospection', icon: Compass, category: 'LEAD' },
  { label: 'Pipeline', path: '/leads', icon: Database, category: 'LEAD' },
  { label: 'Historique', path: '/lead/history', icon: History, category: 'LEAD' },
  { label: 'Connecteurs', path: '/lead/connectors', icon: Plug, category: 'LEAD' },

  // Allax Artisans

  { label: 'Catalogue artisans', path: '/buyer/catalog', icon: Store, category: 'RENO' },
  { label: 'Mes lots', path: '/buyer/lots', icon: ShoppingCart, category: 'RENO' },

  // Allax Social Media — social posting & scheduling
  { label: 'Calendrier', path: '/social/calendar', icon: Calendar, category: 'SOCIAL' },
  { label: 'Publier', path: '/social/new', icon: Send, category: 'SOCIAL' },
  { label: 'Média', path: '/social/media', icon: Image, category: 'SOCIAL' },
  { label: 'Intégrations', path: '/social/integrations', icon: Share2, category: 'SOCIAL' },
  { label: 'Automations', path: '/social/plugs', icon: Plug, category: 'SOCIAL' },

  { label: 'Utilisateurs', path: '/team', icon: Users, category: 'ADMINISTRATION' },
  { label: 'Équipes', path: '/teams', icon: Shield, category: 'ADMINISTRATION' },
  { label: 'Blueprints', path: '/admin/blueprints', icon: Package, category: 'ADMINISTRATION' },
  { label: 'Templates Email', path: '/templates', icon: Mail, category: 'ADMINISTRATION' },
  { label: 'Paramètres', path: '/settings', icon: Settings, category: 'ADMINISTRATION' },
  { label: 'Sous-traitance', path: '/admin/subcontracting', icon: ArrowRightLeft, category: 'ADMINISTRATION' },
  { label: 'Facturation', path: '/allax/billing', icon: CreditCard, category: 'ADMINISTRATION' },
  { label: 'Consommation Allax', path: '/allax/usage', icon: Gauge, category: 'ADMINISTRATION' },
  { label: 'Clés API Allax', path: '/allax/api-keys', icon: KeyRound, category: 'ADMINISTRATION' },
];

export const Layout: React.FC<LayoutProps> = ({ children, user, onLogout }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { error: toastError } = useToast();
  const { processes, activeProcessId } = useProcess();
  const activeProcess = processes.find(p => p.id === activeProcessId);
  const pipelineLabel = getWorkflowTerm(activeProcess?.type).pipelineLabel;
  const [passwordExpired, setPasswordExpired] = useState<boolean>(false);

  // Le thème sombre n'existe QUE dans le dashboard. On applique `.dark` sur
  // <html> tant que ce Layout est monté, et on le retire au démontage, pour que
  // TOUT ce qui est public (landing, pages produit, pages d'auth) reste en light
  // en permanence — quelle que soit la préférence persistée par l'utilisateur.
  const { theme } = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    return () => {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    };
  }, [theme]);

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    SUPERVISION: true,
    OPERATIONS: true,
    LEAD: true,
    RENO: true,
    SOCIAL: true,
    ADMINISTRATION: false,
  });

  const toggleCategory = (cat: string) => {
    setExpandedCategories(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  const isOnline = useOnlineStatus();
  const { subscribe: subscribeToPush } = usePushNotifications();

  // Service Worker Registration
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(reg => console.log('SW registered:', reg))
        .catch(err => console.error('SW registration failed:', err));
    }
  }, []);

  // Cmd+K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (user) {
      fetchNotifications();
      setTimeout(() => subscribeToPush(), 2000);
      window.addEventListener('focus', fetchNotifications);
      const interval = setInterval(fetchNotifications, 10000); // 10 secondes
      return () => {
        window.removeEventListener('focus', fetchNotifications);
        clearInterval(interval);
      };
    }
  }, [user]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const flag = localStorage.getItem('passwordExpired');
      setPasswordExpired(flag === 'true');
    }
  }, []);

  const fetchNotifications = async () => {
    try {
      const data = await apiService.getNotifications();
      setNotifications(data as any);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await apiService.markNotificationAsRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    } catch (error) {
      toastError('Impossible de marquer la notification comme lue');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await apiService.markAllNotificationsAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch (error) {
      toastError('Impossible de marquer toutes les notifications comme lues');
    }
  };

  const handleRemoveNotification = async (id: string) => {
    try {
      await apiService.deleteNotification(id);
      setNotifications(prev => prev.filter(n => n.id !== id));
    } catch (error) {
      toastError('Impossible de supprimer la notification');
    }
  };

  const handleClearAllNotifications = async () => {
    try {
      await apiService.clearAllNotifications();
      setNotifications([]);
    } catch (error) {
      toastError('Impossible d\'effacer les notifications');
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-slate-50 dark:bg-[#020617] text-slate-900 dark:text-slate-100 font-sans selection:bg-blue-500/30 transition-colors duration-300">

      {/* Dynamic Background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-blue-100/20 dark:from-blue-900/10 to-transparent opacity-50" />
      </div>

      {/* Sidebar - Premium Glassmorphism */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-r border-slate-200/60 dark:border-slate-800/50 transition-all duration-300 ease-out flex flex-col",
          isSidebarOpen ? 'w-48' : 'w-14'
        )}
      >
        <div className={cn(
          "flex items-center justify-center border-b border-slate-200/60 dark:border-slate-800/50 overflow-hidden transition-all duration-300",
          "h-12"
        )}>
          <AllaxLogo
            isCollapsed={!isSidebarOpen}
            showSlogan={isSidebarOpen}
            variant={isSidebarOpen ? "auto" : "blue"}
          />
        </div>

        <nav className={cn(
          "flex-1 flex flex-col px-2 overflow-y-auto transition-all duration-300 sidebar-scroll",
          isSidebarOpen ? "py-3 gap-1" : "py-4 gap-1 items-center"
        )}>
          {(['SUPERVISION', 'OPERATIONS', 'LEAD', 'RENO', 'SOCIAL', 'ADMINISTRATION'] as const).map((cat) => {
            const catItems = NAV_ITEMS.filter(i => i.category === cat);
            const visibleItems = catItems.filter(item => {
              const isSuperAdminOnly = ['/admin/blueprints', '/admin/subcontracting'].includes(item.path);
              const isSharedAdmin = ['/team', '/teams', '/settings'].includes(item.path);

              if (isSuperAdminOnly) return user?.role === 'SUPER_ADMIN';
              if (isSharedAdmin) return user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
              return true;
            });

            if (visibleItems.length === 0) return null;

            const catLabel =
              cat === 'SUPERVISION' ? 'Supervision'
                : cat === 'OPERATIONS' ? 'Opérations'
                    : cat === 'LEAD' ? 'Allax Lead'
                      : cat === 'RENO' ? 'Allax Artisans'
                        : cat === 'SOCIAL' ? 'Allax Social Media'
                          : 'Administration';

            const isExpanded = expandedCategories[cat];

            return (
              <div key={cat}>
                {isSidebarOpen ? (
                  <>
                    <button
                      onClick={() => toggleCategory(cat)}
                      className="group relative flex items-center justify-between w-full px-3 py-1.5 text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.15em] hover:text-slate-600 dark:hover:text-slate-300 transition-colors rounded-lg"
                    >
                      <span className="flex items-center gap-1.5">
                        {catLabel}
                      </span>
                      {cat === 'RENO' && (
                        <span className="absolute left-full ml-2 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-medium normal-case tracking-normal bg-slate-800 text-white rounded-md shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50">
                          Énergie Renouvelable
                        </span>
                      )}
                      <ChevronDown size={12} className={cn("transition-transform duration-200", isExpanded && "rotate-180")} />
                    </button>
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: 'easeInOut' }}
                          className="overflow-hidden"
                        >
                          <div className="space-y-0.5 pt-0.5 pb-1">
                            {visibleItems.map((item) => {
                              const Icon = item.icon;
                              return (
                                <NavLink
                                  key={item.path}
                                  to={item.path}
                                  className={({ isActive }) => cn(
                                    "flex items-center gap-2.5 rounded-xl transition-all duration-300 group relative text-[13px] px-3 py-2",
                                    isActive
                                      ? "bg-blue-600 dark:bg-blue-600 text-white shadow-lg shadow-blue-500/20 font-bold"
                                      : "text-slate-600 dark:text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/10 hover:text-blue-600 dark:hover:text-blue-400"
                                  )}
                                >
                                <Icon size={16} className="shrink-0 group-hover:scale-110 transition-transform duration-300" />
                                <span className="truncate tracking-tight">{item.path === '/leads' ? pipelineLabel : item.label}</span>
                                </NavLink>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-1 py-1">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const avatarSrc = item.category === 'AI_AGENTS' ? AGENT_AVATARS[item.path] : undefined;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          className={({ isActive }) => cn(
                            "flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-300 group relative",
                            isActive
                              ? "text-blue-600"
                              : "text-slate-600 dark:text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/10 hover:text-blue-600 dark:hover:text-blue-400"
                          )}
                          title={item.path === '/leads' ? pipelineLabel : item.label}
                        >
                          {({ isActive }) => (
                            <div className={cn(
                              "flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-300 overflow-hidden",
                              isActive && "ring-2 ring-blue-500 shadow-lg shadow-blue-500/30",
                              !isActive && "group-hover:ring-2 group-hover:ring-blue-400/50"
                            )}>
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={item.label}
                                  className="w-8 h-8 rounded-lg object-cover"
                                />
                              ) : (
                                <Icon size={18} className={cn("shrink-0 transition-transform duration-300", !isActive && "group-hover:scale-110")} />
                              )}
                            </div>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom section: search + user card + logout */}
        <div className="border-t border-slate-200/60 dark:border-slate-800/50 p-2 space-y-1">
          {/* Search */}
          <button
            onClick={() => setIsCommandPaletteOpen(true)}
            className={cn(
              "flex items-center gap-2.5 rounded-xl transition-all duration-300 group bg-slate-100 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 dark:hover:text-blue-400 border border-slate-200/50 dark:border-slate-800/50",
              isSidebarOpen
                ? "w-full px-3 py-2.5"
                : "justify-center w-10 h-10 mx-auto"
            )}
          >
            <div className={cn(
              "flex items-center justify-center shrink-0 transition-all duration-300",
              !isSidebarOpen && "w-8 h-8 rounded-lg"
            )}>
              <Search size={isSidebarOpen ? 16 : 18} className="group-hover:scale-110 transition-transform" />
            </div>
            {isSidebarOpen && (
              <div className="flex-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider">Rechercher</span>
                <kbd className="text-[9px] font-black px-1.5 py-0.5 bg-white dark:bg-slate-900 text-slate-400 rounded-md border border-slate-200 dark:border-slate-800">
                  ⌘K
                </kbd>
              </div>
            )}
          </button>

          {/* User card */}
          {isSidebarOpen && (
            <div
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer transition-all duration-200 text-slate-600 dark:text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/10 hover:text-blue-600 dark:hover:text-blue-400 group"
            >
              <div className="relative shrink-0">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-[10px] font-bold shadow-md ring-2 ring-white dark:ring-slate-800">
                  {user?.name?.[0] || 'U'}
                </div>
                <span className={cn(
                  "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-800",
                  isOnline ? "bg-green-500" : "bg-red-500"
                )} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate group-hover:text-slate-900 dark:group-hover:text-white transition-colors leading-none">{user?.name}</p>
                <p className="text-[9px] font-medium uppercase tracking-wider mt-0.5">{user?.role}</p>
              </div>
            </div>
          )}

          {/* Logout */}
          <button
            onClick={onLogout}
            className={cn(
              "flex items-center gap-2.5 text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-lg transition-all duration-200 group text-[13px]",
              isSidebarOpen
                ? "w-full px-2.5 py-1.5"
                : "justify-center w-10 h-10 mx-auto"
            )}
          >
            <div className={cn(
              "flex items-center justify-center shrink-0 transition-all duration-300",
              !isSidebarOpen && "w-8 h-8 rounded-lg"
            )}>
              <LogOut size={isSidebarOpen ? 16 : 18} className="group-hover:scale-110 transition-transform flex-shrink-0" />
            </div>
            {isSidebarOpen && <span className="font-medium">Déconnexion</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={cn("flex-1 flex flex-col h-screen transition-all duration-300 relative z-10 overflow-hidden", isSidebarOpen ? 'ml-48' : 'ml-14')}>

        {/* Top Header - Premium Glass */}
        <header className="h-12 flex-shrink-0 z-40 px-4 flex items-center justify-between
            bg-white/80 dark:bg-[#020617]/80 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/50 transition-all">

          {/* Left Block: Toggle + Title (navbar-left) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Menu size={17} />
            </button>
            <div id="navbar-left" className="empty:hidden flex items-center" />
          </div>

          {/* Center Block: Process Selector Only (Shifted slightly left as requested) */}
          <div className="flex-1 flex items-center justify-center min-w-0 px-4">
            <div className="flex items-center gap-3 -translate-x-[3px] shrink-0">
              <ProcessSelector />
            </div>
          </div>

          {/* Right Block: Content Portal (navbar-right) + User Tools */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <div id="navbar-right" className="empty:hidden flex items-center gap-2" />

            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden md:block" />

            <div className="hidden sm:block">
              <ThemeToggle />
            </div>

            <div className="relative">
              <button
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-all relative"
              >
                <Bell size={16} />
                {(() => {
                  const unreadCount = notifications.filter(n => !n.read).length;
                  if (unreadCount === 0) return null;
                  return (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[9px] font-black leading-none ring-2 ring-white dark:ring-[#020617] scale-100 z-10">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  );
                })()}
              </button>

              <AnimatePresence>
                {isNotificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 mt-2 z-50 origin-top-right"
                  >
                    <NotificationCenter
                      notifications={notifications}
                      onMarkAsRead={handleMarkAsRead}
                      onMarkAllAsRead={handleMarkAllAsRead}
                      onRemove={handleRemoveNotification}
                      onClearAll={() => setShowClearConfirm(true)}
                      onClose={() => setIsNotificationsOpen(false)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden md:block" />

            <div
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 cursor-pointer p-1 pr-3 hover:bg-slate-100 dark:hover:bg-slate-800/50 rounded-full border border-transparent hover:border-slate-200 dark:hover:border-slate-800 transition-all group"
            >
              <div className="relative">
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-[10px] font-bold shadow-lg shadow-blue-500/20 ring-2 ring-[#020617] group-hover:ring-blue-500/30 transition-all">
                  {user?.name?.[0] || 'U'}
                </div>
                <span className={cn(
                  "absolute bottom-0 right-0 w-2 h-2 rounded-full border-2 border-[#020617]",
                  isOnline ? "bg-green-500" : "bg-red-500"
                )} />
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white transition-colors leading-none">{user?.name}</p>
                <p className="text-[9px] text-slate-500 font-medium uppercase tracking-wider mt-0.5">{user?.role}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Global Alert for Password Expiry */}
        <AnimatePresence>
          {passwordExpired && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2"
            >
              <div className="flex items-center justify-between text-sm text-amber-500">
                <span className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Votre mot de passe a expiré. Une mise à jour est requise.
                </span>
                <button onClick={() => navigate('/update-password')} className="font-bold underline hover:text-amber-400">
                  Mettre à jour →
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div >
      {user?.role !== 'PARTNER' && <ChatBubble />}
      {isCommandPaletteOpen && <CommandPalette onClose={() => setIsCommandPaletteOpen(false)} />}

      <ConfirmModal
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={() => { setShowClearConfirm(false); handleClearAllNotifications(); }}
        title="Effacer toutes les notifications"
        message="Voulez-vous vraiment effacer toutes vos notifications ? Cette action est irréversible."
        confirmText="Tout effacer"
        variant="danger"
      />
    </div >
  );
};