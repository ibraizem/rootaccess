import React, { useState, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { CreateLeadRequest, UpdateLeadRequest } from '../services/api';

interface LeadModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: CreateLeadRequest) => Promise<void>;
    initialData?: UpdateLeadRequest;
    isEditing?: boolean;
    isLoading?: boolean;
    statuses?: string[];
    columns?: any[];
}

export const LeadModal: React.FC<LeadModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isEditing = false,
    isLoading = false,
    statuses = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"],
    columns = []
}) => {
    const [formData, setFormData] = useState<any>({});

    useEffect(() => {
        if (isOpen) {
            const initial: any = {
                contactName: initialData?.contactName || '',
                company: initialData?.company || '',
                email: initialData?.email || '',
                phone: initialData?.phone || '',
                siren: initialData?.siren || '',
                siret: initialData?.siret || '',
                address: initialData?.address || '',
                city: initialData?.city || '',
                postalCode: initialData?.postalCode || '',
                department: initialData?.department || '',
                status: initialData?.status || statuses[0] || 'NEW',
                source: initialData?.source || 'Direct',
                customFields: initialData?.customFields || {}
            };
            setFormData(initial);
        }
    }, [isOpen, initialData, statuses]);

    const handleInputChange = (key: string, value: any) => {
        const standardFields = ['contactName', 'email', 'company', 'phone', 'siren', 'siret', 'address', 'city', 'postalCode', 'department', 'status', 'source'];

        if (standardFields.includes(key)) {
            setFormData({ ...formData, [key]: value });
        } else {
            setFormData({
                ...formData,
                customFields: {
                    ...formData.customFields,
                    [key]: value
                }
            });
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await onSubmit(formData);
    };

    // Filtrer les colonnes pour ne pas afficher les colonnes système
    const formFields = columns.filter(col =>
        !['status', 'createdAt', 'createdBy', 'frozenAt', 'id'].includes(col.key)
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditing ? 'Modifier le lead' : 'Nouveau lead'}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {formFields.map((field) => (
                        <div key={field.key} className={field.key === 'contactName' ? 'md:col-span-2' : ''}>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {field.label}
                                {['contactName', 'email', 'company'].includes(field.key) && <span className="text-red-500 ml-1">*</span>}
                            </label>
                            <input
                                type={field.key === 'email' ? 'email' : field.key === 'value' ? 'number' : 'text'}
                                required={['contactName', 'email', 'company'].includes(field.key)}
                                value={formData[field.key] !== undefined ? formData[field.key] : (formData.customFields?.[field.key] || '')}
                                onChange={(e) => handleInputChange(field.key, field.key === 'value' ? Number(e.target.value) : e.target.value)}
                                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                                placeholder={field.label}
                            />
                        </div>
                    ))}

                    {!formFields.find(f => f.key === 'status') && (
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Statut</label>
                            <select
                                value={formData.status || statuses[0]}
                                onChange={(e) => handleInputChange('status', e.target.value)}
                                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                            >
                                {statuses.map(status => (
                                    <option key={status} value={status}>{status}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {!formFields.find(f => f.key === 'source') && (
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Source</label>
                            <select
                                value={formData.source || 'Direct'}
                                onChange={(e) => handleInputChange('source', e.target.value)}
                                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                            >
                                <option value="Direct">Direct</option>
                                <option value="Email">Email</option>
                                <option value="Linkedin">Linkedin</option>
                                <option value="Webinar">Webinar</option>
                                <option value="Site Web">Site Web</option>
                            </select>
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                    <Button type="button" variant="ghost" onClick={onClose} disabled={isLoading}>
                        Annuler
                    </Button>
                    <Button type="submit" isLoading={isLoading}>
                        {isEditing ? 'Mettre à jour' : 'Créer'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
