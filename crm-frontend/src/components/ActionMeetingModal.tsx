import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import api, { Lead } from '../services/api';
import { Calendar, Clock, Loader2, MapPin } from 'lucide-react';

interface ActionMeetingModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    onSuccess: () => void;
}

export const ActionMeetingModal: React.FC<ActionMeetingModalProps> = ({
    isOpen,
    onClose,
    lead,
    onSuccess
}) => {
    const [title, setTitle] = useState(`Réunion avec ${lead.contactName}`);
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [location, setLocation] = useState('');
    const [notes, setNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSave = async () => {
        if (!date || !time) return;

        setIsSubmitting(true);
        try {
            const meetingDate = new Date(`${date}T${time}`);
            await api.addLeadActivity(lead.id, {
                type: 'MEETING',
                title: `Réunion: ${title}`,
                description: notes,
                metadata: {
                    meetingDate: meetingDate.toISOString(),
                    location
                }
            });
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to log meeting", error);
            alert("Erreur lors de l'enregistrement de la réunion");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Planifier une réunion avec ${lead.contactName}`}>
            <div className="space-y-4 py-2">
                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Titre de la réunion</label>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Date</label>
                        <div className="relative">
                            <input
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                            />
                            <Calendar size={18} className="absolute left-3 top-2.5 text-slate-400" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Heure</label>
                        <div className="relative">
                            <input
                                type="time"
                                value={time}
                                onChange={(e) => setTime(e.target.value)}
                                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                            />
                            <Clock size={18} className="absolute left-3 top-2.5 text-slate-400" />
                        </div>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Lieu / Lien (Optionnel)</label>
                    <div className="relative">
                        <input
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder="Google Meet, Bureau, etc."
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <MapPin size={18} className="absolute left-3 top-2.5 text-slate-400" />
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Notes / Agenda</label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Détails de la réunion..."
                        className="w-full min-h-[100px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                    />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Annuler
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={isSubmitting || !date || !time}
                        className="bg-primary-600 hover:bg-primary-700 text-white"
                    >
                        {isSubmitting ? (
                            <><Loader2 size={18} className="mr-2 animate-spin" /> Enregistrement...</>
                        ) : (
                            <><Calendar size={18} className="mr-2" /> Enregistrer</>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
