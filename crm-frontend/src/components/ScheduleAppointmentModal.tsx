import React, { useState, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Calendar, Clock, Video, CheckCircle2, AlertCircle, Loader2, Mail, ChevronRight, Edit3, UserCircle2 } from 'lucide-react';
import {
    format,
    parseISO,
    addMonths,
    subMonths,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    endOfWeek,
    eachDayOfInterval,
    isSameMonth,
    isSameDay,
    isBefore,
    startOfDay,
    addDays
} from 'date-fns';
import { fr } from 'date-fns/locale';
import api from '../services/api';
import { Lead } from '../types';
import { useToast } from './ui/Toast';

interface ScheduleAppointmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    onSuccess: (appointment: any) => void;
}

export const ScheduleAppointmentModal: React.FC<ScheduleAppointmentModalProps> = ({
    isOpen,
    onClose,
    lead,
    onSuccess
}) => {
    const [step, setStep] = useState<1 | 2>(1); // 1: Schedule, 2: Email customization
    const [templates, setTemplates] = useState<any[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const [availableSlots, setAvailableSlots] = useState<string[]>([]);
    const [selectedSlot, setSelectedSlot] = useState<string>('');
    const [teamMembers, setTeamMembers] = useState<any[]>([]);
    const [assignedToId, setAssignedToId] = useState<string>('');

    // Email specific
    const [emailTemplates, setEmailTemplates] = useState<any[]>([]);
    const [selectedEmailTemplateId, setSelectedEmailTemplateId] = useState<string>('');
    const [customEmailContent, setCustomEmailContent] = useState<string>('');

    const [isLoading, setIsLoading] = useState(false);
    const [isBooking, setIsBooking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { success, error: toastError } = useToast();

    useEffect(() => {
        // Load event templates
        setTemplates([
            { id: '1', name: 'Entretien technique (15 min)', durationMin: 15 },
            { id: '2', name: 'Formation initiale (60 min)', durationMin: 60 },
            { id: '3', name: 'Point hebdo (30 min)', durationMin: 30 },
            { id: '4', name: 'Meeting perso (timing libre)', durationMin: 60 },
        ]);
        setSelectedTemplateId('1');

        // Load email templates & team members
        fetchEmailTemplates();
        fetchTeamMembers();
    }, []);

    const fetchTeamMembers = async () => {
        try {
            const users = await api.getUsers();
            const assignableUsers = users.filter((u: any) => u.role !== 'PARTNER' && u.role !== 'PARTENAIRE');
            setTeamMembers(assignableUsers);
        } catch (err) {
            console.error("Failed to fetch team members", err);
        }
    };

    const fetchEmailTemplates = async () => {
        try {
            const data = await api.getEmailTemplates();
            setEmailTemplates(data);
            if (data.length > 0) setSelectedEmailTemplateId(data[0].id);
        } catch (err) {
            console.error("Failed to load email templates", err);
        }
    };

    useEffect(() => {
        if (isOpen && selectedTemplateId && selectedDate) {
            fetchSlots();
        }
    }, [isOpen, selectedTemplateId, selectedDate, assignedToId]);

    const fetchSlots = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const template = templates.find(t => t.id === selectedTemplateId);
            const duration = template?.durationMin || 30;
            const dateObj = new Date(selectedDate);
            // Si l'utilisateur n'a pas sélectionné un manager, on peut juste lui passer rien ou son assignedToId.
            // On le rajoute dans getAvailableSlots.
            const slots = await api.getAvailableSlots(dateObj.toISOString(), duration, assignedToId);
            setAvailableSlots(slots);
            if (slots.length > 0) setSelectedSlot(slots[0]);
        } catch (err) {
            setError("Impossible de charger les créneaux.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleBook = async () => {
        if (!selectedSlot) return;
        setIsBooking(true);
        setError(null);
        try {
            const template = templates.find(t => t.id === selectedTemplateId);
            const appt = await api.createAppointment({
                leadId: lead.id,
                assignedToId: assignedToId || undefined,
                templateId: selectedTemplateId,
                startTime: selectedSlot,
                title: `${template?.name || 'RDV'} - ${lead.contactName ?? lead.company ?? 'Prospect'} (${lead.company})`,
                description: `Visioconférence planifiée pour le prospect ${lead.contactName || lead.company || 'inconnu'}.`,
                emailTemplateId: selectedEmailTemplateId,
                customEmailContent: customEmailContent || undefined
            });

            api.createNotification({
                title: "RDV Planifié",
                message: `Un rendez-vous (${template?.name}) a été planifié avec ${lead.contactName || lead.company || 'le prospect'} le ${format(parseISO(selectedSlot), 'dd/MM/yyyy à HH:mm')}.`,
                type: "success",
                link: `/appointments`
            }).catch(() => { });

            success('Rendez-vous planifié avec succès !');
            onSuccess(appt);
            onClose();
        } catch (err: any) {
            console.error("Booking error:", err);
            const errMsg = err.response?.data?.message || "Erreur lors de la réservation.";
            setError(errMsg);
            toastError(errMsg);
        } finally {
            setIsBooking(false);
        }
    };

    // --- Modern Custom Calendar Logic ---
    const [currentMonth, setCurrentMonth] = useState(new Date());
    
    const renderCalendar = () => {
        const monthStart = startOfMonth(currentMonth);
        const monthEnd = endOfMonth(monthStart);
        const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
        const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });
        const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });
        const today = startOfDay(new Date());

        return (
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-widest capitalize">
                        {format(currentMonth, 'MMMM yyyy', { locale: fr })}
                    </h4>
                    <div className="flex gap-1">
                        <button 
                            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        >
                            <ChevronRight size={16} className="rotate-180" />
                        </button>
                        <button 
                            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
                
                <div className="grid grid-cols-7 gap-1 mb-2 text-center text-[10px] font-black text-slate-400 uppercase tracking-tighter">
                    {['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(d => <div key={d}>{d}</div>)}
                </div>
                
                <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((day, idx) => {
                        const isSelected = isSameDay(day, parseISO(selectedDate));
                        const isCurrentMonth = isSameMonth(day, monthStart);
                        const isPast = isBefore(day, today);
                        
                        return (
                            <button
                                key={idx}
                                disabled={isPast}
                                onClick={() => setSelectedDate(format(day, 'yyyy-MM-dd'))}
                                className={`
                                    h-9 flex items-center justify-center rounded-xl text-xs font-bold transition-all relative
                                    ${isSelected ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 z-10' : ''}
                                    ${!isSelected && isCurrentMonth && !isPast ? 'hover:bg-indigo-50 dark:hover:bg-indigo-900/20 text-slate-700 dark:text-slate-300' : ''}
                                    ${!isCurrentMonth || isPast ? 'text-slate-300 dark:text-slate-600' : ''}
                                    ${isPast ? 'cursor-not-allowed' : 'cursor-pointer'}
                                `}
                            >
                                {format(day, 'd')}
                                {isSameDay(day, today) && !isSelected && (
                                    <div className="absolute bottom-1 w-1 h-1 rounded-full bg-indigo-500" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    };

    const renderStep1 = () => (
        <div className="space-y-6 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {/* Ligne 1 - Col 1: Assigner à */}
                {teamMembers.length > 0 && (
                    <div className="space-y-2">
                        <label className="block text-xs font-black text-slate-400 uppercase tracking-widest">Assigner à (Manager)</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <UserCircle2 className="h-5 w-5 text-slate-400" />
                            </div>
                            <select
                                value={assignedToId}
                                onChange={(e) => setAssignedToId(e.target.value)}
                                className="block w-full pl-10 pr-3 py-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                            >
                                <option value="">Vous-même (Par défaut)</option>
                                {teamMembers.map((member) => (
                                    <option key={member.id} value={member.id}>
                                        {member.name || member.email}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {/* Ligne 1 - Col 2: Service / Type */}
                <div className="space-y-2">
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest">Service / Type</label>
                    <div className="grid grid-cols-2 gap-2">
                        {templates.map(t => (
                            <button
                                key={t.id}
                                onClick={() => setSelectedTemplateId(t.id)}
                                className={`text-left p-3 rounded-xl border transition-all ${selectedTemplateId === t.id
                                    ? 'bg-indigo-50 border-indigo-200 dark:bg-indigo-900/20 dark:border-indigo-900 ring-2 ring-indigo-500/20'
                                    : 'bg-white border-slate-200 dark:bg-slate-950 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                                    }`}
                            >
                                <div className="flex justify-between items-center">
                                    <span className={`text-[10px] font-black uppercase leading-tight ${selectedTemplateId === t.id ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-400'}`}>
                                        {t.name.split(' (')[0]}
                                    </span>
                                    {selectedTemplateId === t.id && <CheckCircle2 size={12} className="text-indigo-600" />}
                                </div>
                                <span className="text-[9px] text-slate-400 font-bold">{t.durationMin} min</span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Ligne 2 - Col 1: Choisir une date */}
                <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Choisir une date</label>
                    {renderCalendar()}
                </div>

                {/* Ligne 2 - Col 2: Créneaux disponibles */}
                <div className="flex flex-col h-full">
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Créneaux disponibles</label>
                    <div className="flex-1 bg-slate-50 dark:bg-slate-900/30 rounded-2xl border border-slate-100 dark:border-slate-800 p-3 overflow-y-auto max-h-[350px]">
                        {isLoading ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                                <Loader2 className="animate-spin text-indigo-500" />
                                <span className="text-xs font-medium">Recherche de créneaux...</span>
                            </div>
                        ) : availableSlots.length > 0 ? (
                            <div className="grid grid-cols-3 gap-2">
                                {availableSlots.map(slot => (
                                    <button
                                        key={slot}
                                        onClick={() => setSelectedSlot(slot)}
                                        className={`p-3 text-xs font-black rounded-xl border transition-all flex flex-col items-center gap-1 ${selectedSlot === slot
                                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-xl shadow-indigo-600/20 scale-[1.02]'
                                            : 'bg-white border-slate-200 dark:bg-slate-950 dark:border-slate-800 hover:border-indigo-500 hover:text-indigo-600 text-slate-600 dark:text-slate-400'
                                            }`}
                                    >
                                        <Clock size={12} className={selectedSlot === slot ? 'text-indigo-200' : 'text-slate-400'} />
                                        {format(parseISO(slot), 'HH:mm')}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                                <Calendar size={24} className="opacity-20" />
                                <span className="text-[10px] font-medium uppercase tracking-wider">Aucun créneau libre</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex justify-end gap-3 pt-6 border-t border-slate-100 dark:border-slate-800">
                <Button variant="ghost" onClick={onClose}>Annuler</Button>
                <Button
                    disabled={!selectedSlot || isLoading}
                    onClick={() => setStep(2)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                    Continuer <ChevronRight size={18} className="ml-1" />
                </Button>
            </div>
        </div>
    );

    const renderStep2 = () => (
        <div className="space-y-6 animate-fadeIn">
            <div className="bg-indigo-50 dark:bg-indigo-900/10 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/30 flex items-start gap-4">
                <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600">
                    <Mail size={20} />
                </div>
                <div>
                    <h4 className="text-sm font-bold text-indigo-900 dark:text-indigo-400">Notification automatique</h4>
                    <p className="text-xs text-indigo-700/70 dark:text-indigo-400/60 leading-relaxed">
                        Un email de confirmation sera envoyé à <strong>{lead.email}</strong> dès la validation.
                    </p>
                </div>
            </div>

            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Modèle d'invitation</label>
                    <select
                        value={selectedEmailTemplateId}
                        onChange={(e) => {
                            setSelectedEmailTemplateId(e.target.value);
                            const t = emailTemplates.find(x => x.id === e.target.value);
                            if (t) setCustomEmailContent(t.textContent || '');
                        }}
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium text-slate-900 dark:text-white"
                    >
                        <option value="">Standard (Par défaut)</option>
                        {emailTemplates.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <div className="flex justify-between items-center mb-2">
                        <label className="block text-xs font-black text-slate-400 uppercase tracking-widest">Aperçu du template</label>
                        <span className="text-[10px] text-slate-400 font-bold italic">Les variables seront remplacées à l'envoi</span>
                    </div>
                    {(() => {
                        const tpl = emailTemplates.find(x => x.id === selectedEmailTemplateId);
                        if (tpl?.htmlContent) {
                            return (
                                <div
                                    className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-y-auto max-h-64 p-4"
                                    dangerouslySetInnerHTML={{ __html: tpl.htmlContent }}
                                />
                            );
                        }
                        return (
                            <div className="w-full h-32 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center justify-center text-slate-400 text-xs font-medium">
                                Aucun aperçu — sélectionnez un modèle avec contenu HTML
                            </div>
                        );
                    })()}
                </div>

                <div>
                    <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Personnalisation (optionnel)</label>
                    <div className="relative">
                        <textarea
                            value={customEmailContent}
                            onChange={(e) => setCustomEmailContent(e.target.value)}
                            placeholder="Ajoutez un message personnalisé à l'invitation..."
                            className="w-full h-24 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm text-slate-700 dark:text-slate-300"
                        />
                        <div className="absolute right-4 bottom-4 p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700 text-slate-400">
                            <Edit3 size={14} />
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex justify-between items-center pt-6 border-t border-slate-100 dark:border-slate-800">
                <Button variant="ghost" onClick={() => setStep(1)} disabled={isBooking}>
                    Retour au planning
                </Button>
                <div className="flex gap-3">
                    <Button variant="ghost" onClick={onClose} disabled={isBooking}>Annuler</Button>
                    <Button
                        onClick={handleBook}
                        isLoading={isBooking}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-100 dark:shadow-none"
                    >
                        <Video size={18} className="mr-2" /> Confirmer le RDV
                    </Button>
                </div>
            </div>
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={step === 1 ? "Planifier un Rendez-vous" : "Configuration de l'Invitation"}
            maxWidth="max-w-4xl"
        >
            <div className="space-y-6">
                {/* Header Lead Info */}
                <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 font-bold">
                        {lead.contactName?.[0] ?? '?'}
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">{lead.contactName || 'Sans nom'}</h4>
                        <p className="text-sm text-slate-500">{lead.company}</p>
                    </div>
                    {selectedSlot && (
                        <div className="ml-auto px-3 py-1 bg-green-50 dark:bg-green-900/20 text-green-600 text-xs font-black rounded-lg border border-green-100 dark:border-green-900/30">
                            {format(parseISO(selectedSlot), 'HH:mm')} • {format(parseISO(selectedSlot), 'd MMM', { locale: fr })}
                        </div>
                    )}
                </div>

                {step === 1 ? renderStep1() : renderStep2()}

                {error && (
                    <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/50 rounded-xl flex items-center gap-3 text-red-600 dark:text-red-400 text-sm animate-shake">
                        <AlertCircle size={18} />
                        <span className="font-medium">{error}</span>
                    </div>
                )}
            </div>
        </Modal>
    );
};
