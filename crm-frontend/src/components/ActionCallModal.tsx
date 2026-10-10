import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import api, { Lead } from '../services/api';
import { Phone, CheckCircle, XCircle, Clock, Loader2 } from 'lucide-react';
import { useToast } from './ui/Toast';
import { cn } from '@/lib/utils';

interface ActionCallModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    onSuccess: (newStatus?: string) => void;
    availableStatuses?: string[];
}

export const ActionCallModal: React.FC<ActionCallModalProps> = ({
    isOpen,
    onClose,
    lead,
    onSuccess,
    availableStatuses = []
}) => {
    const [status, setStatus] = useState<string>(lead.status || (availableStatuses[0] || ''));
    const [notes, setNotes] = useState('');
    const [phoneNumber, setPhoneNumber] = useState(lead.phone || '');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { success, error: toastError } = useToast();

    const handleCall = () => {
        if (!phoneNumber) {
            toastError("Aucun numéro de téléphone disponible.");
            return;
        }
        // Utiliser une méthode non-bloquante pour éviter de couper le flux LiveKit (beforeunload)
        const link = document.createElement('a');
        link.href = `tel:${phoneNumber.replace(/\s+/g, '')}`;
        link.click();
    };

    const handleSave = async () => {
        setIsSubmitting(true);
        try {
            if (phoneNumber !== lead.phone) {
                await api.updateLead(lead.id, { phone: phoneNumber });
            }

            await api.addLeadActivity(lead.id, {
                type: 'CALL',
                title: `Appel téléphonique${status !== lead.status ? ` - Passage en « ${status} »` : ''}`,
                description: notes || `Nouvel état post-appel : ${status}`,
                metadata: { status, phoneNumber }
            });

            await api.createNotification({
                title: "Appel Enregistré",
                message: `Le compte rendu de l'appel pour ${lead.contactName} a été sauvegardé. Statut : ${status}.`,
                type: "info",
                link: `/leads`
            });

            success('Appel enregistré. Mise à jour du statut...');
            onSuccess(status !== lead.status ? status : undefined);
            onClose();
        } catch (error) {
            console.error("Failed to log call", error);
            toastError("Erreur lors de l'enregistrement de l'appel");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={onClose} 
            title={`Appel avec ${lead.contactName}${lead.company ? ` (${lead.company})` : ''}`}
        >
            <div className="space-y-4 py-2">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Numéro de téléphone</label>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="06 00 00 00 00"
                            className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <Button 
                            onClick={handleCall}
                            className="bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-600/20"
                        >
                            <Phone size={18} className="mr-2" /> Appeler
                        </Button>
                    </div>
                </div>

                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                        Statut suite à l'appel
                    </label>
                    <div className="flex flex-wrap gap-2">
                        {availableStatuses.length > 0 ? (
                            availableStatuses.map((s) => (
                                <button
                                    key={s}
                                    onClick={() => setStatus(s)}
                                    className={cn(
                                        "px-3 py-2 rounded-lg border text-[10px] font-black uppercase tracking-tight transition-all",
                                        status === s
                                            ? "border-blue-600 bg-blue-50 text-blue-600 shadow-sm shadow-blue-600/10"
                                            : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                                    )}
                                >
                                    {s}
                                </button>
                            ))
                        ) : (
                            <p className="text-[10px] text-slate-400 italic">Aucun statut disponible pour ce processus.</p>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Notes de l'échange</label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Résumé de la discussion..."
                        className="w-full min-h-[100px] bg-white border border-slate-200 rounded-lg p-3 text-sm outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                    />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting} className="text-[10px] font-black uppercase">
                        Annuler
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={isSubmitting}
                        className="bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/20 px-6 text-[10px] font-black uppercase"
                    >
                        {isSubmitting ? (
                            <><Loader2 size={18} className="mr-2 animate-spin" /> Enregistrement...</>
                        ) : (
                            <>Terminer & Enreg</>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
