
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { X, Save, Trash2, Check, LayoutTemplate, ArrowLeft } from 'lucide-react';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../ui/Toast';
import apiService, { InvoiceTemplate } from '../../services/api';
import { useAuth } from '@/hooks/useAuth';

interface InvoiceTemplateDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onUpdate: () => void;
}

export const InvoiceTemplateDrawer: React.FC<InvoiceTemplateDrawerProps> = ({
    isOpen,
    onClose,
    onUpdate
}) => {
    const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const { success, error } = useToast();
    const { user } = useAuth();
    const workspaceId = user?.workspaceId || '';

    const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm<Partial<InvoiceTemplate>>();

    useEffect(() => {
        if (isOpen) {
            fetchTemplates();
        }
    }, [isOpen]);

    const fetchTemplates = async () => {
        try {
            const data = await apiService.getInvoiceTemplates(workspaceId);
            setTemplates(data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleCreate = () => {
        setEditingId('NEW');
        reset({
            name: 'Nouveau Modèle',
            companyName: '',
            address: '',
            siret: '',
            vatNumber: '',
            footerText: '',
            isDefault: false
        });
    };

    const handleEdit = (template: InvoiceTemplate) => {
        setEditingId(template.id);
        reset(template);
    };

    const onSubmit = async (data: Partial<InvoiceTemplate>) => {
        setIsLoading(true);
        try {
            const payload = { ...data, workspaceId };
            if (editingId === 'NEW') {
                await apiService.createInvoiceTemplate(payload);
                success('Modèle créé avec succès');
            } else if (editingId) {
                await apiService.updateInvoiceTemplate(editingId, payload);
                success('Modèle mis à jour');
            }
            fetchTemplates();
            setEditingId(null);
            onUpdate();
        } catch (err: any) {
            error(apiService.getErrorMessage(err));
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('Êtes-vous sûr de vouloir supprimer ce modèle ?')) return;

        try {
            await apiService.deleteInvoiceTemplate(id);
            success('Modèle supprimé');
            fetchTemplates();
            if (editingId === id) setEditingId(null);
            onUpdate();
        } catch (err: any) {
            error(apiService.getErrorMessage(err));
        }
    };

    const handleSetDefault = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        try {
            await apiService.setDefaultTemplate(id, workspaceId);
            success('Modèle défini par défaut');
            fetchTemplates();
            onUpdate();
        } catch (err: any) {
            error(apiService.getErrorMessage(err));
        }
    };

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title="Gestion des modèles de facture"
            width="max-w-xl"
        >
            <div className="p-6 space-y-8 pb-20">
                {/* List View */}
                {!editingId && (
                    <div className="space-y-4">
                        <Button onClick={handleCreate} className="w-full bg-slate-900 text-white hover:bg-slate-800">
                            + Créer un nouveau modèle
                        </Button>

                        <div className="space-y-3">
                            {templates.map(t => (
                                <div
                                    key={t.id}
                                    onClick={() => handleEdit(t)}
                                    className={`p-4 rounded-xl border cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-800 group relative
                                        ${t.isDefault ? 'border-primary-500 bg-primary-500/5' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}
                                    `}
                                >
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-slate-900 dark:text-white">{t.name}</span>
                                                {t.isDefault && <span className="text-[10px] bg-primary-500 text-white px-2 py-0.5 rounded-full font-bold">DÉFAUT</span>}
                                            </div>
                                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.companyName}</div>
                                        </div>
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {!t.isDefault && (
                                                <button
                                                    onClick={(e) => handleSetDefault(t.id, e)}
                                                    className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-primary-500"
                                                    title="Définir par défaut"
                                                >
                                                    <Check size={16} />
                                                </button>
                                            )}
                                            <button
                                                onClick={(e) => handleDelete(t.id, e)}
                                                className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg text-slate-400 hover:text-red-500"
                                                title="Supprimer"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Edit View */}
                {editingId && (
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 animate-fadeIn">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white">{editingId === 'NEW' ? 'Nouveau Modèle' : 'Modifier le modèle'}</h3>
                            <button type="button" onClick={() => setEditingId(null)} className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm font-medium transition-colors">
                                <ArrowLeft size={16} />
                                Retour
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Nom du modèle</label>
                                <Input {...register('name', { required: true })} placeholder="Ex: DevLink France" />
                            </div>

                            <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-4 border border-slate-100 dark:border-slate-800">
                                <h4 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                                    <LayoutTemplate size={16} />
                                    En-tête & Pied de page
                                </h4>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Nom Société</label>
                                        <Input {...register('companyName', { required: true })} placeholder="DevLink SAS" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">SIRET</label>
                                        <Input {...register('siret')} placeholder="123 456 789 00012" />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Adresse</label>
                                    <Input {...register('address')} placeholder="10 Rue de l'Exemple, 75000 Paris" />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">N° TVA</label>
                                    <Input {...register('vatNumber')} placeholder="FR 12 123456789" />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Logo URL</label>
                                    <Input {...register('logoUrl')} placeholder="https://..." />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 dark:text-slate-500 mb-1">Pied de page personnalisable</label>
                                    <textarea
                                        {...register('footerText')}
                                        className="w-full p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all"
                                        rows={3}
                                        placeholder="Mentions légales supplémentaires..."
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <input type="checkbox" {...register('isDefault')} id="isDefault" className="rounded text-primary-600 focus:ring-primary-500" />
                                <label htmlFor="isDefault" className="text-sm font-medium text-slate-700 dark:text-slate-300">Définir comme modèle par défaut</label>
                            </div>
                        </div>

                        <div className="flex gap-4 pt-4">
                            <Button type="button" variant="ghost" onClick={() => setEditingId(null)} className="flex-1">Annuler</Button>
                            <Button type="submit" disabled={isLoading} className="flex-1 bg-primary-600 hover:bg-primary-700 text-white">
                                <Save size={18} className="mr-2" />
                                Enregistrer
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </Drawer>
    );
};
