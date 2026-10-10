import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/Toast';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';

import { CampaignLeadsTable } from '../components/CampaignLeadsTable';
import {
  Plus,
  Calendar,
  Mail,
  MessageSquare,
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Database,
  Target,
  Save,
  Activity,
  PieChart,
  Clock,
  Phone,
  Linkedin,
  MessageCircle,
  Megaphone,
  Grid3X3,
  List,
  Info,
  Filter,
  Search,
  BarChart3,
  Settings,
  Eye,
  Edit,
  MoreVertical,
  User,
  Zap,
  CheckCircle2,
  Shield,
  FileText
} from 'lucide-react';
import { Campaign } from '../types';
import { EmailEvent, CampaignStatus, CampaignType } from '../services/api';

import { useCampaigns } from '../hooks/useCampaigns';
import { useOrders } from '../hooks/useOrders';
import { useCdos } from '../hooks/useCdos';
import { useProcesses } from '../hooks/useProcesses';
import { useProcess } from '../contexts/ProcessContext';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { getWorkflowTerm as getTerm } from '../lib/workflowTerms';

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
  amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
  purple: { border: 'border-l-purple-500', iconBg: 'bg-purple-50 dark:bg-purple-950', iconText: 'text-purple-500' },
};

const KpiCard: React.FC<{ label: string; value: string | number; sub?: string; icon: React.ReactNode; accent?: keyof typeof ACCENT_MAP; onClick?: () => void }> = ({ label, value, sub, icon, accent = 'blue', onClick }) => {
  const a = ACCENT_MAP[accent];
  return (
    <div
      className={cn('border-l-4 transition-all rounded-xl', a.border, onClick && 'cursor-pointer hover:shadow-md')}
      onClick={onClick}
    >
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
};

export const Orders: React.FC = () => {
  // Hooks de données
  const {
    campaigns,
    stats,
    loading: campaignsLoading,
    createCampaign,
    updateCampaign,
    deleteCampaign,
    selectedCampaignDetails,
    campaignEvents,
    fetchSelectedCampaignDetails,
    sendTestCampaign,
    archiveCampaign,
    fetchGlobalStats,
    fetchCampaigns,
  } = useCampaigns();

  const {
    orders,
    loading: ordersLoading,
    createOrder,
    deleteOrder,
    updateOrder,
    fetchOrders
  } = useOrders();

  const { cdos } = useCdos();
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { processes } = useProcesses();


  // États principaux - Vue Commande comme pivot
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  // Filtre métier global
  const { activeProcessId } = useProcess();
  const activeProcess = processes.find((p: any) => p.id === activeProcessId);
  const terms = getTerm(activeProcess?.type);

  // États modales et drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [editingOrder, setEditingOrder] = useState<any>(null);


  // États formulaires
  const [newCampaign, setNewCampaign] = useState({
    name: '',
    type: CampaignType.EMAIL,
    startDate: '',
    endDate: '',
    description: '',
    status: 'DRAFT' as CampaignStatus,
    orderId: '',
    processId: '',
  });

  const [newOrder, setNewOrder] = useState({
    name: '',
    cdoId: '',
    processId: '',
    targetUR: 0,
    startDate: '',
    endDate: '',
  });

  const [productionLines, setProductionLines] = useState<{ metier: string; department: string; candidates: number }[]>([
    { metier: '', department: '', candidates: 0 }
  ]);

  const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        if (data && data.length > 0) {
          const newLines = data.map((row: any) => {
            const keys = Object.keys(row);
            const getVal = (possibleKeys: string[]) => {
              const key = keys.find(k => possibleKeys.some(pk => k.toLowerCase().includes(pk)));
              return key ? row[key] : '';
            };

            const metier = getVal(['métier', 'metier', 'job', 'poste']) || '';
            const dept = getVal(['département', 'departement', 'dép', 'dep', 'cp', 'postal']) || '';
            const count = getVal(['nombre', 'candidats', 'quantité', 'quantite', 'nb', 'volume']) || 0;

            return {
              metier: String(metier),
              department: String(dept),
              candidates: parseInt(String(count)) || 0
            };
          }).filter(line => line.metier || line.department || line.candidates > 0);

          if (newLines.length > 0) {
            setProductionLines(newLines);
            toast.success(`${newLines.length} lignes importées avec succès.`);
          }
        }
      } catch (error) {
        console.error("Erreur lors de l'import Excel", error);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const [editForm, setEditForm] = useState<Partial<Campaign>>({});

  // États workflow création campagne
  const [createStep, setCreateStep] = useState(1);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [mappingFields, setMappingFields] = useState<any[]>([]);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // États test email
  const [testEmail, setTestEmail] = useState('');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testSendStatus, setTestSendStatus] = useState<string | null>(null);

  // États suppression commande
  const [orderToDelete, setOrderToDelete] = useState<any>(null);
  const [orderURStats, setOrderURStats] = useState<any>(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  // États modale confirmation suppression campagne
  const [campaignToDelete, setCampaignToDelete] = useState<Campaign | null>(null);
  const [campaignURStats, setCampaignURStats] = useState<any>(null);
  const [campaignDeleteError, setCampaignDeleteError] = useState<string | null>(null);
  const [isDeletingCampaign, setIsDeletingCampaign] = useState(false);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Effects ---

  // Fetch campaign details when editing
  useEffect(() => {
    if (editingCampaign?.id) {
      fetchSelectedCampaignDetails(editingCampaign.id);
    }
  }, [editingCampaign?.id, fetchSelectedCampaignDetails]);

  // Charger les archives sur cette page
  useEffect(() => {
    fetchCampaigns(true);
  }, [fetchCampaigns]);

  // --- Handlers ---

  const handleCreateCampaign = () => {
    setIsCreateModalOpen(true);
    setCreateStep(1);
    setImportFile(null);
    setMappingFields([]);
  };

  const handleEditCampaign = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setEditForm({ ...campaign });
  };

  const handleCloseCreateModal = () => {
    setIsCreateModalOpen(false);
    setNewCampaign({
      name: '',
      type: CampaignType.EMAIL,
      startDate: '',
      endDate: '',
      description: '',
      status: 'DRAFT' as CampaignStatus,
      orderId: '',
      processId: '',
    });
    setImportFile(null);
    setCreateStep(1);
  };

  const handleCloseEditModal = () => {
    setEditingCampaign(null);
    setEditForm({});
    setTestSendStatus(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImportFile(file);
      setIsParsing(true);

      try {
        const { headers, sampleRows } = await api.parseFileHeaders(file);
        setDetectedHeaders(headers);

        const initialMapping = headers.map(header => {
          let target = 'unmapped';
          const h = String(header).toLowerCase();

          // === CORE FIELDS ===
          if (h.includes('id') || h === 'uuid') target = 'id';
          else if (h.includes('email') || h.includes('mail')) target = 'email';
          else if (h.includes('nom') || h.includes('name') || h.includes('contact') || h.includes('prénom')) target = 'contactName';
          else if (h.includes('entreprise') || h.includes('company') || h.includes('société') || h.includes('societe') || h.includes('raison sociale')) target = 'company';
          else if (h.includes('siren')) target = 'siren';
          else if (h.includes('siret')) target = 'siret';
          else if (h.includes('adresse') || h.includes('address') || h.includes('rue')) target = 'address';
          else if (h.includes('ville') || h.includes('city')) target = 'city';
          else if (h.includes('postal') || h.includes('cp') || h.includes('zip') || h.includes('codepostal')) target = 'postalCode';
          else if (h.includes('dept') || h.includes('département') || h.includes('departement')) target = 'department';
          
          // === EXTENDED FIELDS ===
          else if (h.includes('manager')) target = 'manager';
          else if (h.includes('activit')) target = 'activite';
          else if (h.includes('site web') || h.includes('website')) target = 'siteWeb';
          else if (h.includes('territoire')) target = 'territoire';
          else if (h.includes('naf') || h.includes('ape')) target = 'codeNafApe';
          else if (h.includes('création') || h.includes('creation')) target = 'dateCreationSirene';
          else if (h.includes('catégorie') || h.includes('categorie')) target = 'categorieEntreprise';
          else if (h.includes('gérant') || h.includes('gerant')) target = 'gerant';
          else if (h.includes('note google')) target = 'noteGoogle';
          else if (h.includes('avis')) target = 'nombreAvis';
          else if (h.includes('maps')) target = 'lienGoogleMaps';
          else if (h.includes('rge')) target = 'statutRge';
          else if (h.includes('qualification')) target = 'typeQualification';
          else if (h.includes('artisan')) target = 'qualiteArtisanale';
          else if (h.includes('convention') || h.includes('idcc')) target = 'conventionsCollectives';
          
          // === LEGACY FIELDS ===
          else if (
            h.includes('tel') || h.includes('phone') || h.includes('mobile') ||
            h.includes('portable') || h.includes('numéro') || h.includes('numero') ||
            h.includes('téléphone') || h.includes('telephone')
          ) {
            target = 'phone';
          }

          // === SMART DETECTION BY CONTENT ===
          if (target === 'unmapped' && sampleRows && sampleRows.length > 0) {
            
            // Phone detection (French numbers)
            const phoneRegex = /^(?:(?:\+|00)33|0)\s*[1-79](?:[\s.-]*\d{2}){4}$/;
            const isPhoneData = sampleRows.some(row => {
              const val = String(row[header] || '').trim();
              return val && phoneRegex.test(val);
            });
            if (isPhoneData) {
              target = 'phone';
            }
            
            // SIREN detection (9 digits)
            const sirenRegex = /^\d{9}$/;
            const isSirenData = sampleRows.some(row => {
              const val = String(row[header] || '').trim().replace(/\s/g, '');
              return val && sirenRegex.test(val);
            });
            if (isSirenData) {
              target = 'siren';
            }
            
            // SIRET detection (14 digits)
            const siretRegex = /^\d{14}$/;
            const isSiretData = sampleRows.some(row => {
              const val = String(row[header] || '').trim().replace(/\s/g, '');
              return val && siretRegex.test(val);
            });
            if (isSiretData) {
              target = 'siret';
            }
            
            // Postal Code detection (5 digits)
            const postalRegex = /^[0-9]{5}$/;
            const isPostalData = sampleRows.some(row => {
              const val = String(row[header] || '').trim();
              return val && postalRegex.test(val);
            });
            if (isPostalData) {
              target = 'postalCode';
            }
            
            // Email detection
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            const isEmailData = sampleRows.some(row => {
              const val = String(row[header] || '').trim();
              return val && emailRegex.test(val);
            });
            if (isEmailData) {
              target = 'email';
            }
            
            // NAF/APE code detection (5 digits + letter)
            const nafRegex = /^\d{2}[A-Z]$/;
            const isNafData = sampleRows.some(row => {
              const val = String(row[header] || '').trim().toUpperCase();
              return val && nafRegex.test(val);
            });
            if (isNafData) {
              target = 'codeNafApe';
            }
          }

          return {
            source: header,
            target,
            status: target !== 'unmapped' ? 'matched' : 'warning',
            isCustom: false
          };
        });
        setMappingFields(initialMapping);
      } catch (error) {
        console.error('Erreur parsing headers:', error);
        toast.error('Erreur lors de l\'analyse du fichier');
      } finally {
        setIsParsing(false);
      }
    }
  };

  const handleSubmitCampaign = async () => {
    setIsProcessing(true);
    try {
      const createdCampaign = await createCampaign({
        name: newCampaign.name || 'Nouvelle Campagne',
        description: newCampaign.description,
        startDate: newCampaign.startDate || undefined,
        endDate: newCampaign.endDate || undefined,
        status: newCampaign.status,
        orderId: newCampaign.orderId || undefined,
        processId: newCampaign.processId || undefined,
        type: newCampaign.type,
        workspaceId: currentUser?.workspaceId,
      });

      // Sauvegarder le mapping si fichier présent
      if (importFile && createdCampaign?.id) {
        const mapping: Record<string, string> = {};
        mappingFields.forEach(field => {
          if (field.target !== 'unmapped') {
            mapping[field.source] = field.target;
          }
        });
        await updateCampaign(createdCampaign.id, { columnMapping: mapping });
      }

      toast.success('Campagne créée avec succès !');
      // Pré-sélectionner la nouvelle campagne dans Leads.tsx (sessionStorage partagé)
      if (createdCampaign?.id) {
        sessionStorage.setItem('leads_selectedCampaignId', JSON.stringify(createdCampaign.id));
        sessionStorage.setItem('leads_activePhaseIdx', JSON.stringify(0));
        sessionStorage.setItem('leads_filters', JSON.stringify({}));
        sessionStorage.setItem('leads_currentPage', JSON.stringify(1));
      }
      handleCloseCreateModal();

      // Import asynchrone des leads
      if (importFile && createdCampaign?.id) {
        toast.info('Import des leads en cours...');
        const mapping: Record<string, string> = {};
        mappingFields.forEach(field => {
          if (field.target !== 'unmapped') {
            mapping[field.source] = field.target;
          }
        });

        api.importLeads(importFile, createdCampaign.id, mapping, newCampaign.processId || undefined, currentUser?.workspaceId)
          .then(async (result) => {
            const imported = result.imported || 0;
            const errors = result.errors || [];
            if (errors.length > 0) {
              toast.warning(`Import terminé: ${imported} leads importés avec ${errors.length} erreurs`);
              await api.createNotification({
                title: "Import Terminé (avec erreurs)",
                message: `${imported} leads importés dans la campagne ${createdCampaign.name}. ${errors.length} erreurs rencontrées.`,
                type: "warning",
                link: `/dossiers`
              });
            } else {
              toast.success(`Import terminé: ${imported} leads importés avec succès`);
              await api.createNotification({
                title: "Import Réussi",
                message: `${imported} leads ont été importés avec succès dans la campagne ${createdCampaign.name}.`,
                type: "success",
                link: `/dossiers`
              });
            }
          })
          .catch(async () => {
            toast.error('Erreur lors de l\'import des leads');
            await api.createNotification({
              title: "Échec de l'Import",
              message: `Une erreur critique a empêché l'import des leads dans la campagne ${createdCampaign?.name}.`,
              type: "error",
              link: `/dossiers`
            });
          });
      }
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Erreur lors de la création';
      toast.error(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingCampaign) return;

    try {
      await updateCampaign(editingCampaign.id, {
        name: editForm.name,
        description: editForm.description,
        startDate: editForm.startDate ? (typeof editForm.startDate === 'string' ? editForm.startDate : (editForm.startDate as Date).toISOString()) : undefined,
        endDate: editForm.endDate ? (typeof editForm.endDate === 'string' ? editForm.endDate : (editForm.endDate as Date).toISOString()) : undefined,
        status: editForm.status,
        triggerStatus: (editForm as any).triggerStatus || undefined,
        step2TriggerStatus: (editForm as any).step2TriggerStatus || undefined,
        segmentationRules: typeof editForm.segmentationRules === 'string' && editForm.segmentationRules ? JSON.parse(editForm.segmentationRules) : editForm.segmentationRules,
        scheduleConfig: typeof editForm.scheduleConfig === 'string' && editForm.scheduleConfig ? JSON.parse(editForm.scheduleConfig) : editForm.scheduleConfig,
      });
      handleCloseEditModal();
      toast.success('Campagne mise à jour !');
    } catch (error: any) {
      toast.error("Impossible de modifier la campagne.");
    }
  };

  // Ouvrir modale de confirmation suppression campagne
  const handleDeleteCampaign = async (campaign?: Campaign) => {
    const target = campaign || editingCampaign;
    if (!target) return;
    setCampaignToDelete(target);
    setCampaignDeleteError(null);
    setCampaignURStats(null);

    try {
      const details = await fetchSelectedCampaignDetails(target.id);
      if (details?.stats?.urStats) {
        setCampaignURStats(details.stats.urStats);
      } else {
        // Fallback if stats not directly available in details
        setCampaignURStats({ total: 0 });
      }
    } catch (error) {
      console.error('Erreur stats campagne:', error);
      setCampaignURStats({ total: 0 });
    }
  };

  // Confirmer suppression campagne
  const confirmDeleteCampaign = async () => {
    if (!campaignToDelete) return;
    setIsDeletingCampaign(true);
    setCampaignDeleteError(null);

    try {
      await deleteCampaign(campaignToDelete.id);
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      if (editingCampaign) {

        handleCloseEditModal();
      }
      toast.success('Campagne supprimée avec succès');
      setCampaignToDelete(null);
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Erreur lors de la suppression';

      // Vérifier si c'est une erreur liée aux URs
      if (message.includes('unité(s) de résultat') || message.includes('CAMPAIGN_HAS_RESULT_UNITS')) {
        setCampaignDeleteError(message);
      } else {
        toast.error(message);
        setCampaignToDelete(null);
      }
    } finally {
      setIsDeletingCampaign(false);
    }
  };

  // Archiver campagne (alternative à la suppression)
  const handleArchiveCampaign = async () => {
    if (!campaignToDelete) return;
    setIsDeletingCampaign(true);

    try {
      await archiveCampaign(campaignToDelete.id);
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      if (editingCampaign) {
        handleCloseEditModal();
      }
      toast.success('Campagne archivée avec succès');
      setCampaignToDelete(null);
      setCampaignURStats(null);
      setCampaignDeleteError(null);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erreur lors de l\'archivage');
    } finally {
      setIsDeletingCampaign(false);
    }
  };

  const handleSendTestCampaign = async () => {
    if (!editingCampaign || !testEmail) return;
    setIsSendingTestEmail(true);
    setTestSendStatus(null);
    try {
      await sendTestCampaign(editingCampaign.id, testEmail);
      setTestSendStatus('E-mail de test envoyé avec succès!');
      setTestEmail('');
    } catch (error: any) {
      setTestSendStatus(`Erreur lors de l'envoi du test: ${error.message || 'Erreur inconnue'}`);
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const handleExportLeads = async () => {
    if (!editingCampaign) return;
    try {
      const response = await api.exportCampaignLeadsToCsv(editingCampaign.id);
      const blob = new Blob([response], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', `campaign-${editingCampaign.id}-leads.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Exportation CSV réussie!');
    } catch (error) {
      toast.error('Échec de l\'exportation CSV.');
    }
  };

  const handleCreateOrder = async () => {
    setIsProcessing(true);
    try {
      const globalTotal = productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0);

      await createOrder({
        ...newOrder,
        targetUR: globalTotal,
        agentAssignments: productionLines, // On utilise agentAssignments pour stocker la config (Métiers/Départements)
        workspaceId: currentUser?.workspaceId,
      });
      toast.success('PDM créé avec succès !');
      setIsOrderModalOpen(false);
      setNewOrder({
        name: '',
        cdoId: '',
        processId: '',
        targetUR: 0,
        startDate: '',
        endDate: '',
      });
      setProductionLines([{ metier: '', department: '', candidates: 0 }]);
      fetchOrders();
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors de la création du PDM');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteOrder = async (order: any) => {
    setOrderToDelete(order);
    setIsDeletingOrder(true);

    try {
      // Récupérer les statistiques UR de la commande
      const stats = await api.getOrderURStats(order.id);
      setOrderURStats(stats);
    } catch (error) {
      console.error('Erreur récupération stats UR:', error);
      toast.error('Erreur lors de la récupération des statistiques');
      setIsDeletingOrder(false);
    } finally {
      setIsDeletingOrder(false);
    }
  };

  const confirmDeleteOrder = async () => {
    if (!orderToDelete) return;

    setIsDeletingOrder(true);
    try {
      await deleteOrder(orderToDelete.id);
      toast.success('PDM supprimé/archivé avec succès');
      setOrderToDelete(null);
      setOrderURStats(null);
      fetchOrders();
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || 'Erreur lors de la suppression');
    } finally {
      setIsDeletingOrder(false);
    }
  };

  const cancelDeleteOrder = () => {
    setOrderToDelete(null);
    setOrderURStats(null);
  };

  const handleEditOrder = () => {
    if (selectedOrder) {
      setEditingOrder({ ...selectedOrder });
    }
  };

  const handleSaveOrder = async () => {
    if (!editingOrder) return;

    setIsProcessing(true);
    try {
      await updateOrder(editingOrder.id, editingOrder);
      toast.success('PDM mis à jour avec succès');
      setEditingOrder(null);
      setSelectedOrder(null);
      fetchOrders();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erreur lors de la mise à jour');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteOrderFromDetails = () => {
    if (selectedOrder) {
      handleDeleteOrder(selectedOrder);
    }
  };

  // --- Utilitaires ---

  const statusClass = useCallback((status: string | undefined) => {
    switch (status) {
      case 'ACTIVE': return 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30';
      case 'DRAFT': return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
      case 'PAUSED': return 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/30';
      case 'COMPLETED': return 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/30';
      case 'ARCHIVED': return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-500 border-slate-200 dark:border-slate-700';
      default: return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-500 border-slate-200 dark:border-slate-700';
    }
  }, []);

  const calculatePerformanceMetrics = useCallback((events: EmailEvent[]) => {
    const sentCount = events.filter(e => e.type === 'email.sent').length;
    const openedCount = new Set(events.filter(e => e.type === 'email.opened').map(e => e.emailId)).size;
    const clickedCount = new Set(events.filter(e => e.type === 'email.clicked').map(e => e.emailId)).size;

    const openRate = sentCount > 0 ? (openedCount / sentCount) * 100 : 0;
    const clickRate = openedCount > 0 ? (clickedCount / openedCount) * 100 : 0;

    return {
      sentCount,
      openedCount,
      clickedCount,
      openRate: parseFloat(openRate.toFixed(2)),
      clickRate: parseFloat(clickRate.toFixed(2)),
    };
  }, []);

  const getChannelSpecificInfo = (channel: string | 'ALL') => {
    switch (channel) {
      case 'CALL': return { label: 'Appels Passés', icon: <Phone size={24} />, color: 'from-green-500 to-emerald-600', shadow: 'shadow-green-500/20' };
      case 'SMS': return { label: 'SMS Envoyés', icon: <MessageSquare size={24} />, color: 'from-purple-500 to-indigo-600', shadow: 'shadow-purple-500/20' };
      case 'WHATSAPP': return { label: 'Messages WhatsApp', icon: <MessageCircle size={24} />, color: 'from-emerald-500 to-teal-600', shadow: 'shadow-emerald-500/20' };
      case 'LINKEDIN': return { label: 'Messages LinkedIn', icon: <Linkedin size={24} />, color: 'from-blue-600 to-indigo-700', shadow: 'shadow-blue-600/20' };
      default: return { label: 'Emails Envoyés', icon: <Mail size={24} />, color: 'from-blue-500 to-cyan-600', shadow: 'shadow-blue-500/20' };
    }
  };

  const getChannelIcon = (type: string) => {
    switch (type) {
      case 'EMAIL': return <Mail size={16} className="text-blue-500" />;
      case 'CALL': return <Phone size={16} className="text-green-500" />;
      case 'SMS': return <MessageSquare size={16} className="text-purple-500" />;
      case 'WHATSAPP': return <MessageCircle size={16} className="text-emerald-500" />;
      case 'LINKEDIN': return <Linkedin size={16} className="text-blue-700" />;
      default: return <Megaphone size={16} className="text-slate-500" />;
    }
  };





  return (
    <div className="relative h-full bg-slate-50 dark:bg-slate-950">
      {/* Header fusionné via Portals */}
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            {selectedOrder ? (
              <div className="flex items-center gap-2">
                <Target size={15} className="text-primary-500" />
                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400">
                  {selectedOrder.name}
                </h1>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <BarChart3 size={16} className="text-primary-500" />
                <div>
                  <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                    Plans de Marche
                  </h1>
                  <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                    Gérez vos objectifs de production industrielle
                  </p>
                </div>
              </div>
            )}
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            {selectedOrder ? (
              <>
                <Button
                  onClick={() => setSelectedOrder(null)}
                  variant="outline"
                  size="sm"
                  className="text-slate-600 border-slate-200 hover:bg-slate-50"
                >
                  <ArrowLeft size={13} className="mr-1" />
                  Retour
                </Button>
                <Button onClick={handleCreateCampaign} size="sm">
                  <Plus size={13} className="mr-1" />
                  Nouvelle Campagne
                </Button>
              </>
            ) : (
              <Button onClick={() => setIsOrderModalOpen(true)} size="sm">
                <Plus size={13} className="mr-1" />
                Nouveau PDM
              </Button>
            )}
          </div>
        }
      />

      {/* Contenu principal - Vue Commande comme pivot */}
      <div className="max-w-6xl mx-auto px-4 py-3">
        {!selectedOrder ? (
          <>
            {/* Vue Liste des PDM */}
            <div className="space-y-4">
              {/* Section Statistiques Globales - Style Appointments */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-6">
                <KpiCard
                  label="Objectif Global"
                  value={`${orders.filter(o => !activeProcessId || o.processId === activeProcessId).reduce((acc, o) => acc + o.targetUR, 0)} ${terms.units}`}
                  icon={<BarChart3 size={16} />}
                  accent="blue"
                />
                <KpiCard
                  label={`${terms.produced}`}
                  value={orders.filter(o => !activeProcessId || o.processId === activeProcessId).reduce((acc, o) => acc + o.producedUR, 0)}
                  icon={<Activity size={16} />}
                  accent="green"
                />
                <KpiCard
                  label="Plans de Marche"
                  value={orders.filter(o => !activeProcessId || o.processId === activeProcessId).length}
                  icon={<Target size={16} />}
                  accent="amber"
                />
                <KpiCard
                  label="Taux de Progrès"
                  value={`${orders.length > 0 && orders.reduce((acc, o) => acc + o.targetUR, 0) > 0 ? Math.round((orders.reduce((acc, o) => acc + o.producedUR, 0) / orders.reduce((acc, o) => acc + o.targetUR, 0)) * 100) : 0}%`}
                  sub="Réalisation globale"
                  icon={<PieChart size={16} />}
                  accent="slate"
                />
              </div>

              {/* Section Liste des Commandes */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Plans de Marche ({orders.filter(o => !activeProcessId || o.processId === activeProcessId).length})
                  </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {orders.filter(o => !activeProcessId || o.processId === activeProcessId).map((order) => (
                    <div key={order.id} onClick={() => setSelectedOrder(order)}>
                      <Card className="p-0 overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-primary-500/50 transition-all group cursor-pointer" >
                        <div className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <div className="flex items-center gap-1.5 mb-1">
                                <span className={`w-1.5 h-1.5 rounded-full ${order.status === 'ACTIVE' ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`}></span>
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{order.status}</span>
                              </div>
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-primary-600 transition-colors">
                                {order.name}
                              </h3>
                            </div>
                            <div className="text-right">
                               <p className="text-[9px] text-slate-500 uppercase font-bold tracking-widest leading-none mb-0.5">{getTerm(order.process?.type).cdoLabel}</p>
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{order.cdo?.name || 'CDO Inconnu'}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 mb-3">
                            <div className="p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                               <p className="text-[9px] text-slate-500 uppercase font-bold mb-0.5 tracking-widest">{getTerm(order.process?.type).target}</p>
                              <p className="text-base font-black text-slate-900 dark:text-white">{order.targetUR}</p>
                            </div>
                            <div className="p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                               <p className="text-[9px] text-slate-500 uppercase font-bold mb-0.5 tracking-widest">{getTerm(order.process?.type).produced}</p>
                              <p className="text-base font-black text-green-600 dark:text-green-400">{order.producedUR}</p>
                            </div>
                            <div className="p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                              <p className="text-[9px] text-slate-500 uppercase font-bold mb-0.5 tracking-widest">Reste</p>
                              <p className="text-base font-black text-slate-400">{Math.max(0, order.targetUR - order.producedUR)}</p>
                            </div>
                          </div>

                          {(() => {
                            const prodLines = (order.agentAssignments || []).filter((a: any) => !a.agentId);
                            const agentLines = (order.agentAssignments || []).filter((a: any) => !!a.agentId);

                            return (
                              <div className="mb-4 space-y-3">
                                {prodLines.length > 0 && (
                                  <div>
                                    <p className="text-[10px] text-slate-500 uppercase font-bold mb-2">Périmètre</p>
                                    <div className="flex flex-wrap gap-2">
                                      {Object.values(prodLines.reduce((acc: any, curr: any) => {
                                        const rawMetier = curr.metier ? String(curr.metier).trim() : 'Général';
                                        const key = rawMetier.toUpperCase();
                                        if (!acc[key]) {
                                          acc[key] = { name: rawMetier, candidates: 0, deps: new Set<string>() };
                                        }
                                        acc[key].candidates += (Number(curr.candidates) || 0);
                                        if (curr.department) {
                                          const depsList = String(curr.department).split(',').map(d => d.trim()).filter(Boolean);
                                          depsList.forEach(d => acc[key].deps.add(d));
                                        }
                                        return acc;
                                      }, {})).map((line: any, idx: number) => (
                                        <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-primary-50 dark:bg-primary-900/10 text-primary-700 dark:text-primary-400 border border-primary-100 dark:border-primary-900/30">
                                          <span className="truncate max-w-[150px]" title={line.name}>{line.name}</span>
                                          {line.deps.size > 0 && <span className="opacity-60">|</span>}
                                          {line.deps.size > 0 && (
                                            <span className="text-primary-500 max-w-[100px] truncate" title={Array.from(line.deps).join(', ')}>
                                              {Array.from(line.deps).join(', ')}
                                            </span>
                                          )}
                                          <span className="ml-1 bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded text-primary-800 dark:text-primary-300 border border-primary-200 dark:border-primary-800 font-black">
                                            {line.candidates || 0}
                                          </span>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {agentLines.length > 0 && (
                                  <div>
                                    <p className="text-[10px] text-slate-500 uppercase font-bold mb-2">Agents Assignés (Dispatch)</p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {agentLines.map((agentConfig: any, idx: number) => (
                                        <div key={idx} className="flex items-center gap-1.5 px-2 py-1 bg-violet-50 dark:bg-violet-900/10 border border-violet-100 dark:border-violet-900/30 rounded-lg">
                                          <User size={12} className="text-violet-500" />
                                          <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                            {agentConfig.agentName || 'Agent'}
                                          </span>
                                          {agentConfig.postalCodes && agentConfig.postalCodes.length > 0 && (
                                            <span className="ml-1 text-[9px] bg-white dark:bg-slate-900 px-1 py-0.5 rounded border border-violet-100 dark:border-violet-900/50 text-slate-500 font-medium">
                                              ({agentConfig.postalCodes.join(', ')})
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          <div className="space-y-2">
                            <div className="flex justify-between text-[10px] font-bold">
                              <span className="text-slate-500 uppercase tracking-tighter">Avancement Production</span>
                              <span className="text-primary-600">{Math.round((order.producedUR / (order.targetUR || 1)) * 100)}%</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
                              <div
                                className="h-full bg-gradient-to-r from-primary-500 to-blue-600 rounded-full shadow-[0_0_12px_rgba(37,99,235,0.4)] transition-all duration-1000"
                                style={{ width: `${(order.producedUR / (order.targetUR || 1)) * 100}%` }}
                              ></div>
                            </div>
                        </div>
                        </div>

                        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                          <div className="flex items-center gap-3 text-[10px] text-slate-500">
                            <div className="flex items-center gap-1">
                              <Calendar size={14} />
                              {new Date(order.startDate).toLocaleDateString()}
                            </div>
                            <div className="flex items-center gap-1">
                              <ArrowRight size={12} />
                              {new Date(order.endDate).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedOrder(order);
                                setEditingOrder({ ...order });
                              }}
                              className="p-2 text-slate-400 hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-colors"
                              title="Modifier le PDM"
                            >
                              <Edit size={16} />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteOrder(order);
                              }}
                              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </Card>
                    </div>
                  ))}
                </div>

                {orders.length === 0 && !ordersLoading && (
                  <div className="py-20 bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col items-center justify-center text-center">
                    <div className="w-20 h-20 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center text-slate-400 mb-6">
                      <BarChart3 size={40} />
                    </div>
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Aucun plan de marche</h4>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm">Créez votre premier plan de marche pour piloter la production de Dossiers partenaires (UR).</p>
                    <Button onClick={() => setIsOrderModalOpen(true)} size="sm" className="mt-4">
                      <Plus size={12} className="mr-1" />
                      Créer un PDM
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Vue détaillée du PDM sélectionné */}
            <div className="space-y-6">
              {/* Section Vue d'ensemble */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Colonne principale - Métriques */}
                <div className="lg:col-span-2 space-y-4">
                  <Card className="p-4">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 uppercase tracking-wider">Vue d'ensemble</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="text-center p-3 bg-slate-50 dark:bg-slate-950 rounded-lg">
                        <div className="text-base font-black text-primary-600">{selectedOrder.targetUR}</div>
                        <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mt-1">
                          {getTerm(selectedOrder.process?.type).target}
                        </div>
                      </div>
                      <div className="text-center p-3 bg-slate-50 dark:bg-slate-950 rounded-lg">
                        <div className="text-base font-black text-green-600">{selectedOrder.producedUR}</div>
                        <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mt-1">
                          {getTerm(selectedOrder.process?.type).produced}
                        </div>
                      </div>
                      <div className="text-center p-3 bg-slate-50 dark:bg-slate-950 rounded-lg">
                        <div className="text-base font-black text-slate-600">{Math.max(0, selectedOrder.targetUR - selectedOrder.producedUR)}</div>
                        <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mt-1">Restant</div>
                      </div>
                    </div>
                  </Card>

                  {/* Section Campagnes - Intégrées comme sous-section */}
                  <Card className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                        <Target size={14} className="text-primary-500" />
                        Campagnes ({campaigns.filter(c => c.orderId === selectedOrder.id && c.status !== 'ARCHIVED').length})
                      </h3>
                    </div>

                    <div className="flex flex-col gap-4">
                      {campaigns.filter(c => c.orderId === selectedOrder.id && c.status !== 'ARCHIVED').map((campaign: any) => (
                        <div key={campaign.id} className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:shadow-lg hover:border-blue-300 transition-all">
                          {/* Accent gauche industriel */}
                          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-blue-600 shadow-[2px_0_8px_rgba(37,99,235,0.1)]"></div>
                          
                          <div className="p-5">
                            {/* Header : Nom & Statut & Actions */}
                            <div className="flex items-start justify-between mb-4 gap-4">
                              <div className="flex items-center gap-4 min-w-0">
                                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 shrink-0 shadow-sm text-blue-600">
                                  {getChannelIcon(campaign.type)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-3 mb-1.5">
                                    <h4 className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-white truncate">
                                      {campaign.name}
                                    </h4>
                                    <div className={cn(
                                      "px-2.5 py-0.5 rounded-lg border text-[9px] font-black uppercase tracking-widest shrink-0",
                                      statusClass(campaign.status)
                                    )}>
                                      {campaign.status}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                    <span className="text-blue-600">{selectedOrder.name}</span>
                                    <span className="w-1 h-1 rounded-full bg-slate-200"></span>
                                    <span>{campaign.process?.name || "Processus Industriel"}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center bg-slate-50/50 dark:bg-slate-950/50 p-1 rounded-xl border border-slate-100 dark:border-slate-800 shrink-0">
                                <button
                                  onClick={() => handleEditCampaign(campaign)}
                                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-white dark:hover:bg-slate-900 rounded-lg transition-all"
                                  title="Détails"
                                >
                                  <Eye size={18} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteCampaign(campaign);
                                  }}
                                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-white dark:hover:bg-slate-900 rounded-lg transition-all"
                                  title="Supprimer"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </div>
                            </div>

                            {/* Grid Detail : Triggers, Checklist, Leads */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 py-4 border-y border-slate-100 dark:border-slate-800/50">
                              {/* Leads Metric */}
                              <div className="flex flex-col">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Volume Industriel</span>
                                <div className="flex items-end gap-2">
                                  <span className="text-2xl font-black text-slate-900 dark:text-white leading-none">
                                    {campaign._count?.leads || 0}
                                  </span>
                                  <span className="text-[10px] text-slate-500 font-bold mb-0.5 uppercase tracking-tighter">leads total</span>
                                </div>
                              </div>

                              {/* Triggers */}
                              <div className="flex flex-col gap-2">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Triggers d'activation</span>
                                <div className="flex flex-wrap gap-2 mt-1">
                                  <div className="px-2 py-1 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded font-bold text-[9px] text-blue-600 flex items-center gap-1.5">
                                    <Zap size={10} />
                                    T1: {campaign.process?.triggerStatus || "Non défini"}
                                  </div>
                                  <div className="px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded font-bold text-[9px] text-slate-500 flex items-center gap-1.5">
                                    <Clock size={10} />
                                    T2: {campaign.process?.step2TriggerStatus || "Non défini"}
                                  </div>
                                </div>
                              </div>

                              {/* Checklist */}
                              <div className="flex flex-col gap-2">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Contrôle Qualité</span>
                                <div className="flex items-center gap-2 mt-1">
                                  <div className="w-8 h-8 rounded-lg bg-green-50 dark:bg-green-900/10 flex items-center justify-center text-green-600 border border-green-100 dark:border-green-800">
                                    <CheckCircle2 size={14} />
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase truncate max-w-[120px]">
                                      {campaign.process?.name || "Standard OS"}
                                    </span>
                                    <span className="text-[9px] text-slate-400 font-bold">Certification active</span>
                                  </div>
                                </div>
                              </div>

                              {/* Dates Section */}
                              <div className="flex flex-col gap-2 md:pl-6 md:border-l md:border-slate-100 md:dark:border-slate-800">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Chronogramme</span>
                                <div className="space-y-1.5 mt-1">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="text-slate-400 font-bold uppercase tracking-tighter">Début</span>
                                    <span className="text-slate-900 dark:text-white font-black">
                                      {campaign.startDate ? new Date(campaign.startDate).toLocaleDateString() : '01/03/2026'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="text-slate-400 font-bold uppercase tracking-tighter">Fin</span>
                                    <span className="text-blue-600 font-black">
                                      {campaign.endDate ? new Date(campaign.endDate).toLocaleDateString() : '31/03/2026'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Footer : Sécurité & Intégrité */}
                            <div className="mt-4 flex items-center gap-3">
                              <span className="text-[9px] font-black text-slate-300 uppercase tracking-[0.2em] italic">DevLink Industrial OS</span>
                              <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1"></div>
                              <div className="flex items-center gap-4 text-[9px] font-bold text-slate-400">
                                <span className="flex items-center gap-1"><Shield size={10} className="text-slate-300" /> Protégé</span>
                                <span className="flex items-center gap-1"><FileText size={10} className="text-slate-300" /> Audit Trail</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}

                      {campaigns.filter(c => c.orderId === selectedOrder.id && c.status !== 'ARCHIVED').length === 0 && (
                        <div className="text-center py-8 text-slate-500">
                          <Target size={32} className="mx-auto mb-2 text-slate-300" />
                          <p>Aucune campagne pour ce PDM</p>
                          <Button onClick={handleCreateCampaign} variant="outline" size="sm" className="mt-2">
                            Créer la première campagne
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                </div>

                {/* Colonne latérale - Informations PDM */}
                <div className="space-y-4">
                  <Card className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                        <Database size={14} className="text-slate-400" />
                        Archives ({campaigns.filter(c => c.orderId === selectedOrder.id && c.status === 'ARCHIVED').length})
                      </h3>
                    </div>

                    <div className="space-y-2">
                      {campaigns.filter(c => c.orderId === selectedOrder.id && c.status === 'ARCHIVED').map((campaign) => (
                        <div key={campaign.id} className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1.5 shadow-sm hover:border-slate-300 transition-colors">
                          {/* Ligne 1 : Nom de la campagne (très visible) */}
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white uppercase tracking-tight truncate leading-none" title={campaign.name}>
                            {campaign.name}
                          </div>

                          {/* Ligne 2 : Statistiques détaillées (directement sous le nom) */}
                          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
                            <span className="shrink-0 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-black text-slate-500 uppercase">
                              {campaign._count?.leads?.toLocaleString() || 0} Leads
                            </span>
                            <span className="shrink-0 w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-700"></span>
                            <span className="shrink-0 px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 rounded text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase">
                               {campaign.urStats?.total || 0} {getTerm(selectedOrder.process?.type).units} ({(campaign.urStats as any)?.validated || 0} {getTerm(selectedOrder.process?.type).validation}s)
                            </span>
                          </div>
                        </div>
                      ))}

                      {campaigns.filter(c => c.orderId === selectedOrder.id && c.status === 'ARCHIVED').length === 0 && (
                        <p className="text-center py-4 text-xs text-slate-400 italic">Aucune archive pour ce PDM</p>
                      )}
                    </div>
                  </Card>

                  <Card className="p-4">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">Informations Plan de marche</h3>
                    <div className="space-y-2">
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{getTerm(selectedOrder.process?.type).cdoLabel}</label>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white">{selectedOrder.cdo?.name || 'N/A'}</p>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Processus</label>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white">{selectedOrder.process?.name || 'N/A'}</p>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Période</label>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white">
                          {new Date(selectedOrder.startDate).toLocaleDateString()} - {new Date(selectedOrder.endDate).toLocaleDateString()}
                        </p>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Statut</label>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest inline-block ${selectedOrder.status === 'ACTIVE' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                          {selectedOrder.status}
                        </span>
                      </div>
                    </div>
                  </Card>

                  <Card className="p-6">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">Actions</h3>
                    <div className="space-y-2">
                      <Button variant="outline" size="sm" className="w-full justify-start" onClick={handleEditOrder}>
                        <Settings size={13} className="mr-1.5" />
                        Modifier le PDM
                      </Button>
                      <Button variant="outline" size="sm" className="w-full justify-start text-red-600 border-red-200 hover:bg-red-50" onClick={handleDeleteOrderFromDetails}>
                        <Trash2 size={13} className="mr-1.5" />
                        Supprimer
                      </Button>
                    </div>
                  </Card>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* --- MODALE Création Campagne --- */}
      {
        isCreateModalOpen && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={handleCloseCreateModal}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-6xl mx-auto overflow-hidden animate-fadeInScale flex flex-col max-h-[95vh] transition-colors">
              {/* Header */}
              <div className="px-8 py-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900 transition-colors">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Créer une campagne</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Étape {createStep} sur 5</p>
                </div>
                <button onClick={handleCloseCreateModal} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              {/* Progress Bar */}
              <div className="px-8 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <div
                      key={s}
                      className={`h-2 flex-1 rounded-full transition-all duration-300 ${s <= createStep ? 'bg-red-600' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                    ></div>
                  ))}
                </div>
                <div className="flex justify-between mt-2 text-xs text-slate-500">
                  <span>PDM</span>
                  <span>Configuration</span>
                  <span>Fichier</span>
                  <span>Mapping</span>
                  <span>Révision</span>
                </div>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto p-8">
                {createStep === 1 && (
                  <div className="space-y-6 max-w-3xl mx-auto">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <BarChart3 size={32} className="text-primary-600 dark:text-primary-400" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Sélection du Plan de Marche</h3>
                      <p className="text-slate-500 dark:text-slate-400">Toute campagne doit être liée à un plan de marche</p>
                    </div>

                    {orders.length === 0 ? (
                      <div className="text-center py-12 bg-slate-50 dark:bg-slate-950 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                        <BarChart3 size={48} className="text-slate-400 mx-auto mb-4" />
                        <h4 className="text-xs font-medium text-slate-500 mb-1">Aucun plan de marche disponible</h4>
                        <p className="text-slate-500 dark:text-slate-400 mb-6">Vous devez d'abord créer un PDM avant de pouvoir créer une campagne.</p>
                        <Button
                          onClick={() => {
                            handleCloseCreateModal();
                            setIsOrderModalOpen(true);
                          }}
                          variant="outline"
                        >
                          <Plus size={16} className="mr-2" />
                          Créer un PDM
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-4">
                          Sélectionnez le plan de marche auquel lier cette campagne :
                        </div>

                        <div className="grid gap-4 max-h-96 overflow-y-auto">
                          {orders.map((order) => (
                            <label
                              key={order.id}
                              className={`relative block p-4 border-2 rounded-xl cursor-pointer transition-all ${newCampaign.orderId === order.id
                                ? 'border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/10'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-950'
                                }`}
                            >
                              <input
                                type="radio"
                                name="orderSelection"
                                value={order.id}
                                checked={newCampaign.orderId === order.id}
                                onChange={(e) => {
                                  const selectedOrder = orders.find(o => o.id === e.target.value);
                                  if (selectedOrder) {
                                    setNewCampaign({
                                      ...newCampaign,
                                      orderId: selectedOrder.id,
                                      processId: selectedOrder.processId,
                                      name: `${selectedOrder.name} - Campagne`,
                                      startDate: typeof selectedOrder.startDate === 'string' ? selectedOrder.startDate.split('T')[0] : selectedOrder.startDate.toISOString().split('T')[0],
                                      endDate: typeof selectedOrder.endDate === 'string' ? selectedOrder.endDate.split('T')[0] : selectedOrder.endDate.toISOString().split('T')[0],
                                      description: `Campagne liée au plan de marche ${selectedOrder.name}`
                                    });
                                  }
                                }}
                                className="sr-only"
                              />

                              <div className="flex items-center justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center gap-3 mb-2">
                                    <span className={`w-3 h-3 rounded-full ${order.status === 'ACTIVE' ? 'bg-green-500' :
                                      order.status === 'PAUSED' ? 'bg-yellow-500' : 'bg-slate-400'
                                      }`}></span>
                                    <h4 className="font-medium text-slate-900 dark:text-white">{order.name}</h4>
                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${order.status === 'ACTIVE'
                                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                      }`}>
                                      {order.status}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-400">
                                    <div>
                                      <span className="font-medium">{getTerm(order.process?.type).cdoLabel}:</span> {order.cdo?.name || order.client || 'N/A'}
                                    </div>
                                    <div>
                                      <span className="font-medium">{getTerm(order.process?.type).target}:</span> {order.targetUR}
                                    </div>
                                    <div>
                                      <span className="font-medium">Début:</span> {new Date(order.startDate).toLocaleDateString()}
                                    </div>
                                    <div>
                                      <span className="font-medium">Fin:</span> {new Date(order.endDate).toLocaleDateString()}
                                    </div>
                                  </div>
                                </div>

                                {newCampaign.orderId === order.id && (
                                  <div className="flex-shrink-0 ml-4">
                                    <div className="w-6 h-6 bg-primary-500 rounded-full flex items-center justify-center">
                                      <CheckCircle size={16} className="text-white" />
                                    </div>
                                  </div>
                                )}
                              </div>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {createStep === 2 && (
                  <div className="space-y-6 max-w-3xl mx-auto">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Target size={32} className="text-primary-600 dark:text-primary-400" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Configuration de la campagne</h3>
                      <p className="text-slate-500 dark:text-slate-400">Ajustez les paramètres de votre campagne</p>
                    </div>

                    {/* Affichage de la commande sélectionnée */}
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 rounded-xl p-4 mb-6">
                      <div className="flex items-center gap-3 mb-2">
                        <BarChart3 size={18} className="text-red-600 dark:text-red-400" />
                        <h4 className="font-medium text-red-900 dark:text-red-200">PDM lié</h4>
                      </div>
                      {(() => {
                        const selectedOrder = orders.find(o => o.id === newCampaign.orderId);
                        return selectedOrder ? (
                          <div className="text-sm text-red-800 dark:text-red-300">
                            <p className="font-medium">{selectedOrder.name}</p>
                            <p className="text-red-600 dark:text-red-400">
                              {selectedOrder.cdo?.name} • {selectedOrder.targetUR} {getTerm(selectedOrder.process?.type as string).units} • {new Date(selectedOrder.startDate).toLocaleDateString()} → {new Date(selectedOrder.endDate).toLocaleDateString()}
                            </p>
                          </div>
                        ) : null;
                      })()}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                          Nom de la campagne <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={newCampaign.name}
                          onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                          placeholder="ex: Prospection Q3 - Secteur Tech"
                          className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Type de canal <span className="text-red-500">*</span></label>
                        <select
                          value={newCampaign.type}
                          onChange={(e) => setNewCampaign({ ...newCampaign, type: e.target.value as CampaignType })}
                          className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        >
                          <option value={CampaignType.EMAIL}>📧 Email Marketing</option>
                          <option value={CampaignType.CALL}>📞 Appels à froid</option>
                          <option value={CampaignType.SMS}>💬 SMS Pro</option>
                          <option value={CampaignType.WHATSAPP}>💬 WhatsApp Business</option>
                          <option value={CampaignType.LINKEDIN}>💼 LinkedIn Outreach</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Statut initial <span className="text-red-500">*</span></label>
                        <select
                          value={newCampaign.status}
                          onChange={(e) => setNewCampaign({ ...newCampaign, status: e.target.value as CampaignStatus })}
                          className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        >
                          <option value="DRAFT">📝 Brouillon</option>
                          <option value="ACTIVE">▶️ Active</option>
                          <option value="PAUSED">⏸️ En Pause</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Description <span className="text-red-500">*</span></label>
                        <textarea
                          rows={4}
                          value={newCampaign.description}
                          onChange={(e) => setNewCampaign({ ...newCampaign, description: e.target.value })}
                          placeholder="Objectifs de la campagne, audience cible, stratégie..."
                          className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none resize-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {createStep === 3 && (
                  <div className="space-y-6 max-w-3xl mx-auto">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Database size={32} className="text-blue-600 dark:text-blue-400" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Sélection du fichier</h3>
                      <p className="text-slate-500 dark:text-slate-400">Choisissez le fichier de contacts à importer</p>
                    </div>

                    {!importFile ? (
                      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 rounded-xl p-4 mb-6">
                        <div className="flex items-start gap-3">
                          <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
                          <div>
                            <h5 className="font-medium text-red-900 dark:text-red-200">Fichier obligatoire</h5>
                            <p className="text-red-700 dark:text-red-400/80 text-sm mt-1">
                              Vous devez sélectionner un fichier de contacts pour continuer.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {!importFile ? (
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-red-300 dark:border-red-600 hover:border-red-500 rounded-2xl p-12 transition-all cursor-pointer text-center group"
                      >
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileUpload}
                          accept=".csv,.xlsx,.xls"
                          className="hidden"
                        />
                        <Upload size={48} className="text-red-400 group-hover:text-red-500 mx-auto mb-4 transition-colors" />
                        <h4 className="text-xs font-medium text-slate-500 mb-1">Sélectionner un fichier</h4>
                        <p className="text-slate-500 text-sm">Formats acceptés: CSV, XLSX (max 10MB)</p>
                        <Button variant="outline" className="mt-4 border-red-300 text-red-600 hover:bg-red-50">
                          Parcourir les fichiers
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-900/50 rounded-xl p-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
                              <FileSpreadsheet size={24} className="text-green-600 dark:text-green-400" />
                            </div>
                            <div className="flex-1">
                              <h4 className="font-medium text-green-900 dark:text-green-200">{importFile.name}</h4>
                              <p className="text-green-700 dark:text-green-400/80 text-sm">
                                {(importFile.size / 1024).toFixed(1)} KB • {isParsing ? 'Analyse en cours...' : 'Fichier sélectionné'}
                              </p>
                            </div>
                            <button
                              onClick={() => setImportFile(null)}
                              className="p-2 text-green-600 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                            >
                              <X size={20} />
                            </button>
                          </div>
                        </div>

                        {detectedHeaders.length > 0 && (
                          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900/50 rounded-xl p-4">
                            <div className="flex items-start gap-3">
                              <CheckCircle size={20} className="text-blue-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <h5 className="font-medium text-blue-900 dark:text-blue-200">Fichier analysé</h5>
                                <p className="text-blue-700 dark:text-blue-400/80 text-sm mt-1">
                                  {detectedHeaders.length} colonnes détectées. Passez à l'étape suivante pour configurer le mapping.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {createStep === 4 && (
                  <div className="space-y-6 max-w-4xl mx-auto">
                    <div className="flex items-center gap-4 p-4 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-lg">
                      <div className="p-2 bg-purple-600 rounded-md text-white">
                        <Settings size={20} />
                      </div>
                      <div>
                        <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Mapping Intelligence</h3>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Associez les colonnes aux champs métiers.</p>
                      </div>
                    </div>

                    {detectedHeaders.length === 0 ? (
                      <div className="text-center py-12 bg-slate-50 dark:bg-slate-950 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                        <AlertCircle size={48} className="text-slate-400 mx-auto mb-4" />
                        <h4 className="text-xs font-medium text-slate-500 mb-1">Erreur d'analyse</h4>
                        <p className="text-slate-500 dark:text-slate-400 mb-6">Impossible d'analyser les colonnes du fichier.</p>
                        <Button onClick={() => setCreateStep(3)} variant="outline">
                          Retour à la sélection du fichier
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="text-[10px] font-bold uppercase text-slate-500 tracking-widest">Configuration des colonnes</h4>
                              <span className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-1 rounded text-slate-500 dark:text-slate-400 font-bold uppercase">
                                {detectedHeaders.length} colonnes
                              </span>
                            </div>

                            <div className="space-y-3 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                            {mappingFields.map((field, idx) => (
                              <div key={idx} className="flex items-center gap-4 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <div className={`w-2 h-2 rounded-full ${field.status === 'matched' ? 'bg-emerald-500' : 'bg-slate-400'}`}></div>
                                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate" title={field.source}>
                                    {field.source}
                                  </span>
                                </div>
                                <ArrowRight size={16} className="text-slate-400 flex-shrink-0" />
                                <select
                                  className={`px-3 py-2 text-sm border rounded-lg outline-none focus:border-primary-600 focus:ring-1 focus:ring-primary-500 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors flex-1 ${field.status === 'warning' ? 'border-orange-200 dark:border-orange-900/50' : 'border-slate-200 dark:border-slate-800'
                                    }`}
                                  value={field.isCustom ? 'create_new' : field.target}
                                  onChange={(e) => {
                                    const newFields = [...mappingFields];
                                    if (e.target.value === 'create_new') {
                                      // Créer un champ personnalisé avec le nom de la colonne source
                                      newFields[idx].isCustom = true;
                                      newFields[idx].target = `custom_${field.source.toLowerCase().replace(/\s+/g, '_')}`;
                                      newFields[idx].status = 'matched';
                                    } else {
                                      newFields[idx].target = e.target.value;
                                      newFields[idx].status = e.target.value !== 'unmapped' ? 'matched' : 'warning';
                                      newFields[idx].isCustom = false;
                                    }
                                    setMappingFields(newFields);
                                  }}
                                >
                                  {/* === CORE FIELDS === */}
                                  <option value="id">🆔 ID (Lead ID pour update)</option>
                                  <option value="contactName">👤 Nom du contact</option>
                                  <option value="company">🏢 Raison Sociale</option>
                                  <option value="email">📧 Email</option>
                                  <option value="phone">📞 Téléphone (Click to Call)</option>
                                  <option value="siren">🔢 SIREN (9 chiffres)</option>
                                  <option value="siret">🔢 SIRET (14 chiffres)</option>
                                  <option value="address">🏠 Adresse</option>
                                  <option value="city">🌆 Ville</option>
                                  <option value="postalCode">📍 Code Postal</option>
                                  <option value="department">🗺️ Département</option>
                                  
                                  {/* === EXTENDED FIELDS === */}
                                  <option value="manager">👨‍💼 Manager</option>
                                  <option value="activite">🏭 Activité</option>
                                  <option value="siteWeb">🌐 Site Web</option>
                                  <option value="territoire">📍 Territoire</option>
                                  <option value="codeNafApe">📋 Code NAF/APE</option>
                                  <option value="dateCreationSirene">📅 Date Création SIRENE</option>
                                  <option value="categorieEntreprise">🏢 Catégorie Entreprise</option>
                                  <option value="gerant">👤 Gérant</option>
                                  <option value="noteGoogle">⭐ Note Google</option>
                                  <option value="nombreAvis">💬 Nombre d'Avis</option>
                                  <option value="lienGoogleMaps">🗺️ Lien Google Maps</option>
                                  <option value="statutRge">✅ Statut RGE</option>
                                  <option value="typeQualification">🔧 Type Qualification</option>
                                  <option value="qualiteArtisanale">🎨 Qualité Artisanale</option>
                                  <option value="conventionsCollectives">📄 Conventions Collectives</option>
                                  <option value="create_new">
                                    {field.isCustom ? `🔧 ${field.source} (personnalisé)` : '➕ Créer un champ personnalisé'}
                                  </option>
                                  <option value="unmapped">🚫 Ignorer</option>
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>

                        {!mappingFields.some(f => f.target === 'phone') && (
                          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900/50 rounded-lg p-4">
                            <div className="flex items-start gap-3">
                              <Phone size={20} className="text-blue-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <h5 className="font-medium text-blue-900 dark:text-blue-200">Conseil Onoff</h5>
                                <p className="text-blue-700 dark:text-blue-400/80 text-sm mt-1">
                                  Mappez une colonne vers <b>Téléphone</b> pour activer les appels Onoff d'un seul clic !
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {mappingFields.some(f => f.target === 'unmapped') && (
                          <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-900/50 rounded-lg p-4">
                            <div className="flex items-start gap-3">
                              <AlertCircle size={20} className="text-orange-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <h5 className="font-medium text-orange-900 dark:text-orange-200">Colonnes non mappées</h5>
                                <p className="text-orange-700 dark:text-orange-400/80 text-sm mt-1">
                                  {mappingFields.filter(f => f.target === 'unmapped').length} colonnes seront ignorées lors de l'import.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}


                      </div>
                    )}
                  </div>
                )}

                {createStep === 5 && (
                  <div className="space-y-6 max-w-4xl mx-auto">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <CheckCircle size={32} className="text-green-600 dark:text-green-400" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Prêt à lancer</h3>
                      <p className="text-slate-500 dark:text-slate-400">Vérifiez toutes les informations avant de créer la campagne</p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-6 space-y-4">
                      <div className="grid grid-cols-1 gap-6">
                        <div>
                          <span className="text-sm text-slate-500">PDM lié</span>
                          <p className="font-medium text-slate-900 dark:text-white mt-1">
                            {(() => {
                              const selectedOrder = orders.find(o => o.id === newCampaign.orderId);
                              return selectedOrder ? `${selectedOrder.name} (${selectedOrder.cdo?.name})` : 'Aucune';
                            })()}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <span className="text-sm text-slate-500">Nom de la campagne</span>
                            <p className="font-medium text-slate-900 dark:text-white mt-1">{newCampaign.name || "Sans nom"}</p>
                          </div>
                          <div>
                            <span className="text-sm text-slate-500">Type de canal</span>
                            <p className="font-medium text-slate-900 dark:text-white mt-1">
                              {newCampaign.type === 'EMAIL' ? '📧 Email' :
                                newCampaign.type === 'CALL' ? '📞 Appels' :
                                  newCampaign.type === 'SMS' ? '💬 SMS' :
                                    newCampaign.type === 'WHATSAPP' ? '💬 WhatsApp' :
                                      newCampaign.type === 'LINKEDIN' ? '💼 LinkedIn' : newCampaign.type}
                            </p>
                          </div>
                          <div>
                            <span className="text-sm text-slate-500">Statut initial</span>
                            <p className="font-medium text-slate-900 dark:text-white mt-1">
                              {newCampaign.status === 'DRAFT' ? '📝 Brouillon' :
                                newCampaign.status === 'ACTIVE' ? '▶️ Active' :
                                  newCampaign.status === 'PAUSED' ? '⏸️ En Pause' : newCampaign.status}
                            </p>
                          </div>
                          <div>
                            <span className="text-sm text-slate-500">Période</span>
                            <p className="font-medium text-slate-900 dark:text-white mt-1">
                              {newCampaign.startDate ? new Date(newCampaign.startDate).toLocaleDateString() : 'Non définie'}
                              {' → '}
                              {newCampaign.endDate ? new Date(newCampaign.endDate).toLocaleDateString() : 'Non définie'}
                            </p>
                          </div>
                        </div>

                        <div>
                          <span className="text-sm text-slate-500">Fichier de contacts</span>
                          <p className="font-medium text-slate-900 dark:text-white mt-1">
                            {importFile ? `${importFile.name} (${(importFile.size / 1024).toFixed(1)} KB)` : 'Aucun fichier'}
                          </p>
                        </div>

                        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                          <span className="text-sm text-slate-500">Description</span>
                          <p className="font-medium text-slate-900 dark:text-white mt-1">{newCampaign.description || 'Aucune description'}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-8 py-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
                {createStep > 1 ? (
                  <Button variant="outline" onClick={() => setCreateStep(createStep - 1)}>
                    <ArrowLeft size={18} className="mr-2" />
                    Précédent
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={handleCloseCreateModal}>
                    Annuler
                  </Button>
                )}

                {createStep < 5 ? (
                  <Button
                    onClick={() => setCreateStep(createStep + 1)}
                    disabled={
                      (createStep === 1 && !newCampaign.orderId) ||
                      (createStep === 2 && (!newCampaign.name || !newCampaign.type || !newCampaign.status || !newCampaign.description)) ||
                      (createStep === 3 && !importFile)
                    }
                  >
                    Suivant
                    <ArrowRight size={18} className="ml-2" />
                  </Button>
                ) : (
                  <Button onClick={handleSubmitCampaign} isLoading={isProcessing}>
                    <CheckCircle size={18} className="mr-2" />
                    Créer la campagne
                  </Button>
                )}
              </div>
            </div>
          </div>
          , document.body)
      }

      {/* --- MODAL Édition/Visualisation --- */}
      {
        editingCampaign && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={handleCloseEditModal}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl overflow-hidden animate-fadeInScale flex flex-col max-h-[90vh] transition-colors">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900 shrink-0 transition-colors">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Détails de la campagne</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Gérez les paramètres et suivez les performances.</p>
                </div>
                <button onClick={handleCloseEditModal} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto bg-white dark:bg-slate-900 transition-colors">
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de la campagne</label>
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Statut</label>
                      <select
                        value={editForm.status}
                        onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                      >
                        <option value="DRAFT">Brouillon</option>
                        <option value="ACTIVE">Active</option>
                        <option value="PAUSED">En Pause</option>
                        <option value="COMPLETED">Terminée</option>
                        <option value="ARCHIVED">Archivée</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Date de début</label>
                      <input
                        type="date"
                        value={typeof editForm.startDate === 'string' ? editForm.startDate.split('T')[0] : editForm.startDate?.toISOString().split('T')[0]}
                        onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Date de fin</label>
                      <input
                        type="date"
                        value={typeof editForm.endDate === 'string' ? editForm.endDate.split('T')[0] : editForm.endDate?.toISOString().split('T')[0]}
                        onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                      />
                    </div>
                    <div className="col-span-1 md:col-span-2 grid grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Trigger Étape 2 (Tab 2)</label>
                        <select
                          value={(editForm as any).step2TriggerStatus || ''}
                          onChange={(e) => setEditForm({ ...editForm, step2TriggerStatus: e.target.value } as any)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-primary-500"
                        >
                          <option value="">Utiliser défaut process</option>
                          <option value="RDV_PLANIFIE">RDV_PLANIFIE</option>
                          {editingCampaign.process?.customStatuses?.map((s: string) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Trigger Production ({getTerm(selectedOrder.process?.type).units})</label>
                        <select
                          value={(editForm as any).triggerStatus || ''}
                          onChange={(e) => setEditForm({ ...editForm, triggerStatus: e.target.value } as any)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-primary-500"
                        >
                          <option value="">Utiliser défaut process</option>
                          <option value="RDV_OK">RDV_OK</option>
                          {editingCampaign.process?.customStatuses?.map((s: string) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="col-span-1 md:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Canal de communication</label>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {[
                          { id: CampaignType.EMAIL, label: 'Email', icon: Mail },
                          { id: CampaignType.CALL, label: 'Appels', icon: Phone },
                          { id: CampaignType.SMS, label: 'SMS', icon: MessageSquare },
                          { id: CampaignType.WHATSAPP, label: 'WhatsApp', icon: MessageCircle },
                          { id: CampaignType.LINKEDIN, label: 'LinkedIn', icon: Linkedin },
                        ].map(ch => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setEditForm({ ...editForm, type: ch.id })}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${editForm.type === ch.id ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border-primary-500' : 'bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800'}`}
                          >
                            <ch.icon size={14} />
                            {ch.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="col-span-1 md:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                      <textarea
                        rows={3}
                        value={editForm.description || ''}
                        onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                        className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none resize-none placeholder-slate-400 dark:placeholder-slate-600 transition-colors"
                        placeholder="Description de la campagne..."
                      ></textarea>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-between items-center shrink-0 transition-colors">
                <button
                  onClick={() => handleDeleteCampaign()}
                  className="text-red-600 dark:text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <Trash2 size={16} /> Supprimer
                </button>
                <div className="flex gap-3">
                  <Button variant="ghost" onClick={handleCloseEditModal}>Annuler</Button>
                  <Button onClick={handleSaveEdit}>
                    <Save size={16} className="mr-2" /> Enregistrer
                  </Button>
                </div>
              </div>
            </div>
          </div>
          , document.body)
      }
      {/* --- MODAL Création PDM --- */}
      {
        isOrderModalOpen && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setIsOrderModalOpen(false)}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-7xl max-h-[95vh] flex flex-col transition-colors overflow-hidden animate-fadeInScale">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900 shrink-0">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Plan de marche</h2>
                  <p className="text-xs text-slate-500">Objectif de production et lignes géographiques.</p>
                </div>
                <button onClick={() => setIsOrderModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* --- Colonne Gauche: Infos Générales --- */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Libellé PDM</label>
                      <input
                        type="text"
                        value={newOrder.name}
                        onChange={(e) => setNewOrder({ ...newOrder, name: e.target.value })}
                        placeholder="ex: Production S24"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">{getTerm(processes.find((p: any) => p.id === newOrder.processId)?.type).cdoLabel}</label>
                        <select
                          value={newOrder.cdoId}
                          onChange={(e) => setNewOrder({ ...newOrder, cdoId: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        >
                          <option value="">{getTerm(processes.find((p: any) => p.id === newOrder.processId)?.type).selectCdo}</option>
                          {cdos.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Processus</label>
                        <select
                          value={newOrder.processId}
                          onChange={(e) => setNewOrder({ ...newOrder, processId: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        >
                          <option value="">Sélectionner Process</option>
                          {processes.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Date début</label>
                        <input
                          type="date"
                          value={newOrder.startDate}
                          onChange={(e) => setNewOrder({ ...newOrder, startDate: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-2">
                          <Calendar size={14} className="text-red-500" />
                          Date limite (Deadline)
                        </label>
                        <input
                          type="date"
                          value={newOrder.endDate}
                          onChange={(e) => setNewOrder({ ...newOrder, endDate: e.target.value })}
                          min={new Date().toISOString().split('T')[0]}
                          className="w-full px-3 py-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-red-500 outline-none transition-colors placeholder-red-300"
                          placeholder="JJ/MM/AAAA"
                        />
                        {newOrder.endDate && new Date(newOrder.endDate) < new Date() && (
                          <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle size={10} />
                            La date limite est antérieure à aujourd'hui
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* --- Colonne Droite: Lignes de Production --- */}
                  <div className="flex flex-col bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                    <div className="flex justify-between items-center bg-slate-100 dark:bg-slate-800 -mx-4 -mt-4 p-4 rounded-t-2xl border-b border-slate-200 dark:border-slate-700 mb-4 shrink-0">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Dossiers partenaires (UR)</label>
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <input
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            onChange={handleExcelImport}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                            title="Importer Excel/CSV"
                          />
                          <button
                            type="button"
                            className="h-8 px-3 flex items-center text-xs font-bold text-slate-700 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 transition text-amber-700 dark:text-amber-500"
                          >
                            <FileSpreadsheet size={14} className="mr-1" /> Importer
                          </button>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => setProductionLines([...productionLines, { metier: '', department: '', candidates: 0 }])}
                          className="h-8 text-xs border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                        >
                          <Plus size={14} className="mr-1" /> Ajouter Ligne
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 px-4 mb-4 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="flex-1">Métier</div>
                      <div className="flex-1">Département</div>
                      <div className="w-24 text-center">Objectif</div>
                      <div className="w-12"></div>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-3 min-h-[200px] max-h-[320px] pr-3 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 pb-3">
                      {productionLines.map((line, idx) => (
                        <div key={idx} className="flex gap-3 items-center bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
                          <div className="flex-1">
                            <input
                              type="text"
                              value={line.metier}
                              placeholder="Métier (Plombier)"
                              onChange={(e) => {
                                const newLines = [...productionLines];
                                newLines[idx].metier = e.target.value;
                                setProductionLines(newLines);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-colors"
                            />
                          </div>
                          <div className="flex-1">
                            <input
                              type="text"
                              value={line.department}
                              placeholder="Dpt (75, 92)"
                              onChange={(e) => {
                                const newLines = [...productionLines];
                                newLines[idx].department = e.target.value;
                                setProductionLines(newLines);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-colors"
                            />
                          </div>
                          <div className="w-24">
                            <input
                              type="number"
                              value={line.candidates || ''}
                              placeholder="Qté"
                              onChange={(e) => {
                                const newLines = [...productionLines];
                                newLines[idx].candidates = parseInt(e.target.value) || 0;
                                setProductionLines(newLines);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 font-bold transition-colors"
                            />
                          </div>
                          <button
                            onClick={() => {
                              if (productionLines.length > 1) {
                                setProductionLines(productionLines.filter((_, i) => i !== idx));
                              }
                            }}
                            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Recap Totals */}
                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 shrink-0">
                      <div className="flex justify-between items-end">
                        <div className="text-xs text-slate-500 font-medium">
                          <span className="font-bold text-slate-700 dark:text-slate-300">{productionLines.length}</span> ligne(s) configurée(s)
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-0.5">Total PDM</div>
                          <div className="text-base font-black text-primary-600 dark:text-primary-400">
                            {productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0)} Dossiers partenaires (UR)
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-8 py-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end gap-4 shrink-0">
                <Button variant="ghost" onClick={() => setIsOrderModalOpen(false)}>Annuler</Button>
                <Button
                  onClick={handleCreateOrder}
                  className="px-8"
                  isLoading={isProcessing}
                  disabled={!newOrder.name || !newOrder.cdoId || !newOrder.processId || productionLines.reduce((sum, line) => sum + (Number(line.candidates) || 0), 0) === 0}
                >
                  Valider le PDM
                </Button>
              </div>
            </div>
          </div>
          , document.body)
      }

      {/* --- MODAL Confirmation Suppression PDM --- */}
      {
        orderToDelete && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={cancelDeleteOrder}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden animate-fadeInScale transition-colors">
              <div className="px-8 py-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Confirmer la suppression</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Vérifiez les impacts avant de procéder</p>
                </div>
                <button onClick={cancelDeleteOrder} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold text-primary-600 dark:text-primary-400 uppercase tracking-widest mb-1">
                    {new Date(orderToDelete.startDate).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                  </div>
                  <h3 className="font-medium text-slate-900 dark:text-white mb-2">{orderToDelete.name}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {getTerm(orderToDelete.process?.type).cdoLabel}: {orderToDelete.cdo?.name || orderToDelete.client || 'N/A'} • {orderToDelete.targetUR} {getTerm(orderToDelete.process?.type).units} objectif
                  </p>
                </div>

                {orderURStats && (
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Statistiques des Dossiers {getTerm(orderToDelete.process?.type).units} (UR)</h4>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-900/50 rounded-lg p-4">
                        <div className="text-base font-black text-green-700 dark:text-green-400">{orderURStats.validated}</div>
                        <div className="text-[10px] text-green-600 dark:text-green-500 uppercase font-bold tracking-widest mt-1">Validées</div>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900/50 rounded-lg p-4">
                        <div className="text-base font-black text-blue-700 dark:text-blue-400">{orderURStats.inProgress}</div>
                        <div className="text-[10px] text-blue-600 dark:text-blue-500 uppercase font-bold tracking-widest mt-1">En cours</div>
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-950 rounded-lg p-4 border border-slate-200 dark:border-slate-800">
                      <div className="text-sm text-slate-600 dark:text-slate-400">
                        {orderURStats.validated > 0 ? (
                          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                            <AlertCircle size={16} />
                            <span className="font-medium">Suppression impossible</span>
                          </div>
                        ) : orderURStats.inProgress > 0 ? (
                          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                            <AlertCircle size={16} />
                            <span className="font-medium">Archivage automatique</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                            <CheckCircle size={16} />
                            <span className="font-medium">Suppression complète</span>
                          </div>
                        )}
                      </div>
                      <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        {orderURStats.validated > 0
                          ? "Ce plan de marche contient des recrues validées. L'archivage ou l'annulation est nécessaire avant la suppression."
                          : orderURStats.inProgress > 0
                            ? "Le plan de marche sera archivé ainsi que toutes ses campagnes associées."
                            : "Le plan de marche sera supprimé définitivement sans impact sur d'autres éléments."
                        }
                      </div>
                    </div>
                  </div>
                )}

                {!orderURStats && (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                  </div>
                )}
              </div>

              <div className="px-8 py-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end gap-3">
                <Button variant="ghost" onClick={cancelDeleteOrder} disabled={isDeletingOrder}>
                  Annuler
                </Button>
                <Button
                  onClick={confirmDeleteOrder}
                  disabled={isDeletingOrder || !orderURStats || orderURStats.validated > 0}
                  className="bg-red-600 hover:bg-red-700 disabled:bg-slate-400"
                  isLoading={isDeletingOrder}
                >
                  {orderURStats?.validated > 0 ? 'Impossible' :
                    orderURStats?.inProgress > 0 ? 'Archiver' : 'Supprimer'}
                </Button>
              </div>
            </div>
          </div>
          , document.body)
      }

      {/* --- MODAL Édition PDM --- */}
      {
        editingOrder && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setEditingOrder(null)}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden animate-fadeInScale transition-colors">
              <div className="px-8 py-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Modifier le PDM</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Ajustez les paramètres du plan de marche</p>
                </div>
                <button onClick={() => setEditingOrder(null)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors">
                  <X size={24} />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">Nom du PDM</label>
                  <input
                    type="text"
                    value={editingOrder.name}
                    onChange={(e) => setEditingOrder({ ...editingOrder, name: e.target.value })}
                    placeholder="ex: Campagne S04 - Leads Assurance"
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{getTerm(editingOrder.process?.type).cdoLabel}</label>
                    <select
                      value={editingOrder.cdoId}
                      onChange={(e) => setEditingOrder({ ...editingOrder, cdoId: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-sm font-medium"
                    >
                      <option value="">{getTerm(editingOrder.process?.type).selectCdo}</option>
                      {cdos.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">Processus</label>
                    <select
                      value={editingOrder.processId}
                      onChange={(e) => setEditingOrder({ ...editingOrder, processId: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-sm font-medium"
                    >
                      <option value="">Sélectionner un Process</option>
                      {processes.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">Statut</label>
                    <select
                      value={editingOrder.status}
                      onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value })}
                      className={`w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-sm font-black uppercase ${editingOrder.status === 'ACTIVE' ? 'text-green-600' :
                        editingOrder.status === 'DRAFT' ? 'text-slate-500' : 'text-primary-600'
                        }`}
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="PAUSED">PAUSED</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-1">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">{getTerm(editingOrder.process?.type).target}</label>
                    <input
                      type="number"
                      value={editingOrder.targetUR || ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                        setEditingOrder({ ...editingOrder, targetUR: isNaN(val) ? 0 : val });
                      }}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all font-black text-primary-600"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">Date début</label>
                    <input
                      type="date"
                      value={editingOrder.startDate?.split('T')[0]}
                      onChange={(e) => setEditingOrder({ ...editingOrder, startDate: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-xs"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">Date fin</label>
                    <input
                      type="date"
                      value={editingOrder.endDate?.split('T')[0]}
                      onChange={(e) => setEditingOrder({ ...editingOrder, endDate: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="p-8 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end gap-3">
                <Button variant="ghost" onClick={() => setEditingOrder(null)}>Annuler</Button>
                <Button
                  onClick={handleSaveOrder}
                  className="px-10"
                  isLoading={isProcessing}
                  disabled={!editingOrder.name || !editingOrder.cdoId || !editingOrder.processId || !editingOrder.targetUR}
                >
                  Enregistrer
                </Button>
              </div>
            </div>
          </div>
          , document.body)
      }

      {/* --- MODAL Confirmation Suppression Campagne --- */}
      {
        campaignToDelete && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => { setCampaignToDelete(null); setCampaignDeleteError(null); }}></div>
            <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden animate-fadeInScale">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-red-50 dark:bg-red-900/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/40 flex items-center justify-center">
                    <Trash2 size={20} className="text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Supprimer la campagne</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{campaignToDelete.name}</p>
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="p-6">
                {campaignURStats ? (
                  <div className="space-y-4">
                    {campaignURStats.validated > 0 ? (
                      <>
                        <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
                          <div className="flex items-start gap-3">
                            <AlertCircle size={20} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="text-sm text-amber-800 dark:text-amber-200 font-bold mb-2">
                                Cette campagne contient {campaignURStats.validated} {getTerm(selectedOrder.process?.type).unit}(s) {getTerm(selectedOrder.process?.type).validation}(s) :
                              </p>
                              <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc pl-4">
                                 <li>{campaignURStats.validated} {getTerm(selectedOrder.process?.type).validation}(s)</li>
                              </ul>
                            </div>
                          </div>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          La suppression directe est impossible car des données industrielles ont déjà été validées. Veuillez archiver la campagne.
                        </p>
                      </>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
                          <div className="flex items-start gap-3">
                            <AlertCircle size={20} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="text-sm text-amber-800 dark:text-amber-200 font-bold mb-2">
                                Cette campagne contient {campaignURStats.total} {getTerm(selectedOrder.process?.type).unit}(s) {getTerm(selectedOrder.process?.type).selection}(s) non-{getTerm(selectedOrder.process?.type).validation}(s) :
                              </p>
                              <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc pl-4">
                                {campaignURStats.draft > 0 && <li>{campaignURStats.draft} {getTerm(selectedOrder.process?.type).selection}(s) / brouillon</li>}
                                {campaignURStats.inProgress > 0 && <li>{campaignURStats.inProgress} en cours</li>}
                                {campaignURStats.submitted > 0 && <li>{campaignURStats.submitted} soumise(s)</li>}
                              </ul>
                            </div>
                          </div>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          Tous les {getTerm(selectedOrder.process?.type).units} {getTerm(selectedOrder.process?.type).selection}s associés seront également supprimés. Êtes-vous sûr de vouloir continuer ?
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500 mb-2"></div>
                    <p className="text-xs text-slate-500">Analyse de la campagne...</p>
                  </div>
                )}

                {campaignDeleteError && (
                  <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl flex items-start gap-2 animate-shake">
                    <X size={16} className="text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-red-800 dark:text-red-200 font-medium">
                      {campaignDeleteError}
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end gap-3">
                <Button
                  variant="ghost"
                  onClick={() => { setCampaignToDelete(null); setCampaignURStats(null); setCampaignDeleteError(null); }}
                  disabled={isDeletingCampaign}
                >
                  Annuler
                </Button>
                {campaignURStats?.validated > 0 ? (
                  <Button
                    onClick={handleArchiveCampaign}
                    disabled={isDeletingCampaign}
                    className="bg-amber-600 hover:bg-amber-700"
                  >
                    {isDeletingCampaign ? 'Archivage...' : 'Archiver la campagne'}
                  </Button>
                ) : (
                  <Button
                    onClick={confirmDeleteCampaign}
                    disabled={isDeletingCampaign || !campaignURStats}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    {isDeletingCampaign ? 'Suppression...' : 'Supprimer définitivement'}
                  </Button>
                )}
              </div>
            </div>
          </div>
          , document.body)
      }
    </div >
  );
};

function success(arg0: string) {
  throw new Error('Function not implemented.');
}
