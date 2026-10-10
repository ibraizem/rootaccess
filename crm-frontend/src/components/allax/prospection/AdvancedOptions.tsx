import React from 'react';
import { Card } from '../../ui/Card';
import { RolesInput } from '../RolesInput';
import type { AdvancedOpts } from '../../../services/prospection/types';

interface AdvancedOptionsProps {
  open: boolean;
  opts: AdvancedOpts;
  onChange: (next: AdvancedOpts) => void;
}

export const AdvancedOptions: React.FC<AdvancedOptionsProps> = ({ open, opts, onChange }) => {
  if (!open) return null;
  const set = <K extends keyof AdvancedOpts>(k: K, v: AdvancedOpts[K]) => onChange({ ...opts, [k]: v });
  return (
    <Card>
      <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <label className="text-sm space-y-1">
          <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">Résultats par ville</span>
          <input
            type="number"
            min={5}
            max={50}
            value={opts.limitPerCity}
            onChange={(e) => set('limitPerCity', Math.max(5, Math.min(50, Number(e.target.value) || 30)))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="text-sm space-y-1">
          <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">Langue</span>
          <select
            value={opts.language}
            onChange={(e) => set('language', e.target.value as AdvancedOpts['language'])}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium outline-none cursor-pointer dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="fr">Français</option>
            <option value="en">Anglais</option>
            <option value="ar">Arabe</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={opts.includeWeb}
            onChange={(e) => set('includeWeb', e.target.checked)}
            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Recherche web</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={opts.isRgeOnly}
            onChange={(e) => set('isRgeOnly', e.target.checked)}
            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">RGE uniquement</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={opts.excludeInCrm}
            onChange={(e) => set('excludeInCrm', e.target.checked)}
            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Exclure les doublons CRM</span>
        </label>
        <div className="md:col-span-2">
          <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">
            Rôles ciblés (décideurs)
          </span>
          <RolesInput
            value={opts.targetRoles}
            onChange={(roles) => set('targetRoles', roles)}
          />
        </div>
      </div>
    </Card>
  );
};
