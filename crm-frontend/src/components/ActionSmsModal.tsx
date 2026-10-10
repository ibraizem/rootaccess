import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import api, { Lead } from '../services/api';
import { MessageSquare, Send, Loader2 } from 'lucide-react';
import { useToast } from './ui/Toast';

interface ActionSmsModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    onSuccess: () => void;
}

export const ActionSmsModal: React.FC<ActionSmsModalProps> = ({
    isOpen,
    onClose,
    lead,
    onSuccess,
}) => {
    const [message, setMessage] = useState('');
    const [phoneNumber, setPhoneNumber] = useState(lead.phone || (lead as any).numéro_mobile || '');
    const [isSending, setIsSending] = useState(false);
    const { success, error: toastError } = useToast();

    const handleSmsClick = () => {
        if (!phoneNumber) {
            toastError("Aucun numéro de téléphone disponible.");
            return;
        }
        // Utiliser une méthode non-bloquante pour éviter de couper le flux LiveKit
        const link = document.createElement('a');
        link.href = `sms:${phoneNumber.replace(/\s+/g, '')}`;
        link.click();
    };

    const handleSend = async () => {
        if (!message.trim()) return;

        setIsSending(true);
        try {
            // Mise à jour du numéro de téléphone si modifié
            if (phoneNumber !== (lead.phone || (lead as any).numéro_mobile)) {
                await api.updateLead(lead.id, { phone: phoneNumber });
            }

            await api.sendLeadSms(lead.id, {
                message
            });

            await api.createNotification({
                title: "SMS Envoyé",
                message: `Le SMS a été envoyé avec succès à ${lead.contactName} (${lead.company}).`,
                type: "success",
                link: `/leads`
            });

            success('SMS envoyé avec succès !');
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to send sms", error);
            toastError("Erreur lors de l'envoi du SMS");
        } finally {
            setIsSending(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`SMS pour ${lead.contactName}`}>
            <div className="space-y-4 py-2">
                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Numéro de téléphone</label>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="06 00 00 00 00"
                            className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        <Button 
                            onClick={handleSmsClick}
                            className="bg-sky-600 hover:bg-sky-700 text-white shadow-lg shadow-sky-600/20"
                        >
                            <MessageSquare size={18} className="mr-2" /> SMS
                        </Button>
                    </div>
                </div>

                <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">Message</label>
                    <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Contenu du SMS..."
                        className="w-full min-h-[140px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-sm outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                    />
                    <div className="flex justify-between items-center mt-1.5 px-1">
                        <div className="text-[10px] text-slate-400 font-medium">
                            {message.length} caractères ({Math.ceil(message.length / 160)} SMS)
                        </div>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                    <Button variant="outline" onClick={onClose} disabled={isSending} className="text-xs font-bold">
                        Annuler
                    </Button>
                    <Button
                        onClick={handleSend}
                        disabled={isSending || !message.trim()}
                        className="bg-primary-600 hover:bg-primary-700 text-white shadow-lg shadow-primary-600/20 px-6"
                    >
                        {isSending ? (
                            <><Loader2 size={18} className="mr-2 animate-spin" /> Envoi...</>
                        ) : (
                            <>Envoyer le SMS</>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
