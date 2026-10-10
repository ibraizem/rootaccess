import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Search, MapPin, Building2, Plus, Loader2, CheckCircle2, Navigation, Check, Award, Zap, Sparkles, Phone, Globe, MessageCircle, Target, Settings2 } from 'lucide-react';
import api from '../services/api';
import { useToast } from './ui/Toast';
import { useAuth } from '../hooks/useAuth';
import { useQuery } from '@tanstack/react-query';

interface LeadProspectingModalProps {
    isOpen: boolean;
    onClose: () => void;
    campaignId: string;
    onSuccess?: () => void;
}

const DEPARTMENTS = [
    { code: '01', label: '01 - Ain' }, { code: '02', label: '02 - Aisne' }, { code: '03', label: '03 - Allier' },
    { code: '04', label: '04 - Alpes-de-Haute-Provence' }, { code: '05', label: '05 - Hautes-Alpes' },
    { code: '06', label: '06 - Alpes-Maritimes' }, { code: '07', label: '07 - Ardèche' },
    { code: '08', label: '08 - Ardennes' }, { code: '09', label: '09 - Ariège' },
    { code: '10', label: '10 - Aube' }, { code: '11', label: '11 - Aude' },
    { code: '12', label: '12 - Aveyron' }, { code: '13', label: '13 - Bouches-du-Rhône' },
    { code: '14', label: '14 - Calvados' }, { code: '15', label: '15 - Cantal' },
    { code: '16', label: '16 - Charente' }, { code: '17', label: '17 - Charente-Maritime' },
    { code: '18', label: '18 - Cher' }, { code: '19', label: '19 - Corrèze' },
    { code: '21', label: '21 - Côte-d\'Or' }, { code: '22', label: '22 - Côtes-d\'Armor' },
    { code: '23', label: '23 - Creuse' }, { code: '24', label: '24 - Dordogne' },
    { code: '25', label: '25 - Doubs' }, { code: '26', label: '26 - Drôme' },
    { code: '27', label: '27 - Eure' }, { code: '28', label: '28 - Eure-et-Loir' },
    { code: '29', label: '29 - Finistère' }, { code: '2A', label: '2A - Corse-du-Sud' },
    { code: '2B', label: '2B - Haute-Corse' }, { code: '30', label: '30 - Gard' },
    { code: '31', label: '31 - Haute-Garonne' }, { code: '32', label: '32 - Gers' },
    { code: '33', label: '33 - Gironde' }, { code: '34', label: '34 - Hérault' },
    { code: '35', label: '35 - Ille-et-Vilaine' }, { code: '36', label: '36 - Indre' },
    { code: '37', label: '37 - Indre-et-Loire' }, { code: '38', label: '38 - Isère' },
    { code: '39', label: '39 - Jura' }, { code: '40', label: '40 - Landes' },
    { code: '41', label: '41 - Loir-et-Cher' }, { code: '42', label: '42 - Loire' },
    { code: '43', label: '43 - Haute-Loire' }, { code: '44', label: '44 - Loire-Atlantique' },
    { code: '45', label: '45 - Loiret' }, { code: '46', label: '46 - Lot' },
    { code: '47', label: '47 - Lot-et-Garonne' }, { code: '48', label: '48 - Lozère' },
    { code: '49', label: '49 - Maine-et-Loire' }, { code: '50', label: '50 - Manche' },
    { code: '51', label: '51 - Marne' }, { code: '52', label: '52 - Haute-Marne' },
    { code: '53', label: '53 - Mayenne' }, { code: '54', label: '54 - Meurthe-et-Moselle' },
    { code: '55', label: '55 - Meuse' }, { code: '56', label: '56 - Morbihan' },
    { code: '57', label: '57 - Moselle' }, { code: '58', label: '58 - Nièvre' },
    { code: '59', label: '59 - Nord' }, { code: '60', label: '60 - Oise' },
    { code: '61', label: '61 - Orne' }, { code: '62', label: '62 - Pas-de-Calais' },
    { code: '63', label: '63 - Puy-de-Dôme' }, { code: '64', label: '64 - Pyrénées-Atlantiques' },
    { code: '65', label: '65 - Hautes-Pyrénées' }, { code: '66', label: '66 - Pyrénées-Orientales' },
    { code: '67', label: '67 - Bas-Rhin' }, { code: '68', label: '68 - Haut-Rhin' },
    { code: '69', label: '69 - Rhône' }, { code: '70', label: '70 - Haute-Saône' },
    { code: '71', label: '71 - Saône-et-Loire' }, { code: '72', label: '72 - Sarthe' },
    { code: '73', label: '73 - Savoie' }, { code: '74', label: '74 - Haute-Savoie' },
    { code: '75', label: '75 - Paris' }, { code: '76', label: '76 - Seine-Maritime' },
    { code: '77', label: '77 - Seine-et-Marne' }, { code: '78', label: '78 - Yvelines' },
    { code: '79', label: '79 - Deux-Sèvres' }, { code: '80', label: '80 - Somme' },
    { code: '81', label: '81 - Tarn' }, { code: '82', label: '82 - Tarn-et-Garonne' },
    { code: '83', label: '83 - Var' }, { code: '84', label: '84 - Vaucluse' },
    { code: '85', label: '85 - Vendée' }, { code: '86', label: '86 - Vienne' },
    { code: '87', label: '87 - Haute-Vienne' }, { code: '88', label: '88 - Vosges' },
    { code: '89', label: '89 - Yonne' }, { code: '90', label: '90 - Territoire de Belfort' },
    { code: '91', label: '91 - Essonne' }, { code: '92', label: '92 - Hauts-de-Seine' },
    { code: '93', label: '93 - Seine-Saint-Denis' }, { code: '94', label: '94 - Val-de-Marne' },
    { code: '95', label: '95 - Val-d\'Oise' },
    { code: '971', label: '971 - Guadeloupe' }, { code: '972', label: '972 - Martinique' },
    { code: '973', label: '973 - Guyane' }, { code: '974', label: '974 - La Réunion' },
    { code: '976', label: '976 - Mayotte' }
];

const JOB_OPTIONS = [
    { code: '43.22A', label: 'Plomberie / Recherche de fuite' },
    { code: '43.22B', label: 'Chauffage / Pompe à chaleur' },
    { code: '43.21A', label: 'Électricité' },
    { code: '43.32B', label: 'Serrurerie / Menuiserie métal' },
    { code: '43.32A', label: 'Menuiserie PVC / Bois' },
    { code: '43.34Z', label: 'Vitrerie / Peinture' },
    { code: '43.91B', label: 'Couverture / Toiture' },
    { code: '81.29A', label: 'Dératisation / Nuisibles' },
    { code: '95.22Z', label: 'Électroménager (Réparation)' },
    { code: '43.39Z', label: 'Bricolage / Petits travaux' },
    { code: '43.99Z', label: 'Maçonnerie / Tous corps d\'état' },
];

export const LeadProspectingModal: React.FC<LeadProspectingModalProps> = ({ isOpen, onClose, campaignId: initialCampaignId, onSuccess }) => {
    const [nafCode, setNafCode] = useState(JOB_OPTIONS[0].code);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
    const [location, setLocation] = useState('');
    const [limit, setLimit] = useState(50);
    const [sources, setSources] = useState<string[]>(['sirene', 'gmb']);
    const [createdAfter, setCreatedAfter] = useState('');
    const [isRgeOnly, setIsRgeOnly] = useState(false);

    // Campaign Management
    const [targetCampaignMode, setTargetCampaignMode] = useState<'EXISTING' | 'NEW'>('EXISTING');
    const [newCampaignName, setNewCampaignName] = useState('');
    const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaignId);
    const [selectedProcessId, setSelectedProcessId] = useState('');
    const [selectedCdoId, setSelectedCdoId] = useState('');

    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [importing, setImporting] = useState(false);
    const [selectedSiren, setSelectedSiren] = useState<string[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortBy, setSortBy] = useState<'phone' | 'name' | 'rating' | 'date'>('phone');
    const [hideDuplicates, setHideDuplicates] = useState(false);
    
    // États pour l'enrichissement
    const [enrichingLeads, setEnrichingLeads] = useState<Set<string>>(new Set());
    const [enrichingGoogleLeads, setEnrichingGoogleLeads] = useState<Set<string>>(new Set());
    
    // États pour la navigation V2
    const [activeTab, setActiveTab] = useState<'REGLAGES' | 'AFFICHAGE'>('REGLAGES');
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
    
    const { success, error, info } = useToast();
    const { user } = useAuth();
    
    // Récupérer les workspaces (pour super admin)
    const { data: workspaces = [] } = useQuery({
        queryKey: ['workspaces', 'all'],
        queryFn: () => api.getWorkspaces(),
        enabled: user?.role === 'SUPER_ADMIN'
    });
    
    // Récupérer les campagnes existantes du workspace
    const { data: campaigns = [], refetch: refetchCampaigns } = useQuery({
        queryKey: ['campaigns', selectedWorkspaceId || user?.workspaceId],
        queryFn: () => api.getCampaigns({ workspaceId: selectedWorkspaceId || user?.workspaceId }),
        enabled: !!selectedWorkspaceId || !!user?.workspaceId
    });
    
    // Récupérer les processus du workspace
    const { data: processes = [] } = useQuery({
        queryKey: ['processes', selectedWorkspaceId || user?.workspaceId],
        queryFn: () => api.getProcesses(selectedWorkspaceId || user?.workspaceId),
        enabled: !!selectedWorkspaceId || !!user?.workspaceId
    });
    
    // Récupérer les CDOs du workspace (comme dans Orders)
    const { data: cdos = [] } = useQuery({
        queryKey: ['cdos', selectedWorkspaceId || user?.workspaceId],
        queryFn: () => api.getCdos({ workspaceId: selectedWorkspaceId || user?.workspaceId }),
        enabled: !!selectedWorkspaceId || !!user?.workspaceId
    });
    
    // Récupérer les commandes du workspace (pour avoir les CDOs)
    const { data: orders = [] } = useQuery({
        queryKey: ['orders'],
        queryFn: () => api.getOrders(),
    });

    React.useEffect(() => {
        if (isOpen) {
            // Réinitialiser les états
            setSelectedCampaignId('');
            setNewCampaignName('');
            setSelectedProcessId('');
            setSelectedCdoId('');
            setSelectedWorkspaceId(user?.workspaceId || '');
            setActiveTab('REGLAGES');
        }
    }, [isOpen, user?.workspaceId]);

    const visibleResults = results
        .filter(r => {
            if (hideDuplicates && r.alreadyInDb) return false;
            if (!searchTerm) return true;
            return r.company?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                   r.city?.toLowerCase().includes(searchTerm.toLowerCase());
        })
        .sort((a, b) => {
            if (sortBy === 'phone') {
                if (a.phone && !b.phone) return -1;
                if (!a.phone && b.phone) return 1;
            }
            if (sortBy === 'name') return (a.company || '').localeCompare(b.company || '');
            if (sortBy === 'rating') return (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0);
            if (sortBy === 'date') return new Date(b.dateCreation).getTime() - new Date(a.dateCreation).getTime();
            return 0;
        });

    const handleSearch = async () => {
        const searchLocation = location;
        const departmentsToSearch = selectedDepartments.length > 0 ? selectedDepartments : [];

        if (!searchLocation && departmentsToSearch.length === 0) {
            error("Veuillez saisir une localisation ou sélectionner des départements.");
            return;
        }

        setLoading(true);
        try {
            let allData: any[] = [];
            
            // Si plusieurs départements sont sélectionnés, faire des appels séparés
            if (departmentsToSearch.length > 1) {
                const promises = departmentsToSearch.map(async (dept) => {
                    const data = await api.searchCompanies({
                        nafCode,
                        location: dept, // Un département à la fois
                        query: searchQuery || undefined,
                        createdAfter: createdAfter || undefined,
                        limit: Math.floor(limit / departmentsToSearch.length), // Diviser la limite
                        sources, // Envoyer les sources sélectionnées (sirene + gmb)
                        isRgeOnly
                    });
                    return data;
                });
                
                const results = await Promise.all(promises);
                allData = results.flat();
            } else {
                // Recherche simple (un seul département ou location/query)
                const singleLocation = departmentsToSearch.length === 1 ? departmentsToSearch[0] : searchLocation;
                
                const data = await api.searchCompanies({
                    nafCode,
                    location: singleLocation,
                    query: searchQuery || undefined,
                    createdAfter: createdAfter || undefined,
                    limit,
                    sources, // Envoyer les sources sélectionnées (sirene + gmb)
                    isRgeOnly
                });
                allData = data;
            }

            // Le backend enrichit déjà avec Google GMB si 'gmb' est dans sources
            const enrichedData = allData.map(company => ({
                ...company,
                hasGoogleData: !!company.hasGoogleData,
                enrichmentSource: company.hasGoogleData ? 'Sirene + Google' : 'Sirene',
                enrichedLocally: false,
                enrichedWithGoogle: !!company.hasGoogleData
            }));

            setResults(enrichedData);
            
            if (enrichedData.length > 0) {
                const googleCount = enrichedData.filter(c => c.hasGoogleData).length;
                if (googleCount > 0) {
                    success(`${enrichedData.length} résultats trouvés, ${googleCount} enrichis avec Google.`);
                } else {
                    info(`${enrichedData.length} résultats trouvés via Sirene.`);
                }
                setActiveTab('AFFICHAGE'); // Passer aux résultats si on trouve quelque chose
            } else {
                info('Aucun résultat trouvé pour ces critères.');
            }
            
        } catch (err: any) {
            console.error('Erreur recherche:', err);
            error(api.getErrorMessage(err) || "Erreur lors de la recherche.");
        } finally {
            setLoading(false);
        }
    };



    const handleImport = async () => {
        if (selectedSiren.length === 0) return;

        setImporting(true);
        try {
            let targetId = selectedCampaignId;
            const targetWorkspaceId = selectedWorkspaceId || user?.workspaceId;

            // Create new campaign if requested
            if (targetCampaignMode === 'NEW' && newCampaignName) {
                if (!selectedProcessId) {
                    error("Veuillez sélectionner un processus pour la nouvelle campagne.");
                    return;
                }
                if (!selectedCdoId) {
                    error("Veuillez sélectionner un plan de marche (CDO) pour la nouvelle campagne.");
                    return;
                }

                const newCampaign = await api.createCampaign({
                    name: newCampaignName,
                    status: 'DRAFT',
                    type: 'COLD_OUTREACH',
                    processId: selectedProcessId,
                    orderId: selectedCdoId,  // Utiliser orderId (commande) au lieu de cdoId
                    workspaceId: targetWorkspaceId,
                    startDate: new Date().toISOString(),
                    endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString() // +90 jours
                });
                targetId = newCampaign.id;
            }

            if (!targetId) {
                error("Veuillez sélectionner ou créer une campagne.");
                return;
            }

            const companiesToImport = results.filter(r => selectedSiren.includes(r.siren));
            
            // Utiliser le endpoint correct du service de prospection
            const response = await api.importCompaniesToCampaign(targetId, companiesToImport);
            
            success(`${response.importedCount} prospects importés avec succès !`);
            onSuccess?.();
            onClose();
        } catch (err: any) {
            console.error('Erreur import:', err);
            error(err?.response?.data?.message || "Erreur lors de l'importation.");
        } finally {
            setImporting(false);
        }
    };

    const toggleSelect = (siren: string) => {
        setSelectedSiren(prev =>
            prev.includes(siren) ? prev.filter(s => s !== siren) : [...prev, siren]
        );
    };

    const toggleDepartment = (deptCode: string) => {
        if (!deptCode) return;
        setSelectedDepartments(prev =>
            prev.includes(deptCode) ? prev.filter(d => d !== deptCode) : [...prev, deptCode]
        );
        setLocation('');
    };

    const toggleSource = (source: string) => {
        setSources(prev =>
            prev.includes(source) ? prev.filter(s => s !== source) : [...prev, source]
        );
    };

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={onClose} 
            maxWidth="max-w-6xl"
            title={
                <div className="flex items-center gap-4 flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white shrink-0">Sourcing de Leads & Partenaires IA</h3>
                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-800 mx-2" />
                    
                    <div className="flex items-center gap-4 flex-1">
                        <div className="flex p-1 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
                            <button
                                onClick={() => setActiveTab('REGLAGES')}
                                className={`px-4 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 ${activeTab === 'REGLAGES' ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                            >
                                <Settings2 size={14} /> Réglages
                            </button>
                            <button
                                onClick={() => setActiveTab('AFFICHAGE')}
                                className={`px-4 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 ${activeTab === 'AFFICHAGE' ? 'bg-white dark:bg-slate-900 text-primary-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                            >
                                <Target size={14} /> Affichage {results.length > 0 && `(${results.length})`}
                            </button>
                        </div>

                        {results.length > 0 && activeTab === 'AFFICHAGE' && (
                            <div className="flex items-center gap-3 bg-blue-50/50 dark:bg-blue-900/10 px-3 py-1.5 rounded-lg border border-blue-100 dark:border-blue-900/30">
                                <div className="flex flex-col">
                                    <span className="text-[9px] text-blue-600/60 uppercase font-black tracking-tighter">Potentiel</span>
                                    <span className="text-[10px] font-bold text-blue-700">{results.filter(r => !r.alreadyInDb).length} Nouveaux</span>
                                </div>
                                <div className="w-px h-4 bg-blue-200/50" />
                                <div className="flex flex-col">
                                    <span className="text-[9px] text-blue-600/60 uppercase font-black tracking-tighter">Enrichis</span>
                                    <span className="text-[10px] font-bold text-blue-700">{results.filter(r => r.hasGoogleData).length} GMB</span>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-3 ml-auto pr-4">
                        {selectedSiren.length > 0 && (
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1.5 rounded-lg border border-emerald-100">
                                    {selectedSiren.length} Sélectionnés
                                </span>
                                <Button
                                    onClick={handleImport}
                                    disabled={importing || (targetCampaignMode === 'NEW' && !newCampaignName)}
                                    className="h-9 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-[10px] font-black gap-2 shadow-lg shadow-primary-500/20 transition-all active:scale-95 disabled:opacity-50"
                                >
                                    {importing ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                                    Importer
                                </Button>
                                <div className="w-px h-6 bg-slate-200 dark:bg-slate-800 mx-1" />
                            </div>
                        )}
                        
                        {activeTab === 'AFFICHAGE' && results.length > 0 && (
                            <button
                                onClick={() => {
                                    const selectableResults = results.filter(r => !r.alreadyInDb);
                                    const allSelectableSelected = selectableResults.length > 0 && selectableResults.every(r => selectedSiren.includes(r.siren));
                                    if (allSelectableSelected) {
                                        setSelectedSiren([]);
                                    } else {
                                        setSelectedSiren(selectableResults.map(r => r.siren));
                                    }
                                }}
                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 transition-all"
                            >
                                <Check size={12} /> {selectedSiren.length === results.filter(r => !r.alreadyInDb).length ? 'Désélectionner' : 'Tout sélectionner'}
                            </button>
                        )}
                    </div>
                </div>
            }
        >
            <div className="flex flex-col h-[85vh] -mx-1">

                <div className="flex-1 overflow-hidden pr-1 -mr-1 flex flex-col min-h-0">
                    {activeTab === 'REGLAGES' ? (
                        <div className="space-y-6 animate-fade-in overflow-y-auto pb-6 custom-scrollbar pr-2">
                            {/* Configuration de la recherche */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-50 dark:bg-slate-800/30 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/50">

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <Search size={10} className="text-primary-500" /> Recherche libre / Mot-clé
                        </label>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="ex: Boulangerie, Plombier..."
                            className="w-full h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] focus:ring-2 focus:ring-primary-500/20 outline-none transition-all"
                        />
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <Award size={10} className="text-primary-500" /> Métier / NAF
                        </label>
                        <select
                            value={nafCode}
                            onChange={(e) => setNafCode(e.target.value)}
                            className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] font-medium px-3 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all cursor-pointer"
                        >
                            <option value="">Tous les métiers</option>
                            {JOB_OPTIONS.map(opt => (
                                <option key={opt.code} value={opt.code}>{opt.label}</option>
                            ))}
                        </select>
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <MapPin size={10} className="text-primary-500" /> Dept / CP / Ville
                        </label>
                        <div className="relative">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                            <input
                                type="text"
                                value={location}
                                onChange={(e) => {
                                    setLocation(e.target.value);
                                    setSelectedDepartments([]);
                                }}
                                placeholder="ex: 75, 33000, Paris..."
                                className="w-full h-10 pl-9 pr-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] focus:ring-2 focus:ring-primary-500/20 outline-none transition-all"
                            />
                        </div>
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <Navigation size={10} className="text-primary-500" /> Dept Rapide
                        </label>
                        <select
                            value=""
                            onChange={(e) => toggleDepartment(e.target.value)}
                            className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] font-medium px-3 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all cursor-pointer"
                        >
                            <option value="" disabled>Choisir...</option>
                            {DEPARTMENTS.map(dept => (
                                <option key={dept.code} value={dept.code} disabled={selectedDepartments.includes(dept.code)}>
                                    {dept.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <Target size={10} className="text-primary-500" /> Volume de leads
                        </label>
                        <select
                            value={limit}
                            onChange={(e) => setLimit(Number(e.target.value))}
                            className="w-full h-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] font-medium px-3 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all cursor-pointer"
                        >
                            <option value={20}>20 Leads</option>
                            <option value={50}>50 Leads</option>
                            <option value={100}>100 Leads</option>
                        </select>
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                        <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5">
                            <Sparkles size={10} className="text-primary-500" /> Options avancées
                        </label>
                        <div className="flex items-center h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                            <label className="flex items-center gap-2 cursor-pointer w-full text-[11px] font-medium text-slate-700 dark:text-slate-200 select-none">
                                <input
                                    type="checkbox"
                                    checked={isRgeOnly}
                                    onChange={(e) => setIsRgeOnly(e.target.checked)}
                                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                />
                                Uniquement RGE (Éco-Artisans)
                            </label>
                        </div>
                    </div>

                    {/* Affichage des départements sélectionnés */}
                    {selectedDepartments.length > 0 && (
                        <div className="md:col-span-12 flex flex-wrap gap-2 mt-2">
                            {selectedDepartments.map(code => {
                                const dept = DEPARTMENTS.find(d => d.code === code);
                                return (
                                    <span key={code} className="bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 px-2 py-1 rounded-lg text-[10px] font-bold border border-primary-100 flex items-center gap-2">
                                        {dept?.label}
                                        <button onClick={() => toggleDepartment(code)} className="hover:text-primary-900">
                                            <Plus size={12} className="rotate-45" />
                                        </button>
                                    </span>
                                );
                            })}
                            <button
                                onClick={() => setSelectedDepartments([])}
                                className="text-[10px] font-bold text-slate-400 hover:text-rose-500 transition-colors ml-2"
                            >
                                Tout effacer
                            </button>
                        </div>
                    )}
                </div>
                {/* Fin Configuration de la recherche */}
                    <div className="flex justify-center py-12 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-3xl mt-6">
                        <div className="text-center max-w-sm">
                            <div className="w-12 h-12 bg-primary-50 dark:bg-primary-900/20 rounded-2xl flex items-center justify-center mx-auto mb-4 text-primary-600">
                                <Sparkles size={24} />
                            </div>
                            <h4 className="text-sm font-bold text-slate-800 dark:text-white">Définissez vos critères</h4>
                            <p className="text-xs text-slate-400 mt-2">Utilisez les filtres ci-dessus pour cibler les prospects idéaux. Une fois l'extraction lancée, les résultats apparaîtront dans l'onglet suivant.</p>
                            <Button
                                onClick={handleSearch}
                                disabled={loading}
                                className="mt-6 w-full h-11 bg-primary-600 hover:bg-primary-700 text-white rounded-xl gap-2 text-xs font-bold shadow-lg shadow-primary-500/20"
                            >
                                {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                                Lancer l'extraction
                            </Button>
                        </div>
                    </div>

                    {/* Paramètres d'importation - TRANSFÉRÉ ICI */}
                    <div className="md:col-span-12 mt-6 pt-6 border-t border-slate-200 dark:border-slate-700/50">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-8 h-8 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex items-center justify-center text-primary-600">
                                <Target size={18} />
                            </div>
                            <div>
                                <h4 className="text-[12px] font-bold text-slate-800 dark:text-white uppercase tracking-wider">Destination de l'import</h4>
                                <p className="text-[10px] text-slate-400">Configurez la campagne où les leads seront ajoutés</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                            <div className="md:col-span-4 space-y-2">
                                <label className="text-[10px] uppercase font-bold text-slate-500">Mode d'import</label>
                                <div className="flex p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                                    <button
                                        onClick={() => setTargetCampaignMode('EXISTING')}
                                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${targetCampaignMode === 'EXISTING' ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-inner' : 'text-slate-400'}`}
                                    >
                                        Campagne Existante
                                    </button>
                                    <button
                                        onClick={() => setTargetCampaignMode('NEW')}
                                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${targetCampaignMode === 'NEW' ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-inner' : 'text-slate-400'}`}
                                    >
                                        Nouvelle Campagne
                                    </button>
                                </div>
                            </div>

                            <div className="md:col-span-8 flex flex-col justify-end">
                                {targetCampaignMode === 'NEW' ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <input
                                                type="text"
                                                value={newCampaignName}
                                                onChange={(e) => setNewCampaignName(e.target.value)}
                                                placeholder="Nom de la campagne..."
                                                className="w-full h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] outline-none"
                                            />
                                        </div>
                                        <div className="flex gap-2">
                                            <select
                                                value={selectedProcessId}
                                                onChange={(e) => setSelectedProcessId(e.target.value)}
                                                className="flex-1 h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] outline-none cursor-pointer"
                                            >
                                                <option value="">Processus...</option>
                                                {processes.map((p: any) => (
                                                    <option key={p.id} value={p.id}>{p.name}</option>
                                                ))}
                                            </select>
                                            <select
                                                value={selectedCdoId}
                                                onChange={(e) => setSelectedCdoId(e.target.value)}
                                                className="flex-1 h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] outline-none cursor-pointer"
                                            >
                                                <option value="">CDO...</option>
                                                {orders.map((order: any) => (
                                                    <option key={order.id} value={order.id}>{order.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                ) : (
                                    <select
                                        value={selectedCampaignId}
                                        onChange={(e) => setSelectedCampaignId(e.target.value)}
                                        className="w-full h-10 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-[12px] outline-none cursor-pointer font-bold"
                                    >
                                        <option value="">Choisir une campagne existante...</option>
                                        {campaigns.map((c: any) => (
                                            <option key={c.id} value={c.id}>{c.name} ({c.status})</option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        </div>

                        {user?.role === 'SUPER_ADMIN' && (
                            <div className="mt-4 flex items-center gap-3">
                                <label className="text-[10px] uppercase font-bold text-slate-500 shrink-0">Workspace</label>
                                <select
                                    value={selectedWorkspaceId}
                                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                                    className="h-8 px-3 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-lg text-[10px] font-bold text-blue-600 outline-none"
                                >
                                    <option value="">Mon Workspace Actuel</option>
                                    {workspaces.map((ws: any) => (
                                        <option key={ws.id} value={ws.id}>{ws.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col min-h-0 animate-fade-in pb-2">
                    {results.length > 0 ? (
                        <div className="flex-1 flex flex-col min-h-0 space-y-2">
                            {/* Barre de stats et tri */}
                            <div className="flex items-center justify-between bg-white dark:bg-slate-900 sticky top-0 z-[5] py-1">
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => {
                                            const selectableResults = results.filter(r => !r.alreadyInDb);
                                            const allSelectableSelected = selectableResults.length > 0 && selectableResults.every(r => selectedSiren.includes(r.siren));
                                            if (allSelectableSelected) {
                                                setSelectedSiren([]);
                                            } else {
                                                setSelectedSiren(selectableResults.map(r => r.siren));
                                            }
                                        }}
                                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 transition-all"
                                    >
                                        <Check size={12} /> Tout sélectionner
                                    </button>
                                    
                                    <div className="relative group">
                                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" size={12} />
                                        <input
                                            type="text"
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            placeholder="Filtrer..."
                                            className="h-8 pl-8 pr-3 w-48 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-lg text-[10px] outline-none focus:ring-2 focus:ring-primary-500/10 transition-all"
                                        />
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <select
                                        value={sortBy}
                                        onChange={(e) => setSortBy(e.target.value as any)}
                                        className="h-8 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-lg text-[10px] px-3 outline-none cursor-pointer font-bold text-slate-600 dark:text-slate-400"
                                    >
                                        <option value="phone">Trier par Téléphone ☎</option>
                                        <option value="name">Trier par Nom</option>
                                        <option value="rating">Trier par Note ★</option>
                                        <option value="date">Trier par Date</option>
                                    </select>
                                    <button
                                        onClick={() => setHideDuplicates(!hideDuplicates)}
                                        className={`h-8 px-3 rounded-lg text-[10px] font-bold transition-all border ${
                                            hideDuplicates 
                                            ? 'bg-orange-50 text-orange-600 border-orange-100' 
                                            : 'bg-white text-slate-500 border-slate-100 hover:bg-slate-50'
                                        }`}
                                    >
                                        {hideDuplicates ? 'Masquer doublons' : 'Masquer doublons'}
                                    </button>
                                </div>
                            </div>

                            {/* Liste des résultats V2.1 - Espace optimisé */}
                            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                                <div className="grid grid-cols-1 gap-3">
                                {visibleResults.map((company) => {
                                    const isSelected = selectedSiren.includes(company.siren);
                                    const isDuplicate = company.alreadyInDb;

                                    return (
                                        <div
                                            key={company.siren}
                                            onClick={() => !isDuplicate && toggleSelect(company.siren)}
                                            className={`group flex items-center gap-3 p-2.5 rounded-xl border transition-all duration-200 ${
                                                isDuplicate
                                                    ? 'bg-slate-50/50 dark:bg-slate-900/20 border-slate-100 dark:border-slate-800 opacity-60 grayscale cursor-not-allowed'
                                                    : isSelected
                                                        ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-900/50 shadow-sm ring-1 ring-blue-500/20 cursor-pointer'
                                                        : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md cursor-pointer'
                                            }`}
                                        >
                                            {/* Checkbox Icon */}
                                            <div className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all border-2 ${
                                                isDuplicate ? 'bg-slate-100 border-slate-200' :
                                                isSelected ? 'bg-blue-600 border-blue-600' : 
                                                'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 group-hover:border-primary-400'
                                            }`}>
                                                {isDuplicate ? <Zap size={10} className="text-slate-400" /> : 
                                                 isSelected ? <Check size={12} className="text-white" /> : null}
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                                                    <h5 className="text-[12px] font-bold text-slate-900 dark:text-white truncate max-w-[250px] leading-tight">{company.company}</h5>
                                                    <div className="flex items-center gap-1">
                                                        {isDuplicate && (<span className="text-[8px] font-black text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded uppercase">Doublon</span>)}
                                                        {company.isRge && (<span className="text-[8px] font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded uppercase flex items-center gap-1"><Award size={9} /> RGE</span>)}
                                                        {company.hasGoogleData && (<span className="text-[8px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded uppercase flex items-center gap-1"><Sparkles size={9} /> GMB</span>)}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3 text-[10px] text-slate-400 font-medium leading-none">
                                                    <span className="flex items-center gap-1"><MapPin size={10} className="text-slate-300" /> {company.city}</span>
                                                    <span className="flex items-center gap-1"><Building2 size={10} className="text-slate-300" /> {company.activitePrincipale}</span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                {company.rating && (
                                                    <div className="flex flex-col items-end mr-1">
                                                        <span className="text-[10px] font-black text-amber-500 flex items-center gap-0.5">★ {company.rating}</span>
                                                        <span className="text-[7px] text-slate-400 uppercase font-bold">{company.userRatingsTotal || 0} avis</span>
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-1">
                                                    {company.phone && (
                                                        <a href={`tel:${company.phone}`} onClick={e => e.stopPropagation()} className="w-7 h-7 flex items-center justify-center bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all" title={company.phone}><Phone size={12} /></a>
                                                    )}
                                                    {company.website && (
                                                        <a href={company.website} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="w-7 h-7 flex items-center justify-center bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Site Web"><Globe size={12} /></a>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {visibleResults.length === 0 && (
                                    <div className="py-20 text-center text-slate-400">
                                        <div className="text-sm font-bold">Aucun lead ne correspond à vos filtres</div>
                                        <div className="text-[11px] mt-1">Essayez de modifier votre recherche ou désactivez le filtre doublons.</div>
                                    </div>
                                )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="py-20 text-center bg-slate-50 dark:bg-slate-900/40 rounded-3xl border-2 border-dashed border-slate-100 dark:border-slate-800">
                            <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm text-slate-300">
                                <Search size={32} />
                            </div>
                            <h5 className="text-sm font-bold text-slate-700 dark:text-slate-300">Aucun résultat à afficher</h5>
                            <p className="text-xs text-slate-400 mt-1">Lancez une recherche dans l'onglet "Réglages" pour voir les leads ici.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    </div>
</Modal>
);
};
