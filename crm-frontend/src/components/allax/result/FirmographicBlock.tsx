// Bloc firmographique enrichi (INSEE / SIREN) de la carte de résultat Allax Lead.
// Grille label/valeur avec pastille de confirmation SIREN et provenance (via {source}).

import React from 'react';
import {
  Hash,
  UserCircle,
  Briefcase,
  Users,
  Building2,
  CalendarDays,
  FileText,
  Landmark,
} from 'lucide-react';
import type { LeadExtractData } from '../../../services/ra-api';

interface Props {
  company: LeadExtractData['company'];
  enrichment?: LeadExtractData['enrichment'];
}

// Champs `enrichment.fields` correspondant à chaque entrée de la grille.
function fieldSource(
  enrichment: Props['enrichment'],
  keys: string[],
): string | undefined {
  if (!enrichment?.fields) return undefined;
  for (const k of keys) {
    const f = enrichment.fields[k];
    if (f?.source) return f.source;
  }
  return undefined;
}

export const FirmographicBlock: React.FC<Props> = ({ company, enrichment }) => {
  const rows: {
    icon: React.ComponentType<{ size?: number; className?: string }>;
    label: string;
    value?: string;
    sourceKeys: string[];
    extra?: React.ReactNode;
  }[] = [
    {
      icon: Hash,
      label: 'SIREN',
      value: company.siren,
      sourceKeys: ['siren'],
      extra:
        company.siren != null && enrichment?.siren_confirmed != null ? (
          <span
            className={
              enrichment.siren_confirmed
                ? 'inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400'
            }
          >
            {enrichment.siren_confirmed ? 'SIREN confirmé' : 'non confirmé'}
          </span>
        ) : null,
    },
    { icon: UserCircle, label: 'Dirigeant', value: company.dirigeant, sourceKeys: ['dirigeant', 'director_name'] },
    { icon: Briefcase, label: 'Code NAF', value: company.code_naf, sourceKeys: ['code_naf', 'activity_code'] },
    { icon: Users, label: 'Effectifs', value: company.tranche_effectifs, sourceKeys: ['tranche_effectifs'] },
    { icon: Building2, label: 'Catégorie', value: company.categorie_entreprise, sourceKeys: ['categorie_entreprise'] },
    { icon: CalendarDays, label: 'Date création', value: company.date_creation, sourceKeys: ['date_creation'] },
    { icon: FileText, label: 'Forme juridique', value: company.legal_form, sourceKeys: ['legal_form'] },
    { icon: Landmark, label: 'Capital social', value: company.capital, sourceKeys: ['capital'] },
  ];

  const hasAny = rows.some((r) => r.value);
  if (!hasAny) return null;

  return (
    <section>
      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
        <Building2 size={12} />
        Firmographie
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
        {rows.map((r) => {
          const src = r.value ? fieldSource(enrichment, r.sourceKeys) : undefined;
          return (
            <div key={r.label} className="flex items-start gap-2 py-1.5 text-sm">
              <r.icon size={13} className="shrink-0 text-slate-400 dark:text-slate-500 mt-0.5" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 min-w-[110px] shrink-0 pt-0.5">
                {r.label}
              </span>
              {r.value ? (
                <span className="text-slate-800 dark:text-slate-200 break-all">
                  {r.value}
                  {r.extra && <span className="ml-2 align-middle">{r.extra}</span>}
                  {src && (
                    <span className="ml-2 text-[10px] text-slate-400 dark:text-slate-500">via {src}</span>
                  )}
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-600 italic text-xs pt-0.5">non disponible</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
