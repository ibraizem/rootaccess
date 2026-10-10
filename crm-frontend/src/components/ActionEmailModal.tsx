import React, { useState, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import api, { Lead, EmailTemplate } from '../services/api';
import { Mail, Send, Loader2 } from 'lucide-react';
import { useToast } from './ui/Toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface ActionEmailModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    onSuccess: () => void;
    initialSubject?: string;
    initialContent?: string;
}

export const ActionEmailModal: React.FC<ActionEmailModalProps> = ({
    isOpen,
    onClose,
    lead,
    onSuccess,
    initialSubject = '',
    initialContent = ''
}) => {
    const [templates, setTemplates] = useState<EmailTemplate[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [subject, setSubject] = useState(initialSubject);
    const [content, setContent] = useState(initialContent);
    const [isLoading, setIsLoading] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [lastAppointment, setLastAppointment] = useState<any>(null);
    const { success, error: toastError } = useToast();

    useEffect(() => {
        if (isOpen) {
            fetchTemplates();
            fetchLastAppointment();
            if (initialSubject) setSubject(initialSubject);
            if (initialContent) setContent(initialContent);
        }
    }, [isOpen, initialSubject, initialContent]);

    const fetchTemplates = async () => {
        setIsLoading(true);
        try {
            const data = await api.getEmailTemplates();
            setTemplates(data);
        } catch (error) {
            console.error("Failed to fetch templates", error);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchLastAppointment = async () => {
        try {
            // Fetch lead details to get appointments
            const fullLead = await api.getLead(lead.id);
            if (fullLead?.appointments && fullLead.appointments.length > 0) {
                // Get the most recent appointment (sorted by startTime descending or by index if already sorted)
                const sorted = [...fullLead.appointments].sort((a, b) => 
                    new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
                );
                setLastAppointment(sorted[0]);
            }
        } catch (error) {
            console.error("Failed to fetch lead appointments", error);
        }
    };

    const handleTemplateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const templateId = e.target.value;
        setSelectedTemplateId(templateId);

        if (templateId) {
            const template = templates.find(t => t.id === templateId);
            if (template) {
                let processedSubject = template.subject;
                let processedContent = template.htmlContent || template.textContent || '';

                // Simple variable replacement
                const vars: Record<string, string> = {
                    '{{contactName}}': lead.contactName || '',
                    '{{company}}': lead.company || '',
                    '{{email}}': lead.email || ''
                };

                if (lastAppointment) {
                    const dateObj = new Date(lastAppointment.startTime);
                    vars['{{appointmentDate}}'] = format(dateObj, "EEEE d MMMM yyyy", { locale: fr });
                    vars['{{appointmentTime}}'] = format(dateObj, "HH:mm", { locale: fr });
                } else {
                    vars['{{appointmentDate}}'] = '(Date RDV non planifiée)';
                    vars['{{appointmentTime}}'] = '(Heure RDV non planifiée)';
                }

                Object.entries(vars).forEach(([key, value]) => {
                    processedSubject = processedSubject.replace(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), value);
                    processedContent = processedContent.replace(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), value);
                });

                setSubject(processedSubject);
                setContent(processedContent);
            }
        }
    };

    const handleSend = async () => {
        if (!subject || !content) return;

        setIsSending(true);
        try {
            await api.sendLeadEmail(lead.id, {
                subject,
                content,
                templateId: selectedTemplateId || undefined
            });

            await api.createNotification({
                title: "Email Envoyé",
                message: `L'email a été envoyé avec succès à ${lead.contactName} (${lead.company}).`,
                type: "success",
                link: `/leads`
            });

            success('Email envoyé avec succès !');
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to send email", error);
            toastError("Erreur lors de l'envoi de l'email");
        } finally {
            setIsSending(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Envoyer un email à ${lead.contactName}`}>
            <div className="space-y-4 py-2">
                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Modèle d'email</label>
                    <select
                        value={selectedTemplateId}
                        onChange={handleTemplateChange}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                        disabled={isLoading}
                    >
                        <option value="">-- Sélectionner un modèle --</option>
                        {templates.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Sujet</label>
                    <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Sujet de l'email"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500"
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Message (HTML)</label>
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Contenu de l'email..."
                        className="w-full min-h-[200px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                    />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="outline" onClick={onClose} disabled={isSending}>
                        Annuler
                    </Button>
                    <Button
                        onClick={handleSend}
                        disabled={isSending || !subject || !content}
                        className="bg-primary-600 hover:bg-primary-700 text-white"
                    >
                        {isSending ? (
                            <><Loader2 size={18} className="mr-2 animate-spin" /> Envoi...</>
                        ) : (
                            <><Send size={18} className="mr-2" /> Envoyer</>
                        )}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
