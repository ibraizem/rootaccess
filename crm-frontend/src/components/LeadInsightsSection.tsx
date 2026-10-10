import React from 'react';
import { Card } from './ui/Card';
import { Lead } from '../services/api';
import {
  Building2,
  MapPin,
  Phone,
  Globe,
  Star,
  MessageCircle,
  Calendar,
  ExternalLink,
  ShieldCheck,
  User,
  Zap,
  Badge,
  Brain,
  Camera,
  Loader2
} from 'lucide-react';

interface LeadInsightsSectionProps {
  lead: Lead;
}

export const LeadInsightsSection: React.FC<LeadInsightsSectionProps> = ({ lead }) => {
  // Parsing de enrichedData s'il s'agit d'une chaîne (sécurité Prisma/API)
  let enriched = lead.enrichedData;
  if (typeof enriched === 'string' && enriched !== '') {
    try {
      enriched = JSON.parse(enriched);
    } catch (e) {
      console.error("Failed to parse enrichedData", e);
    }
  }

  const sireneData = enriched?.sirene;
  const googleData = enriched?.google || enriched?.maps;
  const photos = enriched?.photos || googleData?.photos || [];
  const reviews = enriched?.reviews || googleData?.reviews || [];
  const aiSummary = enriched?.summary || googleData?.summary || lead.customFields?.description || enriched?.webScraped?.description || "";

  // Fallback : si l'objet enrichedData est vide mais que les champs racines sont là
  const hasInseeData = !!(sireneData || lead.siren || lead.siret);
  const hasGoogleData = !!(googleData || lead.rating || lead.reviewCount || lead.gmbUrl || photos.length > 0 || reviews.length > 0);
  const hasAnyEnriched = enriched && typeof enriched === 'object' && !Array.isArray(enriched) && Object.keys(enriched).length > 0;

  if (lead.enrichmentStatus === 'IN_PROGRESS') {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
        <Loader2 size={48} className="text-primary-600 mb-4 animate-spin" />
        <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-widest animate-pulse">Enrichissement IA en cours...</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-2 font-medium">
          Nous récupérons et analysons les données Sirene, Google Maps (photos, avis) et effectuons des recherches IA multi-sources. Les insights apparaîtront d'ici quelques instants.
        </p>
      </div>
    );
  }

  if (!hasInseeData && !hasGoogleData) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
        <Zap size={48} className="text-slate-300 mb-4 animate-pulse" />
        <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-widest">Aucune donnée d'Insights</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-2 font-medium">
          Veuillez enrichir ce lead via le bouton "Sourcing IA" pour débloquer les insights.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Résumé Synthétique IA */}
      {aiSummary && (
        <Card className="overflow-hidden border-indigo-200 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/50 to-blue-50/50 dark:from-indigo-950/20 dark:to-blue-950/20 shadow-md">
          <div className="p-4">
            <h3 className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest flex items-center gap-2 mb-2">
              <Brain size={14} className="animate-pulse" />
              Résumé Synthétique IA
            </h3>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed italic">
              "{aiSummary}"
            </p>
          </div>
        </Card>
      )}

      {/* 1. Informations Légales (INSEE / Sirene) */}
      {hasInseeData && (
        <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
          <div className="bg-primary-600 p-4 -mx-4 -mt-4 mb-4 flex items-center justify-between">
            <h3 className="text-[10px] font-black text-white uppercase tracking-widest flex items-center gap-2">
              <Building2 size={16} />
              Identité Légale (INSEE / Sirene)
            </h3>
            <ShieldCheck size={16} className="text-primary-200" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Raison Sociale Officielle</span>
                <p className="text-sm font-black text-slate-900 dark:text-white">{sireneData?.nom_complet || sireneData?.nom_raison_sociale || lead.company}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">SIREN</span>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{sireneData?.siren || lead.siren}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">SIRET Siège</span>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{sireneData?.siege?.siret || lead.siret}</p>
                </div>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Activités (NAF/APE)</span>
                <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-900 dark:text-white">
                    {lead.codeNafApe || sireneData?.activite_principale_unite_legale || '-'} - {lead.activite || sireneData?.libelle_activite_principale_unite_legale || '-'}
                  </p>
                  {(lead.customFields?.isRge || sireneData?.complements?.rge) && (
                    <Badge className="bg-emerald-600 text-white text-[9px] font-black uppercase px-2 py-0.5 animate-pulse">
                      Qualifié RGE
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Analyse de Fiabilité</span>
                <div className="grid grid-cols-2 gap-3">
                  <div className={`p-3 rounded-xl border ${lead.customFields?.isRge || sireneData?.complements?.rge ? 'bg-emerald-50 border-emerald-100 dark:bg-emerald-900/20 dark:border-emerald-800' : 'bg-slate-50 border-slate-100 dark:bg-slate-900/40 dark:border-slate-800'}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <ShieldCheck size={14} className={lead.customFields?.isRge || sireneData?.complements?.rge ? 'text-emerald-600' : 'text-slate-400'} />
                      <span className="text-[9px] font-black uppercase tracking-tight">Certification</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-900 dark:text-white">
                      {lead.customFields?.isRge || sireneData?.complements?.rge ? 'Reconnu RGE' : 'Standard / Non RGE'}
                    </p>
                  </div>
                  <div className="p-3 bg-blue-50 border-blue-100 dark:bg-blue-900/20 dark:border-blue-800 rounded-xl border">
                    <div className="flex items-center gap-2 mb-1">
                      <Building2 size={14} className="text-blue-600" />
                      <span className="text-[9px] font-black uppercase tracking-tight">Catégorie</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-900 dark:text-white">
                      {sireneData?.categorie_entreprise || lead.customFields?.categorie_entreprise || 'PME / TPE'}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Siège Social</span>
                <div className="flex items-start gap-2">
                  <MapPin size={14} className="text-slate-400 mt-0.5" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-100">
                    {sireneData?.siege?.adresse && sireneData.siege.code_postal && sireneData.siege.adresse.includes(sireneData.siege.code_postal) ? (
                      sireneData.siege.adresse
                    ) : (
                      <>
                        {sireneData?.siege?.adresse || lead.address}<br />
                        {sireneData?.siege?.code_postal || lead.postalCode} {sireneData?.siege?.libelle_commune || lead.city}
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Date Création</span>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-bold">
                    <Calendar size={12} />
                    {sireneData?.date_creation ? new Date(sireneData.date_creation).toLocaleDateString('fr-FR') : '-'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Effectifs</span>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-100">{sireneData?.tranche_effectif_salarie_unite_legale || 'N/A'}</p>
                </div>
              </div>

              {/* Ajout des nouveaux Insights IDCC et Forme d'exercice */}
              {(lead.customFields?.conventions_collectives || lead.customFields?.forme_exercice) && (
                <div className="pt-2 space-y-3">
                  {lead.customFields?.forme_exercice && (
                    <div className="p-3 bg-emerald-50/50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-800/50 rounded-xl">
                      <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest block mb-1">Forme d'exercice</span>
                      <p className="text-xs font-bold text-slate-900 dark:text-white uppercase">{lead.customFields.forme_exercice}</p>
                    </div>
                  )}
                  {lead.customFields?.conventions_collectives && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 rounded-xl">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1 text-primary-600">IDCC / Conventions</span>
                      <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight break-words">{lead.customFields.conventions_collectives}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* 2. Infos GMB / Google Places */}
      {hasGoogleData && (
        <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
          <div className="bg-emerald-600 p-4 -mx-4 -mt-4 mb-4 flex items-center justify-between">
            <div className="flex flex-col">
              <h3 className="text-[10px] font-black text-white/80 uppercase tracking-widest flex items-center gap-2 mb-1">
                <Zap size={14} />
                Fiche Google My Business trouvée
              </h3>
              <p className="text-sm font-black text-white uppercase tracking-tight">
                {typeof googleData?.displayName === 'object' ? googleData.displayName.text : (googleData?.displayName || googleData?.name || lead.company)}
              </p>
              {(googleData?.editorialSummary?.text || googleData?.editorialSummary) && (
                <p className="text-[11px] font-bold text-emerald-50 mt-1 leading-snug line-clamp-2 max-w-md opacity-90">
                  {typeof googleData.editorialSummary === 'object' ? googleData.editorialSummary.text : googleData.editorialSummary}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              {(() => {
                const level = googleData?.priceLevel || googleData?.price_level;
                let numericLevel = 0;
                if (typeof level === 'number') numericLevel = level;
                else if (typeof level === 'string') {
                  const mapping: Record<string, number> = {
                    'PRICE_LEVEL_FREE': 0,
                    'PRICE_LEVEL_INEXPENSIVE': 1,
                    'PRICE_LEVEL_MODERATE': 2,
                    'PRICE_LEVEL_EXPENSIVE': 3,
                    'PRICE_LEVEL_VERY_EXPENSIVE': 4,
                  };
                  numericLevel = mapping[level] ?? 0;
                }
                if (numericLevel === 0 && !level) return null;
                return (
                  <div className="flex items-center gap-0.5 bg-white/20 px-2 py-0.5 rounded-full text-white font-black text-[10px]">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <span key={i} className={i < numericLevel ? 'opacity-100' : 'opacity-30'}>€</span>
                    ))}
                  </div>
                );
              })()}
              <div className="flex items-center gap-1.5 bg-white/20 px-2 py-0.5 rounded-full">
                <Star size={10} className="fill-white text-white" />
                <span className="text-[10px] font-black text-white">{googleData?.rating || lead.rating || 0}/5</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 group font-bold">
                {googleData?.photoUrl ? (
                  <img
                    src={googleData.photoUrl}
                    alt={lead.company}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    <div className="text-center p-6">
                      <Building2 size={32} className="text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Aucune photo disponible</p>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-slate-900/10 group-hover:bg-transparent transition-all"></div>

                {/* Status Badge */}
                {googleData?.opening_hours && (
                  <div className="absolute top-3 left-3">
                    <div className={`flex items-center gap-2 px-3 py-1 rounded-full shadow-lg backdrop-blur-md border ${googleData.opening_hours.open_now ? 'bg-emerald-500/90 border-emerald-400 text-white' : 'bg-rose-500/90 border-rose-400 text-white'}`}>
                      <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${googleData.opening_hours.open_now ? 'bg-white' : 'bg-white'}`} />
                      <span className="text-[10px] font-black uppercase tracking-wider">{googleData.opening_hours.open_now ? 'Ouvert Live' : 'Fermé'}</span>
                    </div>
                  </div>
                )}

                <a
                  href={googleData?.googleMapsUri || googleData?.url || lead.gmbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-2 right-2 bg-white/90 dark:bg-slate-800/90 p-2 rounded-lg shadow-lg hover:scale-105 transition-transform"
                >
                  <ExternalLink size={16} className="text-primary-600" />
                </a>
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-100 dark:border-amber-800 text-amber-500">
                    <Star size={24} className="fill-current" />
                  </div>
                  <div>
                    <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter">{googleData?.rating || lead.rating || 'N/A'}</p>
                    <p className="text-[9px] text-slate-400 font-black uppercase tracking-[0.2em]">Rating Global</p>
                  </div>
                </div>
                <div className="w-px h-10 bg-slate-200 dark:border-slate-800"></div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter">
                      {googleData?.userRatingCount ?? googleData?.user_ratings_total ?? lead.reviewCount ?? 0}
                    </p>
                    <p className="text-[9px] text-slate-400 font-black uppercase tracking-[0.2em]">Total Avis</p>
                  </div>
                  <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800 text-blue-500">
                    <MessageCircle size={24} />
                  </div>
                </div>
              </div>

              {/* Adresse Google pour comparaison */}
              {(googleData?.formattedAddress || googleData?.formatted_address || lead.address) && (
                <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800/50 flex items-start gap-2">
                  <MapPin size={14} className="text-emerald-600 mt-0.5" />
                  <div>
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">Adresse Google Maps</span>
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                      {googleData?.formattedAddress || googleData?.formatted_address || lead.address}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-6">
              {/* Avis Clients (Top vs Critical) */}
              {googleData?.reviews && googleData.reviews.length > 0 && (
                <div className="space-y-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Verbatim Clients</span>

                  {/* Top Review */}
                  {(() => {
                    const topReview = [...googleData.reviews].sort((a, b) => b.rating - a.rating)[0];
                    if (topReview && topReview.rating >= 4) {
                      return (
                        <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800 rounded-2xl relative overflow-hidden group">
                          <Star size={40} className="absolute -right-4 -bottom-4 text-emerald-500/10 rotate-12 group-hover:scale-125 transition-transform" />
                          <div className="flex items-center gap-1 mb-2">
                            {Array.from({ length: topReview.rating }).map((_, i) => (
                              <Star key={i} size={10} className="fill-emerald-500 text-emerald-500" />
                            ))}
                            <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase ml-2 tracking-widest">Top Avis</span>
                          </div>
                          <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 italic leading-relaxed line-clamp-3">
                            "{typeof topReview.text === 'object' ? topReview.text.text : (topReview.text || '')}"
                          </p>
                          <p className="text-[9px] font-black text-slate-400 mt-2 uppercase">
                            — {topReview.author_name || topReview.authorAttribution?.displayName || 'Anonyme'}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Critical Review */}
                  {(() => {
                    const criticalReview = [...googleData.reviews].sort((a, b) => a.rating - b.rating)[0];
                    if (criticalReview && criticalReview.rating <= 3) {
                      return (
                        <div className="p-4 bg-rose-50 dark:bg-rose-900/10 border border-rose-100 dark:border-rose-900/30 rounded-2xl relative overflow-hidden group">
                          <Zap size={40} className="absolute -right-4 -bottom-4 text-rose-500/10 -rotate-12 group-hover:scale-125 transition-transform" />
                          <div className="flex items-center gap-1 mb-2">
                            {Array.from({ length: criticalReview.rating }).map((_, i) => (
                              <Star key={i} size={10} className="fill-rose-400 text-rose-400" />
                            ))}
                            <span className="text-[9px] font-black text-rose-600 dark:text-rose-400 uppercase ml-2 tracking-widest">Avis Critique</span>
                          </div>
                          <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 italic leading-relaxed line-clamp-3">
                            "{typeof criticalReview.text === 'object' ? criticalReview.text.text : (criticalReview.text || '')}"
                          </p>
                          <p className="text-[9px] font-black text-slate-400 mt-2 uppercase">
                            — {criticalReview.author_name || criticalReview.authorAttribution?.displayName || 'Anonyme'}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Contact & Web</span>
                <div className="space-y-2">
                  <div className="flex items-center gap-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                    <Phone size={14} className="text-primary-600" />
                    <p className="text-xs font-black text-slate-900 dark:text-white">
                      {googleData?.nationalPhoneNumber || googleData?.internationalPhoneNumber || googleData?.formatted_phone_number || lead.customFields?.gmb_phone || lead.phone || 'Non renseigné'}
                    </p>
                  </div>
                  {(googleData?.websiteUri || googleData?.website || lead.customFields?.google_website || lead.customFields?.website) && (
                    <a
                      href={googleData?.websiteUri || googleData?.website || lead.customFields?.google_website || lead.customFields?.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all hover:scale-[1.02] shadow-md group"
                    >
                      <Globe size={14} />
                      <p className="text-xs font-black flex-1 truncate">
                        {(googleData?.websiteUri || googleData?.website || lead.customFields?.google_website || lead.customFields?.website).replace(/^https?:\/\//, '')}
                      </p>
                      <ExternalLink size={14} className="text-white/70" />
                    </a>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <a
                  href={googleData?.googleMapsUri || googleData?.url || lead.gmbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:opacity-90 active:scale-[0.98] transition-all shadow-xl"
                >
                  <MapPin size={16} />
                  Ouvrir l'Espace Google Maps
                </a>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* 2b. Présence Web / Social / Services / Équipe */}
      {(() => {
        const socialLinks = [
          { key: 'facebook', label: 'Facebook', icon: Globe },
          { key: 'linkedin', label: 'LinkedIn', icon: Globe },
          { key: 'instagram', label: 'Instagram', icon: Globe },
        ].filter(s => (lead.customFields as any)?.[s.key] || (lead as any)[s.key]);
        const desc = (lead.customFields as any)?.description || (lead as any).description;
        const services = (lead as any).services;
        const equipe = (lead as any).equipe;
        if (!socialLinks.length && !desc && !services && !equipe) return null;
        return (
          <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
            <div className="bg-indigo-600 p-4 -mx-4 -mt-4 mb-4 flex items-center gap-3">
              <Globe size={16} className="text-indigo-200" />
              <h3 className="text-[10px] font-black text-white uppercase tracking-widest">
                Présence Web
              </h3>
            </div>
            <div className="space-y-3">
              {desc && (
                <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800/50">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Description</span>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed italic">
                    "{desc}"
                  </p>
                </div>
              )}
              {services && (
                <div className="p-4 bg-sky-50 dark:bg-sky-900/10 rounded-xl border border-sky-100 dark:border-sky-900/30">
                  <span className="text-[9px] font-black text-sky-600 dark:text-sky-400 uppercase tracking-widest block mb-2">Services</span>
                  <div className="flex flex-wrap gap-1.5">
                    {services.split(',').map((s: string, i: number) => (
                      <span key={i} className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-full text-[10px] font-bold text-slate-700 dark:text-slate-200">
                        {s.trim()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {equipe && (
                <div className="p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-100 dark:border-amber-900/30">
                  <span className="text-[9px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest block mb-2">Équipe</span>
                  <div className="space-y-1">
                    {equipe.split('|').map((m: string, i: number) => (
                      <p key={i} className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {m.trim()}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {socialLinks.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {socialLinks.map(s => {
                    const url = (lead.customFields as any)?.[s.key] || (lead as any)[s.key];
                    return (
                      <a
                        key={s.key}
                        href={url.startsWith('http') ? url : `https://${url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-50 dark:bg-slate-900/50 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl transition-all font-bold text-xs text-slate-700 dark:text-slate-200"
                      >
                        <s.icon size={14} />
                        {s.label}
                        <ExternalLink size={10} className="text-slate-400" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        );
      })()}

      {/* 3. Galerie Photos Google Maps */}
      {photos.length > 0 && (
        <Card className="p-4 border-slate-200 dark:border-slate-800">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-3">
            <Camera size={14} className="text-emerald-600" />
            Galerie de l'établissement ({photos.length} photos)
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
            {photos.map((photo: any, index: number) => (
              <div key={index} className="relative w-48 h-32 rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-slate-850 group">
                <img
                  src={photo.url}
                  alt={`Photo ${index + 1}`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4. Verbatims & Avis Clients */}
      {reviews.length > 0 && (
        <Card className="p-4 border-slate-200 dark:border-slate-800">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
            <MessageCircle size={14} className="text-emerald-600" />
            Derniers Avis Clients Google Maps ({reviews.length})
          </h3>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
            {reviews.map((rev: any, index: number) => (
              <div key={index} className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                    {rev.author || rev.author_name || rev.authorAttribution?.displayName || 'Client Anonyme'}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400 font-bold">{rev.date_text || rev.relativePublishTimeDescription}</span>
                    <div className="flex items-center gap-0.5 ml-1.5 bg-amber-500/10 px-1.5 py-0.5 rounded text-amber-500 font-black text-[9px]">
                      <Star size={8} className="fill-current" />
                      <span>{rev.rating || 5}/5</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-normal italic">
                  "{rev.text}"
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

    </div>
  );
};
