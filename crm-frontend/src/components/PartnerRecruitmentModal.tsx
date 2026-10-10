import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Search, MapPin, Building2, Plus, Loader2, CheckCircle2, Calendar, Navigation, Target, Briefcase, Info } from 'lucide-react';
import api from '../services/api';
import { useToast } from './ui/Toast';
import { getWorkflowTerm as getTerm } from '../lib/workflowTerms';
import { Process, Order } from '../services/api';

interface PartnerRecruitmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

const NAF_OPTIONS = [
    { code: '43.22A', label: 'Plomberie / Chauffage' },
    { code: '43.21A', label: 'Électricité' },
    { code: '43.32A', label: 'Menuiserie' },
    { code: '43.34Z', label: 'Peinture et vitrerie' },
    { code: '43.91B', label: 'Couverture par éléments' },
    { code: '81.21Z', label: 'Nettoyage courant des bâtiments' },
];

export const PartnerRecruitmentModal: React.FC<PartnerRecruitmentModalProps> = ({ isOpen, onClose, onSuccess }) => {
    // Campaign Configuration
    const [campaignName, setCampaignName] = useState('');
    const [selectedProcessId, setSelectedProcessId] = useState('');
    const [selectedOrderId, setSelectedOrderId] = useState('');
    
    // Data lists
    const [processes, setProcesses] = useState<Process[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    
    // Search Criteria
    const [nafCode, setNafCode] = useState(NAF_OPTIONS[0].code);
    const [location, setLocation] = useState('');
    const [radius, setRadius] = useState<number>(0);
    const [createdAfter, setCreatedAfter] = useState('');
    
    // Results & Loading
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [selectedSiren, setSelectedSiren] = useState<string[]>([]);
    
    const { success, error } = useToast();

    // Load processes and orders on open
    useEffect(() => {
        if (isOpen) {
            const fetchData = async () => {
                try {
                    const [procData, orderData] = await Promise.all([
                        api.getProcesses(),
                        api.getOrders()
                    ]);
                    setProcesses(procData);
                    setOrders(orderData.filter(o => o.status === 'ACTIVE'));
                } catch (err) {
                    console.error("Erreur chargement données recrutement", err);
                }
            };
            fetchData();
        }
    }, [isOpen]);

    const selectedOrder = useMemo(() => orders.find(o => o.id === selectedOrderId), [orders, selectedOrderId]);
    const recruitmentNeed = selectedOrder ? Math.max(0, selectedOrder.targetUR - selectedOrder.producedUR) : 0;

    const handleSearch = async () => {
        if (!location) {
            error("Veuillez saisir une localisation.");
            return;
        }

        setLoading(true);
        try {
            const data = await api.searchCompanies({
                nafCode,
                location,
                radius: radius > 0 ? radius : undefined,
                createdAfter: createdAfter || undefined
            });
            setResults(data);
            setSelectedSiren(data.map((c: any) => c.siren));
            if (data.length === 0) success("Aucun résultat.");
        } catch (err: any) {
            error("Erreur recherche.");
        } finally {
            setLoading(false);
        }
    };

    const handleCreateAndImport = async () => {
        if (!campaignName || !selectedProcessId || !selectedOrderId) {
            error("Veuillez configurer la campagne (Nom, Processus, Commande).");
            return;
        }
        if (selectedSiren.length === 0) {
            error("Aucun partenaire sélectionné.");
            return;
        }

        setSubmitting(true);
        try {
            // 1. Créer la campagne
            const newCampaign = await api.createCampaign({
                name: campaignName,
                processId: selectedProcessId,
                orderId: selectedOrderId,
                status: 'ACTIVE',
                type: 'PROSPECTION'
            });

            // 2. Importer les leads
            const companiesToImport = results.filter(r => selectedSiren.includes(r.siren));
            await api.importCompaniesToCampaign(newCampaign.id, companiesToImport);

            success(`Campagne "${campaignName}" créée avec ${companiesToImport.length} ${getTerm(selectedOrder?.process?.type).units}.`);
            onSuccess?.();
            onClose();
        } catch (err: any) {
            error("Erreur lors de la création ou de l'importation.");
        } finally {
            setSubmitting(false);
        }
    };

    const toggleSelect = (siren: string) => {
        setSelectedSiren(prev => 
            prev.includes(siren) ? prev.filter(s => s !== siren) : [...prev, siren]
        );
    };

    const handleSelectAll = () => {
        setSelectedSiren(results.map(c => c.siren));
    };

    const handleDeselectAll = () => {
        setSelectedSiren([]);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Trouver de nouveaux partenaires" maxWidth="max-w-5xl">
            <div className="space-y-6">
                {/* 1. Configuration de la campagne obligatoire */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-blue-50/50 dark:bg-blue-900/10 rounded-xl border border-blue-100 dark:border-blue-900/30">
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-black text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                            <Target size={12} /> Nom de la campagne
                        </label>
                        <input 
                            type="text"
                            value={campaignName}
                            onChange={(e) => setCampaignName(e.target.value)}
                            placeholder="ex: Serruriers Lyon 69"
                            className="w-full h-9 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-xs px-3 focus:ring-1 focus:ring-blue-500 outline-none font-medium"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-black text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                            <Briefcase size={12} /> Processus métier
                        </label>
                        <select 
                            value={selectedProcessId}
                            onChange={(e) => setSelectedProcessId(e.target.value)}
                            className="w-full h-9 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-xs px-2 focus:ring-1 focus:ring-blue-500 outline-none"
                        >
                            <option value="">Sélectionner un processus</option>
                            {processes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-black text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                            <Plus size={12} /> Commande associée
                        </label>
                        <select 
                            value={selectedOrderId}
                            onChange={(e) => setSelectedOrderId(e.target.value)}
                            className="w-full h-9 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-xs px-2 focus:ring-1 focus:ring-blue-500 outline-none"
                        >
                            <option value="">Sélectionner une commande</option>
                            {orders.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                    </div>

                    {selectedOrderId && (
                        <div className="md:col-span-3 flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-900 rounded-lg border border-blue-200 dark:border-blue-800 animate-fadeIn">
                            <Info size={14} className="text-blue-500" />
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                Besoin estimé : <span className="text-blue-600 dark:text-blue-400">{recruitmentNeed} {getTerm(selectedOrder?.process?.type).units}</span> pour finaliser la commande.
                            </span>
                        </div>
                    )}
                </div>

                <hr className="border-slate-100 dark:border-slate-800" />

                {/* 2. Recherche d'artisans */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Métier NAF</label>
                        <select 
                            value={nafCode}
                            onChange={(e) => setNafCode(e.target.value)}
                            className="w-full h-9 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs px-2 outline-none"
                        >
                            {NAF_OPTIONS.map(opt => <option key={opt.code} value={opt.code}>{opt.label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Zone Géo</label>
                        <div className="relative">
                            <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                            <input 
                                type="text"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                placeholder="Paris, 75020, 92..."
                                className="w-full h-9 pl-8 pr-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                            />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Rayon (km)</label>
                        <input 
                            type="number"
                            value={radius || ''}
                            onChange={(e) => setRadius(parseInt(e.target.value) || 0)}
                            className="w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none"
                        />
                    </div>
                    <div className="flex items-end">
                        <Button 
                            onClick={handleSearch} 
                            disabled={loading}
                            className="w-full h-9 bg-slate-900 dark:bg-white dark:text-slate-900 text-white rounded-lg gap-2 text-xs font-bold"
                        >
                            {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                            Analyser le marché
                        </Button>
                    </div>
                </div>

                {/* 3. Résultats et Validation */}
                <div className="space-y-4 pt-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 flex items-center gap-2">
                                Artisans identifiés ({results.length})
                            </h4>
                            {results.length > 0 && (
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={handleSelectAll}
                                        className="text-[10px] font-black uppercase text-blue-600 hover:text-blue-700 transition-colors"
                                    >
                                        Tous
                                    </button>
                                    <span className="text-slate-300 dark:text-slate-700">|</span>
                                    <button 
                                        onClick={handleDeselectAll}
                                        className="text-[10px] font-black uppercase text-slate-500 hover:text-slate-600 transition-colors"
                                    >
                                        Aucun
                                    </button>
                                </div>
                            )}
                        </div>
                        {results.length > 0 && (
                            <Button 
                                onClick={handleCreateAndImport} 
                                disabled={submitting || selectedSiren.length === 0}
                                variant="primary"
                                className="h-9 bg-blue-600 hover:bg-blue-700 text-white px-6 text-xs font-bold gap-2 shadow-lg shadow-blue-500/20"
                            >
                                {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                                Créer la campagne et importer {selectedSiren.length} {getTerm(selectedOrder?.process?.type).units}
                            </Button>
                        )}
                    </div>

                    <div className="max-h-[300px] overflow-y-auto pr-2 space-y-2 pb-4">
                        {results.map((company) => (
                            <div 
                                key={company.siren}
                                onClick={() => toggleSelect(company.siren)}
                                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                                    selectedSiren.includes(company.siren)
                                        ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-400 dark:border-blue-500'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg ${selectedSiren.includes(company.siren) ? 'bg-blue-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                                        <Building2 size={16} />
                                    </div>
                                    <div>
                                        <h5 className="text-[12px] font-bold text-slate-900 dark:text-white leading-tight">{company.company}</h5>
                                        <p className="text-[10px] text-slate-500 mt-1">{company.city} ({company.postalCode}) • SIREN {company.siren}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="text-right">
                                        <p className="text-[10px] font-bold text-slate-500 uppercase">{company.activitePrincipale}</p>
                                        <p className="text-[9px] text-slate-400">Inscrit le {new Date(company.dateCreation).toLocaleDateString('fr-FR')}</p>
                                    </div>
                                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedSiren.includes(company.siren) ? 'bg-blue-500 border-blue-500' : 'border-slate-200 dark:border-slate-700'}`}>
                                        {selectedSiren.includes(company.siren) && <CheckCircle2 size={14} className="text-white" />}
                                    </div>
                                </div>
                            </div>
                        ))}

                        {results.length === 0 && !loading && (
                            <div className="py-12 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                                <Search size={32} className="mx-auto text-slate-300 mb-2" />
                                <p className="text-xs text-slate-400 font-medium">Lancez une analyse pour saturer votre campagne.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
};
