import React from 'react';
import { Star, ExternalLink, Clock, MapPin } from 'lucide-react';
import type { ProspectRow } from '../../../services/prospection/types';

const SOURCE_LABEL: Record<string, { label: string; color: string }> = {
  annuaire: { label: '📖 Annuaire', color: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' },
  web: { label: '🌐 Site web', color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  national: { label: '🏛️ National', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
};

interface ResultRowProps {
  row: ProspectRow;
  selected: boolean;
  onToggle: (key: string) => void;
}

function Stars({ rating }: { rating: number }) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-400" title={String(rating)}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={9} fill={i < full ? 'currentColor' : 'none'}
          className={i < full ? 'text-amber-400' : 'text-slate-300 dark:text-slate-600'} />
      ))}
    </span>
  );
}

export const ResultRow: React.FC<ResultRowProps> = ({ row, selected, onToggle }) => {
  const enriching = row.status === 'enriching';
  const gm = row.gm;

  return (
    <tr className="border-b border-slate-100 text-sm dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/20 transition-colors">
      <td className="px-2 py-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(row.key)}
          className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
        />
      </td>
      <td className="px-2 py-2 min-w-[200px]">
        <div className="font-semibold text-slate-900 dark:text-white">{row.name}</div>
        <div className="text-[10px] text-slate-400 space-y-0.5 mt-0.5">
          {row.city && (
            <span className="flex items-center gap-1">
              <MapPin size={9} /> {row.city}{row.address ? ` · ${row.address}` : ''}
            </span>
          )}
          {row.siren && <span>SIREN {row.siren}</span>}
          {gm?.rating != null && (
            <span className="flex items-center gap-1.5 mt-1">
              <Stars rating={gm.rating} />
              <span className="text-[10px] font-bold text-slate-500">{gm.rating}</span>
              {gm.review_count != null && (
                <span className="text-[9px] text-slate-400">({gm.review_count} avis)</span>
              )}
            </span>
          )}
          {gm?.categories && gm.categories.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {gm.categories.slice(0, 3).map(c => (
                <span key={c} className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">{c}</span>
              ))}
            </div>
          )}
          {gm?.hours_text && (
            <span className="flex items-center gap-1 text-slate-400 mt-0.5">
              <Clock size={9} /> {gm.hours_text}
            </span>
          )}
        </div>
      </td>
      <td className="px-2 py-2 font-mono text-xs align-top">
        {row.phone ? (
          <a href={`tel:${row.phone}`} className="text-primary-600 hover:underline font-semibold">{row.phone}</a>
        ) : enriching ? (
          <span className="text-slate-400">⟳</span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
      <td className="px-2 py-2 text-xs align-top">
        {row.email ? (
          <a href={`mailto:${row.email}`} className="text-primary-600 hover:underline">{row.email}</a>
        ) : enriching ? (
          <span className="text-slate-400 italic">recherche…</span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
      <td className="px-2 py-2 text-xs align-top">
        {row.decideur?.name ? (
          <div>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{row.decideur.name}</span>
            {row.decideur.role && <span className="text-slate-400"> · {row.decideur.role}</span>}
          </div>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
      <td className="px-2 py-2 align-top">
        <div className="flex flex-wrap gap-1">
          {row.domain && (
            <a href={`https://${row.domain}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 hover:bg-violet-200 dark:bg-violet-900/40 dark:text-violet-300 dark:hover:bg-violet-900/60">
              <ExternalLink size={8} /> Site
            </a>
          )}
          {[...new Set(row.sources)].map((s) => {
            const meta = SOURCE_LABEL[s];
            if (!meta) return null;
            return (
              <span key={s} className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.color}`}>
                {meta.label}
              </span>
            );
          })}
          {row.isRge && (
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              ★ RGE
            </span>
          )}
        </div>
      </td>
    </tr>
  );
};
