// Allax Lead — Bulk : jobs async via Redis Streams. Pour scraper N requêtes en
// parallèle (ex: 50 villes × industrie). /v1/leads/jobs ou /v2/leads/jobs.

import React, { useEffect, useRef, useState } from 'react';
import { Layers, Loader2, Target, Plug, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { useSearchParams } from 'react-router-dom';
import { CampaignInjectionModal } from '../../components/allax/CampaignInjectionModal';
import { RolesInput } from '../../components/allax/RolesInput';
import { LeadResultCard, isDecisionMaker } from '../../components/allax/LeadResultCard';
import { useCdos } from '../../hooks/useCdos';
import { useProcesses } from '../../hooks/useProcesses';
import apiService from '../../services/api';
import {
  raApi,
  type LeadsJobStatus,
  type LeadScoreContext,
  type LeadExtractData,
  type LeadDecisionMaker,
  type LeadRow,
  type ConnectorRow,
  type ConnectorFormat,
} from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

export const Bulk: React.FC = () => {
  const { error: showError, success } = useToast();
  const [params] = useSearchParams();
  const [queries, setQueries] = useState(() => {
    const domainsParam = params.get('domains');
    if (domainsParam) {
      return domainsParam.split(',').join('\n');
    }
    return 'cabinet dentaire, Lyon\northodontiste, Paris';
  });
  const [maxLeads, setMaxLeads] = useState(20);
  const [language, setLanguage] = useState<'fr' | 'en' | 'es' | 'de'>('fr');
  const [tier, setTier] = useState<'pro' | 'max'>('max');
  const [icpOpen, setIcpOpen] = useState(false);
  const [icpIndustry, setIcpIndustry] = useState('');
  const [icpSize, setIcpSize] = useState('');
  const [icpPitch, setIcpPitch] = useState('');
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<LeadsJobStatus | null>(null);
  const [drillRows, setDrillRows] = useState<LeadRow[]>([]);
  const pollRef = useRef<number | null>(null);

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

  // Injection states
  const [injectLeads, setInjectLeads] = useState<any[]>([]);
  const [isInjectModalOpen, setIsInjectModalOpen] = useState(false);
  const [loadingLeads, setLoadingLeads] = useState(false);

  useEffect(() => {
    raApi
      .connectorsList()
      .then(setConnectors)
      .catch(() => {});
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const triggerAutoInjectBulk = async (jobId: string, isMax: boolean) => {
    if (selectedConnectorId !== 'internal_crm') return;
    try {
      setLoadingLeads(true);
      const rows = await raApi.leadsJobsDrill(jobId, isMax, 1, 1000);
      const extractedLeads = rows.map((r) => r.data).filter(Boolean);
      if (extractedLeads.length === 0) {
        showError("Aucun lead extrait n'a été trouvé dans ce job pour l'injection automatique.");
        return;
      }
      const campName = injectCampaignName.trim() || `Campagne Allax - Bulk ${new Date().toLocaleDateString('fr-FR')}`;
      const res = await apiService.allaxCampaignInject({
        campaignName: campName,
        targetUR: injectTargetUR,
        deadlineMonths: injectDeadlineMonths,
        cdoId: injectCdoId || undefined,
        processId: injectProcessId || undefined,
        leads: extractedLeads,
      });
      if (res.success) {
        success(`${res.upsertedCount} leads injectés automatiquement dans le CRM !`);
      } else {
        showError("Le job de crawl a réussi, mais l'injection automatique dans le CRM a échoué.");
      }
    } catch (err: any) {
      showError("Le job de crawl a réussi, mais l'injection automatique a échoué: " + (err.message || String(err)));
    } finally {
      setLoadingLeads(false);
    }
  };

  const startPolling = (id: string, isMax: boolean) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const job = await raApi.leadsJobsGet(id, isMax);
        setActiveJob(job);
        if (['completed', 'failed', 'cancelled'].includes(job.status)) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          if (job.status === 'completed') {
            raApi
              .leadsJobsDrill(id, isMax, 1, 1000)
              .then(setDrillRows)
              .catch(() => {});
            triggerAutoInjectBulk(id, isMax);
          }
        }
      } catch {
        /* swallow */
      }
    }, 2000);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setDrillRows([]);
    setErrorMsg(null);
    try {
      const parsed = queries
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [q, city] = line.split(',').map((s) => s?.trim());
          return city ? { query: q, city } : { query: q };
        });
      if (parsed.length === 0) throw new Error('Renseignez au moins une requête.');
      const isMax = tier === 'max';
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

      const r = await raApi.leadsJobsCreate(
        {
          queries: parsed,
          max_leads_per_query: maxLeads,
          language,
          score_context: hasIcp ? scoreContext : undefined,
          target_roles: targetRoles.length ? targetRoles : undefined,
          export_to: exportTo,
        },
        isMax,
      );
      success('Job créé.');
      const job = await raApi.leadsJobsGet(r.id, isMax);
      setActiveJob(job);
      startPolling(r.id, isMax);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };



  const handleInjectBulk = async () => {
    if (!activeJob) return;
    try {
      setLoadingLeads(true);
      const rows = await raApi.leadsJobsDrill(activeJob.id, tier === 'max', 1, 1000);
      const extractedLeads = rows.map((r) => r.data).filter(Boolean);
      if (extractedLeads.length === 0) {
        showError("Aucun lead extrait n'a été trouvé dans ce job.");
        return;
      }
      setInjectLeads(extractedLeads);
      setIsInjectModalOpen(true);
    } catch (e: any) {
      showError("Impossible de charger les leads: " + (e.message || String(e)));
    } finally {
      setLoadingLeads(false);
    }
  };

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Jobs en lot (Bulk)
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Scraping multi-requêtes en arrière-plan
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[460px,1fr] gap-6 items-start">
        <Card>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
                Requêtes (une par ligne — `requête, ville`)
              </label>
              <textarea
                rows={8}
                value={queries}
                onChange={(e) => setQueries(e.target.value)}
                disabled={submitting}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <Input
              label="Leads max / requête"
              type="number"
              min={1}
              max={100}
              value={maxLeads}
              onChange={(e) => setMaxLeads(Number(e.target.value))}
            />

            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
                Langue
              </label>
              <select
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as 'fr' | 'en' | 'es' | 'de')
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="fr">FR</option>
                <option value="en">EN</option>
                <option value="es">ES</option>
                <option value="de">DE</option>
              </select>
            </div>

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
            </div>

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
                  <Input
                    label="Industrie cible"
                    placeholder="fintech B2B, SaaS RH, agences…"
                    value={icpIndustry}
                    onChange={(e) => setIcpIndustry(e.target.value)}
                  />
                  <Input
                    label="Taille cible"
                    placeholder="1-10, 10-50, 50-200, 200+"
                    value={icpSize}
                    onChange={(e) => setIcpSize(e.target.value)}
                  />
                  <Input
                    label="Ce que vous vendez"
                    placeholder="API de scraping pour data teams…"
                    value={icpPitch}
                    onChange={(e) => setIcpPitch(e.target.value)}
                  />
                  <RolesInput
                    value={targetRoles}
                    onChange={setTargetRoles}
                    label="Rôles ciblés"
                    placeholder="ex : directeur technique"
                    disabled={submitting}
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
                    disabled={submitting}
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
                      disabled={submitting}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        label="Objectif (UR)"
                        type="number"
                        min={1}
                        value={injectTargetUR}
                        onChange={(e) => setInjectTargetUR(Number(e.target.value))}
                        disabled={submitting}
                      />
                      <Input
                        label="Échéance (Mois)"
                        type="number"
                        min={1}
                        value={injectDeadlineMonths}
                        onChange={(e) => setInjectDeadlineMonths(Number(e.target.value))}
                        disabled={submitting}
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
                        disabled={submitting || loadingCdos}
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
                        disabled={submitting || loadingProcesses}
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
                        disabled={submitting}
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
                        disabled={submitting}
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
              isLoading={submitting}
              disabled={submitting}
            >
              Lancer le job
            </Button>
          </form>
        </Card>

        <div>
          {!activeJob && submitting && (
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 size={16} className="animate-spin text-blue-500" />
                Création du job en cours…
              </div>
              <Skeleton variant="text" width="40%" height={20} />
              <Skeleton height={6} />
              <Skeleton height={48} />
              <Skeleton height={48} />
            </Card>
          )}
          {!activeJob && !submitting && errorMsg && (
            <Card>
              <p className="text-sm font-medium text-red-600 dark:text-red-400">
                La création du job a échoué. Réessayez.
              </p>
              <p className="mt-1 text-xs text-red-500/80 dark:text-red-400/70 break-words">
                {errorMsg}
              </p>
            </Card>
          )}
          {!activeJob && !submitting && !errorMsg && (
            <Card>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Aucun job actif. Lancez une requête bulk pour démarrer.
              </p>
            </Card>
          )}
          {activeJob && (
            <JobCard
              job={activeJob}
              rows={drillRows}
              onInject={handleInjectBulk}
              loadingInject={loadingLeads}
            />
          )}
        </div>
      </div>

      <CampaignInjectionModal
        isOpen={isInjectModalOpen}
        onClose={() => setIsInjectModalOpen(false)}
        leads={injectLeads}
        defaultCampaignName={
          activeJob
            ? `Campagne Allax - Bulk ${new Date(activeJob.created_at).toLocaleDateString('fr-FR')}`
            : undefined
        }
      />
      </div>
    </div>
  );
};

function JobCard({
  job,
  rows,
  onInject,
  loadingInject,
}: {
  job: LeadsJobStatus;
  rows: LeadRow[];
  onInject: () => void;
  loadingInject: boolean;
}) {
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const pct = job.total ? Math.round((job.completed / job.total) * 100) : 0;
  return (
    <Card className="space-y-3">
      <div className="flex items-baseline gap-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          job · {job.id.slice(0, 8)}
        </div>
        <div className="text-xl font-bold text-slate-900 dark:text-slate-100 capitalize">
          {job.status}
        </div>
        {job.status === 'running' && <Loader2 size={14} className="animate-spin text-blue-500" />}
        <span className="text-xs text-slate-500 ml-auto">
          {job.completed} / {job.total} · €{job.total_cost.toFixed(3)}
        </span>
      </div>
      <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            job.status === 'failed' ? 'bg-red-500' : 'bg-blue-500'
          }`}
          style={{ width: `${job.status === 'failed' ? 100 : pct}%` }}
        />
      </div>

      {(job.status === 'failed' || job.status === 'cancelled') && (
        <div className="rounded-xl border border-red-200/60 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20 px-4 py-3">
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            {job.status === 'failed'
              ? 'Le job a échoué. Relancez la requête.'
              : 'Le job a été annulé.'}
          </p>
        </div>
      )}

      {job.status === 'completed' && (
        <div className="pt-2 pb-1 border-b border-slate-200/60 dark:border-slate-800/50">
          <Button
            onClick={onInject}
            variant="primary"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-1.5"
            isLoading={loadingInject}
            disabled={loadingInject}
          >
            <Target size={16} />
            Injecter tout dans le CRM
          </Button>
        </div>
      )}

      {job.status === 'completed' && rows.length > 0 ? (
        <div className="space-y-2 max-h-[36rem] overflow-y-auto pr-1">
          {rows.map((r) => {
            const data = (r.data ?? {}) as Partial<LeadExtractData>;
            const company = data.company ?? {};
            const contacts: LeadDecisionMaker[] = data.contacts ?? [];
            const dms = contacts.filter(isDecisionMaker);
            const intent = data.signals?.intent_score;
            const isExpanded = expandedRowId === r.id;
            return (
              <div
                key={r.id}
                className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {company.name || data.domain || '—'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {data.domain || '—'} · {contacts.length} contacts · {dms.length}{' '}
                        décideur{dms.length > 1 ? 's' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      {intent != null && (
                        <span>
                          <span className="font-bold uppercase tracking-wider text-slate-500 mr-1">
                            Intent
                          </span>
                          <span className="text-blue-600 dark:text-blue-400 font-bold">
                            {Math.round(intent * 100)}%
                          </span>
                        </span>
                      )}
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </div>
                  </div>
                </button>
                {isExpanded && (
                  <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30 border-t border-slate-200/60 dark:border-slate-800/50">
                    <LeadResultCard data={data as LeadExtractData} />
                    {r.source_url && (
                      <a
                        href={r.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 mt-3 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Source <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1 max-h-96 overflow-y-auto">
          {job.results.map((r, i) => (
            <div
              key={i}
              className="flex items-center gap-3 py-1.5 border-t border-slate-200/60 dark:border-slate-800/50 text-sm"
            >
              <span className="flex-1 text-slate-700 dark:text-slate-300 truncate">
                {r.query}
                {r.city ? ` · ${r.city}` : ''}
              </span>
              <span className="text-xs text-slate-500 font-mono">
                {r.contacts_count != null ? `${r.contacts_count} contacts` : '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
