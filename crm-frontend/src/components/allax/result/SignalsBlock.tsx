// Bloc signaux d'intent de la carte de résultat Allax Lead.
// Jauges intent/fit, recrutement, tech stack, signaux d'intent, et timeline datée.

import React from 'react';
import { TrendingUp, ExternalLink, Cpu } from 'lucide-react';
import { Badge } from '../../ui/Badge';
import type { LeadExtractData } from '../../../services/ra-api';

type Signals = LeadExtractData['signals'];
type Recency = NonNullable<Signals['signal_freshness']>;

interface Props {
  signals: Signals;
}

const SIGNAL_LABELS: Record<string, string> = {
  hiring: 'Recrutement',
  funding: 'Levée de fonds',
  expanding: 'Expansion',
  replatforming: 'Replatforming',
  partnership: 'Partenariat',
  media_buzz: 'Média',
  acquisition: 'Acquisition',
  other: 'Autre',
};

function signalLabel(raw: string): string {
  return SIGNAL_LABELS[raw.toLowerCase()] ?? raw;
}

const RECENCY: Record<Recency, { label: string; cls: string }> = {
  hot: { label: 'chaud', cls: 'bg-red-500/10 text-red-600 dark:text-red-400' },
  warm: { label: 'tiède', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  aging: { label: 'ancien', cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' },
  recent_unknown: { label: 'récent', cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' },
  cold: { label: 'froid', cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' },
};

function RecencyPill({ recency }: { recency: Recency }) {
  const r = RECENCY[recency];
  if (!r) return null;
  return (
    <span className={`inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-semibold ${r.cls}`}>
      {r.label}
    </span>
  );
}

function Gauge({ label, score }: { label: string; score: number | undefined }) {
  const pctValue = score != null ? Math.round(score * 100) : 0;
  const barColor =
    pctValue >= 80 ? 'from-emerald-500 to-green-400'
    : pctValue >= 50 ? 'from-amber-500 to-yellow-400'
    : 'from-red-500 to-rose-400';
  return (
    <div className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl p-3 bg-white/40 dark:bg-slate-900/40">
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </div>
        <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
          {score != null ? `${pctValue}%` : '—'}
        </div>
      </div>
      <div className="h-2 w-full bg-slate-200/60 dark:bg-slate-700/50 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full bg-linear-to-r ${barColor} transition-all duration-700 ease-out`}
          style={{ width: `${pctValue}%` }}
        />
      </div>
    </div>
  );
}

export const SignalsBlock: React.FC<Props> = ({ signals }) => {
  const intentSignals = signals.intent_signals ?? [];
  const timed = signals.timed_signals ?? [];
  const tech = signals.tech_stack ?? [];

  const hasGauges =
    signals.intent_score != null ||
    signals.industry_fit_score != null ||
    signals.size_fit_score != null;

  const hasAny =
    hasGauges ||
    signals.is_hiring != null ||
    tech.length > 0 ||
    intentSignals.length > 0 ||
    timed.length > 0;

  if (!hasAny) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <TrendingUp size={12} />
        Signaux
        {signals.signal_freshness && (
          <span className="ml-1">
            <RecencyPill recency={signals.signal_freshness} />
          </span>
        )}
      </div>

      {hasGauges && (
        <div className="grid grid-cols-3 gap-3">
          <Gauge label="Intent" score={signals.intent_score} />
          <Gauge label="Fit industrie" score={signals.industry_fit_score} />
          <Gauge label="Fit taille" score={signals.size_fit_score} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {signals.is_hiring != null && (
          <Badge variant={signals.is_hiring ? 'default' : 'outline'}>
            {signals.is_hiring ? 'Recrute' : 'Ne recrute pas'}
          </Badge>
        )}
        {intentSignals.map((s, i) => (
          <Badge key={`is-${i}`} variant="secondary">
            {signalLabel(s)}
          </Badge>
        ))}
      </div>

      {tech.length > 0 && (
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            <Cpu size={11} /> Tech stack ({tech.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tech.map((t) => (
              <Badge key={t} variant="default">
                {t}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {timed.length > 0 && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Chronologie ({timed.length})
          </div>
          <ul className="space-y-1.5">
            {timed.map((t, i) => (
              <li
                key={`ts-${i}`}
                className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 border-l-2 border-slate-200/60 dark:border-slate-700/50 pl-2.5 py-0.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-slate-700 dark:text-slate-200">
                      {signalLabel(t.signal)}
                    </strong>
                    <RecencyPill recency={t.recency} />
                    {t.date && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">{t.date}</span>
                    )}
                  </div>
                  {t.snippet && (
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">« {t.snippet} »</div>
                  )}
                  {t.source_url && (
                    <a
                      href={t.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 hover:underline mt-0.5"
                    >
                      <ExternalLink size={9} /> source
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
