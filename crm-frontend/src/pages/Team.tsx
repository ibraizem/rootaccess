import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, UserPlus, Shield, Crown, X, Mail, Search,
  CheckCircle2, User as UserIcon, Trash2, Pencil,
  BarChart2, Loader2,
  Key, List, LayoutGrid, Building2,
} from 'lucide-react';
import api, { User } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../components/ui/Toast';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { UserAccountDrawer } from '../components/UserAccountDrawer';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/ui/Modal';

type Role = 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'SUPER_ADMIN' | 'PARTNER';

const ROLES: Role[] = ['AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'PARTNER'];

const ROLE_CFG: Record<Role, { label: string; description: string; gradient: string; badge: string }> = {
  ADMIN: {
    label: 'Administrateur',
    description: "Gestion complète de l'équipe et des campagnes",
    gradient: 'from-violet-500 to-purple-600',
    badge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/20',
  },
  MANAGER: {
    label: 'Manager',
    description: 'Supervision des leads et des processus métier',
    gradient: 'from-blue-500 to-indigo-600',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20',
  },
  VALIDATOR: {
    label: 'Validateur',
    description: 'Validation des dossiers et contrôle qualité',
    gradient: 'from-amber-500 to-orange-500',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20',
  },
  AGENT: {
    label: 'Agent',
    description: 'Gestion des leads et des rendez-vous assignés',
    gradient: 'from-emerald-500 to-teal-600',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20',
  },
  PARTNER: {
    label: 'Partenaire',
    description: 'Accès limité aux dossiers et documents associés',
    gradient: 'from-emerald-500 to-teal-600',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20',
  },
  SUPER_ADMIN: {
    label: 'Super Admin',
    description: 'Accès réservé au système',
    gradient: 'from-slate-800 to-slate-950',
    badge: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 ring-1 ring-slate-500/20',
  },
};

const ROLE_ICON: Record<Role, React.ElementType> = {
  SUPER_ADMIN: Crown,
  ADMIN: Shield,
  MANAGER: BarChart2,
  VALIDATOR: CheckCircle2,
  AGENT: UserIcon,
  PARTNER: UserIcon,
};

const canAdmin = (r?: string) => r === 'ADMIN' || r === 'SUPER_ADMIN'; // L'Admin gère, mais le SuperAdmin a tous les droits
const canDelete = (r?: string) => r === 'ADMIN' || r === 'SUPER_ADMIN'; // Les deux peuvent supprimer les users de leur workspace

const canReset = (r?: string) => r === 'ADMIN' || r === 'SUPER_ADMIN';
const isSuperAdmin = (r?: string) => r === 'SUPER_ADMIN';

const getInitials = (user: { name?: string | null; email?: string | null; contactName?: string | null }) => {
  const displayName = getDisplayName(user);
  const parts = displayName.trim().split(' ');
  return (parts.length >= 2 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : displayName.slice(0, 2)).toUpperCase();
};

/**
 * Priorité : contactName (du lead) > name (si vrai nom) > email
 */
const getDisplayName = (user: { name?: string | null; email?: string | null; contactName?: string | null }): string => {
  if (user.contactName?.trim()) return user.contactName.trim();
  if (user.name?.trim()) {
    if (!user.email) return user.name.trim();
    const localPart = user.email.split('@')[0]?.toLowerCase();
    if (user.name.trim().toLowerCase() === localPart) return user.email;
    return user.name.trim();
  }
  return user.email || '—';
};

// ─── RoleSelector ─────────────────────────────────────────────────────────────
const RoleSelector: React.FC<{ value: Role; onChange: (r: Role) => void }> = ({ value, onChange }) => (
  <div className="space-y-2">
    {ROLES.filter(r => r !== 'SUPER_ADMIN' && r !== 'ADMIN' && r !== 'PARTNER').map(role => {
      const cfg = ROLE_CFG[role];
      const Icon = ROLE_ICON[role];
      const selected = value === role;
      return (
        <button
          key={role}
          type="button"
          onClick={() => onChange(role)}
          className={cn(
            'w-full flex items-center gap-2 p-1.5 rounded-lg border transition-all text-left',
            selected
              ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20 ring-1 ring-violet-500/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/50'
          )}
        >
          <div className={cn('w-7 h-7 rounded-md flex items-center justify-center text-white bg-gradient-to-br shrink-0', cfg.gradient)}>
            <Icon size={12} />
          </div>
          <div className="flex-1 min-w-0">
            <p className={cn('text-xs font-bold font-black', selected ? 'text-violet-700 dark:text-violet-300' : 'text-slate-900 dark:text-white')}>
              {cfg.label}
            </p>
            <p className="text-[10px] text-slate-500 truncate font-medium">{cfg.description}</p>
          </div>
          {selected && <CheckCircle2 size={14} className="text-violet-500 shrink-0" />}
        </button>
      );
    })}
  </div>
);

// ─── MemberCard ───────────────────────────────────────────────────────────────
interface MemberCardProps {
  user: User;
  isCurrentUser: boolean;
  canEdit: boolean;
  canRemove: boolean;
  canReset: boolean;
  onEditRole: (user: User) => void;
  onDelete: (user: User) => void;
  onResetPassword: (user: User) => void;
  deletingId: string | null;
  onConfirmDelete: (id: string) => void;
  onAbortDelete: () => void;
  onClick?: (user: User) => void;
}

const MemberCard = React.memo<MemberCardProps>(({
  user, isCurrentUser, canEdit, canRemove, canReset,
  onEditRole, onDelete, onResetPassword, deletingId, onConfirmDelete, onAbortDelete, onClick
}) => {
  const role = (user.role || 'AGENT') as Role;
  const cfg = ROLE_CFG[role] ?? ROLE_CFG.AGENT;
  const Icon = ROLE_ICON[role] ?? UserIcon;
  const isDeleting = deletingId === user.id;

  return (
    <div
      onClick={(e) => {
        // Empêche le clic parent d'ouvrir le tiroir si on interagit avec une modale ou un bouton interne
        if (deletingId) return;
        onClick && onClick(user);
      }}
      className={cn(
        'group bg-white dark:bg-slate-900 rounded-xl border overflow-hidden transition-all cursor-pointer hover:border-violet-300 dark:hover:border-violet-700 hover:shadow-md',
        isDeleting
          ? 'border-red-200 dark:border-red-900/50 shadow-lg shadow-red-500/5'
          : 'border-slate-100 dark:border-slate-800'
      )}>
      {/* Accent strip */}
      <div className={cn('h-0.5 w-full bg-gradient-to-r', cfg.gradient)} />

      <div className="p-2">
        {/* Avatar + info */}
        <div className="flex items-start gap-3 mb-3">
          <div className={cn(
            'w-10 h-10 rounded-lg flex items-center justify-center text-white font-black text-xs shrink-0 bg-gradient-to-br shadow-sm',
            cfg.gradient
          )}>
            {getInitials(user)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-xs font-black text-slate-900 dark:text-white truncate">
                {getDisplayName(user)}
              </h3>
              {isCurrentUser && (
                <span className="text-[9px] bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-full font-bold shrink-0 ring-1 ring-blue-500/20">
                  Vous
                </span>
              )}
            </div>
            {user.company && (
              <p className="text-[10px] text-slate-500 font-bold truncate leading-none mt-1">{user.company}</p>
            )}
            {user.workspace?.name && (
              <p className="text-[10px] text-violet-500 font-black truncate mt-1 flex items-center gap-1">
                <Building2 size={10} className="shrink-0" />
                {user.workspace.name}
              </p>
            )}
            <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">{user.email}</p>
            <div className="mt-2">
              <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider', cfg.badge)}>
                <Icon size={11} />
                {cfg.label}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">
            {user.createdAt
              ? `Depuis ${format(typeof user.createdAt === 'string' ? parseISO(user.createdAt) : user.createdAt, 'd MMM yyyy', { locale: fr })}`
              : 'Membre actif'
            }
          </p>

          {isDeleting ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-red-500 font-black uppercase tracking-wider hidden sm:block">Supprimer ?</span>
              <button
                onClick={(e) => { e.stopPropagation(); onConfirmDelete(user.id); }}
                className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase transition-colors"
              >
                Oui
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onAbortDelete(); }}
                className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-black uppercase transition-colors"
              >
                Non
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {canEdit && !isCurrentUser && (
                <button
                  onClick={(e) => { e.stopPropagation(); onEditRole(user); }}
                  title="Modifier le rôle"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-colors"
                >
                  <Pencil size={13} />
                </button>
              )}
              {canRemove && !isCurrentUser && (
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(user); }}
                  title="Supprimer le membre"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <Trash2 size={13} />
                </button>
              )}
              {canReset && !isCurrentUser && (
                <button
                  onClick={(e) => { e.stopPropagation(); onResetPassword(user); }}
                  title="Réinitialiser le mot de passe"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                >
                  <Key size={13} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// ─── Main Page ────────────────────────────────────────────────────────────────
export const Team: React.FC = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<Role | 'ALL'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Workspaces (Super Admin filter)
  const [workspaces, setWorkspaces] = useState<{ id: string, name: string }[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('all');

  // Invite
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteForm, setInviteForm] = useState({ firstName: '', lastName: '', email: '', role: 'AGENT' as Role });

  const [isNewClientOpen, setIsNewClientOpen] = useState(false);
  const [newClientLoading, setNewClientLoading] = useState(false);
  const [newClientForm, setNewClientForm] = useState({ firstName: '', lastName: '', email: '', company: '' });

  // Edit role
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState<Role>('AGENT');
  const [editLoading, setEditLoading] = useState(false);

  // Delete inline
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const userRole = currentUser?.role as string | undefined;
  const { hasAdminRights, hasDeleteRights, hasResetRights } = React.useMemo(() => ({
    hasAdminRights: canAdmin(userRole),
    hasDeleteRights: canDelete(userRole),
    hasResetRights: canReset(userRole)
  }), [userRole]);

  // User Account Drawer
  const [selectedUserAccount, setSelectedUserAccount] = useState<User | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getUsers(selectedWorkspaceId === 'all' ? undefined : selectedWorkspaceId);
      // L'utilisateur principal peut gérer les autres, le SUPER_ADMIN voit tout
      const updatedUsers = data.filter((u: User) => currentUser?.role === 'SUPER_ADMIN' ? true : u.role !== 'SUPER_ADMIN');
      setUsers(updatedUsers);

      // Mise à jour de selectedUser sans créer de boucle de dépendance
      setSelectedUserAccount(prev => {
        if (!prev) return null;
        const updatedSelected = updatedUsers.find((u: User) => u.id === prev.id);
        // On retourne la nouvelle référence uniquement si elle existe
        return updatedSelected || prev;
      });
    } catch {
      toast.error('Impossible de charger les membres.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedWorkspaceId]);

  useEffect(() => { fetchUsers(); }, [fetchUsers, selectedWorkspaceId]);

  // Fetch workspaces for Super Admin
  useEffect(() => {
    if (currentUser?.role === 'SUPER_ADMIN') {
      api.getWorkspaces().then(data => setWorkspaces(data)).catch(() => { });
    }
  }, [currentUser]);

  // ── Invite ────────────────────────────────────────────────────────────────
  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteLoading(true);
    try {
      await api.inviteUser({
        email: inviteForm.email,
        firstName: inviteForm.firstName,
        lastName: inviteForm.lastName,
        role: inviteForm.role,
      });
      toast.success(`Invitation envoyée à ${inviteForm.email}.`);
      api.createNotification({ title: 'Nouvelle invitation', message: `Invitation envoyée à ${inviteForm.email} en tant que ${inviteForm.role}.`, type: 'info' }).catch(() => { });
      setIsInviteOpen(false);
      setInviteForm({ firstName: '', lastName: '', email: '', role: 'AGENT' });
      fetchUsers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erreur lors de l'invitation.");
    } finally {
      setInviteLoading(false);
    }
  };

  const handleNewClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewClientLoading(true);
    try {
      await api.inviteUser({
        email: newClientForm.email,
        firstName: newClientForm.firstName,
        lastName: newClientForm.lastName,
        company: newClientForm.company,
        role: 'ADMIN',
      });
      toast.success(`Nouveau client créé : ${newClientForm.company}.`);
      setIsNewClientOpen(false);
      setNewClientForm({ firstName: '', lastName: '', email: '', company: '' });
      fetchUsers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erreur lors de la création du client.");
    } finally {
      setNewClientLoading(false);
    }
  };

  // ── Edit role ─────────────────────────────────────────────────────────────
  const openEditRole = (user: User) => {
    setSelectedUserAccount(null);
    setEditingUser(user);
    setEditRole((user.role || 'AGENT') as Role);
  };

  const handleEditRole = async () => {
    if (!editingUser) return;
    setEditLoading(true);
    try {
      await api.updateUser(editingUser.id, { role: editRole });
      toast.success(`Rôle de ${editingUser.name || editingUser.email} mis à jour.`);
      api.createNotification({ title: 'Rôle mis à jour', message: `Le rôle de ${editingUser.name || editingUser.email} a été changé en ${editRole}.`, type: 'info' }).catch(() => { });
      setEditingUser(null);
      fetchUsers();
    } catch {
      toast.error('Impossible de modifier le rôle.');
    } finally {
      setEditLoading(false);
    }
  };

  // ── Reset Password ────────────────────────────────────────────────────────
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  const handleResetRequest = (user: User) => {
    setSelectedUserAccount(null);
    setResettingUser(user);
    setNewPassword(null);
  };

  const handleConfirmReset = async () => {
    if (!resettingUser) return;
    setResetLoading(true);
    try {
      const response = await api.resetUserPassword(resettingUser.id);
      setNewPassword(response.tempPassword);
      toast.success('Mot de passe réinitialisé avec succès.');
      api.createNotification({ title: 'Mot de passe réinitialisé', message: `Le mot de passe de ${resettingUser.name || resettingUser.email} a été réinitialisé.`, type: 'info' }).catch(() => { });
    } catch {
      toast.error('Impossible de réinitialiser le mot de passe.');
      setResettingUser(null);
    } finally {
      setResetLoading(false);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = (user: User) => {
    if (user.id === currentUser?.id) {
      toast.error('Vous ne pouvez pas supprimer votre propre compte.');
      return;
    }
    setSelectedUserAccount(null);
    setDeletingId(user.id);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(null);
    try {
      await api.deleteUser(id);
      setUsers(prev => prev.filter(u => u.id !== id));
      toast.success('Membre supprimé.');
      api.createNotification({ title: 'Membre supprimé', message: `Le membre a été supprimé de l'équipe avec succès.`, type: 'info' }).catch(() => { });
    } catch {
      toast.error('Impossible de supprimer ce membre.');
    }
  };

  // ── Filter ────────────────────────────────────────────────────────────────
  // ── Filter & Analysis ──────────────────────────────────────────────────────
  const filteredUsers = React.useMemo(() => {
    return users.filter(u => {
      const matchSearch = !search
        || u.name?.toLowerCase().includes(search.toLowerCase())
        || u.email.toLowerCase().includes(search.toLowerCase());
      const matchRole = filterRole === 'ALL' || u.role === filterRole;
      return matchSearch && matchRole;
    });
  }, [users, search, filterRole]);

  // KPI chips
  const roleCounts = React.useMemo(() => {
    return ROLES.map(r => ({
      role: r,
      count: users.filter(u => u.role === r).length
    })).filter(k => k.count > 0);
  }, [users]);

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Users size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">Gestion des Utilisateurs</h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide leading-tight">
                {users.length} membre{users.length !== 1 ? 's' : ''} · {users.filter(u => u.role === 'AGENT').length} agent{users.filter(u => u.role === 'AGENT').length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-violet-500/50 rounded-lg outline-none transition-all w-48 font-medium"
              />
            </div>


            <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={cn('p-1.5 rounded-md transition-all', viewMode === 'grid' ? 'bg-white dark:bg-slate-900 shadow-sm text-violet-600' : 'text-slate-400 hover:text-slate-600')}
                title="Vue cartes"
              >
                <LayoutGrid size={13} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn('p-1.5 rounded-md transition-all', viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-sm text-violet-600' : 'text-slate-400 hover:text-slate-600')}
                title="Vue liste"
              >
                <List size={13} />
              </button>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-2 py-2 space-y-4 mt-6">

        {/* ── Action Buttons ────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {currentUser?.role === 'SUPER_ADMIN' && (
            <button
              onClick={() => setIsNewClientOpen(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wide transition-all shadow-md shadow-emerald-500/20 mr-1"
            >
              <Building2 size={13} className="mr-1" /> Nouveau Client
            </button>
          )}
          {hasAdminRights && (
            <button
              onClick={() => setIsInviteOpen(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-500 text-white text-[10px] font-black uppercase tracking-wide transition-all shadow-md shadow-primary-500/20 mr-1"
            >
              <UserPlus size={13} className="mr-1" /> Inviter
            </button>
          )}
          <button
            onClick={() => setFilterRole('ALL')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wide transition-all border',
              filterRole === 'ALL'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent shadow-md'
                : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800 hover:border-slate-300'
            )}
          >
            <Users size={10} /> Tous · {users.length}
          </button>
          {roleCounts.map(({ role, count }) => {
            const cfg = ROLE_CFG[role];
            const Icon = ROLE_ICON[role];
            const active = filterRole === role;
            return (
              <button
                key={role}
                onClick={() => setFilterRole(active ? 'ALL' : role)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wide transition-all border',
                  active
                    ? `bg-gradient-to-r ${cfg.gradient} text-white border-transparent shadow-md`
                    : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                )}
              >
                <Icon size={10} /> {cfg.label} · {count}
              </button>
            );
          })}

          {currentUser?.role === 'SUPER_ADMIN' && workspaces.length > 0 && (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Filtrer par Workspace :</span>
              <select
                value={selectedWorkspaceId}
                onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                className="px-3 py-1.5 text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:ring-1 focus:ring-violet-500/50 rounded-lg outline-none transition-all font-black text-violet-600 appearance-none cursor-pointer shadow-sm hover:border-violet-500/30"
              >
                <option value="all">Tous les Workspaces</option>
                {workspaces.map(ws => (
                  <option key={ws.id} value={ws.id}>{ws.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* ── Member Grid ───────────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 size={16} className="animate-spin text-violet-500" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
            <Users size={24} className="mx-auto text-slate-200 dark:text-slate-700 mb-2" />
            <p className="text-slate-400 font-bold uppercase tracking-widest text-[9px] mb-2">
              {search || filterRole !== 'ALL' ? 'Aucun membre trouvé' : "Aucun membre dans l'équipe"}
            </p>
            {hasAdminRights && (
              <button onClick={() => setIsInviteOpen(true)} className="text-[10px] text-violet-500 font-bold hover:underline">
                Inviter le premier membre
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {filteredUsers.map(u => (
              <MemberCard
                key={u.id}
                user={u}
                isCurrentUser={u.id === currentUser?.id}
                canEdit={hasAdminRights}
                canRemove={hasDeleteRights}
                canReset={hasResetRights}
                onEditRole={openEditRole}
                onDelete={handleDelete}
                onResetPassword={handleResetRequest}
                deletingId={deletingId}
                onConfirmDelete={handleConfirmDelete}
                onAbortDelete={() => setDeletingId(null)}
                onClick={(u) => setSelectedUserAccount(u)}
              />
            ))}
          </div>
        ) : (
          /* ── List View ──────────────────────────────────────────── */
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="px-3 py-2 text-[9px] font-black uppercase tracking-[0.1em] text-slate-400">Utilisateur</th>
                  <th className="px-3 py-2 text-[9px] font-black uppercase tracking-[0.1em] text-slate-400">Email</th>
                  <th className="px-3 py-2 text-[9px] font-black uppercase tracking-[0.1em] text-slate-400">Rôle</th>
                  <th className="px-3 py-2 text-[9px] font-black uppercase tracking-[0.1em] text-slate-400">Date d'ajout</th>
                  <th className="px-3 py-2 text-[9px] font-black uppercase tracking-[0.1em] text-slate-400 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50">
                {filteredUsers.map(u => {
                  const role = (u.role || 'AGENT') as Role;
                  const cfg = ROLE_CFG[role] ?? ROLE_CFG.AGENT;
                  const Icon = ROLE_ICON[role] ?? UserIcon;
                  const isCurrentUserRow = u.id === currentUser?.id;
                  const isRowDeleting = deletingId === u.id;
                  return (
                    <tr
                      key={u.id}
                      onClick={(e) => {
                        // Bloquer l'ouverture du tiroir si une modale enfant/action est active
                        if (editingUser || resettingUser || deletingId === u.id || isInviteOpen) return;
                        setSelectedUserAccount(u);
                      }}
                      className={cn(
                        'hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer',
                        isRowDeleting && 'bg-red-50 dark:bg-red-900/10'
                      )}
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-[10px] shrink-0 bg-gradient-to-br shadow-sm', cfg.gradient)}>
                            {getInitials(u)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                              {getDisplayName(u)}
                              {isCurrentUserRow && (
                                <span className="text-[8px] bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded-full font-bold ring-1 ring-blue-500/20">Vous</span>
                              )}
                            </p>
                            {u.company && (
                              <p className="text-[10px] text-slate-500 font-bold truncate leading-none mt-0.5">{u.company}</p>
                            )}
                            {u.workspace?.name && (
                              <p className="text-[9px] text-violet-500 font-black truncate mt-0.5">{u.workspace.name}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-[10px] text-slate-500 font-medium truncate">{u.email}</p>
                      </td>
                      <td className="px-3 py-2">
                        <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider', cfg.badge)}>
                          <Icon size={10} />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-[10px] text-slate-400 font-bold">
                          {u.createdAt ? format(typeof u.createdAt === 'string' ? parseISO(u.createdAt) : u.createdAt, 'd MMM yy', { locale: fr }) : '—'}
                        </p>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center justify-end gap-0.5">
                          {isRowDeleting ? (
                            <div className="flex items-center gap-1">
                              <span className="text-[9px] text-red-500 font-medium">Confirmer ?</span>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleConfirmDelete(u.id); }}
                                className="px-1.5 py-0.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-[9px] font-bold transition-colors"
                              >
                                Oui
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); setDeletingId(null); }}
                                className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 text-[9px] font-bold transition-colors"
                              >
                                Non
                              </button>
                            </div>
                          ) : (
                            <>
                              {hasAdminRights && !isCurrentUserRow && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); openEditRole(u); }}
                                  title="Modifier le rôle"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-colors"
                                >
                                  <Pencil size={13} />
                                </button>
                              )}
                              {hasDeleteRights && !isCurrentUserRow && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDelete(u); }}
                                  title="Supprimer"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                              {hasResetRights && !isCurrentUserRow && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleResetRequest(u); }}
                                  title="Réinitialiser le mot de passe"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                                >
                                  <Key size={13} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Invite Modal ─────────────────────────────────────────────────────── */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Inviter un membre"
        maxWidth="max-w-lg"
      >
        <div className="mb-4">
          <p className="text-xs text-slate-500">Un email avec accès temporaires sera envoyé</p>
        </div>

        <form onSubmit={handleInvite}>
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Prénom</label>
                <input
                  required type="text" placeholder="Jean"
                  value={inviteForm.firstName}
                  onChange={e => setInviteForm(f => ({ ...f, firstName: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Nom</label>
                <input
                  required type="text" placeholder="Dupont"
                  value={inviteForm.lastName}
                  onChange={e => setInviteForm(f => ({ ...f, lastName: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Email professionnel</label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type="email" placeholder="jean.dupont@entreprise.com"
                  value={inviteForm.email}
                  onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Rôle et permissions</label>
              <RoleSelector value={inviteForm.role} onChange={r => setInviteForm(f => ({ ...f, role: r }))} />
            </div>

            <div className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-900/30">
              <Mail size={14} className="text-blue-500 mt-0.5 shrink-0" />
              <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
                Un email d'invitation sera envoyé avec un mot de passe temporaire. Le membre devra le modifier à sa première connexion.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button type="button" onClick={() => setIsInviteOpen(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              Annuler
            </button>
            <button
              type="submit"
              disabled={inviteLoading}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition-all shadow-md shadow-violet-500/20 disabled:opacity-60"
            >
              {inviteLoading ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
              Envoyer l'invitation
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Edit Role Modal ───────────────────────────────────────────────────── */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title="Modifier le rôle"
      >
        <div className="mb-4">
          <p className="text-xs text-slate-500">{editingUser?.name || editingUser?.email}</p>
        </div>
        <div className="space-y-6">
          <RoleSelector value={editRole} onChange={setEditRole} />

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button onClick={() => setEditingUser(null)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              Annuler
            </button>
            <button
              onClick={handleEditRole}
              disabled={editLoading || editRole === (editingUser?.role as string)}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition-all shadow-md shadow-violet-500/20 disabled:opacity-60"
            >
              {editLoading && <Loader2 size={15} className="animate-spin" />}
              Enregistrer
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Reset Password Modal ─────────────────────────────────────────────── */}
      <Modal
        isOpen={!!resettingUser}
        onClose={() => { if (!newPassword) setResettingUser(null) }}
        title="Réinitialiser le mot de passe"
      >
        <div className="mb-4">
          <p className="text-xs text-slate-500">Pour {resettingUser?.name || resettingUser?.email}</p>
        </div>

        <div className="space-y-6">
          {newPassword ? (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200 rounded-xl border border-emerald-200 dark:border-emerald-800">
                <p className="font-bold text-sm mb-2">Mot de passe réinitialisé</p>
                <p className="text-xs opacity-90 mb-4">Veuillez transmettre ce nouveau mot de passe temporaire au membre. Il lui sera demandé de le changer à sa prochaine connexion.</p>
                <div className="p-3 bg-white dark:bg-slate-950 rounded-lg text-center font-mono text-lg tracking-widest border border-emerald-200 dark:border-emerald-800 select-all">
                  {newPassword}
                </div>
              </div>
              <button
                onClick={() => setResettingUser(null)}
                className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition-all w-full"
              >
                Fermer
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Êtes-vous sûr de vouloir réinitialiser le mot de passe de ce membre ? L'ancien mot de passe deviendra inutilisable.
                </p>
                <p className="text-xs text-slate-500 p-3 bg-slate-50 dark:bg-slate-900 rounded-lg">
                  Un nouveau mot de passe fort sera généré aléatoirement et un email sera envoyé au membre pour l'en avertir si les notifications par email sont actives.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
                <button
                  onClick={() => setResettingUser(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  disabled={resetLoading}
                >
                  Annuler
                </button>
                <button
                  onClick={handleConfirmReset}
                  disabled={resetLoading}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold transition-all shadow-md shadow-red-500/20 disabled:opacity-60"
                >
                  {resetLoading ? <Loader2 size={15} className="animate-spin" /> : <Key size={15} />}
                  Confirmer la réinitialisation
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* ── New Client Modal ─────────────────────────────────────────────────── */}
      <Modal
        isOpen={isNewClientOpen}
        onClose={() => setIsNewClientOpen(false)}
        title="Créer un nouveau client"
        maxWidth="max-w-lg"
      >
        <div className="mb-4">
          <p className="text-xs text-slate-500">Crée un workspace isolé et un compte administrateur dédié</p>
        </div>

        <form onSubmit={handleNewClient}>
          <div className="space-y-5">
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Nom de l'entreprise / Client</label>
              <div className="relative">
                <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type="text" placeholder="Ma Super Entreprise"
                  value={newClientForm.company}
                  onChange={e => setNewClientForm(f => ({ ...f, company: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Prénom Admin</label>
                <input
                  required type="text" placeholder="Jean"
                  value={newClientForm.firstName}
                  onChange={e => setNewClientForm(f => ({ ...f, firstName: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Nom Admin</label>
                <input
                  required type="text" placeholder="Dupont"
                  value={newClientForm.lastName}
                  onChange={e => setNewClientForm(f => ({ ...f, lastName: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Email Admin</label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  required type="email" placeholder="admin@client.com"
                  value={newClientForm.email}
                  onChange={e => setNewClientForm(f => ({ ...f, email: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all"
                />
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-100 dark:border-emerald-900/30">
              <Shield size={14} className="text-emerald-500 mt-0.5 shrink-0" />
              <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                Cette action créera un <strong>nouveau Workspace</strong> dédié et un utilisateur avec le rôle <strong>Administrateur</strong>.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button type="button" onClick={() => setIsNewClientOpen(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              Annuler
            </button>
            <button
              type="submit"
              disabled={newClientLoading}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-all shadow-md shadow-emerald-500/20 disabled:opacity-60"
            >
              {newClientLoading ? <Loader2 size={15} className="animate-spin" /> : <Building2 size={15} />}
              Créer le client
            </button>
          </div>
        </form>
      </Modal>

      {/* User Account Drawer */}
      <UserAccountDrawer
        isOpen={!!selectedUserAccount && !editingUser && !resettingUser && !deletingId && !isInviteOpen && !isNewClientOpen}
        onClose={() => setSelectedUserAccount(null)}
        user={selectedUserAccount}
        currentUser={currentUser}
        onUpdate={fetchUsers}
      />

    </div>
  );
};
