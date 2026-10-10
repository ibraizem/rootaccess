// Allax Lead — Extract : extraction single-domain avec scoring + DM + Maps.
// /v1/leads/extract (Pro) ou /v2/leads/extract (Max). Payant.

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Loader2, Target, Plug, Settings } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { useCdos } from '../../hooks/useCdos';
import { useProcesses } from '../../hooks/useProcesses';
import apiService from '../../services/api';
import { LeadResultCard } from '../../components/allax/LeadResultCard';
import { CampaignInjectionModal } from '../../components/allax/CampaignInjectionModal';
import { RolesInput } from '../../components/allax/RolesInput';
import {
  raApi,
  type LeadExtractData,
  type LeadScoreContext,
  type ConnectorRow,
  type ConnectorFormat,
} from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

const CONTACT_TYPES = ['email', 'phone', 'linkedin', 'siret'] as const;
type ContactType = (typeof CONTACT_TYPES)[number];

const CONTACT_LABELS: Record<ContactType, string> = {
  email: 'Email',
  phone: 'Téléphone',
  linkedin: 'LinkedIn',
  siret: 'SIRET',
};

export const Extract: React.FC = () => {
  const { error: showError, success } = useToast();
  const [params] = useSearchParams();
  const [domain, setDomain] = useState(params.get('domain') ?? '');
  const [maxPages, setMaxPages] = useState(8);
  const [country, setCountry] = useState('');
  const [stealth, setStealth] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [tier, setTier] = useState<'pro' | 'max'>('max');
  const [filters, setFilters] = useState<Record<ContactType, boolean>>({
    email: true,
    phone: true,
    linkedin: true,
    siret: false,
  });
  const [icpOpen, setIcpOpen] = useState(false);
  const [icpIndustry, setIcpIndustry] = useState('');
  const [icpSize, setIcpSize] = useState('');
  const [icpPitch, setIcpPitch] = useState('');
  const [targetRoles, setTargetRoles] = useState<string[]>([]);

  // Load CDOs and Processes
  const { cdos, loading: loadingCdos } = useCdos();
  const { processes, loading: loadingProcesses } = useProcesses();

  // Connectors export target
  const [connectors, setConnectors] = useState<ConnectorRow[]>([]);
  const [selectedConnectorId, setSelectedConnectorId] = useState('internal_crm');
  const [exportFormat, setExportFormat] = useState<ConnectorFormat>('jsonl');
  const [exportFilename, setExportFilename] = useState('');

  // Internal CRM Campaign configuration
  const [injectCampaignName, setInjectCampaignName] = useState('');
  const [injectTargetUR, setInjectTargetUR] = useState(100);
  const [injectDeadlineMonths, setInjectDeadlineMonths] = useState(1);
  const [injectCdoId, setInjectCdoId] = useState('');
  const [injectProcessId, setInjectProcessId] = useState('');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LeadExtractData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isInjectModalOpen, setIsInjectModalOpen] = useState(false);

  useEffect(() => {
    raApi
      .connectorsList()
      .then(setConnectors)
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domain.trim()) return;
    setLoading(true);
    setResult(null);
    setErrorMsg(null);
    try {
      const contactTypes = CONTACT_TYPES.filter((k) => filters[k]);
      const scoreContext: LeadScoreContext = {
        target_industry: icpIndustry.trim() || undefined,
        target_size: icpSize.trim() || undefined,
        seller_pitch: icpPitch.trim() || undefined,
      };
      const hasIcp =
        scoreContext.target_industry || scoreContext.target_size || scoreContext.seller_pitch;

      const exportTo = selectedConnectorId && selectedConnectorId !== 'internal_crm'
        ? {
            connector_id: selectedConnectorId,
            format: exportFormat,
            filename: exportFilename.trim() || undefined,
          }
        : undefined;

      const r = await raApi.leadsExtract(
        {
          domain: domain.trim(),
          contact_types: contactTypes,
          max_pages_to_crawl: maxPages,
          country: country || undefined,
          stealth,
          score_context: hasIcp ? scoreContext : undefined,
          target_roles: targetRoles.length ? targetRoles : undefined,
          export_to: exportTo,
        },
        tier === 'max',
      );
      setResult(r);

      if (selectedConnectorId === 'internal_crm') {
        try {
          const campName = injectCampaignName.trim() || `Campagne Allax - ${domain.trim()}`;
          const injectRes = await apiService.allaxCampaignInject({
            campaignName: campName,
            targetUR: injectTargetUR,
            deadlineMonths: injectDeadlineMonths,
            cdoId: injectCdoId || undefined,
            processId: injectProcessId || undefined,
            leads: [r],
          });
          if (injectRes.success) {
            success(`${injectRes.upsertedCount} lead injecté avec succès dans le CRM !`);
          } else {
            showError("L'extraction a réussi mais l'injection automatique dans le CRM a échoué.");
          }
        } catch (err: any) {
          showError("L'extraction a réussi mais l'injection dans le CRM a échoué: " + (err.message || String(err)));
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Extraction de domaine
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Cartographie complète & détection de leads
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[420px,1fr] gap-6 items-start">
        {/* Form */}
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Input
              label="Domaine"
              placeholder="acmecloud.io"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              disabled={loading}
              required
            />

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Offre :
              </span>
              <Button
                type="button"
                variant={tier === 'pro' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setTier('pro')}
              >
                Pro
              </Button>
              <Button
                type="button"
                variant={tier === 'max' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setTier('max')}
              >
                Max
              </Button>
              {tier === 'max' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-linear-to-r from-purple-600 to-pink-600 text-white text-[9px] font-bold uppercase tracking-wider shadow-lg shadow-purple-500/20 animate-pulse">
                  <Sparkles size={10} />
                  V2
                </span>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">
                Types de contact
              </label>
              <div className="flex flex-wrap gap-3">
                {CONTACT_TYPES.map((k) => (
                  <label
                    key={k}
                    className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300"
                  >
                    <input
                      type="checkbox"
                      checked={filters[k]}
                      onChange={(e) =>
                      setFilters((f) => ({ ...f, [k]: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    {CONTACT_LABELS[k]}
                  </label>
                ))}
              </div>
            </div>

            {/* Advanced Options collapse */}
            <div className="border-t border-slate-200/60 dark:border-slate-800/50 pt-3">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Settings size={12} />
                {advancedOpen ? "Masquer les options avancées" : 'Options avancées →'}
              </button>
              {advancedOpen && (
                <div className="mt-3 space-y-4 bg-slate-50/50 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/60 dark:border-slate-800/50">
                  <Input
                    label="Pages max à crawler"
                    type="number"
                    min={1}
                    max={40}
                    value={maxPages}
                    onChange={(e) => setMaxPages(Number(e.target.value))}
                    disabled={loading}
                  />

                  <Input
                    label="Pays (proxy)"
                    placeholder="FR / US / DE…"
                    value={country}
                    onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))}
                    disabled={loading}
                  />

                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={stealth}
                      onChange={(e) => setStealth(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    Mode furtif (rendu JS pour SPA)
                  </label>
                </div>
              )}
            </div>

            {/* ICP collapse */}
            <div className="border-t border-slate-200/60 dark:border-slate-800/50 pt-3">
              <button
                type="button"
                onClick={() => setIcpOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Target size={12} />
                {icpOpen ? "Masquer l'ICP" : 'Définir un ICP →'}
              </button>
              {icpOpen && (
                <div className="mt-3 space-y-3 bg-slate-50/50 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/60 dark:border-slate-800/50">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Contexte de scoring (industrie + taille + pitch)
                  </p>
                  <Input
                    label="Industrie cible"
                    placeholder="fintech B2B, SaaS RH, agences…"
                    value={icpIndustry}
                    onChange={(e) => setIcpIndustry(e.target.value)}
                    disabled={loading}
                  />
                  <Input
                    label="Taille cible"
                    placeholder="1-10, 10-50, 50-200, 200+, enterprise"
                    value={icpSize}
                    onChange={(e) => setIcpSize(e.target.value)}
                    disabled={loading}
                  />
                  <Input
                    label="Ce que vous vendez"
                    placeholder="API de scraping pour data teams…"
                    value={icpPitch}
                    onChange={(e) => setIcpPitch(e.target.value)}
                    disabled={loading}
                  />
                  <RolesInput
                    value={targetRoles}
                    onChange={setTargetRoles}
                    label="Rôles ciblés"
                    placeholder="ex : directeur technique"
                    disabled={loading}
                  />
                </div>
              )}
            </div>

            {/* Auto Export Destination */}
            <div className="border-t border-slate-200/60 dark:border-slate-800/50 pt-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 mb-2">
                <Plug size={12} className="text-slate-400" />
                <span className="font-bold text-[10px] uppercase tracking-widest text-slate-500">
                  Destination d'export automatique
                </span>
              </div>
              <div className="space-y-3 bg-slate-50/50 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/60 dark:border-slate-800/50">
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Destinataire
                  </label>
                  <select
                    value={selectedConnectorId}
                    onChange={(e) => setSelectedConnectorId(e.target.value)}
                    disabled={loading}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="internal_crm">Campagne & Commande CRM (Interne)</option>
                    <option value="">-- Aucun (Ne pas exporter automatiquement) --</option>
                    {connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.kind})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedConnectorId === 'internal_crm' && (
                  <div className="space-y-3 pt-1 border-t border-slate-200/50 dark:border-slate-800/50 mt-2">
                    <Input
                      label="Nom de la campagne"
                      placeholder="Laisser vide pour générer automatiquement"
                      value={injectCampaignName}
                      onChange={(e) => setInjectCampaignName(e.target.value)}
                      disabled={loading}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        label="Objectif (UR)"
                        type="number"
                        min={1}
                        value={injectTargetUR}
                        onChange={(e) => setInjectTargetUR(Number(e.target.value))}
                        disabled={loading}
                      />
                      <Input
                        label="Échéance (Mois)"
                        type="number"
                        min={1}
                        value={injectDeadlineMonths}
                        onChange={(e) => setInjectDeadlineMonths(Number(e.target.value))}
                        disabled={loading}
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Client (CDO)
                      </label>
                      <select
                        value={injectCdoId}
                        onChange={(e) => setInjectCdoId(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={loading || loadingCdos}
                      >
                        <option value="">Automatique (Défaut)</option>
                        {cdos.map((cdo: any) => (
                          <option key={cdo.id} value={cdo.id}>
                            {cdo.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Processus
                      </label>
                      <select
                        value={injectProcessId}
                        onChange={(e) => setInjectProcessId(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={loading || loadingProcesses}
                      >
                        <option value="">Automatique (Défaut)</option>
                        {processes.map((proc: any) => (
                          <option key={proc.id} value={proc.id}>
                            {proc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {selectedConnectorId && selectedConnectorId !== 'internal_crm' && (
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-200/50 dark:border-slate-800/50 pt-2">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Format
                      </label>
                      <select
                        value={exportFormat}
                        onChange={(e) => setExportFormat(e.target.value as ConnectorFormat)}
                        disabled={loading}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="csv">CSV</option>
                        <option value="json">JSON</option>
                        <option value="jsonl">JSONL</option>
                        <option value="parquet">Parquet</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Nom du fichier (opt)
                      </label>
                      <input
                        type="text"
                        placeholder="allax-leads"
                        value={exportFilename}
                        onChange={(e) => setExportFilename(e.target.value)}
                        disabled={loading}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={loading}
              disabled={loading || !domain}
            >
              {loading ? 'Extraction…' : 'Extraire'}
            </Button>
          </form>
        </Card>

        {/* Résultat */}
        <div>
          {!result && !loading && !errorMsg && (
            <Card>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Renseignez un domaine pour cartographier sa surface de contact (entreprise, signaux
                d'intent, décideurs clés, Google Maps).
              </p>
            </Card>
          )}
          {!loading && errorMsg && (
            <Card>
              <p className="text-sm font-medium text-red-600 dark:text-red-400">
                L'extraction a échoué. Réessayez.
              </p>
              <p className="mt-1 text-xs text-red-500/80 dark:text-red-400/70 break-words">
                {errorMsg}
              </p>
            </Card>
          )}
          {loading && (
            <Card className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 size={16} className="animate-spin text-blue-500" />
                Cartographie du site → classement des pages → scoring d'intent…
              </div>
              <div className="space-y-3 pt-2">
                <Skeleton variant="text" width="50%" height={20} />
                <Skeleton variant="text" width="80%" height={14} />
                <Skeleton height={64} />
                <Skeleton height={64} />
              </div>
            </Card>
          )}
          {result && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button
                  onClick={() => setIsInjectModalOpen(true)}
                  variant="primary"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20 flex items-center gap-1.5"
                >
                  <Target size={16} />
                  Injecter dans le CRM
                </Button>
              </div>
              <LeadResultCard data={result} />
            </div>
          )}
        </div>
      </div>

      <CampaignInjectionModal
        isOpen={isInjectModalOpen}
        onClose={() => setIsInjectModalOpen(false)}
        leads={result ? [result] : []}
        defaultCampaignName={result ? `Campagne Allax - ${result.company?.name || result.domain}` : undefined}
      />
      </div>
    </div>
  );
};
