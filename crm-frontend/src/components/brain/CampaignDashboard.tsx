// CampaignDashboard — vue de suivi live d'un BrainCampaign EXECUTING.
//
// Sections :
//   1. Alertes (anomalies détectées par le service backend)
//   2. KPI principaux (tasks, channels rates, funnel leads)
//   3. Timeline 14 jours (mini sparklines)
//   4. Comparaison vs briefing (deltas)
//   5. Bouton "Suggérer un ajustement" → call LLM → ReplanSuggestion modal
//
// Cf. crm-backend/src/brain/campaign-tracking.service.ts.

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  Sparkles,
  Mail,
  MessageSquare,
  Phone,
  TrendingUp,
  Clock,
  Users,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import {
  brainApi,
  type CampaignDashboard,
  type CampaignAlert,
  type CampaignAlertSeverity,
  type ReplanSuggestion,
} from '../../services/brain-api';

interface Props {
  workspaceId: string;
  campaignId: string;
}

export const CampaignDashboardView: React.FC<Props> = ({ workspaceId, campaignId }) => {
  const { error: showError, success } = useToast();
  const [dashboard, setDashboard] = useState<CampaignDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [replanLoading, setReplanLoading] = useState(false);
  const [replan, setReplan] = useState<ReplanSuggestion | null>(null);

  const load = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);
    try {
      const d = await brainApi.getDashboard(workspaceId, campaignId);
      setDashboard(d);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load(true);
  }, [campaignId]);

  const handleSuggestReplan = async () => {
    setReplanLoading(true);
    try {
      const r = await brainApi.suggestReplan(workspaceId, campaignId);
      setReplan(r);
      success('Diagnostic IA généré');
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setReplanLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <div className="text-sm text-slate-500">Chargement du dashboard...</div>
      </Card>
    );
  }
  if (!dashboard) {
    return (
      <Card>
        <div className="text-sm text-slate-500">Pas de dashboard disponible.</div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header avec refresh + replan */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Dashboard live
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {new Date(dashboard.generatedAt).toLocaleString('fr-FR', {
              dateStyle: 'short',
              timeStyle: 'medium',
            })}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => load(false)}
            isLoading={refreshing}
            disabled={refreshing}
          >
            <RefreshCw size={12} className={`mr-1 ${refreshing ? 'animate-spin' : ''}`} />
            Rafraîchir
          </Button>
          <Button onClick={handleSuggestReplan} isLoading={replanLoading} disabled={replanLoading}>
            <Sparkles size={12} className="mr-1" />
            Suggérer un ajustement
          </Button>
        </div>
      </div>

      {/* Alertes */}
      {dashboard.alerts.length > 0 && (
        <Card>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
            Alertes ({dashboard.alerts.length})
          </div>
          <div className="space-y-2">
            {dashboard.alerts.map((a) => (
              <AlertRow key={a.id} alert={a} />
            ))}
          </div>
        </Card>
      )}

      {/* KPI principaux : 4 stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          icon={<TrendingUp size={14} className="text-blue-500" />}
          label="Avancement séquence"
          value={`${Math.round(dashboard.completionRate * 100)}%`}
          secondary={`${dashboard.tasksCompleted} / ${dashboard.tasksTotal} tâches`}
        />
        <KpiCard
          icon={<Clock size={14} className="text-amber-500" />}
          label="Tâches en retard"
          value={`${dashboard.tasksOverdue}`}
          secondary={
            dashboard.tasksTotal > 0
              ? `${Math.round((dashboard.tasksOverdue / dashboard.tasksTotal) * 100)}% du total`
              : ''
          }
          tone={dashboard.tasksOverdue > 0 ? 'amber' : 'neutral'}
        />
        <KpiCard
          icon={<Users size={14} className="text-purple-500" />}
          label="Leads liés"
          value={`${dashboard.funnel.leadsLinked}`}
          secondary={`${dashboard.funnel.leadsByStatus['WON'] ?? 0} WON · ${dashboard.funnel.leadsByStatus['CONTACTED'] ?? 0} contactés`}
        />
        <KpiCard
          icon={<Mail size={14} className="text-emerald-500" />}
          label="Reply rate email"
          value={`${(dashboard.channels.email.replyRate * 100).toFixed(1)}%`}
          secondary={`${dashboard.channels.email.replied} / ${dashboard.channels.email.sent} envoyés`}
        />
      </div>

      {/* Channels detail */}
      <Card>
        <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
          Performance par canal
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ChannelDetail
            icon={<Mail size={14} className="text-blue-500" />}
            label="Email"
            primary={`${(dashboard.channels.email.openRate * 100).toFixed(1)}% open`}
            secondary={`${(dashboard.channels.email.replyRate * 100).toFixed(1)}% reply · ${dashboard.channels.email.sent} envoyés`}
            delta={
              dashboard.benchmarks?.emailOpenRateDelta != null
                ? formatDelta(dashboard.benchmarks.emailOpenRateDelta)
                : null
            }
          />
          <ChannelDetail
            icon={<MessageSquare size={14} className="text-emerald-500" />}
            label="SMS"
            primary={`${(dashboard.channels.sms.replyRate * 100).toFixed(1)}% reply`}
            secondary={`${dashboard.channels.sms.sent} envoyés · ${dashboard.channels.sms.replied} réponses`}
            delta={
              dashboard.benchmarks?.smsReplyRateDelta != null
                ? formatDelta(dashboard.benchmarks.smsReplyRateDelta)
                : null
            }
          />
          <ChannelDetail
            icon={<Phone size={14} className="text-purple-500" />}
            label="Appels"
            primary={`${(dashboard.channels.call.connectRate * 100).toFixed(1)}% connect`}
            secondary={`${dashboard.channels.call.attempted} tentés · ${dashboard.channels.call.connected} connectés`}
            delta={
              dashboard.benchmarks?.callConnectRateDelta != null
                ? formatDelta(dashboard.benchmarks.callConnectRateDelta)
                : null
            }
          />
        </div>
      </Card>

      {/* Funnel leads */}
      <Card>
        <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
          Funnel leads (par status)
        </h3>
        {dashboard.funnel.leadsLinked === 0 ? (
          <div className="text-sm text-slate-500 italic">Aucun lead lié.</div>
        ) : (
          <div className="space-y-1.5">
            {Object.entries(dashboard.funnel.leadsByStatus).map(([status, count]) => {
              const pct = (count / dashboard.funnel.leadsLinked) * 100;
              return (
                <div key={status} className="flex items-center gap-3 text-sm">
                  <div className="w-24 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {status}
                  </div>
                  <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded h-5 overflow-hidden">
                    <div
                      className="h-full bg-blue-500"
                      style={{ width: `${pct.toFixed(1)}%` }}
                    />
                  </div>
                  <div className="w-16 text-right font-mono text-xs">
                    {count} <span className="text-slate-400">({pct.toFixed(0)}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Timeline sparklines 14j */}
      <Card>
        <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
          Activité 14 derniers jours
        </h3>
        <TimelineSparkline timeline={dashboard.timeline} />
      </Card>

      {/* Modal ReplanSuggestion */}
      {replan && <ReplanModal suggestion={replan} onClose={() => setReplan(null)} />}
    </div>
  );
};

// ─── Sub-components ─────────────────────────────────────────────────────

const KpiCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  secondary?: string;
  tone?: 'neutral' | 'amber';
}> = ({ icon, label, value, secondary, tone = 'neutral' }) => (
  <Card>
    <div className="flex items-center gap-2 mb-1">
      {icon}
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {label}
      </div>
    </div>
    <div
      className={`text-2xl font-bold ${
        tone === 'amber' ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'
      }`}
    >
      {value}
    </div>
    {secondary && (
      <div className="text-[10px] text-slate-500 mt-1">{secondary}</div>
    )}
  </Card>
);

const ChannelDetail: React.FC<{
  icon: React.ReactNode;
  label: string;
  primary: string;
  secondary: string;
  delta: string | null;
}> = ({ icon, label, primary, secondary, delta }) => (
  <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
    <div className="flex items-center gap-2">
      {icon}
      <div className="text-[10px] font-bold uppercase tracking-wider">{label}</div>
    </div>
    <div className="flex items-baseline gap-2 mt-1">
      <div className="text-lg font-bold">{primary}</div>
      {delta && <span className="text-xs font-mono text-slate-500">{delta}</span>}
    </div>
    <div className="text-[11px] text-slate-500">{secondary}</div>
  </div>
);

const AlertRow: React.FC<{ alert: CampaignAlert }> = ({ alert }) => {
  const config: Record<
    CampaignAlertSeverity,
    { icon: React.ReactNode; bg: string; text: string }
  > = {
    INFO: {
      icon: <Info size={14} className="text-blue-500" />,
      bg: 'bg-blue-50 dark:bg-blue-900/20',
      text: 'text-blue-900 dark:text-blue-200',
    },
    WARNING: {
      icon: <AlertTriangle size={14} className="text-amber-500" />,
      bg: 'bg-amber-50 dark:bg-amber-900/20',
      text: 'text-amber-900 dark:text-amber-200',
    },
    CRITICAL: {
      icon: <AlertTriangle size={14} className="text-rose-500" />,
      bg: 'bg-rose-50 dark:bg-rose-900/20',
      text: 'text-rose-900 dark:text-rose-200',
    },
  };
  const c = config[alert.severity];
  return (
    <div className={`rounded-lg p-3 flex gap-3 ${c.bg}`}>
      <div className="pt-0.5">{c.icon}</div>
      <div className={`text-sm flex-1 ${c.text}`}>
        <div className="font-bold">{alert.title}</div>
        <div className="text-xs mt-0.5 opacity-90">{alert.detail}</div>
        {alert.suggestedAction && (
          <div className="text-xs mt-1 italic">→ {alert.suggestedAction}</div>
        )}
      </div>
    </div>
  );
};

const TimelineSparkline: React.FC<{
  timeline: CampaignDashboard['timeline'];
}> = ({ timeline }) => {
  const maxTasks = Math.max(...timeline.map((d) => d.tasksCompleted), 1);
  const maxOut = Math.max(...timeline.map((d) => d.outboundComms), 1);
  const maxIn = Math.max(...timeline.map((d) => d.inboundReplies), 1);
  return (
    <div className="space-y-3">
      <SparklineRow
        label="Tasks terminées"
        color="bg-blue-500"
        timeline={timeline}
        max={maxTasks}
        accessor={(d) => d.tasksCompleted}
      />
      <SparklineRow
        label="Comms outbound"
        color="bg-emerald-500"
        timeline={timeline}
        max={maxOut}
        accessor={(d) => d.outboundComms}
      />
      <SparklineRow
        label="Réponses inbound"
        color="bg-purple-500"
        timeline={timeline}
        max={maxIn}
        accessor={(d) => d.inboundReplies}
      />
      {/* Axe X simplifié : jours numérotés */}
      <div className="flex pt-1 text-[9px] text-slate-400">
        <div className="w-32" />
        <div className="flex-1 flex justify-between">
          {timeline
            .filter((_, i) => i % 3 === 0)
            .map((d) => (
              <span key={d.date}>{d.date.slice(5)}</span>
            ))}
        </div>
      </div>
    </div>
  );
};

const SparklineRow: React.FC<{
  label: string;
  color: string;
  timeline: CampaignDashboard['timeline'];
  max: number;
  accessor: (d: CampaignDashboard['timeline'][0]) => number;
}> = ({ label, color, timeline, max, accessor }) => (
  <div className="flex items-center gap-2 text-xs">
    <div className="w-32 text-slate-600 dark:text-slate-300">{label}</div>
    <div className="flex-1 flex gap-0.5 items-end h-8">
      {timeline.map((d) => {
        const v = accessor(d);
        const h = Math.max(2, (v / max) * 100);
        return (
          <div
            key={d.date}
            className={`flex-1 ${color} opacity-70 rounded-sm`}
            style={{ height: `${h}%` }}
            title={`${d.date}: ${v}`}
          />
        );
      })}
    </div>
    <div className="w-12 text-right font-mono text-[10px] text-slate-500">
      Σ {timeline.reduce((s, d) => s + accessor(d), 0)}
    </div>
  </div>
);

const ReplanModal: React.FC<{
  suggestion: ReplanSuggestion;
  onClose: () => void;
}> = ({ suggestion, onClose }) => {
  const targetLabels: Record<string, string> = {
    templates: 'Templates',
    sequence: 'Séquence',
    icp: 'ICP',
    volume: 'Volume',
  };
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={16} className="text-blue-500" />
              <h3 className="font-bold">Diagnostic IA</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {suggestion.diagnosis}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Actions proposées ({suggestion.actions.length})
          </div>
          {suggestion.actions.length === 0 ? (
            <div className="text-sm text-slate-500 italic">
              Aucune action suggérée par l'IA.
            </div>
          ) : (
            suggestion.actions.map((a, i) => (
              <div
                key={i}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-3"
              >
                <div className="flex items-start gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30">
                    {targetLabels[a.target] ?? a.target}
                  </span>
                  <div className="flex-1">
                    <div className="text-sm font-bold">{a.summary}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {a.rationale}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
          <div className="text-[10px] text-slate-400 mt-3">
            Pour appliquer une action : retourne au wizard (Étape 2 ICP / Étape 3
            Templates / Étape 4 Volume) et régénère la section concernée.
          </div>
        </div>
      </div>
    </div>
  );
};

function formatDelta(d: number): string {
  const pct = d * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)} pt vs hist.`;
}
