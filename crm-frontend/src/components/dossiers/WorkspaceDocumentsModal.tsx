import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    FileText, Upload, Trash2, ExternalLink, Plus, X, CheckCircle,
    FileCheck, Loader2, ChevronDown, Users, AlertCircle
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import apiService from '../../services/api';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    selectedCdo?: any | null;
}

const CATEGORIES = [
    { value: 'tarifs', label: 'Grille tarifaire', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
    { value: 'charte', label: 'Charte qualité', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
    { value: 'reglement', label: 'Règlement', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
];

const CategoryBadge = ({ category }: { category: string }) => {
    const cat = CATEGORIES.find(c => c.value === category) ?? { label: category, color: 'bg-slate-100 text-slate-600' };
    return (
        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide', cat.color)}>
            {cat.label}
        </span>
    );
};

export const WorkspaceDocumentsModal: React.FC<Props> = ({ isOpen, onClose, selectedCdo }) => {
    const [activeTab, setActiveTab] = useState<'workspace' | 'checklist'>('workspace');
    const [isAdding, setIsAdding] = useState(false);
    const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
    const [form, setForm] = useState({ title: '', description: '', category: 'tarifs' });
    const [dragOver, setDragOver] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const queryClient = useQueryClient();

    const { data: docs = [], isLoading } = useQuery({
        queryKey: ['workspace-documents'],
        queryFn: () => apiService.getWorkspaceDocuments(),
        enabled: isOpen,
    });

    const uploadMutation = useMutation({
        mutationFn: () => apiService.uploadWorkspaceDocument(selectedFile!, form),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workspace-documents'] });
            setIsAdding(false);
            setSelectedFile(null);
            setForm({ title: '', description: '', category: 'tarifs' });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => apiService.deleteWorkspaceDocument(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workspace-documents'] });
            setDeleteConfirmId(null);
        },
    });

    const handleFileSelect = (file: File) => {
        if (file.type !== 'application/pdf') return;
        setSelectedFile(file);
        if (!form.title) setForm(f => ({ ...f, title: file.name.replace('.pdf', '') }));
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files[0];
        if (file) handleFileSelect(file);
    };

    // Checklist items with requiresSignature from selected CDO
    const checklistItemsWithSig = selectedCdo?.processes?.[0]?.checklistTemplates?.[0]?.items?.filter(
        (i: any) => i.requiresSignature
    ) ?? [];

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Documents partagés" maxWidth="max-w-3xl">
            {/* Tabs */}
            <div className="flex gap-1 mb-6 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                    onClick={() => setActiveTab('workspace')}
                    className={cn(
                        'flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-bold transition-all',
                        activeTab === 'workspace'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    )}
                >
                    <FileText size={13} />
                    Documents workspace
                    {docs.length > 0 && (
                        <span className="bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300 px-1.5 py-0.5 rounded-full text-[10px]">
                            {docs.length}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setActiveTab('checklist')}
                    className={cn(
                        'flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-bold transition-all',
                        activeTab === 'checklist'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    )}
                >
                    <FileCheck size={13} />
                    Documents à signer
                    {checklistItemsWithSig.length > 0 && (
                        <span className="bg-slate-200 dark:bg-slate-600 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-full text-[10px]">
                            {checklistItemsWithSig.length}
                        </span>
                    )}
                </button>
            </div>

            {/* === TAB 1 : Documents Workspace === */}
            {activeTab === 'workspace' && (
                <div className="space-y-4">
                    {/* Liste des documents */}
                    {isLoading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="animate-spin text-primary-500" size={28} />
                        </div>
                    ) : docs.length === 0 && !isAdding ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-4">
                                <FileText size={28} className="text-slate-300" />
                            </div>
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Aucun document partagé</p>
                            <p className="text-xs text-slate-400 mt-1">Ajoutez des grilles tarifaires, chartes ou règlements</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {docs.map((doc: any) => (
                                <div
                                    key={doc.id}
                                    className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 group hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
                                >
                                    <div className="w-9 h-9 bg-rose-100 dark:bg-rose-900/30 rounded-lg flex items-center justify-center shrink-0">
                                        <FileText size={16} className="text-rose-600 dark:text-rose-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{doc.title}</p>
                                            <CategoryBadge category={doc.category} />
                                        </div>
                                        <div className="flex items-center gap-3 text-[10px] text-slate-400">
                                            <span>{new Date(doc.createdAt).toLocaleDateString('fr-FR')}</span>
                                            {doc._count?.acceptances !== undefined && (
                                                <span className="flex items-center gap-1">
                                                    <Users size={10} />
                                                    {doc._count.acceptances} acceptation(s)
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                            onClick={() => window.open(apiService.getWorkspaceDocumentViewUrl(doc.id), '_blank')}
                                            className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors text-slate-500 hover:text-slate-900 dark:hover:text-white"
                                            title="Voir le document"
                                        >
                                            <ExternalLink size={13} />
                                        </button>
                                        {deleteConfirmId === doc.id ? (
                                            <div className="flex items-center gap-1">
                                                <button
                                                    onClick={() => deleteMutation.mutate(doc.id)}
                                                    className="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold transition-colors"
                                                >
                                                    {deleteMutation.isPending ? <Loader2 size={10} className="animate-spin" /> : 'Confirmer'}
                                                </button>
                                                <button
                                                    onClick={() => setDeleteConfirmId(null)}
                                                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors text-slate-400"
                                                >
                                                    <X size={11} />
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                onClick={() => setDeleteConfirmId(doc.id)}
                                                className="p-1.5 hover:bg-rose-100 dark:hover:bg-rose-900/30 rounded-lg transition-colors text-slate-400 hover:text-rose-500"
                                                title="Supprimer"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Formulaire d'ajout */}
                    {isAdding ? (
                        <div className="border border-primary-200 dark:border-primary-800 rounded-xl p-4 bg-primary-50/50 dark:bg-primary-900/10 space-y-3">
                            <p className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                <Upload size={13} />
                                Ajouter un document
                            </p>

                            {/* Zone de dépôt PDF */}
                            <div
                                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={handleDrop}
                                onClick={() => fileInputRef.current?.click()}
                                className={cn(
                                    'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all',
                                    dragOver
                                        ? 'border-primary-400 bg-primary-50 dark:bg-primary-900/20'
                                        : selectedFile
                                            ? 'border-green-400 bg-green-50 dark:bg-green-900/10'
                                            : 'border-slate-200 dark:border-slate-700 hover:border-primary-300 dark:hover:border-primary-700'
                                )}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,application/pdf"
                                    className="hidden"
                                    onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                                />
                                {selectedFile ? (
                                    <div className="flex items-center justify-center gap-2">
                                        <CheckCircle size={16} className="text-green-500" />
                                        <span className="text-xs font-bold text-green-600 dark:text-green-400 truncate max-w-[200px]">
                                            {selectedFile.name}
                                        </span>
                                    </div>
                                ) : (
                                    <div>
                                        <FileText size={24} className="mx-auto mb-2 text-slate-300" />
                                        <p className="text-xs text-slate-500">Glissez un PDF ici ou cliquez pour parcourir</p>
                                        <p className="text-[10px] text-slate-400 mt-1">Max 20 MB</p>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                        Titre *
                                    </label>
                                    <input
                                        type="text"
                                        value={form.title}
                                        onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))}
                                        placeholder="Ex: Grille tarifaire 2025"
                                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                        Catégorie
                                    </label>
                                    <select
                                        value={form.category}
                                        onChange={(e) => setForm(f => ({ ...f, category: e.target.value }))}
                                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                                    >
                                        {CATEGORIES.map(c => (
                                            <option key={c.value} value={c.value}>{c.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                                    Description (optionnel)
                                </label>
                                <textarea
                                    value={form.description}
                                    onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                                    rows={2}
                                    placeholder="Brève description du document..."
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => { setIsAdding(false); setSelectedFile(null); setForm({ title: '', description: '', category: 'tarifs' }); }}
                                >
                                    Annuler
                                </Button>
                                <Button
                                    size="sm"
                                    disabled={!selectedFile || !form.title.trim() || uploadMutation.isPending}
                                    onClick={() => uploadMutation.mutate()}
                                >
                                    {uploadMutation.isPending ? <Loader2 size={12} className="animate-spin mr-1" /> : <Upload size={12} className="mr-1" />}
                                    Publier
                                </Button>
                            </div>

                            {uploadMutation.isError && (
                                <p className="text-xs text-rose-500 flex items-center gap-1">
                                    <AlertCircle size={12} />
                                    Erreur lors de l'upload. Vérifiez le format du fichier.
                                </p>
                            )}
                        </div>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() => setIsAdding(true)}
                        >
                            <Plus size={13} className="mr-1" />
                            Ajouter un document
                        </Button>
                    )}
                </div>
            )}

            {/* === TAB 2 : Documents à signer (checklist) === */}
            {activeTab === 'checklist' && (
                <div className="space-y-3">
                    {checklistItemsWithSig.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-4">
                                <FileCheck size={28} className="text-slate-300" />
                            </div>
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                                {selectedCdo ? 'Aucun document à signer configuré' : 'Sélectionnez un dossier CDO'}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                                {selectedCdo
                                    ? 'Configurez des documents à signer depuis l\'éditeur du CDO (icône ✏️)'
                                    : 'Revenez sur un CDO pour voir les documents de sa checklist'
                                }
                            </p>
                        </div>
                    ) : (
                        <>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                Ces documents sont configurés dans la checklist du CDO <span className="font-bold text-slate-700 dark:text-slate-300">{selectedCdo?.name}</span>. Ils seront soumis à la signature électronique des partenaires.
                            </p>
                            {checklistItemsWithSig.map((item: any) => (
                                <div
                                    key={item.id}
                                    className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700"
                                >
                                    <div className="w-9 h-9 bg-violet-100 dark:bg-violet-900/30 rounded-lg flex items-center justify-center shrink-0">
                                        <FileCheck size={16} className="text-violet-600 dark:text-violet-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.label}</p>
                                        <p className="text-[10px] text-slate-400 font-mono">{item.code}</p>
                                    </div>
                                    <div className="shrink-0">
                                        {item.documentTemplatePath ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-full text-[10px] font-bold">
                                                <CheckCircle size={10} />
                                                Template configuré
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 rounded-full text-[10px] font-bold">
                                                <AlertCircle size={10} />
                                                Sans template PDF
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </>
                    )}
                </div>
            )}
        </Modal>
    );
};
