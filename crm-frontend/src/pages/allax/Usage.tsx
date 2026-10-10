// Allax — Consommation : crédits data + usage RA par endpoint et par jour.

import React, { useEffect, useMemo, useState } from 'react';
import { Gauge, Coins } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { raApi, type UsageResponse } from '../../services/ra-api';
import { allaxBillingApi, type AllaxUsageSnapshot } from '../../services/allax-billing-api';
import { cn } from '../../lib/utils';
import { PageHeader } from '../../components/PageHeader';

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function lastNMonths(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    d.setMonth(d.getMonth() - 1);
  }
  return out;
}

function endpointLabel(raw: string): string {
  const e = raw.toLowerCase();
  if (e.startsWith('leads/discover')) return 'Découverte de domaines';
  if (e.startsWith('leads/extract')) return 'Extractions Lead';
  if (e.startsWith('leads/jobs')) return 'Jobs Lead bulk';
  if (e.startsWith('workspaces')) return 'Sessions Research';
  if (e.startsWith('answer')) return 'Réponses IA';
  if (e.startsWith('scrape')) return 'Scraping';
  if (e.startsWith('search')) return 'Recherches web';
  if (e.startsWith('maps')) return 'Google Maps';
  return raw;
}

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  primary: { border: 'border-l-primary-500', iconBg: 'bg-primary-50 dark:bg-primary-950', iconText: 'text-primary-500' },
};

function KpiCard({ label, value, sub, icon, accent = 'primary' }: { label: string; value: string | number; sub?: string; icon: React.ReactNode; accent?: keyof typeof ACCENT_MAP }) {
  const a = ACCENT_MAP[accent];
  return (
    <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
}

export const Usage: React.FC = () => {
  const [month, setMonth] = useState(currentMonth());
  const [raData, setRaData] = useState<UsageResponse | null>(null);
  const [billingUsage, setBillingUsage] = useState<AllaxUsageSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const months = useMemo(() => lastNMonths(6), []);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      raApi.getUsage(month).catch(() => null),
      allaxBillingApi.getUsage().catch(() => null),
    ]).then(([ra, billing]) => {
      setRaData(ra);
      setBillingUsage(billing);
    }).finally(() => setLoading(false));
  }, [month]);

  const avgPerRequest =
    raData && raData.total_requests > 0 ? raData.total_cost / raData.total_requests : null;
  const maxByModel = raData ? Math.max(1e-6, ...raData.by_model.map((m) => m.cost)) : 1;
  const maxDaily = raData
    ? Math.max(1e-6, ...raData.daily.map((d) => d.models_cost + d.rootaccess_cost))
    : 1;

  return (
    <div className="space-y-4 pb-12">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Gauge size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Consommation Allax
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Crédits data + usage RA par endpoint et par jour
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Mois</span>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {months.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">

      {/* ── KPIs crédits + RA ──────────────────────────────────── */}
      <div className="grid grid-cols-4 gap-3">
        <KpiCard
          label="Crédits restants"
          value={billingUsage?.credits ? billingUsage.credits.remaining.toLocaleString('fr') : '—'}
          sub={billingUsage?.credits ? `${billingUsage.credits.used} utilisés` : undefined}
          icon={<Coins size={14} />}
          accent="primary"
        />
        <KpiCard
          label="Contacts"
          value={billingUsage?.used ? billingUsage.used.standardLeads.toLocaleString('fr') : '—'}
          sub="standard ce mois"
          icon={<Gauge size={14} />}
          accent="blue"
        />
        <KpiCard
          label="Dépensé"
          value={raData ? `€${raData.total_cost.toFixed(2)}` : loading ? '…' : '—'}
          sub="ce mois"
          icon={<Gauge size={14} />}
          accent="green"
        />
        <KpiCard
          label="Coût moyen"
          value={avgPerRequest != null ? `€${avgPerRequest.toFixed(4)}` : '—'}
          sub="par requête"
          icon={<Gauge size={14} />}
          accent="primary"
        />
      </div>

      {/* ── Crédits — barre de progression ─────────────────────── */}
      {billingUsage?.credits && billingUsage.credits.total > 0 && (
        <Card>
          <div className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">Solde crédits</div>
          <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${Math.min(100, (billingUsage.credits.used / billingUsage.credits.total) * 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-slate-500 mt-1">
            <span>{billingUsage.credits.used.toLocaleString('fr')} utilisés</span>
            <span>{billingUsage.credits.remaining.toLocaleString('fr')} restants</span>
          </div>
        </Card>
      )}

      {/* ── Usage RA par produit ───────────────────────────────── */}
      {raData && raData.by_model.length > 0 && (
        <Card>
          <div className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-3">Par produit</div>
          <div className="space-y-2">
            {raData.by_model.map((m) => {
              const widthPct = Math.max(2, (m.cost / maxByModel) * 100);
              return (
                <div key={m.model} className="text-sm">
                  <div className="flex items-baseline justify-between">
                    <span className="text-slate-700 dark:text-slate-200">{endpointLabel(m.model)}</span>
                    <span className="text-xs text-slate-500 font-mono">
                      €{m.cost.toFixed(2)} · {m.requests.toLocaleString('fr')} · {m.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-1 mt-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500" style={{ width: `${widthPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ── Usage RA par jour ──────────────────────────────────── */}
      {raData && raData.daily.length > 0 && (
        <Card>
          <div className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-3">Par jour</div>
          <div className="flex items-end gap-1 h-32">
            {raData.daily.map((d) => {
              const totalCost = d.models_cost + d.rootaccess_cost;
              const hPct = Math.max(2, (totalCost / maxDaily) * 100);
              return (
                <div
                  key={d.date}
                  title={`${d.date} · €${totalCost.toFixed(2)} · ${d.requests} req`}
                  className="flex-1 bg-blue-500/80 hover:bg-blue-500 transition rounded-t-sm"
                  style={{ height: `${hPct}%` }}
                />
              );
            })}
          </div>
        </Card>
      )}

      {raData && (
        <p className="text-[10px] text-slate-500 font-mono">
          Dernière mise à jour {new Date(raData.last_updated).toLocaleString('fr')}
        </p>
      )}
      </div>
    </div>
  );
};
