import React, { useState } from 'react';
import { Sparkles, Loader2, X, Check, Save } from 'lucide-react';
import api from '../../services/api';

interface CopilotSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    selectedLeadsData?: any[];
    onEnrichSuccess?: (updatedLead: any) => void;
}

export const CopilotSidebar: React.FC<CopilotSidebarProps> = ({
    isOpen,
    onClose,
    selectedLeadsData = [],
    onEnrichSuccess
}) => {
    const [enrichingIds, setEnrichingIds] = useState<Record<string, boolean>>({});
    const [enrichmentData, setEnrichmentData] = useState<Record<string, any>>({});

    const handleEnrich = async (leadId: string) => {
        setEnrichingIds(prev => ({ ...prev, [leadId]: true }));
        try {
            const result = await api.enrichLead(leadId);
            setEnrichmentData(prev => ({ ...prev, [leadId]: result.data }));
        } catch (error) {
            console.error("Erreur lors de l'enrichissement", error);
        } finally {
            setEnrichingIds(prev => ({ ...prev, [leadId]: false }));
        }
    };

    const handleSave = async (leadId: string) => {
        const dataToSave = enrichmentData[leadId];
        if (!dataToSave) return;

        try {
            const lead = selectedLeadsData.find(l => l.id === leadId);
            const updatedCustomFields = {
                ...(lead?.customFields || {}),
            };

            // Mapping des données extraites vers les champs standard ou custom
            const updatePayload: any = {
                customFields: updatedCustomFields
            };

            if (dataToSave.siret) updatedCustomFields.siret = dataToSave.siret;
            if (dataToSave.dirigeant) updatedCustomFields.dirigeant = dataToSave.dirigeant;
            if (dataToSave.chiffreAffaires) updatedCustomFields.chiffreAffaires = dataToSave.chiffreAffaires;
            if (dataToSave.siteWeb) updatedCustomFields.siteWeb = dataToSave.siteWeb;

            if (dataToSave.telephone && !lead?.phone) updatePayload.phone = dataToSave.telephone;
            if (dataToSave.email && !lead?.email) updatePayload.email = dataToSave.email;

            await api.updateLead(leadId, updatePayload);
            if (onEnrichSuccess) onEnrichSuccess(leadId);

            // Retirer des données après sauvegarde
            setEnrichmentData(prev => {
                const copy = { ...prev };
                delete copy[leadId];
                return copy;
            });
        } catch (error) {
            console.error("Erreur lors de la sauvegarde", error);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed right-0 top-0 h-full w-[400px] bg-white dark:bg-slate-900 shadow-2xl z-50 flex flex-col border-l border-slate-200 dark:border-slate-800 transition-transform duration-300">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-primary-600 text-white">
                <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5" />
                    <h2 className="font-semibold">Enrichissement IA</h2>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-primary-700 rounded-md transition-colors">
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {selectedLeadsData.length === 0 ? (
                    <div className="text-center text-slate-500 py-10 text-sm">
                        Aucun lead sélectionné. Veuillez sélectionner jusqu'à 3 leads.
                    </div>
                ) : (
                    selectedLeadsData.map((lead) => {
                        const isEnriching = enrichingIds[lead.id];
                        const enrichedData = enrichmentData[lead.id];

                        return (
                            <div key={lead.id} className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3">
                                <div>
                                    <h3 className="font-medium text-slate-900 dark:text-white text-sm">{lead.company || lead.contactName}</h3>
                                    <p className="text-xs text-slate-500 line-clamp-1">{lead.email}</p>
                                </div>

                                {!enrichedData ? (
                                    <button
                                        onClick={() => handleEnrich(lead.id)}
                                        disabled={isEnriching}
                                        className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary-50 hover:bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:hover:bg-primary-900/50 dark:text-primary-400 rounded-md text-xs font-medium transition-colors disabled:opacity-50"
                                    >
                                        {isEnriching ? (
                                            <><Loader2 className="w-4 h-4 animate-spin" /> Recherche en cours...</>
                                        ) : (
                                            <><Sparkles className="w-4 h-4" /> Lancer l'enrichissement</>
                                        )}
                                    </button>
                                ) : (
                                    <div className="space-y-3 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            {enrichedData.siret && (
                                                <div className="col-span-2">
                                                    <span className="text-slate-400 block mb-0.5">SIRET / SIREN</span>
                                                    <span className="text-slate-900 dark:text-slate-200 font-medium">{enrichedData.siret}</span>
                                                </div>
                                            )}
                                            {enrichedData.dirigeant && (
                                                <div className="col-span-2">
                                                    <span className="text-slate-400 block mb-0.5">Dirigeant</span>
                                                    <span className="text-slate-900 dark:text-slate-200 font-medium">{enrichedData.dirigeant}</span>
                                                </div>
                                            )}
                                            {enrichedData.telephone && (
                                                <div>
                                                    <span className="text-slate-400 block mb-0.5">Téléphone</span>
                                                    <span className="text-slate-900 dark:text-slate-200 font-medium">{enrichedData.telephone}</span>
                                                </div>
                                            )}
                                            {enrichedData.siteWeb && (
                                                <div>
                                                    <span className="text-slate-400 block mb-0.5">Site Web</span>
                                                    <span className="text-slate-900 dark:text-slate-200 font-medium truncate block" title={enrichedData.siteWeb}>{enrichedData.siteWeb}</span>
                                                </div>
                                            )}
                                            {enrichedData.chiffreAffaires && (
                                                <div className="col-span-2">
                                                    <span className="text-slate-400 block mb-0.5">Chiffre d'affaires</span>
                                                    <span className="text-slate-900 dark:text-slate-200 font-medium">{enrichedData.chiffreAffaires}</span>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            onClick={() => handleSave(lead.id)}
                                            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 dark:bg-green-900/30 dark:hover:bg-green-900/50 dark:text-green-400 rounded-md text-xs font-medium transition-colors"
                                        >
                                            <Save className="w-4 h-4" /> Enregistrer sur la fiche
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
            {selectedLeadsData.length > 0 && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-500 text-center">
                    Généré par RootAccess APIs et Granite
                </div>
            )}
        </div>
    );
};

export default CopilotSidebar;
