// Allax — Clés API programmatiques (X-API-Key) pour scripts tiers qui
// appellent /v1/* RA en dehors du flow JWT navigateur.

import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Copy } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { useToast } from '../../components/ui/Toast';
import { raApi, type ApiKey } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

export const ApiKeys: React.FC = () => {
  const { error: showError, success } = useToast();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<{ id: string; secret: string } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const reload = () => {
    raApi
      .apiKeysList()
      .then(setKeys)
      .catch(() => undefined);
  };

  useEffect(() => {
    reload();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const r = await raApi.apiKeyCreate(name.trim());
      setRevealed({ id: r.id, secret: r.secret_key });
      setName('');
      setShowCreate(false);
      success('Clé créée.');
      reload();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await raApi.apiKeyRevoke(id);
      success('Clé révoquée.');
      if (revealed?.id === id) setRevealed(null);
      reload();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      success('Copié.');
    } catch {
      /* swallow */
    }
  };

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <KeyRound size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Clés API Allax
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Générez des clés pour appeler l'API Allax depuis vos scripts
              </p>
            </div>
          </div>
        }
        right={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreate((v) => !v)}
          >
            <Plus size={14} className="mr-1" /> Nouvelle clé
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">

      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
        Générez des clés pour appeler l'API Allax depuis vos scripts, automatisations CRM ou outils
        tiers. Chaque clé est limitée à votre organisation et peut être révoquée à tout moment.
      </p>

      {showCreate && (
        <Card className="max-w-md">
          <form onSubmit={create} className="space-y-3">
            <Input
              label="Nom de la clé"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={creating}
            />
            <Button type="submit" variant="primary" isLoading={creating} disabled={creating}>
              Créer la clé
            </Button>
          </form>
        </Card>
      )}

      {revealed && (
        <Card className="border-2 border-blue-500/40 max-w-2xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
            Copiez la clé ci-dessous : elle ne sera jamais réaffichée.
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-sm break-all">
            {revealed.secret}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => copy(revealed.secret)}
          >
            <Copy size={12} className="mr-1" /> Copier
          </Button>
        </Card>
      )}

      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Vos clés
        </div>
        {keys.length === 0 && (
          <Card>
            <p className="text-sm text-slate-500">Aucune clé créée.</p>
          </Card>
        )}
        {keys.map((k) => (
          <Card key={k.id} className="!p-4 flex items-center justify-between">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-slate-100">{k.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {k.prefix} · {new Date(k.created_at).toLocaleDateString()}
                {k.last_used_at
                  ? ` · ${new Date(k.last_used_at).toLocaleDateString()}`
                  : ''}
              </div>
            </div>
            {k.status === 'active' ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-red-500"
                onClick={() => setConfirmRevoke(k.id)}
              >
                Révoquer
              </Button>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {k.status}
              </span>
            )}
          </Card>
        ))}
      </div>

      <ConfirmModal
        isOpen={!!confirmRevoke}
        title="Révoquer cette clé ?"
        message="Cette action est définitive. Les scripts utilisant cette clé cesseront immédiatement de fonctionner."
        confirmText="Révoquer"
        variant="danger"
        onConfirm={() => {
          if (confirmRevoke) {
            revoke(confirmRevoke);
            setConfirmRevoke(null);
          }
        }}
        onClose={() => setConfirmRevoke(null)}
      />
      </div>
    </div>
  );
};
