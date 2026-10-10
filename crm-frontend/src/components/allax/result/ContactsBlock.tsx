// Bloc contacts / décideurs de la carte de résultat Allax Lead.
// Décideurs en premier, statut email coloré, badge Décideur, LinkedIn, SIRET.

import React from 'react';
import { Mail, Phone, Linkedin, Hash, Users } from 'lucide-react';
import { Badge } from '../../ui/Badge';
import type { LeadDecisionMaker } from '../../../services/ra-api';

interface Props {
  contacts: LeadDecisionMaker[];
}

const EMAIL_STATUS: Record<
  NonNullable<LeadDecisionMaker['email_status']>,
  { label: string; cls: string }
> = {
  deliverable: { label: 'délivrable', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  risky: { label: 'risqué', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  invalid: { label: 'invalide', cls: 'bg-red-500/10 text-red-600 dark:text-red-400' },
  unknown: { label: 'inconnu', cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' },
};

function EmailStatusPill({ c }: { c: LeadDecisionMaker }) {
  if (!c.email_status) return null;
  const s = EMAIL_STATUS[c.email_status];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-semibold ${s.cls}`}>
      {s.label}
      {c.email_confidence != null && ` ${Math.round(c.email_confidence * 100)}%`}
    </span>
  );
}

function ContactCard({ c }: { c: LeadDecisionMaker }) {
  const dm = !!c.is_decision_maker;
  return (
    <div className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl p-3 bg-white/40 dark:bg-slate-900/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
            {c.name || c.legal_name || c.email || c.phone || '—'}
          </div>
          {c.role && (
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
              {c.role}
            </div>
          )}
        </div>
        {dm && (
          <Badge
            variant="default"
            className="shrink-0 bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400"
          >
            Décideur
          </Badge>
        )}
      </div>
      <div className="mt-2 space-y-0.5">
        {c.email && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <Mail size={11} className="shrink-0 text-slate-400" />
            <a href={`mailto:${c.email}`} className="truncate hover:underline">
              {c.email}
            </a>
            {c.email_is_role && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500">(générique)</span>
            )}
            <EmailStatusPill c={c} />
          </div>
        )}
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <Phone size={11} className="shrink-0 text-slate-400" />
          {c.phone ? (
            <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="hover:underline">
              {c.phone}
            </a>
          ) : (
            <span className="text-slate-400 dark:text-slate-600 italic">non disponible</span>
          )}
        </div>
        {c.linkedin && (
          <a
            href={c.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            <Linkedin size={11} /> LinkedIn
          </a>
        )}
        {c.siret && (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Hash size={10} className="shrink-0" />
            SIRET {c.siret}
          </div>
        )}
      </div>
    </div>
  );
}

export const ContactsBlock: React.FC<Props> = ({ contacts }) => {
  if (!contacts || contacts.length === 0) return null;

  // Décideurs d'abord, ordre stable pour le reste.
  const sorted = [...contacts].sort(
    (a, b) => Number(!!b.is_decision_maker) - Number(!!a.is_decision_maker),
  );

  return (
    <section>
      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
        <Users size={12} />
        Contacts ({contacts.length})
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {sorted.map((c, i) => (
          <ContactCard key={`c-${i}`} c={c} />
        ))}
      </div>
    </section>
  );
};
