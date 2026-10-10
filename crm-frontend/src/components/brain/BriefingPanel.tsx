// BriefingPanel — onglet "Audit" du BrainDetail.
//
// Affiche le snapshot `BrainBriefing` calculé par crm-backend/src/brain/.
// Bouton "Rafraîchir l'audit" qui déclenche un POST refresh (~5-30s).
//
// Sections (du plus actionnable au moins) :
//   1. Insights IA (whatWorks / whatDoesntWork / recommendations)
//   2. Personas clusterisés (top N segments gagnés)
//   3. ICP émergent (NAF + taille + région)
//   4. Performance par canal (email/sms/call)
//   5. Templates email gagnants
//   6. Volumes globaux (footer)
//
// Cf. crm-backend/src/brain/brain.types.ts + briefing.service.ts.

import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Sparkles,
  Target,
  Mail,
  MessageSquare,
  Phone,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Users,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { brainApi, type BrainBriefing } from '../../services/brain-api';

interface Props {
  workspaceId: string;
}

export const BriefingPanel: React.FC<Props> = ({ workspaceId }) => {
  const { error: showError, success } = useToast();
  const [briefing, setBriefing] = useState<BrainBriefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = await brainApi.getBriefing(workspaceId);
        if (!cancelled) setBriefing(b);
      } catch (e: any) {
        if (!cancelled) showError(e?.response?.data?.message || e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const b = await brainApi.refreshBriefing(workspaceId);
      setBriefing(b);
      success(`Audit régénéré (v${b.version})`);
    } catch (e: any) {
      showError(e?.response?.data?.message || e.message);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <div className="text-sm text-slate-500">Chargement de l'audit...</div>
      </Card>
    );
  }

  if (!briefing) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-8">
          <Sparkles className="text-blue-500" size={32} />
          <div className="text-center max-w-md">
            <h3 className="font-bold text-lg mb-2">Aucun audit pour l'instant</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Le Brain Allax peut analyser vos leads, campagnes et activités
              passées pour identifier vos patterns gagnants et générer des
              recommandations actionnables.
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Coût : ~€0.02 (embeddings + LLM). Durée : ~5-30 s selon volume.
            </p>
          </div>
          <Button onClick={handleRefresh} isLoading={refreshing} disabled={refreshing}>
            <RefreshCw size={14} className="mr-1" />
            Lancer le premier audit
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header avec bouton refresh */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Snapshot v{briefing.version}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {new Date(briefing.generatedAt).toLocaleString('fr-FR', {
              dateStyle: 'long',
              timeStyle: 'short',
            })}
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          isLoading={refreshing}
          disabled={refreshing}
        >
          <RefreshCw size={12} className={`mr-1 ${refreshing ? 'animate-spin' : ''}`} />
          Rafraîchir
        </Button>
      </div>

      {/* 1. Insights IA */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="text-blue-500" size={16} />
          <h3 className="font-bold text-sm uppercase tracking-wider">Insights IA</h3>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          <InsightList
            icon={<CheckCircle2 size={14} className="text-emerald-500" />}
            title="Ce qui marche"
            items={briefing.insights.whatWorks}
            tone="emerald"
          />
          <InsightList
            icon={<AlertTriangle size={14} className="text-amber-500" />}
            title="Points faibles"
            items={briefing.insights.whatDoesntWork}
            tone="amber"
          />
          <InsightList
            icon={<Lightbulb size={14} className="text-blue-500" />}
            title="Recommandations"
            items={briefing.insights.recommendations}
            tone="blue"
          />
        </div>
      </Card>

      {/* 2. Personas */}
      {briefing.personas.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Users className="text-purple-500" size={16} />
            <h3 className="font-bold text-sm uppercase tracking-wider">
              Personas gagnants ({briefing.personas.length})
            </h3>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {briefing.personas.map((p, i) => (
              <div
                key={i}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-3"
              >
                <div className="font-bold text-sm">{p.name}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">
                  {p.clusterSize} leads gagnés
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-2 space-y-0.5">
                  {p.typicalAttributes.naf && (
                    <div>NAF : <span className="font-mono">{p.typicalAttributes.naf}</span></div>
                  )}
                  {p.typicalAttributes.sizeBucket && (
                    <div>Taille : {p.typicalAttributes.sizeBucket}</div>
                  )}
                  {p.typicalAttributes.region && (
                    <div>Région : {p.typicalAttributes.region}</div>
                  )}
                  {typeof p.typicalAttributes.avgIntent === 'number' && (
                    <div>
                      Intent moy. :{' '}
                      <span className="font-bold">
                        {Math.round(p.typicalAttributes.avgIntent * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 3. ICP émergent */}
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Target className="text-orange-500" size={16} />
          <h3 className="font-bold text-sm uppercase tracking-wider">ICP émergent</h3>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <DistBlock title="Top secteurs (NAF)" rows={briefing.icpProfile.topSectors.map((s) => ({
            label: s.naf,
            value: s.count,
            rate: s.conversionRate,
          }))} />
          <DistBlock title="Top tailles" rows={briefing.icpProfile.topSizes.map((s) => ({
            label: s.bucket,
            value: s.count,
            rate: s.conversionRate,
          }))} />
          <DistBlock title="Top régions" rows={briefing.icpProfile.topRegions.map((r) => ({
            label: r.department,
            value: r.count,
            rate: r.conversionRate,
          }))} />
        </div>
        {(briefing.icpProfile.avgScoreWon !== null ||
          briefing.icpProfile.avgTimeToCloseDays !== null) && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex gap-6">
            {briefing.icpProfile.avgScoreWon !== null && (
              <div>
                Score moyen leads gagnés :{' '}
                <strong>{Math.round((briefing.icpProfile.avgScoreWon ?? 0) * 100)}%</strong>
              </div>
            )}
            {briefing.icpProfile.avgTimeToCloseDays !== null && (
              <div>
                Temps moyen close :{' '}
                <strong>{briefing.icpProfile.avgTimeToCloseDays} jours</strong>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 4. Canaux */}
      <Card>
        <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
          Performance par canal
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ChannelStat
            icon={<Mail size={14} className="text-blue-500" />}
            label="Email"
            primary={`${(briefing.channels.email.replyRate * 100).toFixed(1)}% reply`}
            secondary={`${briefing.channels.email.sent} envoyés · ${(briefing.channels.email.openRate * 100).toFixed(1)}% open`}
          />
          <ChannelStat
            icon={<MessageSquare size={14} className="text-emerald-500" />}
            label="SMS"
            primary={`${(briefing.channels.sms.replyRate * 100).toFixed(1)}% reply`}
            secondary={`${briefing.channels.sms.sent} envoyés`}
          />
          <ChannelStat
            icon={<Phone size={14} className="text-purple-500" />}
            label="Appels"
            primary={`${(briefing.channels.call.connectRate * 100).toFixed(1)}% connect`}
            secondary={`${briefing.channels.call.attempted} tentés · durée moy. ${briefing.channels.call.avgDurationSeconds}s`}
          />
        </div>
      </Card>

      {/* 5. Templates email gagnants */}
      {briefing.topEmailTemplates.length > 0 && (
        <Card>
          <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
            Top templates emails (par taux réponse)
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <th className="text-left py-2">Nom</th>
                <th className="text-right py-2">Open</th>
                <th className="text-right py-2">Reply</th>
                <th className="text-right py-2">Conv.</th>
              </tr>
            </thead>
            <tbody>
              {briefing.topEmailTemplates.map((t) => (
                <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 font-medium">{t.name}</td>
                  <td className="text-right font-mono">
                    {(t.openRate * 100).toFixed(1)}%
                  </td>
                  <td className="text-right font-mono font-bold text-emerald-600">
                    {(t.replyRate * 100).toFixed(1)}%
                  </td>
                  <td className="text-right font-mono">{t.conversions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* 6. Volumes (footer) */}
      <Card>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <BigStat value={briefing.leadsTotal} label="Leads" />
          <BigStat value={briefing.campaignsTotal} label="Campagnes" />
          <BigStat value={briefing.campaignsActive} label="Actives" />
          <BigStat value={briefing.tasksTotal} label="Tâches" />
          <BigStat value={briefing.tasksCompleted} label="Tâches OK" />
        </div>
      </Card>
    </div>
  );
};

const InsightList: React.FC<{
  icon: React.ReactNode;
  title: string;
  items: string[];
  tone: 'emerald' | 'amber' | 'blue';
}> = ({ icon, title, items, tone }) => {
  const toneClasses = {
    emerald: 'border-emerald-200 dark:border-emerald-800/50',
    amber: 'border-amber-200 dark:border-amber-800/50',
    blue: 'border-blue-200 dark:border-blue-800/50',
  }[tone];
  return (
    <div className={`rounded-lg border ${toneClasses} p-3`}>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <div className="text-[10px] font-bold uppercase tracking-wider">{title}</div>
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-slate-400 italic">Aucun pattern détecté</div>
      ) : (
        <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc list-inside">
          {items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

const DistBlock: React.FC<{
  title: string;
  rows: Array<{ label: string; value: number; rate: number }>;
}> = ({ title, rows }) => (
  <div>
    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
      {title}
    </div>
    {rows.length === 0 ? (
      <div className="text-xs text-slate-400 italic">—</div>
    ) : (
      <ul className="space-y-1">
        {rows.map((r, i) => (
          <li key={i} className="text-xs flex justify-between gap-2">
            <span className="font-mono truncate">{r.label}</span>
            <span className="text-slate-500 shrink-0">
              {r.value}{' '}
              <span className="text-[10px]">
                ({(r.rate * 100).toFixed(1)}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

const ChannelStat: React.FC<{
  icon: React.ReactNode;
  label: string;
  primary: string;
  secondary: string;
}> = ({ icon, label, primary, secondary }) => (
  <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
    <div className="flex items-center gap-2">
      {icon}
      <div className="text-[10px] font-bold uppercase tracking-wider">{label}</div>
    </div>
    <div className="text-lg font-bold mt-1">{primary}</div>
    <div className="text-[11px] text-slate-500">{secondary}</div>
  </div>
);

const BigStat: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div>
    <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
      {value.toLocaleString('fr-FR')}
    </div>
    <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
  </div>
);
