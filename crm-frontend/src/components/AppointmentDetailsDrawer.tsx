import React, { useState, useEffect } from 'react';
import { Drawer } from './ui/Drawer';
import { Modal } from './ui/Modal';
import {
  User,
  Mail,
  Phone,
  Building2,
  Calendar,
  Clock,
  Video,
  CheckCircle2,
  XCircle,
  AlertCircle,
  UserPlus,
  Loader2,
} from 'lucide-react';
import { format, parseISO, isPast } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '../lib/utils';
import api from '../services/api';
import { useToast } from './ui/Toast';

type Appointment = {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  durationMin?: number; // Added from backend
  status: string;
  meetingUrl?: string;
  agentId?: string;
  lead?: {
    id?: string;
    contactName?: string;
    company?: string;
    email?: string;
    phone?: string;
  };
  agent?: { id: string; name?: string; email?: string };
};

interface AppointmentDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  appointment: Appointment | null;
  onJoin?: (id: string) => void;
  isAgent?: boolean;
  /** Admin peut confier le meeting à un autre membre */
  isAdmin?: boolean;
  workspaceId?: string;
  onReassigned?: () => void;
}

const getStatusMeta = (appt: Appointment) => {
  if (appt.status === 'CANCELLED')
    return { label: 'Annulé', icon: XCircle, cls: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20' };
  if (appt.status === 'COMPLETED')
    return { label: 'Réalisé', icon: CheckCircle2, cls: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20' };
  try {
    if (appt.status === 'CONFIRMED')
      return { label: 'Confirmé par l\'invité', icon: CheckCircle2, cls: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20' };
    if (appt.status === 'PENDING')
      return { label: 'En attente de confirmation', icon: AlertCircle, cls: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20' };
  } catch { /* noop */ }
  return { label: 'Passé', icon: Clock, cls: 'text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800' };
};

type TeamMember = { id: string; name?: string; email?: string; role?: string };

export const AppointmentDetailsDrawer: React.FC<AppointmentDetailsDrawerProps> = ({
  isOpen,
  onClose,
  appointment,
  onJoin,
  isAgent,
  isAdmin,
  workspaceId,
  onReassigned,
}) => {
  const toast = useToast();
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  
  // Resend invitation states
  const [isResending, setIsResending] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [showResendInput, setShowResendInput] = useState(false);

  useEffect(() => {
    if (appointment?.lead?.email) {
      setNewEmail(appointment.lead.email);
    }
  }, [appointment]);

  useEffect(() => {
    if (showReassignModal && workspaceId) {
      setLoadingMembers(true);
      api.getUsers(workspaceId).then((users: TeamMember[]) => {
        const assignable = (users || []).filter(
          (u) => u.role !== 'PARTNER' && u.role !== 'PARTENAIRE' && u.id !== appointment?.agentId
        );
        setTeamMembers(assignable);
      }).catch(() => toast.error('Impossible de charger l\'équipe.')).finally(() => setLoadingMembers(false));
    }
  }, [showReassignModal, workspaceId, appointment?.agentId]);

  const handleReassign = async (newAgentId: string) => {
    if (!appointment) return;
    setReassigningId(newAgentId);
    try {
      await api.reassignAppointment(appointment.id, newAgentId);
      toast.success('Rendez-vous confié au nouveau responsable.');
      setShowReassignModal(false);
      onReassigned?.();
      onClose();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Erreur lors du transfert.');
    } finally {
      setReassigningId(null);
    }
  };

  const handleResendInvitation = async () => {
    if (!appointment) return;
    setIsResending(true);
    try {
      await api.resendAppointmentInvitation(appointment.id, newEmail || undefined);
      toast.success('Invitation renvoyée avec succès.');
      setShowResendInput(false);
    } catch (e: any) {
      toast.error(api.getErrorMessage(e));
    } finally {
      setIsResending(false);
    }
  };

  if (!appointment) return null;

  const start = parseISO(appointment.startTime);
  const end = parseISO(appointment.endTime);
  // Prioritize durationMin from backend if available
  const displayDurationMin = appointment.durationMin || Math.round((end.getTime() - start.getTime()) / 60000);
  const isPastAppt = isPast(start);
  const statusMeta = getStatusMeta(appointment);
  const StatusIcon = statusMeta.icon;
  const canReassign = isAdmin && workspaceId && !isPastAppt && appointment.status !== 'CANCELLED' && appointment.status !== 'COMPLETED';
  const canResend = !isPastAppt && appointment.status !== 'CANCELLED' && appointment.status !== 'COMPLETED';

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Détails du rendez-vous" width="max-w-md">
      <div className="space-y-6">
        {/* État confirmation / réalisation */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-800/30">
          <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">État du meeting</h4>
          <div className={cn('inline-flex items-center gap-2 px-3 py-2 rounded-lg font-bold text-sm', statusMeta.cls)}>
            <StatusIcon size={18} />
            {statusMeta.label}
          </div>
          {!isPastAppt && appointment.status !== 'CANCELLED' && appointment.status !== 'COMPLETED' && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              {appointment.status === 'PENDING'
                ? "L'invité n'a pas encore répondu au lien envoyé par email (accepter / refuser)."
                : 'Le meeting est confirmé et peut être rejoint à l\'heure prévue.'}
            </p>
          )}
        </div>

        {/* Infos meeting */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Réunion</h4>
          <p className="font-bold text-slate-900 dark:text-white mb-2">{appointment.title}</p>
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <Calendar size={14} />
            {format(start, "EEEE d MMMM yyyy", { locale: fr })}
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 mt-1">
            <Clock size={14} />
            {format(start, 'HH:mm')} – {format(end, 'HH:mm')} ({displayDurationMin} min)
          </div>
          {appointment.meetingUrl && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lien visio</span>
              <a
                href={appointment.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-xs text-blue-600 dark:text-blue-400 hover:underline truncate mt-0.5"
              >
                {appointment.meetingUrl}
              </a>
              {isAgent && appointment.status === 'CONFIRMED' && !isPastAppt && onJoin && (
                <button
                  onClick={() => { onJoin(appointment.id); onClose(); }}
                  className="mt-3 flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors"
                >
                  <Video size={16} /> Rejoindre la session
                </button>
              )}
            </div>
          )}
        </div>

        {/* Lead invité */}
        {appointment.lead && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Lead invité</h4>
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                <User size={18} className="text-slate-500 dark:text-slate-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900 dark:text-white">
                  {appointment.lead.contactName || '—'}
                </p>
                {appointment.lead.company && (
                  <p className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    <Building2 size={12} />
                    {appointment.lead.company}
                  </p>
                )}
                {appointment.lead.email && (
                  <p className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 mt-1">
                    <Mail size={12} />
                    <a href={`mailto:${appointment.lead.email}`} className="hover:underline truncate block">
                      {appointment.lead.email}
                    </a>
                  </p>
                )}
                {appointment.lead.phone && (
                  <p className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 mt-1">
                    <Phone size={12} />
                    <a href={`tel:${appointment.lead.phone}`} className="hover:underline">
                      {appointment.lead.phone}
                    </a>
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Agent assigné */}
        {appointment.agent && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Assigné à</h4>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  {appointment.agent.name || appointment.agent.email || '—'}
                </p>
                {appointment.agent.email && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{appointment.agent.email}</p>
                )}
              </div>
              {canReassign && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setShowReassignModal(true); }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-violet-200 dark:border-violet-800 text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-900/20 text-xs font-bold transition-colors"
                >
                  <UserPlus size={14} /> Confier
                </button>
              )}
            </div>
            
            {/* Resend Invitation Section */}
            {canResend && appointment.lead && (
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                {!showResendInput ? (
                  <button
                    onClick={() => setShowResendInput(true)}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 underline flex items-center gap-1.5"
                  >
                    <Mail size={12} /> Renvoyer l'invitation / lien
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                        Adresse email du destinataire
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="Email du partenaire"
                          className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <button
                          onClick={handleResendInvitation}
                          disabled={isResending || !newEmail}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5"
                        >
                          {isResending ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Mail size={12} />
                          )}
                          Renvoyer
                        </button>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowResendInput(false)}
                      className="text-[10px] font-bold text-slate-400 hover:text-slate-600 uppercase tracking-wider"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Modal : choix du nouveau responsable */}
        <Modal
          isOpen={showReassignModal}
          onClose={() => setShowReassignModal(false)}
          title="Confier le meeting à un membre de l'équipe"
          maxWidth="max-w-sm"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Choisissez un collègue disponible pour remplacer l'agent actuel (sans annuler le RDV).
          </p>
          {loadingMembers ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
          ) : teamMembers.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">Aucun autre membre assignable dans ce workspace.</p>
          ) : (
            <ul className="space-y-1 max-h-64 overflow-y-auto">
              {teamMembers.map((member) => (
                <li key={member.id}>
                  <button
                    type="button"
                    onClick={() => handleReassign(member.id)}
                    disabled={!!reassigningId}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors',
                      'hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700',
                      reassigningId === member.id && 'opacity-70 pointer-events-none'
                    )}
                  >
                    <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                      <User size={14} className="text-slate-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {member.name || member.email}
                      </p>
                      {member.email && member.name && (
                        <p className="text-xs text-slate-500 truncate">{member.email}</p>
                      )}
                    </div>
                    {reassigningId === member.id && (
                      <Loader2 size={16} className="animate-spin text-violet-500 shrink-0" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      </div>
    </Drawer>
  );
};
