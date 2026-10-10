import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { User, Clock, Calendar, Users, Zap, Loader2, Check, Search, X, ArrowRight, MessageSquare, Tag } from 'lucide-react';
import api from '../services/api';
import { useToast } from './ui/Toast';
import { format } from 'date-fns';
import { cn } from '../lib/utils';

interface FlashMeetModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export const FlashMeetModal: React.FC<FlashMeetModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [users, setUsers] = useState<any[]>([]);
    const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
    const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [time, setTime] = useState(format(new Date(), 'HH:mm'));
    const [duration, setDuration] = useState('30');
    const [title, setTitle] = useState('');
    const [notes, setNotes] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [record, setRecord] = useState(false);
    const [leads, setLeads] = useState<any[]>([]);
    const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
    const [leadSearchQuery, setLeadSearchQuery] = useState('');
    const [loadingLeads, setLoadingLeads] = useState(false);

    const { success, error: toastError } = useToast();

    useEffect(() => {
        if (isOpen) {
            fetchUsers();
            fetchLeads();
            setTitle(`Réunion rapide - ${format(new Date(), 'HH:mm')}`);
        }
    }, [isOpen]);

    const fetchLeads = async () => {
        setLoadingLeads(true);
        try {
            const res = await api.getLeads({ limit: 100 });
            setLeads(res.data);
        } catch {
            toastError('Erreur lors du chargement des leads.');
        } finally {
            setLoadingLeads(false);
        }
    };

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const allUsers = await api.getUsers();
            // Tous les rôles sauf PARTNER
            setUsers(allUsers.filter((u: any) => u.role !== 'PARTNER' && u.role !== 'PARTENAIRE'));
        } catch {
            toastError('Erreur lors du chargement des membres.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedUsers.length === 0) {
            toastError('Veuillez sélectionner au moins un participant.');
            return;
        }

        setIsSubmitting(true);
        try {
            const start = new Date(`${date}T${time}`);

            const flashMeet = await api.createFlashMeet({
                title: title || `⚡ FLASH MEET - ${format(start, 'HH:mm')}`,
                description: notes,
                startTime: start.toISOString(),
                duration: parseInt(duration, 10),
                participantIds: selectedUsers,
            });

            if (record) {
                await api.startFlashMeetRecording(flashMeet.id).catch(err => {
                    console.error('Failed to trigger recording:', err);
                });
            }

            // Associer le lead si sélectionné
            if (selectedLeadId) {
                const leadToUpdate = leads.find(l => l.id === selectedLeadId);
                await api.updateLead(selectedLeadId, {
                    customFields: {
                        ...(leadToUpdate?.customFields || {}),
                        flashMeetId: flashMeet.id
                    }
                }).catch(err => {
                    console.error('Failed to associate lead:', err);
                });
            }

            success('Flash Meet lancé avec succès ! Redirection...');

            // Redirection immédiate vers le meeting
            setTimeout(() => {
                navigate(`/meeting/flash-${flashMeet.id}`);
                onSuccess?.();
                onClose();
            }, 500);
        } catch (err: any) {
            toastError(err.message || 'Erreur lors du lancement du Flash Meet.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleUser = (id: string) => {
        setSelectedUsers(prev =>
            prev.includes(id) ? prev.filter(uid => uid !== id) : [...prev, id]
        );
    };

    const filteredUsers = users.filter(u =>
        (u.name || u.email).toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={onClose} 
            title={
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                        <Zap size={18} className="fill-current" />
                        <span className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">Réunion rapide</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold leading-tight">
                        Créez une session immédiate avec vos collaborateurs. Les participants recevront une notification en temps réel.
                    </p>
                </div>
            } 
            maxWidth="max-w-3xl"
        >
            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                    {/* Left Column: Core Settings */}
                    <div className="space-y-6">
                        {/* Objet du Meeting */}
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Objet de la réunion</label>
                            <div className="relative">
                                <Tag className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                <input
                                    type="text"
                                    value={title}
                                    onChange={e => setTitle(e.target.value)}
                                    placeholder="Ex: Briefing de crise, Point hebdo..."
                                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/20"
                                    required
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Date</label>
                                <div className="relative">
                                    <Calendar className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                    <input
                                        type="date"
                                        value={date}
                                        onChange={e => setDate(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/20"
                                    />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Heure</label>
                                <div className="relative">
                                    <Clock className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                    <input
                                        type="time"
                                        value={time}
                                        onChange={e => setTime(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/20"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Durée (minutes)</label>
                                <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{duration} min</span>
                            </div>
                            <input
                                type="range"
                                min="5"
                                max="120"
                                step="5"
                                value={duration}
                                onChange={e => setDuration(e.target.value)}
                                className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                            />
                        </div>

                        <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
                            <div className="flex items-center h-5">
                                <input
                                    id="record"
                                    type="checkbox"
                                    checked={record}
                                    onChange={e => setRecord(e.target.checked)}
                                    className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                                />
                            </div>
                            <label htmlFor="record" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                                Enregistrer l'entretien (Vidéo + Audio)
                                <span className="block text-[10px] text-slate-500 font-medium leading-tight mt-0.5">L'enregistrement sera stocké et accessible pour audit.</span>
                            </label>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">
                                <MessageSquare size={10} />
                                Notes additionnelles
                            </label>
                            <textarea
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                placeholder="Instructions ou contexte pour les participants..."
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[100px] resize-none"
                            />
                        </div>
                    </div>

                    {/* Right Column: Participants & Context */}
                    <div className="space-y-6">
                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Inviter des participants</label>
                            <div className="relative">
                                <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                <input
                                    type="text"
                                    placeholder="Rechercher un membre..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                            </div>

                            <div className="max-h-[180px] overflow-y-auto pr-1 space-y-1 custom-scrollbar">
                                {loading ? (
                                    <div className="flex items-center justify-center py-4">
                                        <Loader2 size={16} className="animate-spin text-slate-300" />
                                    </div>
                                ) : filteredUsers.map(u => (
                                    <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => toggleUser(u.id)}
                                        className={cn(
                                            "w-full flex items-center justify-between p-2.5 rounded-xl transition-all border",
                                            selectedUsers.includes(u.id)
                                                ? "bg-blue-50 border-blue-200 dark:bg-blue-900/30 dark:border-blue-700"
                                                : "bg-white border-transparent hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={cn(
                                                "w-8 h-8 rounded-full flex items-center justify-center font-black text-[10px]",
                                                selectedUsers.includes(u.id) ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                            )}>
                                                {(u.name || u.email).slice(0, 2).toUpperCase()}
                                            </div>
                                            <div className="text-left">
                                                <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">{u.name || u.email}</p>
                                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter">{u.role}</p>
                                            </div>
                                        </div>
                                        {selectedUsers.includes(u.id) && <Check size={14} className="text-blue-600" />}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Associer un Lead (Optionnel)</label>
                            <div className="relative">
                                <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
                                <input
                                    type="text"
                                    placeholder="Rechercher un lead par nom ou entreprise..."
                                    value={leadSearchQuery}
                                    onChange={e => setLeadSearchQuery(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500/20"
                                />
                            </div>

                            <div className="max-h-[180px] overflow-y-auto pr-1 space-y-1 custom-scrollbar">
                                {loadingLeads ? (
                                    <div className="flex items-center justify-center py-4">
                                        <Loader2 size={16} className="animate-spin text-slate-300" />
                                    </div>
                                ) : leads.filter(l => 
                                    (l.contactName || l.company || '').toLowerCase().includes(leadSearchQuery.toLowerCase())
                                ).map(l => (
                                    <button
                                        key={l.id}
                                        type="button"
                                        onClick={() => setSelectedLeadId(selectedLeadId === l.id ? null : l.id)}
                                        className={cn(
                                            "w-full flex items-center justify-between p-2.5 rounded-xl transition-all border",
                                            selectedLeadId === l.id
                                                ? "bg-blue-50 border-blue-200 dark:bg-blue-900/30 dark:border-blue-700"
                                                : "bg-white border-transparent hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={cn(
                                                "w-8 h-8 rounded-full flex items-center justify-center font-black text-[10px]",
                                                selectedLeadId === l.id ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                            )}>
                                                <User size={14} />
                                            </div>
                                            <div className="text-left">
                                                <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">{l.contactName || l.company}</p>
                                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter">{l.company}</p>
                                            </div>
                                        </div>
                                        {selectedLeadId === l.id && <Check size={14} className="text-blue-600" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3 pt-6 border-t border-slate-100 dark:border-slate-800">
                    <Button type="button" variant="ghost" className="flex-1 font-bold text-xs" onClick={onClose} disabled={isSubmitting}>
                        Annuler
                    </Button>
                    <Button
                        type="submit"
                        className="flex-[2] bg-blue-600 hover:bg-blue-700 text-white font-black uppercase text-[10px] tracking-widest h-11 shadow-lg shadow-blue-500/20"
                        isLoading={isSubmitting}
                    >
                        <Zap size={16} className="mr-2" />
                        Lancer une réunion rapide
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
