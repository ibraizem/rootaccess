import React, { useMemo, useState } from 'react';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import { raApi, PhoneHit, ContactHit } from '../services/ra-api';
import { Phone } from 'lucide-react';
import {
  MapPin,
  Database,
  Check,
  X,
  Award,
  Loader2,
  Zap,
  ExternalLink,
  Search
} from 'lucide-react';
import apiService, { Lead } from '../services/api';
import { EditableField } from './ui/EditableField';
import { useToast } from './ui/Toast';
import { LeadTableService } from '../services/LeadTableService';

interface LeadDetailsSectionProps {
  lead: Lead;
  onUpdate?: (data: any) => Promise<void>;
  onEnrichUpdate?: (updatedLead: Lead) => void;
  columns?: any[];
  section?: 'contact' | 'company' | 'all';
}

const CONTACT_FIELD_KEYS = ['contactName', 'email', 'phone', 'siteWeb'];

export const LeadDetailsSection: React.FC<LeadDetailsSectionProps> = ({ lead, onUpdate, onEnrichUpdate, columns = [], section = 'all' }) => {
  const { success: toastSuccess, error: toastError } = useToast();

  // ── Enrichissement téléphone à la demande (Pages Blanches / PagesJaunes) ──
  const [enriching, setEnriching] = useState(false);
  const [enrichPhones, setEnrichPhones] = useState<PhoneHit[] | null>(null);
  const [enrichContacts, setEnrichContacts] = useState<ContactHit[]>([]);

  const handleEnrichPhone = async () => {
    const name = (lead.contactName || '').trim();
    const addr = (lead.address || getAddress() || '').toString().trim();
    if (!name) {
      toastError("Pas de nom de contact : impossible de chercher dans l'annuaire.");
      return;
    }
    try {
      setEnriching(true);
      setEnrichPhones(null);
      setEnrichContacts([]);
      const res = await raApi.leadsEnrichPhone({ name, address: addr || undefined, company: (lead.company || undefined) as any });
      const phones = res.phones || [];
      setEnrichPhones(phones);
      setEnrichContacts(res.contacts || []);
      if (phones.length === 0) {
        toastError('Aucun numéro trouvé dans les annuaires pour ce nom + adresse.');
        return;
      }
      // Sauvegarde auto du meilleur numéro confirmé si le lead n'a pas déjà un téléphone.
      const best = phones.find((p) => p.confirmed) || phones[0];
      if (best && !lead.phone && onUpdate) {
        await handleInternalSave('phone', best.number);
        toastSuccess(`Numéro enregistré : ${best.number}`);
      } else {
        toastSuccess(`${phones.length} numéro(s) trouvé(s).`);
      }
    } catch (e: any) {
      toastError(e?.response?.data?.message || e?.message || "Échec de l'enrichissement téléphone.");
    } finally {
      setEnriching(false);
    }
  };

  const handleInternalSave = async (field: string, newValue: string) => {
    if (!onUpdate) return;

    const updateData: any = {};
    const standardFields = [
      'contactName', 'email', 'company', 'phone', 'status', 'source', 'siren', 'siret', 'address', 'city', 'postalCode', 'department',
      'manager', 'activite', 'siteWeb', 'territoire', 'codeNafApe', 'dateCreationSirene', 'categorieEntreprise', 'gerant',
      'noteGoogle', 'nombreAvis', 'lienGoogleMaps', 'statutRge', 'typeQualification', 'qualiteArtisanale', 'conventionsCollectives'
    ];

    if (!standardFields.includes(field)) {
      updateData.customFields = {
        ...lead.customFields,
        [field]: newValue
      };
      
      // Synchronisation intelligente pour les sites web
      if (field === 'siteWeb' || field === 'website') {
        updateData.siteWeb = newValue;
        updateData.customFields = { ...lead.customFields, website: newValue };
      }
      
      // Synchronisation intelligente pour LinkedIn/GMB si besoin
      if (field === 'lienGoogleMaps' || field === 'gmbUrl') {
        updateData.lienGoogleMaps = newValue;
        updateData.gmbUrl = newValue;
      }
    } else {
      updateData[field] = newValue;
      
      // Si on modifie un champ standard qui a des reflets dans customFields
      if (field === 'siren' || field === 'siret') {
        updateData.customFields = {
          ...lead.customFields,
          [field]: newValue
        };
      }
    }

    await onUpdate(updateData);
  };

  const formatValue = (value: any): string => {
    if (value === null || value === undefined || value === '') return '-';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return value.toString();
    if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
    if (value instanceof Date) return value.toLocaleDateString('fr-FR');
    return String(value);
  };

  const getAddress = () => {
    if (!lead.customFields && !lead.enrichedData) return null;
    const address = lead.customFields?.address || lead.enrichedData?.address;
    if (!address) return null;
    if (typeof address === 'string') return address;
    if (typeof address === 'object') {
      const { street, city, postalCode, country } = address;
      return [street, postalCode, city, country].filter(Boolean).join(', ');
    }
    return null;
  };

  const address = getAddress();

  const fieldsToShow = useMemo(() => {
    const standardFields = [
      { key: 'contactName', label: 'Nom du Contact', type: 'text' },
      { key: 'company', label: 'Raison Sociale', type: 'text' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: 'Téléphone', type: 'text' },
      { key: 'siteWeb', label: 'Site Web', type: 'text' },
      { key: 'siren', label: 'SIREN', type: 'text' },
      { key: 'siret', label: 'SIRET', type: 'text' },
      { key: 'address', label: 'Adresse', type: 'text' },
      { key: 'city', label: 'Ville', type: 'text' },
      { key: 'postalCode', label: 'Code Postal', type: 'text' },
      { key: 'activite', label: 'Activités', type: 'text' },
      { key: 'codeNafApe', label: 'Code NAF / APE', type: 'text' },
      { key: 'dateCreationSirene', label: 'Date de Création (Sirene)', type: 'text' },
      { key: 'categorieEntreprise', label: 'Catégorie Entreprise', type: 'text' },
      { key: 'gerant', label: 'Gérant', type: 'text' },
      { key: 'noteGoogle', label: 'Note Google', type: 'text' },
      { key: 'nombreAvis', label: 'Nombre d\'avis', type: 'text' },
      { key: 'lienGoogleMaps', label: 'Lien Google Maps', type: 'text' },
      { key: 'manager', label: 'Manager', type: 'text' },
      { key: 'territoire', label: 'Territoire', type: 'text' },
      { key: 'statutRge', label: 'Statut RGE', type: 'text' },
      { key: 'typeQualification', label: 'Type Qualification', type: 'text' },
      { key: 'qualiteArtisanale', label: 'Qualité Artisanale', type: 'text' },
      { key: 'conventionsCollectives', label: 'Conventions Collectives', type: 'text' },
    ];

    // Ajouter les colonnes dynamiques visibles qui ne sont pas déjà dans standardFields
    const dynamicFields = (columns || [])
      .filter(col => col.visible && !standardFields.some(s => s.key === col.key))
      .map(col => ({
        key: col.key,
        label: col.label,
        type: 'text' as const,
        originalKey: col.originalKey
      }));

    const all = [...standardFields, ...dynamicFields];
    if (section === 'contact') return all.filter((f) => CONTACT_FIELD_KEYS.includes(f.key));
    if (section === 'company') return all.filter((f) => !CONTACT_FIELD_KEYS.includes(f.key));
    return all;
  }, [lead.customFields, columns, section]);

  const [isEnriching, setIsEnriching] = React.useState(false);
  const pollingRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  React.useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  const pollUntilEnriched = async (leadId: string, maxAttempts = 30) => {
    let attempts = 0;
    return new Promise<any>((resolve, reject) => {
      pollingRef.current = setInterval(async () => {
        attempts++;
        try {
          const fresh = await apiService.getLead(leadId);
          if (fresh.enrichmentStatus === 'COMPLETED') {
            if (pollingRef.current) clearInterval(pollingRef.current);
            pollingRef.current = null;
            if (onEnrichUpdate) onEnrichUpdate(fresh);
            resolve(fresh);
          } else if (fresh.enrichmentStatus === 'FAILED' || attempts >= maxAttempts) {
            if (pollingRef.current) clearInterval(pollingRef.current);
            pollingRef.current = null;
            if (fresh.enrichmentStatus === 'FAILED') {
              reject(new Error("L'enrichissement a échoué côté serveur."));
            } else {
              reject(new Error("Timeout : l'enrichissement n'a pas abouti dans le temps imparti."));
            }
          }
        } catch {
          if (attempts >= maxAttempts) {
            if (pollingRef.current) clearInterval(pollingRef.current);
            pollingRef.current = null;
            reject(new Error("Impossible de vérifier le statut de l'enrichissement."));
          }
        }
      }, 2000);
    });
  };

  const handleFullEnrich = async () => {
    setIsEnriching(true);
    try {
      const result = await apiService.enrichLeadFull(lead.id);
      if (!result.success) {
        toastError(result.message || "Impossible de démarrer l'enrichissement.");
        setIsEnriching(false);
        return;
      }
      toastSuccess("Recherche multi-sources en cours...");
      const freshLead = await pollUntilEnriched(lead.id);

      // Lire les stats depuis enrichedData.enrichmentStats
      const stats = (freshLead as any)?.enrichedData?.enrichmentStats;
      if (stats) {
        const lines: React.ReactNode[] = [];
        if (stats.filled?.length > 0) {
          lines.push(<div key="filled">✅ <strong>{stats.filled.length}</strong> champ(s) rempli(s) : {stats.filled.join(', ')}</div>);
        }
        if (stats.skipped?.length > 0) {
          lines.push(<div key="skipped">🔒 <strong>{stats.skipped.length}</strong> champ(s) déjà existant(s) (pas écrasés) : {stats.skipped.join(', ')}</div>);
        }
        if (stats.overwritten?.length > 0) {
          lines.push(<div key="overwritten">⚠️ <strong>{stats.overwritten.length}</strong> champ(s) écrasé(s) : {stats.overwritten.join(', ')}</div>);
        }
        if (stats.sources?.length > 0) {
          lines.push(<div key="sources">🌐 Sources : {stats.sources.join(', ')}</div>);
        }
        if (stats.scrapedDomains?.length > 0) {
          lines.push(<div key="pages">📄 Pages scrapées : {stats.scrapedDomains.join(', ')}</div>);
        }
        if (stats.solvencyAlert) {
          lines.push(<div key="solvency">🚨 Alerte solvabilité détectée !</div>);
        }
        if (lines.length === 0) {
          lines.push(<div key="none">Aucune nouvelle donnée trouvée.</div>);
        }
        toastSuccess(<div className="space-y-1"><div className="font-bold mb-1">Sourcing IA terminé</div>{lines}</div>);
      } else {
        toastSuccess("Sourcing IA terminé — données mises à jour.");
      }
    } catch (err: any) {
      console.error("Full enrichment error", err);
      toastError(err.response?.data?.message || err.message || "Échec de l'enrichissement IA.");
    } finally {
      setIsEnriching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Enrichissement téléphone à la demande (annuaire Pages Blanches / PagesJaunes) */}
      {section !== 'company' && <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <Phone size={16} className="text-blue-600" />
            Enrichir le numéro (Pages Blanches / PagesJaunes)
          </div>
          <button
            type="button"
            onClick={handleEnrichPhone}
            disabled={enriching || !lead.contactName}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5"
          >
            {enriching ? (
              <><Loader2 size={14} className="animate-spin" /> Recherche…</>
            ) : (
              <>Chercher le n°</>
            )}
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Recherche annuaire via <strong>nom + adresse</strong> (garde anti-homonyme nom+ville).
          {!lead.contactName && ' Renseignez d’abord le nom du contact.'}
        </p>
        {enrichPhones && enrichPhones.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {enrichPhones.map((p, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <a href={`tel:${p.number}`} className="font-mono font-semibold text-blue-700 dark:text-blue-300">{p.number}</a>
                <Badge variant="outline">{p.source}</Badge>
                <Badge variant={p.confirmed ? 'default' : 'secondary'}>{p.confirmed ? 'confirmé' : 'non confirmé'}</Badge>
                <span className="text-xs text-slate-400">{Math.round((p.confidence || 0) * 100)}%</span>
                {onUpdate && (
                  <button type="button" onClick={() => handleInternalSave('phone', p.number)} className="ml-auto text-xs text-blue-600 hover:underline">
                    Enregistrer
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {enrichPhones && enrichPhones.length === 0 && (
          <p className="text-xs text-slate-400">Aucun numéro trouvé pour ce nom + adresse.</p>
        )}
        {enrichContacts.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-blue-200 dark:border-blue-800 pt-2 mt-1">
            {enrichContacts.map((c, i) => (
              <div key={i} className="text-sm flex flex-wrap items-center gap-2">
                <span className="font-semibold">{[c.prenom, c.nom].filter(Boolean).join(' ') || c.societe}</span>
                {c.fonction && <Badge variant="secondary">{c.fonction}</Badge>}
                {c.email && (
                  <>
                    <a href={`mailto:${c.email}`} className="text-blue-700 dark:text-blue-300 underline">{c.email}</a>
                    {onUpdate && <button type="button" onClick={() => handleInternalSave('email', c.email!)} className="text-xs text-blue-600 hover:underline">enregistrer email</button>}
                  </>
                )}
                <span className="text-xs text-slate-400">{c.source_file}</span>
              </div>
            ))}
          </div>
        )}
      </div>}

      {section === 'all' && (lead.solvencyStatus === 'RED_FLAG' || lead.solvencyStatus === 'CLOSED') && (
        <div className="animate-pulse bg-rose-50 dark:bg-rose-900/20 border-2 border-rose-500 rounded-xl p-4 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-rose-500 flex items-center justify-center text-white shrink-0 shadow-lg shadow-rose-500/50">
            <X size={24} strokeWidth={3} />
          </div>
          <div>
            <h4 className="text-rose-600 dark:text-rose-400 font-black text-sm uppercase tracking-tighter">
              Alerte Vigilance Critique
            </h4>
            <p className="text-rose-900 dark:text-rose-200 text-xs font-bold leading-tight">
              {lead.solvencyStatus === 'RED_FLAG' 
                ? `Entreprise en difficulté financière : ${lead.customFields?.procédures_collectives?.[0]?.type_procedure || 'Procédure Collective'} en cours.`
                : 'Établissement déclaré FERMÉ administrativement.'}
            </p>
          </div>
        </div>
      )}

      {section !== 'company' && address && (
        <Card className="border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <MapPin size={14} className="text-primary-600" />
              Adresse Normalisée
            </h3>
            {lead.latitude && lead.longitude && (
              <a 
                href={`https://www.google.com/maps/search/?api=1&query=${lead.latitude},${lead.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1"
              >
                Voir sur Maps
              </a>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-slate-900 dark:text-white font-bold text-xs">{address}</p>
            {lead.latitude && lead.longitude && (
              <p className="text-[9px] text-slate-400 font-mono">GPS: {lead.latitude.toFixed(6)}, {lead.longitude.toFixed(6)}</p>
            )}
          </div>
        </Card>
      )}

      <Card className="border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Database size={14} className="text-primary-600" />
            {section === 'contact' ? 'Coordonnées' : 'Informations détaillées'}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {section !== 'contact' && <button
              onClick={handleFullEnrich}
              disabled={isEnriching}
              title="Enrichissement IA complet multi-sources"
              className={`text-[9px] font-black uppercase px-2 py-1 rounded flex items-center gap-1.5 transition-all shadow-sm ${
                isEnriching 
                ? 'bg-primary-50 text-primary-600 border border-primary-200 dark:bg-primary-900/20 dark:border-primary-800' 
                : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white active:scale-95'
              }`}
            >
              {isEnriching ? (
                <>
                  <Loader2 size={10} className="animate-spin" />
                  <span>Enrichissement IA...</span>
                </>
              ) : (
                <>
                  <Zap size={10} className="animate-pulse" />
                  <span>Sourcing IA</span>
                </>
              )}
            </button>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {fieldsToShow.map((col: any) => {
            const value = LeadTableService.getCellValue(lead, col.key, col.originalKey);
            
            // Fallback depuis enrichedData si la colonne SQL est vide
            let displayValue = value;
            const isEmpty = (v: any) => v === undefined || v === null || v === '' || v === '-';
            const ed = (lead as any).enrichedData;
            const e = typeof ed === 'object' && ed ? ed : {};
            if (col.key === 'siteWeb') {
              if (isEmpty(value)) displayValue = LeadTableService.getCellValue(lead, 'website') || "";
            } else if (col.key === 'lienGoogleMaps') {
              if (isEmpty(value)) displayValue = lead.gmbUrl || e?.maps?.mapsUrl || e?.google?.mapsUrl || "";
            } else if (col.key === 'noteGoogle') {
              if (isEmpty(value)) displayValue = e?.maps?.rating != null ? String(e.maps.rating) : e?.google?.rating != null ? String(e.google.rating) : "";
            } else if (col.key === 'nombreAvis') {
              if (isEmpty(value)) displayValue = e?.maps?.reviewCount != null ? String(e.maps.reviewCount) : e?.google?.userRatingCount != null ? String(e.google.userRatingCount) : "";
            } else if (col.key === 'typeQualification') {
              if (isEmpty(value)) displayValue = e?.sirene?.complements?.rge ? 'RGE' : e?.sirene?.complements?.qualification_artisan || "";
            } else if (col.key === 'qualiteArtisanale') {
              if (isEmpty(value)) displayValue = e?.sirene?.complements?.qualification_artisan || lead.artisanStatus || "";
            } else if (col.key === 'conventionsCollectives') {
              if (isEmpty(value) && e?.sirene?.conventions_collectives) {
                displayValue = e.sirene.conventions_collectives.map((c: any) => `${c.idcc} - ${c.titre}`).join(' | ');
              }
            } else if (col.key === 'statutRge') {
              if (isEmpty(value)) displayValue = e?.sirene?.complements?.rge ? 'OUI' : 'NON';
            }

            const isLink = (col.key === 'siteWeb' || col.key === 'lienGoogleMaps') && displayValue && displayValue !== '-';
            
            return (
              <div key={col.key} className="relative group min-w-0">
                <EditableField
                  label={
                    <div className="flex items-center gap-2">
                      {col.label}
                      {col.key === 'company' && lead.customFields?.isSireneConfirmed && (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-full text-[8px] font-black uppercase tracking-tighter border border-emerald-200 dark:border-emerald-800/50">
                          <Check size={8} strokeWidth={4} />
                          Confirmé
                        </div>
                      )}
                    </div>
                  }
                  value={formatValue(displayValue)}
                  field={col.key}
                  onSave={handleInternalSave}
                  type={col.type}
                />
                {isLink && (
                  <a 
                    href={String(displayValue).startsWith('http') ? String(displayValue) : `https://${String(displayValue)}`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="absolute right-2 top-2 p-1 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {section !== 'contact' && <Card className="border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Check size={14} className="text-primary-600" />
            Vérification Artisanat & RGE
          </h3>
          {lead.isRge && (
            <Badge className="bg-emerald-600 text-white border-none text-[9px] font-black uppercase"> Artisan RGE </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Statut RGE</span>
            <div className="flex items-center gap-2">
              {lead.isRge ? (
                <>
                  <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Qualifié / Certifié</span>
                </>
              ) : (
                <>
                  <div className="w-2 h-2 rounded-full bg-slate-200"></div>
                  <span className="text-xs font-bold text-slate-500">Non certifié</span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Type de Qualification</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {lead.typeQualification || lead.activite || (lead.isRge ? 'RGE / Qualification' : '-')}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Qualité Artisanale</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {lead.qualiteArtisanale || lead.artisanStatus || 'Non renseigné'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Conventions Collectives (IDCC)</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white break-words">
              {lead.conventionsCollectives || '-'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Date de Création (Lead)</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString('fr-FR') : 'N/A'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Dernière MàJ</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {lead.updatedAt ? new Date(lead.updatedAt).toLocaleDateString('fr-FR') : 'N/A'}
            </p>
          </div>
        </div>
      </Card>}

    </div>
  );
};