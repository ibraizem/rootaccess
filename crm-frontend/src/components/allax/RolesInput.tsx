// Allax Lead — RolesInput : saisie de rôles ciblés sous forme de chips.
// Réutilisable (Extract, Jobs…). Ajout via Entrée ou bouton "+", retrait via "×".

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';

interface Props {
  value: string[];
  onChange: (roles: string[]) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
}

export const RolesInput: React.FC<Props> = ({
  value,
  onChange,
  label,
  placeholder,
  disabled,
}) => {
  const [draft, setDraft] = useState('');

  const addRole = () => {
    const role = draft.trim();
    if (!role) return;
    if (value.some((r) => r.toLowerCase() === role.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...value, role]);
    setDraft('');
  };

  const removeRole = (role: string) => {
    onChange(value.filter((r) => r !== role));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addRole();
    }
  };

  return (
    <div>
      {label && (
        <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={addRole}
          disabled={disabled || !draft.trim()}
          className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          aria-label="Ajouter un rôle"
        >
          <Plus size={14} />
        </button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {value.map((role) => (
            <span
              key={role}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 text-xs font-semibold border border-blue-200/60 dark:border-blue-500/20"
            >
              {role}
              <button
                type="button"
                onClick={() => removeRole(role)}
                disabled={disabled}
                className="hover:text-blue-900 dark:hover:text-blue-100 disabled:opacity-50"
                aria-label={`Retirer ${role}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
