import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Target, Calendar, User, Briefcase, Plus, Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { useCdos } from '../../hooks/useCdos';
import { useProcesses } from '../../hooks/useProcesses';
import apiService from '../../services/api';

interface CampaignInjectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: any[];
  defaultCampaignName?: string;
}

export const CampaignInjectionModal: React.FC<CampaignInjectionModalProps> = ({
  isOpen,
  onClose,
  leads,
  defaultCampaignName,
}) => {
  const toast = useToast();
  const navigate = useNavigate();

  // Load CDOs and Processes for select dropdowns
  const { cdos, loading: loadingCdos } = useCdos();
  const { processes, loading: loadingProcesses } = useProcesses();

  // Form states
  const [campaignName, setCampaignName] = useState('');
  const [targetUR, setTargetUR] = useState(100);
  const [deadlineMonths, setDeadlineMonths] = useState(1);
  const [selectedCdoId, setSelectedCdoId] = useState('');
  const [selectedProcessId, setSelectedProcessId] = useState('');

  // Execution states
  const [loading, setLoading] = useState(false);
  const [successData, setSuccessData] = useState<{
    campaignId: string;
    orderId: string;
    upsertedCount: number;
  } | null>(null);

  // Set default campaign name when opened
  useEffect(() => {
    if (isOpen) {
      setSuccessData(null);
      if (defaultCampaignName) {
        setCampaignName(defaultCampaignName);
      } else {
        const dateStr = new Date().toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        setCampaignName(`Campagne Allax - ${dateStr}`);
      }
    }
  }, [isOpen, defaultCampaignName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) {
      toast.error('Le nom de la campagne est obligatoire.');
      return;
    }

    try {
      setLoading(true);
      const res = await apiService.allaxCampaignInject({
        campaignName: campaignName.trim(),
        targetUR,
        deadlineMonths,
        cdoId: selectedCdoId || undefined,
        processId: selectedProcessId || undefined,
        leads,
      });

      if (res.success) {
        setSuccessData(res);
        toast.success(`${res.upsertedCount} leads injectés avec succès dans la campagne !`);
      } else {
        toast.error("Erreur lors de l'injection des leads.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          "Une erreur technique est survenue lors de l'injection."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoToCampaigns = () => {
    onClose();
    navigate('/campaigns');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2 text-slate-900 dark:text-white">
          <Target className="w-5 h-5 text-indigo-500" />
          <span>Créer une campagne & injecter les leads</span>
        </div>
      }
      maxWidth="max-w-lg"
    >
      {successData ? (
        <div className="space-y-6 py-4 text-center">
          <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-2 border border-green-500/30">
            <Target className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-slate-950 dark:text-white">
              Injection réussie !
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {successData.upsertedCount} leads ont été intégrés avec succès dans la campagne{' '}
              <strong className="text-slate-800 dark:text-slate-200">"{campaignName}"</strong>.
            </p>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800 text-left space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Campagne cible:</span>
              <span className="font-semibold text-slate-950 dark:text-white">
                {campaignName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Objectif (UR):</span>
              <span className="font-semibold text-slate-950 dark:text-white">
                {targetUR} prospects
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Échéance:</span>
              <span className="font-semibold text-slate-950 dark:text-white">
                {deadlineMonths} mois
              </span>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
            >
              Fermer
            </button>
            <button
              onClick={handleGoToCampaigns}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-lg shadow-indigo-600/20 flex items-center gap-1.5"
            >
              Aller aux campagnes
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Nom de la campagne
            </label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              placeholder="Ex: Campagne Plombiers Paris"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Target size={12} className="text-indigo-400" />
                Objectif (UR)
              </label>
              <input
                type="number"
                min={1}
                value={targetUR}
                onChange={(e) => setTargetUR(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Calendar size={12} className="text-indigo-400" />
                Échéance (Mois)
              </label>
              <input
                type="number"
                min={1}
                value={deadlineMonths}
                onChange={(e) => setDeadlineMonths(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <User size={12} className="text-indigo-400" />
              Client (CDO)
            </label>
            <select
              value={selectedCdoId}
              onChange={(e) => setSelectedCdoId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              disabled={loadingCdos}
            >
              <option value="">Automatique (Créer ou utiliser le CDO par défaut)</option>
              {cdos.map((cdo: any) => (
                <option key={cdo.id} value={cdo.id}>
                  {cdo.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Briefcase size={12} className="text-indigo-400" />
              Processus
            </label>
            <select
              value={selectedProcessId}
              onChange={(e) => setSelectedProcessId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              disabled={loadingProcesses}
            >
              <option value="">Automatique (Créer ou utiliser le Process par défaut)</option>
              {processes.map((proc: any) => (
                <option key={proc.id} value={proc.id}>
                  {proc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 text-xs text-slate-400 flex items-start gap-1.5">
            <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full mt-1.5 shrink-0" />
            <p>
              {leads.length} lead{leads.length > 1 ? 's' : ''} extraits seront injectés. Une
              commande (order) de {targetUR} UR avec une échéance de {deadlineMonths} mois sera
              créée pour l'attribution dans le CRM.
            </p>
          </div>

          <div className="flex gap-3 justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
              disabled={loading}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-lg shadow-indigo-600/20 flex items-center gap-1.5"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Injection en cours...
                </>
              ) : (
                <>
                  <Plus size={16} />
                  Injecter dans le CRM
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
export default CampaignInjectionModal;
