import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { X, Plus, Trash2, ListChecks, CheckCircle2, DollarSign, PenTool, FileUp, Zap, Loader2, Settings, Workflow, FileCheck, Users, ShoppingCart } from 'lucide-react';
import { EditingCdoData, CdoFormErrors } from '@/pages/DossiersResultats.types';
import apiService from '@/services/api';
import { getWorkflowTerm } from '@/lib/workflowTerms';

interface EditCdoModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCdoData: EditingCdoData | null;
  setEditingCdoData: (data: EditingCdoData) => void;
  onSave: () => Promise<void>;
  loading?: boolean;
}

export const EditCdoModal: React.FC<EditCdoModalProps> = ({
  isOpen,
  onClose,
  editingCdoData,
  setEditingCdoData,
  onSave,
  loading = false
}) => {
  const [errors, setErrors] = React.useState<CdoFormErrors>({});
  const [uploadingItems, setUploadingItems] = React.useState<Record<number, boolean>>({});

  const terms = { ...getWorkflowTerm(editingCdoData?.type), phase1: 'Phase 2', finalPhase: 'Phase finale', workflow1: 'Workflow Phase 1', workflow2: 'Workflow Phase 2' };

  const validateForm = (): boolean => {
    const newErrors: CdoFormErrors = {};

    if (!editingCdoData?.name?.trim()) {
      newErrors.name = 'Le nom du dossier est requis';
    }

    if (editingCdoData?.unitPriceHT === undefined || editingCdoData?.unitPriceHT < 0) {
      newErrors.unitPriceHT = 'Le prix unitaire doit être positif';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleTemplateUpload = async (index: number, file: File) => {
    if (!editingCdoData) return;

    setUploadingItems(prev => ({ ...prev, [index]: true }));
    try {
      const result = await apiService.uploadCdoTemplate(file);
      const items = [...(editingCdoData.checklistItems || [])];
      items[index] = { ...items[index], documentTemplatePath: result.path };
      handleInputChange('checklistItems', items);
    } catch (error) {
      console.error('Failed to upload template', error);
      alert("Erreur lors de l'upload du template PDF.");
    } finally {
      setUploadingItems(prev => ({ ...prev, [index]: false }));
    }
  };

  const handleSave = async () => {
    if (!validateForm()) return;
    await onSave();
  };

  const handleInputChange = (field: keyof EditingCdoData, value: any) => {
    if (!editingCdoData) return;

    setEditingCdoData({ ...editingCdoData, [field]: value });

    // Clear error for this field when user starts typing
    if (errors[field as keyof CdoFormErrors]) {
      setErrors({ ...errors, [field]: undefined });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Configuration du Dossier"
      maxWidth="max-w-5xl"
    >
      <div className="space-y-8">
        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* SECTION 1: IDENTITÉ & PRIX */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <section className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-6 border border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Settings size={20} className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
                Informations Générales
              </h3>
              <p className="text-xs text-slate-500">Identité et type et cout par dossier</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Nom du CDO */}
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                {terms.cdoName} <span className="text-red-500">*</span>
              </label>
              <input
                className={`w-full p-4 bg-white dark:bg-slate-950 border-2 rounded-xl font-bold text-sm focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 outline-none transition-all ${errors.name ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'
                  }`}
                value={editingCdoData?.name || ''}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="Ex: Client Solaire SAS"
              />
              {errors.name && (
                <p className="mt-2 text-xs font-bold text-red-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                  {errors.name}
                </p>
              )}
            </div>

            {/* Type de Processus */}
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                Type de processus <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => handleInputChange('type', 'RECRUITMENT')}
                  className={`flex-1 p-3 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 transition-all ${editingCdoData?.type === 'RECRUITMENT' || !editingCdoData?.type
                      ? 'bg-blue-50 border-blue-600 text-blue-600 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                    }`}
                >
                  <Users size={16} /> RECRUTEMENT
                </button>
                <button
                  type="button"
                  onClick={() => handleInputChange('type', 'PROSPECTION')}
                  className={`flex-1 p-3 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 transition-all ${editingCdoData?.type === 'PROSPECTION'
                      ? 'bg-blue-50 border-blue-600 text-blue-600 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                    }`}
                >
                  <ShoppingCart size={16} /> PROSPECTION
                </button>
              </div>
            </div>

            {/* Prix unitaire */}
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-2">
                {terms.unitPrice} (€ HT) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className={`w-full p-4 pl-12 bg-white dark:bg-slate-950 border-2 rounded-xl font-black text-lg text-slate-900 dark:text-white focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 outline-none transition-all ${errors.unitPriceHT ? 'border-red-500' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  value={editingCdoData?.unitPriceHT || 0}
                  onChange={(e) => handleInputChange('unitPriceHT', parseFloat(e.target.value) || 0)}
                />
                <div className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 bg-blue-600 rounded-lg flex items-center justify-center">
                  <DollarSign className="text-white" size={14} />
                </div>
              </div>
              {errors.unitPriceHT && (
                <p className="mt-2 text-xs font-bold text-red-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                  {errors.unitPriceHT}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* SECTION 2: DÉCLENCHEURS AUTOMATIQUES */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Zap size={20} className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
                Automatisations
              </h3>
              <p className="text-xs text-slate-500">Déclencheurs de workflow automatiques</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-xl border border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-black uppercase tracking-widest text-blue-600 mb-3">
                Passage en {terms.phase1}
              </label>
              <select
                className="w-full p-3 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all outline-none font-bold text-sm cursor-pointer"
                value={editingCdoData?.step2TriggerStatus || 'RDV_PLANIFIE'}
                onChange={(e) => handleInputChange('step2TriggerStatus', e.target.value)}
              >
                <option value="">Sélectionner...</option>
                {(editingCdoData?.stage1Statuses || []).map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-xl border border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-black uppercase tracking-widest text-blue-600 mb-3">
                {terms.finalPhase}
              </label>
              <select
                className="w-full p-3 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 transition-all outline-none font-bold text-sm cursor-pointer"
                value={editingCdoData?.triggerStatus || ''}
                onChange={(e) => handleInputChange('triggerStatus', e.target.value)}
              >
                <option value="">Sélectionner...</option>
                {[...(editingCdoData?.stage1Statuses || []), ...(editingCdoData?.productionSteps?.flatMap(p => p.customStatuses || []) || [])].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* SECTION 3: WORKFLOWS */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Workflow size={20} className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
                Workflows & Statuts
              </h3>
              <p className="text-xs text-slate-500">Configuration des étapes de traitement</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Workflow Étape 1 */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">
                  {terms.workflow1}
                </label>
                <button
                  onClick={() => handleInputChange('stage1Statuses', [...(editingCdoData?.stage1Statuses || []), 'NOUVEAU_'])}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-black uppercase flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
                >
                  <Plus size={14} /> Ajouter Statut
                </button>
              </div>

              <div className="mb-4">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Nom de la Phase 1</label>
                <input
                  type="text"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold focus:border-blue-600 outline-none transition-all"
                  value={editingCdoData?.stage1Name || ''}
                  onChange={(e) => handleInputChange('stage1Name', e.target.value)}
                  placeholder="Ex: Prospection, Lead Gen..."
                />
              </div>

              <div className="flex flex-wrap gap-2 p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 min-h-[60px]">
                {(editingCdoData?.stage1Statuses || []).map((status, index) => (
                  <div key={index} className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-lg shadow-sm transition-all hover:border-blue-300 group">
                    <input
                      type="text"
                      className="bg-transparent border-none outline-none text-xs font-black w-28 uppercase text-slate-700 dark:text-slate-200"
                      value={status}
                      onChange={(e) => {
                        const news = [...(editingCdoData?.stage1Statuses || [])];
                        news[index] = e.target.value.toUpperCase().replace(/\s+/g, '_');
                        handleInputChange('stage1Statuses', news);
                      }}
                    />
                    <button
                      onClick={() => handleInputChange('stage1Statuses', editingCdoData?.stage1Statuses?.filter((_, i) => i !== index))}
                      className="text-slate-300 hover:text-red-500 transition-colors p-1 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {(editingCdoData?.stage1Statuses || []).length === 0 && (
                  <span className="text-xs text-slate-400 italic">Aucun statut défini</span>
                )}
              </div>
            </div>

            {/* Workflow Étapes de Production (Dynamique) */}
            {(editingCdoData?.productionSteps || []).map((step, stepIndex) => (
              <div key={stepIndex} className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">
                    {terms.workflow2}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newSteps = [...(editingCdoData?.productionSteps || [])];
                        newSteps[stepIndex] = { ...newSteps[stepIndex], customStatuses: [...(newSteps[stepIndex].customStatuses || []), 'NOUVEAU_'] };
                        handleInputChange('productionSteps', newSteps);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-black uppercase flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
                    >
                      <Plus size={14} /> Ajouter Statut
                    </button>
                    {stepIndex > 0 && (
                      <button
                        onClick={() => {
                          handleInputChange('productionSteps', editingCdoData?.productionSteps?.filter((_, i) => i !== stepIndex));
                        }}
                        className="p-1 px-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg transition-all"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Nom de la Phase {stepIndex + 2}</label>
                  <input
                    type="text"
                    className="w-full p-3 bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold focus:border-blue-600 outline-none transition-all"
                    value={step.name || ''}
                    onChange={(e) => {
                      const newSteps = [...(editingCdoData?.productionSteps || [])];
                      newSteps[stepIndex] = { ...newSteps[stepIndex], name: e.target.value };
                      handleInputChange('productionSteps', newSteps);
                    }}
                    placeholder="Ex: Qualification, RDV..."
                  />
                </div>

                <div className="flex flex-wrap gap-2 p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 min-h-[60px]">
                  {(step.customStatuses || []).map((status, statusIndex) => (
                    <div key={statusIndex} className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-lg shadow-sm transition-all hover:border-blue-300 group">
                      <input
                        type="text"
                        className="bg-transparent border-none outline-none text-xs font-black w-28 uppercase text-slate-700 dark:text-slate-200"
                        value={status}
                        onChange={(e) => {
                          const newSteps = [...(editingCdoData?.productionSteps || [])];
                          const newStatuses = [...(newSteps[stepIndex].customStatuses || [])];
                          newStatuses[statusIndex] = e.target.value.toUpperCase().replace(/\s+/g, '_');
                          newSteps[stepIndex] = { ...newSteps[stepIndex], customStatuses: newStatuses };
                          handleInputChange('productionSteps', newSteps);
                        }}
                      />
                      <button
                        onClick={() => {
                          const newSteps = [...(editingCdoData?.productionSteps || [])];
                          const newStatuses = newSteps[stepIndex].customStatuses?.filter((_, i) => i !== statusIndex);
                          newSteps[stepIndex] = { ...newSteps[stepIndex], customStatuses: newStatuses };
                          handleInputChange('productionSteps', newStatuses);
                        }}
                        className="text-slate-300 hover:text-red-500 transition-colors p-1 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {(step.customStatuses || []).length === 0 && (
                    <span className="text-xs text-slate-400 italic">Aucun statut défini</span>
                  )}
                </div>
              </div>
            ))}

            {/* Ajouter une Étape de Production */}
            <div className="md:col-span-2 pt-4">
              <button
                onClick={() => {
                  handleInputChange('productionSteps', [
                    ...(editingCdoData?.productionSteps || []),
                    { name: `Étape ${(editingCdoData?.productionSteps?.length || 0) + 2}`, customStatuses: ['NOUVEAU_'], allowedRoles: ['AGENT'], enabledTools: [], checklist: [] }
                  ]);
                }}
                className="w-full py-3 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 hover:text-blue-600 hover:border-blue-300 transition-all text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <Plus size={16} /> Ajouter une Étape de Production
              </button>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* SECTION 4: CRITÈRES DE CONFORMITÉ */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
                <ListChecks size={20} className="text-white" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
                  Critères de Conformité
                </h3>
                <p className="text-xs text-slate-500">Documents et validations requises</p>
              </div>
            </div>
            <button
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase flex items-center gap-2 transition-all active:scale-95 shadow-lg shadow-blue-600/20"
              onClick={() => {
                const nextCode = `DOC_${(editingCdoData?.checklistItems?.length || 0) + 1}`;
                handleInputChange('checklistItems', [...(editingCdoData?.checklistItems || []), { code: nextCode, label: '', required: true }]);
              }}
            >
              <Plus size={16} /> Nouveau critère
            </button>
          </div>

          <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
            {(editingCdoData?.checklistItems || []).map((item, index) => (
              <div key={index} className="bg-slate-50 dark:bg-slate-950 border-2 border-slate-100 dark:border-slate-800 rounded-2xl p-5 transition-all hover:border-blue-200 dark:hover:border-blue-900 group">
                {/* Ligne 1: Libellé + Actions */}
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex-1">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Libellé du critère</label>
                    <input
                      type="text"
                      placeholder="Ex: Justificatif de domicile, Attestation fiscale..."
                      className="w-full p-3 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-800 dark:text-white placeholder:text-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 outline-none transition-all"
                      value={item.label}
                      onChange={(e) => {
                        const items = [...(editingCdoData?.checklistItems || [])];
                        items[index] = { ...items[index], label: e.target.value };
                        handleInputChange('checklistItems', items);
                      }}
                    />
                  </div>
                  <button
                    onClick={() => handleInputChange('checklistItems', editingCdoData?.checklistItems?.filter((_, i) => i !== index))}
                    className="mt-7 p-2.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all"
                    title="Supprimer ce critère"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                {/* Ligne 2: Options */}
                <div className="flex flex-wrap items-center gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                  {/* Code */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Code:</span>
                    <input
                      type="text"
                      className="bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border-2 border-slate-200 dark:border-slate-700 outline-none text-xs font-black uppercase text-blue-600 w-28 focus:border-blue-600"
                      value={item.code}
                      onChange={(e) => {
                        const items = [...(editingCdoData?.checklistItems || [])];
                        items[index] = { ...items[index], code: e.target.value.toUpperCase().replace(/\s+/g, '_') };
                        handleInputChange('checklistItems', items);
                      }}
                    />
                  </div>

                  {/* Obligatoire */}
                  <label className="flex items-center gap-2.5 cursor-pointer group/check px-3 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 transition-colors">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-2 border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer"
                      checked={item.required}
                      onChange={(e) => {
                        const items = [...(editingCdoData?.checklistItems || [])];
                        items[index] = { ...items[index], required: e.target.checked };
                        handleInputChange('checklistItems', items);
                      }}
                    />
                    <span className="text-xs font-bold text-slate-600 group-hover/check:text-blue-600 transition-colors uppercase">Obligatoire</span>
                  </label>

                  {/* Signature */}
                  <label className="flex items-center gap-2.5 cursor-pointer group/check px-3 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 transition-colors">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-2 border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer"
                      checked={item.requiresSignature || false}
                      onChange={(e) => {
                        const items = [...(editingCdoData?.checklistItems || [])];
                        items[index] = { ...items[index], requiresSignature: e.target.checked };
                        handleInputChange('checklistItems', items);
                      }}
                    />
                    <span className="text-xs font-bold text-slate-600 group-hover/check:text-blue-600 transition-colors uppercase flex items-center gap-1.5">
                      <PenTool size={14} /> Signature électronique
                    </span>
                  </label>

                  {/* Upload Template (si signature requise) */}
                  {item.requiresSignature && (
                    <div className="ml-auto">
                      <input
                        type="file"
                        id={`template-${index}`}
                        className="hidden"
                        accept=".pdf"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleTemplateUpload(index, file);
                        }}
                      />
                      <label
                        htmlFor={`template-${index}`}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl border-2 text-xs font-black uppercase transition-all cursor-pointer shadow-sm active:scale-95 ${item.documentTemplatePath
                          ? 'bg-green-50 border-green-200 text-green-600 hover:bg-green-100'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-blue-300 hover:text-blue-600'
                          }`}
                      >
                        {uploadingItems[index] ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : item.documentTemplatePath ? (
                          <FileCheck size={14} />
                        ) : (
                          <FileUp size={14} />
                        )}
                        {item.documentTemplatePath ? 'Template PDF prêt' : 'Charger le modèle PDF'}
                      </label>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {(editingCdoData?.checklistItems || []).length === 0 && (
              <div className="py-16 text-center border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50/50 dark:bg-slate-900/20">
                <CheckCircle2 size={40} className="mx-auto text-slate-200 dark:text-slate-700 mb-4" />
                <p className="text-sm font-bold text-slate-400 mb-2">Aucun critère défini</p>
                <p className="text-xs text-slate-400">Cliquez sur "Nouveau critère" pour ajouter des documents requis</p>
              </div>
            )}
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* FOOTER: ACTIONS */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <div className="flex justify-end gap-4 pt-6 border-t border-slate-100 dark:border-slate-800">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="px-6 py-3 font-bold text-sm uppercase"
          >
            Annuler
          </Button>
          <Button
            onClick={handleSave}
            disabled={loading}
            className="px-8 py-3 min-w-[180px] font-black text-sm uppercase bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/20 active:scale-95 transition-all"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <Loader2 size={18} className="animate-spin" />
                Traitement...
              </div>
            ) : (
              'Enregistrer'
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default EditCdoModal;