import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Lead } from '../../services/api';
import api from '../../services/api';
import { 
    Building2, 
    ShieldAlert, 
    Calendar, 
    Users, 
    CheckCircle, 
    AlertTriangle,
    RefreshCw,
    Search,
    Clock,
    FileText,
    Info,
    Activity
} from 'lucide-react';
import { format, differenceInMonths, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useToast } from '../ui/Toast';

interface CompanyFileDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead | null;
    onUpdate?: () => void;
}

export const CompanyFileDrawer: React.FC<CompanyFileDrawerProps> = ({
    isOpen,
    onClose,
    lead,
    onUpdate
}) => {
    const { success, error: toastError } = useToast();
    const [loading, setLoading] = useState(false);
    const [localLead, setLocalLead] = useState<Lead | null>(lead);

    useEffect(() => {
        setLocalLead(lead);
    }, [lead]);

    const handleRefresh = async () => {
        if (!localLead) return;
        setLoading(true);
        try {
            const result = await api.enrichLeadLocal(localLead.id);
            if (result.success && result.lead) {
               setLocalLead(result.lead);
               if (onUpdate) onUpdate();
               success('Données Sirene actualisées avec succès');
            } else {
               toastError(result.message || 'Erreur lors de l\'actualisation des données Sirene');
            }
        } catch (error: any) {
            console.error('Error refreshing Sirene data:', error);
            toastError(error?.response?.data?.message || 'Erreur lors de l\'actualisation des données Sirene');
        } finally {
            setLoading(false);
        }
    };

    if (!localLead) return null;

    // Le backend de Devlink place les résultats bruts Sirene dans enrichedData.sirene
    const sireneData = localLead.enrichedData?.sirene || localLead.enrichedData || {};
    
    const rawDateCreation = localLead.dateCreationSirene || sireneData.date_creation;
    const creationDate = rawDateCreation ? parseISO(rawDateCreation) : null;
    const monthsSinceCreation = creationDate ? differenceInMonths(new Date(), creationDate) : null;
    const isYoungCompany = monthsSinceCreation !== null && monthsSinceCreation < 12;

    // Le backend remplit formellement ces colonnes pour la base
    const nafCode = localLead.codeNafApe || sireneData.activite_principale_unite_legale || 'Non renseigné';
    const nafLabel = localLead.activite || '';
    
    // API Recherche Entreprises (Data.gouv) utilise etatAdministratifUniteLegale (A = Actif, C = Cessée)
    const activeState = sireneData.etat_administratif === 'A' || sireneData.unite_legale?.etat_administratif === 'A' ? 'Actif' :
                        sireneData.etat_administratif === 'C' || sireneData.unite_legale?.etat_administratif === 'C' ? 'Cessée/Radiée' : 'Inconnu';
    const solvency = activeState;
    const procedures = sireneData.complements?.procedures_collectives || sireneData.procedures_collectives_existantes ? 'OUI' : 'NON';
    
    const conventions = localLead.conventionsCollectives ? [{ titre: localLead.conventionsCollectives }] : (sireneData.conventions_collectives || []);
    
    const dirigeants = localLead.gerant ? [{ prenom: localLead.gerant, nom: '', qualite: 'Gérant / Dirigeant' }] : (sireneData.dirigeants || []);

    const category = sireneData.categorie_entreprise || sireneData.unite_legale?.categorie_entreprise || 'Non catégorisée';
    const trancheEffectif = sireneData.tranche_effectif_salarie_unite_legale || sireneData.unite_legale?.tranche_effectif_salarie_unite_legale;
    let textEffectif = 'Inconnu';
    if (trancheEffectif === 'NN' || trancheEffectif === '00') textEffectif = '0 salarié';
    else if (trancheEffectif === '01') textEffectif = '1 à 2 salariés';
    else if (trancheEffectif === '02') textEffectif = '3 à 5 salariés';
    else if (trancheEffectif === '03') textEffectif = '6 à 9 salariés';
    else if (trancheEffectif === '11') textEffectif = '10 à 19 salariés';
    else if (trancheEffectif === '12') textEffectif = '20 à 49 salariés';
    else if (trancheEffectif) textEffectif = `Code INSEE: ${trancheEffectif}`;

    const numTva = localLead.siren && localLead.siren.length === 9 && !isNaN(Number(localLead.siren)) 
        ? `FR${((12 + 3 * (parseInt(localLead.siren, 10) % 97)) % 97).toString().padStart(2, '0')} ${localLead.siren.match(/.{1,3}/g)?.join(' ')}` 
        : 'N/A';
    
    const siegeAddress = localLead.address 
        ? `${localLead.address}, ${localLead.postalCode || ''} ${localLead.city || ''}` 
        : (sireneData.siege?.adresse || 'Non renseignée');

    return (
        <Drawer 
            isOpen={isOpen} 
            onClose={onClose} 
            title={`Fiche Entreprise : ${localLead.company}`} 
            width="max-w-md"
        >
            <div className="space-y-6">
                {/* Header with quick status */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-blue-600">
                            <Building2 size={24} />
                        </div>
                        <div>
                            <h2 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                                {localLead.company}
                            </h2>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                                SIREN: {localLead.siren || 'Non renseigné'}
                            </p>
                        </div>
                    </div>
                    <Button 
                        size="sm" 
                        variant="outline" 
                        onClick={handleRefresh}
                        isLoading={loading}
                        className="h-8 w-8 p-0"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                    </Button>
                </div>

                {/* Alerts / Warnings */}
                {isYoungCompany && (
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 rounded-xl flex gap-3">
                        <AlertTriangle className="text-amber-500 shrink-0" size={20} />
                        <div>
                            <p className="text-xs font-black text-amber-900 dark:text-amber-200 uppercase tracking-tight">Entreprise de moins de 1 an</p>
                            <p className="text-[10px] text-amber-700 dark:text-amber-400 font-bold leading-tight mt-1">
                                Ancienneté : {monthsSinceCreation} mois. Ce dossier doit être évalué avec une rigueur accrue conformément aux standards mesdépanneurs.fr.
                            </p>
                        </div>
                    </div>
                )}

                {procedures === 'OUI' && (
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 rounded-xl flex gap-3">
                        <ShieldAlert className="text-red-500 shrink-0" size={20} />
                        <div>
                            <p className="text-xs font-black text-red-900 dark:text-red-200 uppercase tracking-tight">Procédures Collectives Détectées</p>
                            <p className="text-[10px] text-red-700 dark:text-red-400 font-bold leading-tight mt-1">
                                L'entreprise présente des antécédents ou des procédures en cours. Vigilance maximale sur la pérennité du prestataire.
                            </p>
                        </div>
                    </div>
                )}

                {/* Main Data Points */}
                <div className="grid grid-cols-1 gap-4">
                    {/* Code NAF */}
                    <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Search size={14} className="text-blue-600" />
                            Activité (Code NAF / APE)
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-lg font-black text-blue-600">{nafCode}</span>
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">
                                {nafLabel}
                            </span>
                        </div>
                        <p className="text-[9px] text-slate-400 font-bold mt-2 italic leading-tight">
                            Indispensable pour le filtrage automatique des métiers.
                        </p>
                    </Card>

                    {/* État de santé */}
                    <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-2 mb-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Activity size={14} className="text-blue-600" />
                            État de santé & Solvabilité
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Statut RCS</span>
                                <div className={cn(
                                    "px-2 py-1 rounded text-[10px] font-black uppercase tracking-tight border",
                                    solvency.includes('Radié') || solvency.includes('Liquidation')
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-green-50 text-green-700 border-green-200'
                                )}>
                                    {solvency}
                                </div>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Procédures collectives</span>
                                <div className={cn(
                                    "px-2 py-1 rounded text-[10px] font-black uppercase tracking-tight border",
                                    procedures === 'OUI'
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-green-50 text-green-700 border-green-200'
                                )}>
                                    {procedures}
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* Création & Convention */}
                    <div className="grid grid-cols-2 gap-4">
                        <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                <Calendar size={14} className="text-blue-600" />
                                Création
                            </div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">
                                {creationDate ? format(creationDate, 'dd/MM/yyyy') : 'N/A'}
                            </div>
                            <p className="text-[9px] text-slate-500 font-bold mt-1">
                                Ancienneté : {monthsSinceCreation !== null ? `${monthsSinceCreation} mois` : 'N/A'}
                            </p>
                        </Card>
                        <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                <FileText size={14} className="text-blue-600" />
                                Convention (IDCC)
                            </div>
                            <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {conventions[0]?.num || 'N/A'}
                            </div>
                            <p className="text-[9px] text-slate-500 font-bold mt-1 truncate">
                                {conventions[0]?.nom || 'Non spécifiée'}
                            </p>
                        </Card>
                    </div>

                    {/* Structure & Coordonnées */}
                    <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-2 mb-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Building2 size={14} className="text-blue-600" />
                            Structure & Coordonnées
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Numéro de TVA</span>
                                <span className="text-xs font-mono font-black text-slate-900 dark:text-white px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{numTva}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Catégorie</span>
                                <div className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest border border-slate-200 dark:border-slate-700">
                                    {category}
                                </div>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Effectifs connus</span>
                                <span className="text-xs font-bold text-slate-900 dark:text-white">{textEffectif}</span>
                            </div>
                            <div className="flex flex-col gap-1.5 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-[11px] font-bold text-slate-500 uppercase">Siège Social Géographique</span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white leading-tight uppercase relative left-0.5">{siegeAddress}</span>
                            </div>
                        </div>
                    </Card>

                    {/* Dirigeants */}
                    <Card className="p-4 border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-2 mb-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <Users size={14} className="text-blue-600" />
                            Gouvernance / Dirigeants
                        </div>
                        <div className="space-y-2">
                            {dirigeants.length > 0 ? dirigeants.slice(0, 2).map((d: any, idx: number) => (
                                <div key={idx} className="flex flex-col border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0">
                                    <span className="text-sm font-black text-slate-900 dark:text-white">
                                        {d.prenom} {d.nom}
                                    </span>
                                    <span className="text-[10px] font-bold text-blue-600 uppercase tracking-tight">
                                        {d.qualite || 'Dirigeant'}
                                    </span>
                                </div>
                            )) : (
                                <p className="text-xs text-slate-500 font-bold italic">Aucun dirigeant listé</p>
                            )}
                        </div>
                    </Card>
                </div>

                {/* Footer Info */}
                <div className="flex items-center gap-2 p-3 bg-blue-50/50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/30">
                    <Info size={14} className="text-blue-600 shrink-0" />
                    <p className="text-[9px] text-blue-700 dark:text-blue-400 font-bold leading-tight">
                        Données synchronisées via l'API Sirene / Data.gouv. Dernière mise à jour le {localLead.updatedAt ? format(new Date(localLead.updatedAt), 'dd/MM/yyyy HH:mm', { locale: fr }) : 'N/A'}.
                    </p>
                </div>
            </div>
        </Drawer>
    );
};

// Helper function for classNames
function cn(...classes: any[]) {
    return classes.filter(Boolean).join(' ');
}

interface Activity {
    type: string;
}
