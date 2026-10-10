// Bloc téléphones de la carte de résultat Allax Lead.
// Chaque numéro affiche sa provenance (source), son type (établissement / standard /
// annuaire), un indicateur de confiance, et un libellé grisé « non confirmé »
// quand `confirmed === false`. Libellés via i18n (leadResult.phones.*).

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Phone } from 'lucide-react';
import { Badge } from '../../ui/Badge';
import type { PhoneHit } from '../../../services/ra-api';

interface Props {
  phones: PhoneHit[];
}

// Types de numéros connus côté backend → clé i18n leadResult.phones.kind.*
const KNOWN_KINDS = new Set(['etablissement', 'standard', 'direct_annuaire']);

export const PhonesBlock: React.FC<Props> = ({ phones }) => {
  const { t } = useTranslation();

  if (!phones || phones.length === 0) return null;

  return (
    <section>
      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
        <Phone size={12} />
        {t('leadResult.phones.title')} ({phones.length})
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {phones.map((p, i) => {
          const kindKey = (p.kind || '').toLowerCase();
          const kindLabel = KNOWN_KINDS.has(kindKey)
            ? t(`leadResult.phones.kind.${kindKey}`)
            : p.kind;
          const pct = Math.round((p.confidence ?? 0) * 100);
          return (
            <div
              key={`ph-${i}`}
              className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl p-3 bg-white/40 dark:bg-slate-900/40"
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Phone size={11} className="shrink-0 text-slate-400" />
                <a href={`tel:${p.number.replace(/\s/g, '')}`} className="hover:underline truncate">
                  {p.number}
                </a>
                {!p.confirmed && (
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 italic">
                    {t('leadResult.phones.unconfirmed')}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {p.kind && (
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                    {kindLabel}
                  </Badge>
                )}
                {p.source && (
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                    {p.source}
                  </Badge>
                )}
                {p.confidence != null && (
                  <span className="inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-semibold bg-slate-500/10 text-slate-500 dark:text-slate-400">
                    {t('leadResult.phones.confidence', { pct })}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
