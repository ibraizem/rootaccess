import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Lead, GoogleCandidate } from '../services/api';
import apiService from '../services/api';
import { useToast } from './ui/Toast';
import {
    MapPin, Star, ExternalLink, Phone, Globe,
    ShieldCheck, ShieldAlert, Shield,
    UserPlus, Loader2, X, Check
} from 'lucide-react';

interface GooglePlacesConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead;
    candidates: GoogleCandidate[];
    onSuccess: (updatedLead: Lead) => void;
}

export const GooglePlacesConfirmModal: React.FC<GooglePlacesConfirmModalProps> = ({
    isOpen,
    onClose,
    lead,
    candidates,
    onSuccess,
}) => {
    const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(
        candidates.length > 0 ? candidates[0].placeId : null
    );
    const [isApplying, setIsApplying] = useState(false);
    // placeId du candidat dont la confirmation "nouveau lead" est ouverte
    const [confirmingNewLead, setConfirmingNewLead] = useState<string | null>(null);
    const [isCreatingLead, setIsCreatingLead] = useState(false);
    const { success: toastSuccess, error: toastError } = useToast();

    const handleApply = async () => {
        if (!selectedPlaceId) { onClose(); return; }
        setIsApplying(true);
        try {
            const response = await apiService.applyGoogleCandidate(lead.id, selectedPlaceId);
            if (response.success && response.lead) {
                toastSuccess('Fiche Google Maps associée avec succès !');
                onSuccess(response.lead);
            } else {
                toastError(response.message || "Erreur lors de l'association.");
            }
        } catch (err: any) {
            toastError(err.response?.data?.message || "Erreur technique lors de l'association.");
        } finally {
            setIsApplying(false);
        }
    };

    const handleCreateLead = async (candidate: GoogleCandidate) => {
        setIsCreatingLead(true);
        try {
            const result = await apiService.createLeadFromGoogleCandidate(lead.id, candidate.placeId);
            if (!result.success) {
                toastError(result.message || "Erreur lors de la création du lead.");
                return;
            }
            toastSuccess(
                <div className="flex flex-col gap-0.5">
                    <span className="font-bold">Lead créé !</span>
                    <span className="text-[10px] opacity-80">{candidate.name} ajouté et enrichi avec les données Google.</span>
                </div>
            );
            setConfirmingNewLead(null);
        } catch (err: any) {
            toastError(err.response?.data?.message || "Erreur lors de la création du lead.");
        } finally {
            setIsCreatingLead(false);
        }
    };

    const getConfidenceBadge = (confidence: number) => {
        if (confidence >= 70) return (
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                <ShieldCheck size={10} />{confidence}% — Forte
            </span>
        );
        if (confidence >= 45) return (
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                <Shield size={10} />{confidence}% — Moyenne
            </span>
        );
        return (
            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                <ShieldAlert size={10} />{confidence}% — Faible
            </span>
        );
    };

    const renderStars = (rating: number) => {
        const full = Math.floor(rating);
        const half = rating - full >= 0.5;
        return (
            <span className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={12} className={
                        i < full ? 'text-amber-400 fill-amber-400'
                            : i === full && half ? 'text-amber-400 fill-amber-200'
                                : 'text-slate-300 dark:text-slate-600'
                    } />
                ))}
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 ml-1">{rating.toFixed(1)}</span>
            </span>
        );
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Confirmer la fiche Google Maps" maxWidth="max-w-xl">
            <div className="space-y-4">

                {/* Données de référence du lead pour comparaison */}
                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 space-y-1">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Données du lead (référence)</p>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{lead.company}</p>
                    {(lead.address || lead.postalCode || lead.city) && (
                        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <MapPin size={12} className="shrink-0 text-slate-400" />
                            {[lead.address, lead.postalCode, lead.city].filter(Boolean).join(', ')}
                        </p>
                    )}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sélectionnez la fiche correspondante ci-dessous. Les autres peuvent être sauvegardées comme nouveaux leads.
                </p>

                <div className="space-y-3">
                    {candidates.map((candidate) => {
                        const isSelected = selectedPlaceId === candidate.placeId;
                        const isConfirming = confirmingNewLead === candidate.placeId;

                        return (
                            <div
                                key={candidate.placeId}
                                className={`rounded-xl border-2 transition-all ${isSelected
                                    ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-900/10'
                                    : 'border-slate-200 dark:border-slate-700'
                                    }`}
                            >
                                {/* Ligne principale */}
                                <div className="flex gap-3 p-4">
                                    <label className="cursor-pointer mt-0.5 shrink-0">
                                        <input
                                            type="radio"
                                            name="googleCandidate"
                                            value={candidate.placeId}
                                            checked={isSelected}
                                            onChange={() => { setSelectedPlaceId(candidate.placeId); setConfirmingNewLead(null); }}
                                            className="accent-primary-600"
                                        />
                                    </label>

                                    <div className="flex-1 min-w-0 space-y-1.5">
                                        <div className="flex items-start justify-between gap-2 flex-wrap">
                                            <span className="font-bold text-sm text-slate-900 dark:text-white leading-tight">{candidate.name}</span>
                                            {getConfidenceBadge(candidate.confidence)}
                                        </div>

                                        <div className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                            <MapPin size={12} className="shrink-0 mt-0.5 text-slate-400" />
                                            <span>{candidate.formattedAddress}</span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3">
                                            {candidate.rating > 0 && (
                                                <div className="flex items-center gap-1">
                                                    {renderStars(candidate.rating)}
                                                    <span className="text-[10px] text-slate-400">({candidate.reviewCount} avis)</span>
                                                </div>
                                            )}
                                            {candidate.phone && (
                                                <span className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                                    <Phone size={10} />{candidate.phone}
                                                </span>
                                            )}
                                            {candidate.website && (
                                                <span className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                                                    <Globe size={10} />{candidate.website.replace(/^https?:\/\//, '')}
                                                </span>
                                            )}
                                            {candidate.mapsUrl && (
                                                <a
                                                    href={candidate.mapsUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-1 text-[10px] font-bold text-primary-600 hover:underline"
                                                >
                                                    <ExternalLink size={10} />Voir sur Maps
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    {/* Bouton "Nouveau lead" / Fermer confirmation */}
                                    {!isConfirming ? (
                                        <button
                                            type="button"
                                            onClick={() => setConfirmingNewLead(candidate.placeId)}
                                            title="Créer un nouveau lead depuis cette fiche"
                                            className="shrink-0 self-start flex items-center gap-1.5 text-[9px] font-black uppercase px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 dark:hover:text-emerald-400 transition-all"
                                        >
                                            <UserPlus size={12} />
                                            Nouveau lead
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setConfirmingNewLead(null)}
                                            disabled={isCreatingLead}
                                            className="shrink-0 self-start p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                {/* Bandeau de confirmation "nouveau lead" */}
                                {isConfirming && (
                                    <div className="px-4 pb-4">
                                        <div className="flex items-center justify-between gap-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2.5">
                                            <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium leading-tight">
                                                Créer <span className="font-black">{candidate.name}</span> comme nouveau lead dans la même campagne ?
                                            </p>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmingNewLead(null)}
                                                    disabled={isCreatingLead}
                                                    className="text-[10px] font-bold text-slate-500 hover:text-slate-700 px-2 py-1 rounded transition-colors"
                                                >
                                                    Non
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCreateLead(candidate)}
                                                    disabled={isCreatingLead}
                                                    className="flex items-center gap-1.5 text-[10px] font-black uppercase px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors"
                                                >
                                                    {isCreatingLead
                                                        ? <><Loader2 size={11} className="animate-spin" />Création...</>
                                                        : <><Check size={11} />Oui, créer</>
                                                    }
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Option aucune correspondance */}
                    <label className={`flex gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                        selectedPlaceId === null
                            ? 'border-slate-500 bg-slate-50 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                    >
                        <input
                            type="radio"
                            name="googleCandidate"
                            value="none"
                            checked={selectedPlaceId === null}
                            onChange={() => { setSelectedPlaceId(null); setConfirmingNewLead(null); }}
                            className="mt-1 accent-slate-600 shrink-0"
                        />
                        <div className="flex-1">
                            <span className="font-bold text-sm text-slate-600 dark:text-slate-400">Aucune de ces propositions</span>
                            <p className="text-[10px] text-slate-400 mt-0.5">Fermer sans associer de fiche Google.</p>
                        </div>
                    </label>
                </div>

                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Button variant="outline" onClick={onClose} disabled={isApplying}>
                        Annuler
                    </Button>
                    <Button
                        onClick={handleApply}
                        disabled={isApplying}
                        className="bg-primary-600 hover:bg-primary-700 text-white"
                    >
                        {isApplying ? 'Association...' : selectedPlaceId ? 'Associer cette fiche' : 'Fermer'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
