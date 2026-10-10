import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../components/ui/Card';
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Users,
  CheckCircle2,
  Plus,
  Search,
  User,
  TrendingUp,
  Activity,
  Crown,
  Timer,
  Zap,
  Filter,
  List,
  MapPin,
  Phone,
  Mail,
  MoreHorizontal,
  XCircle,
  AlertCircle,
  Briefcase,
  ArrowRight
} from 'lucide-react';
import api from '../services/api';
import { Lead } from '../types';
import { ScheduleAppointmentModal } from '../components/ScheduleAppointmentModal';
import { AppointmentDetailsDrawer } from '../components/AppointmentDetailsDrawer';
import { FlashMeetModal } from '../components/FlashMeetModal';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import {
  format,
  parseISO,
  isToday,
  isFuture,
  isPast,
  differenceInMinutes,
  startOfWeek,
  addDays,
  isSameDay
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';

// ─── Types ────────────────────────────────────────────────────────────────────
type FilterTab = 'ALL' | 'UPCOMING' | 'TODAY' | 'PAST';
type Appointment = any;

// ─── Helper durée ────────────────────────────────────────────────────────────
const getDuration = (appt: Appointment): string => {
  if (appt.endTime) {
    const mins = differenceInMinutes(parseISO(appt.endTime), parseISO(appt.startTime));
    if (mins <= 0) return '—';
    return mins >= 60
      ? `${Math.floor(mins / 60)}h${mins % 60 > 0 ? `${mins % 60}min` : ''}`
      : `${mins} min`;
  }
  const match = appt.title?.match(/\((\d+)\s*min\)/);
  if (match) return `${match[1]} min`;
  return '—';
};

// ─── KpiCard ──────────────────────────────────────────────────────────────────
interface KpiCardProps {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'green' | 'slate' | 'amber';
  onClick?: () => void;
}

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
  amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
};

const KpiCard: React.FC<KpiCardProps> = ({ label, value, sub, icon, accent = 'blue', onClick }) => {
  const a = ACCENT_MAP[accent];
  return (
    <div
      className={cn('border-l-4 transition-all rounded-xl', a.border, onClick && 'cursor-pointer hover:shadow-md')}
      onClick={onClick}
    >
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
};

// ─── WeekCalendar ─────────────────────────────────────────────────────────────
interface WeekCalendarProps {
  appointments: Appointment[];
  onDaySelect: (d: Date | null) => void;
  selectedDay: Date | null;
}

const WeekCalendar: React.FC<WeekCalendarProps> = ({ appointments, onDaySelect, selectedDay }) => {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest capitalize">
          {format(weekStart, 'MMMM yyyy', { locale: fr })}
        </h3>
        <div className="flex gap-1">
          <button
            onClick={() => setWeekStart(d => addDays(d, -7))}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={() => setWeekStart(d => addDays(d, 7))}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const dayAppts = appointments.filter(a => {
            try { return isSameDay(parseISO(a.startTime), day); } catch { return false; }
          });
          const isSelected = selectedDay ? isSameDay(day, selectedDay) : false;
          const isTodayDay = isToday(day);

          return (
            <button
              key={day.toISOString()}
              onClick={() => onDaySelect(isSelected ? null : day)}
              className={cn(
                'flex flex-col items-center py-1 rounded-lg transition-all relative',
                isSelected
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                  : isTodayDay
                    ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-900'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
              )}
            >
              <span className="text-[8px] font-bold uppercase mb-0.5">
                {format(day, 'EEE', { locale: fr })}
              </span>
              <span className={cn(
                'text-xs font-black',
                isSelected ? 'text-white' : isTodayDay ? 'text-blue-600 dark:text-blue-400' : ''
              )}>
                {format(day, 'd')}
              </span>
              {dayAppts.length > 0 && (
                <span className={cn(
                  'absolute top-0.5 right-1 min-w-[14px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black leading-none',
                  isSelected ? 'bg-white/90 text-blue-600' : 'bg-blue-500 text-white'
                )}>
                  {dayAppts.length > 99 ? '99+' : dayAppts.length}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ─── AppointmentRow ───────────────────────────────────────────────────────────
interface AppointmentRowProps {
  appt: Appointment;
  onJoin: (id: string) => void;
  onCancel: (id: string) => void;
  cancellingId: string | null;
  onConfirmCancel: (id: string) => void;
  onAbortCancel: () => void;
  /** Clic sur la ligne : ouvre le drawer des détails */
  onRowClick?: (appt: Appointment) => void;
  /** true si l'utilisateur connecté est l'agent assigné (peut rejoindre / annuler) */
  isAgent: boolean;
  /** Nom de l'agent à afficher (pour l'admin qui voit les RDV de l'équipe) */
  agentLabel?: string;
}

const getStatusInfo = (appt: Appointment) => {
  if (appt.status === 'CANCELLED')
    return { label: 'Annulé', cls: 'bg-red-50 text-red-500 dark:bg-red-900/20 dark:text-red-400' };
  if (appt.status === 'COMPLETED')
    return { label: 'Terminé', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
  try {
    if (isFuture(parseISO(appt.startTime))) {
      // Confirmé uniquement si l'invité (partenaire) a accepté via le lien email
      if (appt.status === 'CONFIRMED')
        return { label: 'Confirmé', cls: 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400' };
      if (appt.status === 'PENDING')
        return { label: 'En attente de confirmation', cls: 'bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400' };
    }
  } catch { /* noop */ }
  return { label: 'Passé', cls: 'bg-slate-100 text-slate-400 dark:bg-slate-800' };
};

const AppointmentRow: React.FC<AppointmentRowProps> = ({
  appt, onJoin, onCancel, cancellingId, onConfirmCancel, onAbortCancel, onRowClick, isAgent, agentLabel,
}) => {
  const { label, cls } = getStatusInfo(appt);
  const isConfirming = cancellingId === appt.id;
  const isPastAppt = (() => { try { return isPast(parseISO(appt.startTime)); } catch { return false; } })();
  const isCancellable = isAgent && appt.status !== 'CANCELLED' && appt.status !== 'COMPLETED' && !isPastAppt;

  const partnerLabel = [appt.lead?.contactName, appt.lead?.company].filter(Boolean).join(' · ') || '—';
  const agentLabelFull = appt.agent ? (isAgent ? 'Vous' : (appt.agent.name || appt.agent.email || '—')) : '—';

  return (
    <div
      role={onRowClick ? 'button' : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      onClick={onRowClick ? () => onRowClick(appt) : undefined}
      onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(appt); } } : undefined}
      className={cn(
        'group bg-white dark:bg-slate-900 rounded-xl border p-3 transition-all',
        onRowClick && 'cursor-pointer',
        isConfirming
          ? 'border-red-200 dark:border-red-900/50 shadow-sm'
          : 'border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700'
      )}
    >
      <div className="flex gap-4">
        {/* Date */}
        <div className={cn(
          'flex flex-col items-center justify-center w-11 h-11 rounded-xl border text-center shrink-0 transition-colors',
          isPastAppt
            ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800 opacity-60'
            : 'bg-blue-50 dark:bg-blue-950 border-blue-100 dark:border-blue-900'
        )}>
          <span className="text-[7px] font-black text-slate-400 uppercase">
            {format(parseISO(appt.startTime), 'MMM', { locale: fr })}
          </span>
          <span className={cn('text-sm font-black', isPastAppt ? 'text-slate-600 dark:text-slate-400' : 'text-blue-700 dark:text-blue-300')}>
            {format(parseISO(appt.startTime), 'dd')}
          </span>
        </div>

        {/* Contenu central : titre, heure, partenaire, agent */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-black text-slate-900 dark:text-white truncate max-w-[280px]">
              {appt.title || 'Session'}
            </span>
            <span className={cn('text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0', cls)}>
              {label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <Clock size={10} className={isPastAppt ? 'text-slate-400' : 'text-blue-500 shrink-0'} />
            <span className="font-medium">{format(parseISO(appt.startTime), 'HH:mm')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[10px]">
            <div className="min-w-0">
              <span className="text-slate-400 font-bold uppercase tracking-wider">Invité</span>
              <p className="text-slate-600 dark:text-slate-300 truncate" title={partnerLabel}>{partnerLabel}</p>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 font-bold uppercase tracking-wider">Assigné à</span>
              <p className="text-violet-600 dark:text-violet-400 font-bold truncate" title={agentLabelFull}>{agentLabelFull}</p>
            </div>
          </div>
        </div>

        {/* Actions à droite */}
        <div className="flex flex-col items-end justify-center gap-2 shrink-0 border-l border-slate-100 dark:border-slate-800 pl-4">
          {isConfirming ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 dark:text-red-400 font-medium hidden sm:inline">
                Confirmer l'annulation ?
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); onConfirmCancel(appt.id); }}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors"
              >
                Annuler le RDV
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onAbortCancel(); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition-colors"
              >
                Garder
              </button>
            </div>
          ) : (
            <>
              {isAgent && appt.meetingUrl && !isPastAppt && appt.status === 'CONFIRMED' && (
                <button
                  onClick={(e) => { e.stopPropagation(); onJoin(appt.id); }}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 text-[10px] font-bold transition-colors uppercase tracking-wider"
                >
                  <Video size={10} /> Rejoindre
                </button>
              )}
              {isAgent && appt.status === 'PENDING' && !isPastAppt && (
                <span className="text-[9px] text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider px-2 py-1" title="En attente de confirmation par l'invité">
                  En attente
                </span>
              )}
              {isCancellable && (
                <button
                  onClick={(e) => { e.stopPropagation(); onCancel(appt.id); }}
                  title="Annuler ce rendez-vous"
                  className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export const AppointmentsPage: React.FC = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [flashMeets, setFlashMeets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);

  const [isLeadSelectorOpen, setIsLeadSelectorOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isFlashMeetOpen, setIsFlashMeetOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
  const [teamMembers, setTeamMembers] = useState<any[]>([]);

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [selectedAppointmentForDrawer, setSelectedAppointmentForDrawer] = useState<Appointment | null>(null);

  const navigate = useNavigate();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const fetchTeamMembers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const users = await api.getUsers();
      setTeamMembers(users.filter((u: any) => u.role !== 'PARTNER' && u.role !== 'PARTENAIRE'));
    } catch {
      console.error("Impossible de charger l'équipe");
    }
  }, [isAdmin]);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const [apptsData, flashData] = await Promise.all([
        api.getAppointments(),
        api.getFlashMeets()
      ]);
      setAppointments(apptsData);
      setFlashMeets(flashData);
    } catch {
      toast.error('Impossible de charger les rendez-vous.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAppointments();
    fetchTeamMembers();
  }, [fetchAppointments, fetchTeamMembers]);

  const fetchLeads = useCallback(async (q: string) => {
    try {
      const resp = await api.getLeads({ search: q, limit: 10 });
      setLeads(resp.data);
    } catch {
      toast.error('Impossible de charger les leads.');
    }
  }, []);

  useEffect(() => {
    if (isLeadSelectorOpen) fetchLeads(searchQuery);
  }, [isLeadSelectorOpen, searchQuery, fetchLeads]);

  const handleCancel = (id: string) => setCancellingId(id);
  const handleAbortCancel = () => setCancellingId(null);
  const handleConfirmCancel = async (id: string) => {
    setCancellingId(null);
    try {
      await api.cancelAppointment(id);
      toast.success('Rendez-vous annulé.');
      fetchAppointments();
    } catch {
      toast.error("Erreur lors de l'annulation.");
    }
  };

  // ── Filtrage multi-agents (Admins) ─────────────────────────────────────────
  const filterApptByType = (appt: any) => {
    if (selectedTypeFilter === 'ALL') return true;
    if (selectedTypeFilter === 'FLASH') return false;
    if (selectedTypeFilter === 'ENTRETIEN') return appt.title?.includes('Entretien technique');
    if (selectedTypeFilter === 'FORMATION') return appt.title?.includes('Formation initiale');
    if (selectedTypeFilter === 'HEBDO') return appt.title?.includes('Point hebdo');
    if (selectedTypeFilter === 'PERSO') return appt.title?.includes('Meeting perso');
    return true;
  };

  const displayAppointments = appointments.filter(a => {
    const matchesAgent = selectedAgentFilter === 'ALL' || a.agentId === selectedAgentFilter;
    const matchesType = filterApptByType(a);
    return matchesAgent && matchesType;
  });

  const displayFlashMeets = flashMeets.filter(f => {
    const matchesAgent = selectedAgentFilter === 'ALL' || f.organizerId === selectedAgentFilter;
    const matchesType = selectedTypeFilter === 'ALL' || selectedTypeFilter === 'FLASH';
    return matchesAgent && matchesType;
  });

  // ── Stats ──────────────────────────────────────────────────────────────────
  const confirmed = displayAppointments.filter(a => a.status === 'CONFIRMED');
  const upcoming = confirmed.filter(a => { try { return isFuture(parseISO(a.startTime)); } catch { return false; } });
  const todaySessions = confirmed.filter(a => { try { return isToday(parseISO(a.startTime)); } catch { return false; } });
  const pastCompleted = displayAppointments.filter(a => {
    try { return isPast(parseISO(a.startTime)) && a.status !== 'CANCELLED'; } catch { return false; }
  });

  const combinedHistory = [
    ...pastCompleted.map(a => ({ ...a, type: 'APPOINTMENT' })),
    ...displayFlashMeets.map(f => ({ ...f, type: 'FLASH' }))
  ].sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  const completionRate = displayAppointments.length > 0 ? Math.round((pastCompleted.length / displayAppointments.length) * 100) : 0;

  const nextSession = upcoming.find(a => {
    try {
      const diff = differenceInMinutes(parseISO(a.startTime), new Date());
      return diff >= -5 && diff <= 15;
    } catch { return false; }
  });

  // ── Filtered list ──────────────────────────────────────────────────────────
  const filteredAppointments = displayAppointments.filter(appt => {
    if (selectedDay) {
      try { if (!isSameDay(parseISO(appt.startTime), selectedDay)) return false; } catch { return false; }
    }
    if (filter === 'UPCOMING') { try { return isFuture(parseISO(appt.startTime)) && appt.status === 'CONFIRMED'; } catch { return false; } }
    if (filter === 'TODAY') { try { return isToday(parseISO(appt.startTime)); } catch { return false; } }
    if (filter === 'PAST') { try { return isPast(parseISO(appt.startTime)) || appt.status === 'CANCELLED'; } catch { return false; } }
    return true;
  });

  if (loading) return (
    <div className="flex items-center justify-center p-20">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
    </div>
  );

  const TABS: { id: FilterTab; label: string }[] = [
    { id: 'ALL', label: 'Tous' },
    { id: 'UPCOMING', label: 'À venir' },
    { id: 'TODAY', label: "Aujourd'hui" },
    { id: 'PAST', label: 'Historique' },
  ];

  return (
    <div className="relative min-h-full bg-slate-50 dark:bg-slate-950">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <CalendarIcon size={16} className="text-blue-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Agenda & Sessions
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                Planification des rendez-vous et suivi des sessions
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-3">
            <div className="flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => { setFilter(tab.id); setSelectedDay(null); }}
                  className={cn(
                    'px-3 py-1 rounded-md text-[10px] font-black uppercase transition-all flex items-center gap-1.5',
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  )}
                >
                  {tab.label}
                  {tab.id === 'TODAY' && todaySessions.length > 0 && (
                    <span className="ml-1 inline-flex items-center justify-center w-3.5 h-3.5 bg-blue-600 text-white text-[8px] font-black rounded-full">
                      {todaySessions.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-4">

        {/* ── KPIs ──────────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <KpiCard
            label="Confirmés à venir"
            value={upcoming.length}
            icon={<CheckCircle2 size={16} />}
            accent="blue"
            onClick={() => { setFilter('UPCOMING'); setSelectedDay(null); }}
          />
          <KpiCard
            label="Aujourd'hui"
            value={todaySessions.length}
            sub={todaySessions.length > 0 ? 'Sessions programmées' : 'Aucune session'}
            icon={<Clock size={16} />}
            accent="green"
            onClick={() => { setFilter('TODAY'); setSelectedDay(null); }}
          />
          <KpiCard
            label="Total réalisés"
            value={pastCompleted.length}
            icon={<Users size={16} />}
            accent="slate"
          />
          <KpiCard
            label="Taux de réalisation"
            value={`${completionRate}%`}
            sub="Sur toutes les sessions"
            icon={<TrendingUp size={16} />}
            accent="amber"
          />
        </div>


        {/* ── Session imminente ─────────────────────────────────────────────────── */}
        {nextSession && (
          <div className="bg-blue-600 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl shadow-blue-500/20">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                <Video size={22} className="text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-blue-200 uppercase tracking-widest">Session IMMINENTE</span>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                  </span>
                </div>
                <p className="text-white font-black">{nextSession.lead?.contactName || nextSession.title || 'Session'}</p>
                <p className="text-blue-200 text-xs">
                  {format(parseISO(nextSession.startTime), "HH:mm 'le' d MMMM", { locale: fr })}
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate(`/meeting/${nextSession.id}`)}
              className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-blue-50 text-blue-700 font-black text-sm rounded-xl transition-all shadow-lg"
            >
              Démarrer maintenant
            </button>
          </div>
        )}

        {/* ── Main Grid ─────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

          {/* Left: List */}
          <div className="lg:col-span-6 space-y-5">

            {/* Team Filter for Admins */}
            <div className="flex flex-col sm:flex-row items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">

              <div className="flex flex-1 flex-col sm:flex-row gap-2">
                {isAdmin && (
                  <select
                    value={selectedAgentFilter}
                    onChange={(e) => setSelectedAgentFilter(e.target.value)}
                    className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
                  >
                    <option value="ALL">🗓️ Toute l'équipe (Global)</option>
                    <option value={user?.id || ''}>👤 Mon agenda (Moi-même)</option>
                    {teamMembers.filter(m => m.id !== user?.id).map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name || member.email}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={selectedTypeFilter}
                  onChange={(e) => setSelectedTypeFilter(e.target.value)}
                  className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 rounded-xl py-2 px-3 outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
                >
                  <option value="ALL">🏷️ Tous les types</option>
                  <option value="ENTRETIEN">🛠️ Entretien technique</option>
                  <option value="FORMATION">🎓 Formation initiale</option>
                  <option value="HEBDO">📅 Point hebdo</option>
                  <option value="PERSO">👤 Meeting perso</option>
                  <option value="FLASH">⚡ Flash Meets</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between mb-1 pb-1">
              <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <Activity size={12} className="text-blue-500" />
                {selectedDay
                  ? `Sessions du ${format(selectedDay, 'd MMMM', { locale: fr })}`
                  : 'File de sessions'}
              </h2>
              <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded-full font-bold">
                {filteredAppointments.length} SESSION{filteredAppointments.length !== 1 ? 'S' : ''}
              </span>
            </div>

            {filteredAppointments.length > 0 ? (
              filteredAppointments.map(appt => (
                <AppointmentRow
                  key={appt.id}
                  appt={appt}
                  onJoin={id => navigate(`/meeting/${id}`)}
                  onCancel={handleCancel}
                  cancellingId={cancellingId}
                  onConfirmCancel={handleConfirmCancel}
                  onAbortCancel={handleAbortCancel}
                  onRowClick={setSelectedAppointmentForDrawer}
                  isAgent={appt.agentId === user?.id}
                  agentLabel={isAdmin && appt.agent && appt.agentId !== user?.id ? (appt.agent.name || appt.agent.email || 'Agent') : undefined}
                />
              ))
            ) : (
              <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                <CalendarIcon size={36} className="mx-auto text-slate-200 dark:text-slate-700 mb-3" />
                <p className="text-slate-400 font-black uppercase tracking-widest text-xs mb-4">
                  {selectedDay ? 'Aucune session ce jour' : 'Aucune session programmée'}
                </p>
                {selectedDay ? (
                  <button
                    onClick={() => setSelectedDay(null)}
                    className="text-xs text-blue-500 font-bold hover:underline"
                  >
                    Voir toutes les sessions
                  </button>
                ) : (
                  <Button
                    onClick={() => setIsLeadSelectorOpen(true)}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-black uppercase text-[10px] tracking-widest px-6"
                  >
                    Planifier le premier rendez-vous
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Right: Calendar + History */}
          <div className="lg:col-span-6 space-y-6">

            {/* Mini-calendrier semaine */}
            <Card noPadding>
              <div className="p-3">
                <WeekCalendar
                  appointments={displayAppointments}
                  onDaySelect={day => {
                    setSelectedDay(day);
                    if (day) setFilter('ALL');
                  }}
                  selectedDay={selectedDay}
                />
              </div>
            </Card>

            {/* Historique récent */}
            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Historique récent
                </h3>
                <Button
                  onClick={() => setIsFlashMeetOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-black text-[9px] uppercase tracking-widest h-7 px-3 rounded-lg shadow-md shadow-blue-600/20 active:scale-[0.98] transition-all border-none group"
                >
                  <div className="flex items-center gap-1.5">
                    <Zap size={12} className="fill-current text-white group-hover:animate-pulse" />
                    <span className="mt-0.5 hidden sm:inline">Réunion rapide</span>
                    <span className="mt-0.5 sm:hidden">Rapide</span>
                  </div>
                </Button>
              </div>
              {combinedHistory.length > 0 ? (
                <div className="space-y-1.5">
                  {combinedHistory.slice(0, 5).map(item => {
                    const isExpanded = expandedHistoryId === item.id;
                    const isFlash = item.type === 'FLASH';
                    const agentName = item.agent?.name || item.agent?.email || item.organizer?.name || item.organizer?.email || '—';
                    const leadName = item.lead?.contactName || item.lead?.company || (isFlash ? `${item.participants?.length || 0} participants` : '—');
                    const duration = isFlash ? `${item.duration} min` : getDuration(item);
                    const dateLabel = format(parseISO(item.startTime), "EEEE d MMMM 'à' HH:mm", { locale: fr });

                    return (
                      <div key={item.id} className="rounded-xl overflow-hidden border border-transparent hover:border-slate-100 dark:hover:border-slate-800 transition-all">
                        {/* Ligne principale cliquable */}
                        <button
                          onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                          className="w-full flex items-center gap-2 p-2 hover:bg-white dark:hover:bg-slate-900 transition-colors group text-left"
                        >
                          <div className={cn(
                            'w-7 h-7 rounded flex items-center justify-center transition-colors shrink-0',
                            isExpanded
                              ? 'bg-blue-600 text-white'
                              : isFlash
                                ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:text-blue-500'
                          )}>
                            {isFlash ? <Zap size={12} /> : <CheckCircle2 size={12} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-black text-slate-900 dark:text-white leading-tight truncate">
                              {isFlash ? item.title : (item.lead?.contactName || item.title || 'Session')}
                            </p>
                            <p className="text-[9px] text-slate-500 font-bold uppercase tracking-tight capitalize leading-tight mt-0.5">
                              {isFlash ? 'Flash Meet' : format(parseISO(item.startTime), 'd MMM yyyy', { locale: fr })}
                            </p>
                          </div>
                          <ChevronRight size={12} className={cn(
                            'shrink-0 transition-all duration-200',
                            isExpanded ? 'rotate-90 text-blue-500' : 'text-slate-300 group-hover:text-blue-500'
                          )} />
                        </button>

                        {/* Bulle détails (accordéon) */}
                        {isExpanded && (
                          <div className="mx-2 mb-2 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700/60 space-y-2.5 animate-fadeInScale">

                            {/* Date & heure */}
                            <div className="flex items-start gap-2">
                              <CalendarIcon size={12} className="text-blue-400 mt-0.5 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">Date & heure</p>
                                <p className="text-xs text-slate-900 dark:text-white font-semibold capitalize">{dateLabel}</p>
                              </div>
                            </div>

                            {/* Durée */}
                            <div className="flex items-start gap-2">
                              <Timer size={12} className="text-blue-400 mt-0.5 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">Durée</p>
                                <p className="text-xs text-slate-900 dark:text-white font-semibold">{duration}</p>
                              </div>
                            </div>

                            <div className="border-t border-slate-200 dark:border-slate-700/60" />

                            {/* Organisateur */}
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-[9px] font-black shrink-0">
                                {agentName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs text-slate-900 dark:text-white font-semibold truncate">{agentName}</p>
                                <div className="flex items-center gap-1">
                                  <Crown size={9} className="text-yellow-400" />
                                  <p className="text-[10px] text-yellow-500 font-bold">Organisateur</p>
                                </div>
                              </div>
                            </div>

                            {/* Participants Flash Meet */}
                            {isFlash && item.participants && item.participants.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Participants</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {item.participants.map((p: any) => (
                                    <div key={p.id} className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-100 dark:border-slate-800">
                                      <div className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[8px] font-black">
                                        {(p.name || p.email).charAt(0).toUpperCase()}
                                      </div>
                                      <span className="text-[10px] font-medium">{p.name || p.email}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Participant (lead) - pour les RDV classiques */}
                            {!isFlash && item.lead && (
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-violet-500 flex items-center justify-center text-white text-[9px] font-black shrink-0">
                                  {leadName.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs text-slate-900 dark:text-white font-semibold truncate">{leadName}</p>
                                  <div className="flex items-center gap-1">
                                    <User size={9} className="text-slate-400" />
                                    <p className="text-[10px] text-slate-500 font-bold">
                                      {item.lead.company || 'Participant'}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {combinedHistory.length > 5 && (
                    <button
                      onClick={() => { setFilter('PAST'); setSelectedDay(null); }}
                      className="w-full py-2 text-[11px] text-slate-400 font-bold uppercase tracking-wide hover:text-blue-500 transition-colors"
                    >
                      Voir {combinedHistory.length - 5} de plus
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">Aucune session passée</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Drawer Détails RDV (lead + meeting + état) ───────────────────────────── */}
      <AppointmentDetailsDrawer
        isOpen={!!selectedAppointmentForDrawer}
        onClose={() => setSelectedAppointmentForDrawer(null)}
        appointment={selectedAppointmentForDrawer}
        onJoin={id => navigate(`/meeting/${id}`)}
        isAgent={selectedAppointmentForDrawer?.agentId === user?.id}
        isAdmin={isAdmin}
        workspaceId={user?.workspaceId ?? undefined}
        onReassigned={() => { setSelectedAppointmentForDrawer(null); fetchAppointments(); }}
      />

      {/* ── Lead Selector Modal ───────────────────────────────────────────────── */}
      <Modal
        isOpen={isLeadSelectorOpen}
        onClose={() => { setIsLeadSelectorOpen(false); setSearchQuery(''); }}
        title="Sélectionner un lead"
      >
        <div className="space-y-4 py-1">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Rechercher par nom, email..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
            />
          </div>
          <div className="max-h-64 overflow-y-auto space-y-1">
            {leads.length > 0 ? leads.map(lead => (
              <button
                key={lead.id}
                onClick={() => {
                  setSelectedLead(lead);
                  setIsLeadSelectorOpen(false);
                  setSearchQuery('');
                  setIsScheduleOpen(true);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 text-left transition-colors group"
              >
                <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center text-white text-sm font-black shrink-0">
                  {(lead.contactName || '?').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-blue-600 transition-colors">
                    {lead.contactName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{lead.company} · {lead.email}</p>
                </div>
                <Plus size={16} className="text-slate-300 group-hover:text-blue-500 transition-colors" />
              </button>
            )) : (
              <p className="text-center py-8 text-xs text-slate-400 italic">Aucun prospect trouvé</p>
            )}
          </div>
        </div>
      </Modal>

      {/* ── Schedule Modal ────────────────────────────────────────────────────── */}
      {selectedLead && (
        <ScheduleAppointmentModal
          isOpen={isScheduleOpen}
          onClose={() => { setIsScheduleOpen(false); setSelectedLead(null); }}
          lead={selectedLead}
          onSuccess={() => {
            setIsScheduleOpen(false);
            setSelectedLead(null);
            fetchAppointments();
          }}
        />
      )}

      {/* ── Flash Meet Modal ─────────────────────────────────────────────────── */}
      {isFlashMeetOpen && (
        <FlashMeetModal
          isOpen={isFlashMeetOpen}
          onClose={() => setIsFlashMeetOpen(false)}
          onSuccess={fetchAppointments}
        />
      )}
    </div>
  );
};
