// Allax Research — Brains : workspaces RAG. Ingestion documents + sessions de
// recherche (web + corpus privé). /v1/workspaces/*.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Plus } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { raApi, type Workspace } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

export const Brains: React.FC = () => {
  const { error: showError, success } = useToast();
  const [items, setItems] = useState<Workspace[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [loading, setLoading] = useState(false);

  const reload = () => {
    raApi
      .workspacesList()
      .then(setItems)
      .catch(() => undefined);
  };

  useEffect(() => {
    reload();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await raApi.workspaceCreate({ name: name.trim(), description: desc.trim() || undefined });
      success('Brain créé.');
      setName('');
      setDesc('');
      setShowNew(false);
      reload();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Brain size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Vos espaces de recherche
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Workspaces RAG et ingestion de corpus
              </p>
            </div>
          </div>
        }
        right={
          <Button variant="primary" size="sm" onClick={() => setShowNew((v) => !v)}>
            <Plus size={14} className="mr-1" /> Nouveau Brain
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">
        {showNew && (
          <Card className="max-w-md">
            <form onSubmit={create} className="space-y-3">
              <Input label="Nom" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input
                label="Description (optionnel)"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
              <Button type="submit" variant="primary" isLoading={loading} disabled={loading}>
                Créer
              </Button>
            </form>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((b) => (
            <Link key={b.id} to={`/research/brains/${b.id}`}>
              <Card className="!p-5 hover:border-blue-500/40 transition cursor-pointer h-full">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {b.document_count} docs · {b.search_count} sessions
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {b.name}
                </h3>
                {b.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {b.description}
                  </p>
                )}
                {b.last_used_at && (
                  <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-3">
                    {new Date(b.last_used_at).toLocaleDateString()}
                  </div>
                )}
              </Card>
            </Link>
          ))}
          {items.length === 0 && (
            <Card className="md:col-span-2 lg:col-span-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Aucun espace. Créez votre premier Brain pour commencer à ingérer des sources.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
