import React, { useEffect, useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { raApi, type Workspace, type WorkspaceLibrary } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

export const Library: React.FC = () => {
  const { error: showError, success } = useToast();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [lib, setLib] = useState<WorkspaceLibrary | null>(null);
  const [showAdd, setShowAdd] = useState<'url' | 'text' | null>(null);
  const [urlValue, setUrlValue] = useState('');
  const [textValue, setTextValue] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    raApi
      .workspacesList()
      .then((ws) => {
        setWorkspaces(ws);
        if (ws.length > 0) setWorkspaceId(ws[0].id);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    raApi.workspaceLibrary(workspaceId).then(setLib).catch(() => undefined);
  }, [workspaceId]);

  const submit = async () => {
    if (!workspaceId) return;
    setBusy(true);
    try {
      if (showAdd === 'url') {
        await raApi.workspaceIngest(workspaceId, { source: 'url', url: urlValue.trim() });
      } else if (showAdd === 'text') {
        await raApi.workspaceIngest(workspaceId, {
          source: 'text',
          text: textValue,
          title: textTitle.trim() || undefined,
        });
      }
      success('Ingéré.');
      setShowAdd(null);
      setUrlValue('');
      setTextValue('');
      setTextTitle('');
      raApi.workspaceLibrary(workspaceId).then(setLib).catch(() => undefined);
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <BookOpen size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Bibliothèque
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Sources ingérées (PDF, URL, transcripts)
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            <select
              value={workspaceId}
              onChange={(e) => setWorkspaceId(e.target.value)}
              className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={() => setShowAdd('url')}>
              <Plus size={12} className="mr-1" /> URL
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowAdd('text')}>
              <Plus size={12} className="mr-1" /> Texte / Transcript
            </Button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">

      {showAdd === 'url' && (
        <Card className="max-w-2xl">
          <div className="space-y-3">
            <Input
              label="URL"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
            />
            <Button
              variant="primary"
              isLoading={busy}
              disabled={busy || !urlValue.trim()}
              onClick={submit}
            >
              Ingérer
            </Button>
          </div>
        </Card>
      )}

      {showAdd === 'text' && (
        <Card className="max-w-2xl">
          <div className="space-y-3">
            <Input
              label="Titre"
              value={textTitle}
              onChange={(e) => setTextTitle(e.target.value)}
            />
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
                Contenu texte
              </label>
              <textarea
                rows={8}
                value={textValue}
                onChange={(e) => setTextValue(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <Button
              variant="primary"
              isLoading={busy}
              disabled={busy || !textValue.trim()}
              onClick={submit}
            >
              Ingérer
            </Button>
          </div>
        </Card>
      )}

      <div className="space-y-2">
        {!lib || lib.documents.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun document dans ce Brain.</p>
        ) : (
          lib.documents.map((d) => (
            <Card key={d.id} className="!p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100">{d.filename}</div>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                  {d.mime_type} · {d.token_count ?? '—'} tokens ·{' '}
                  {new Date(d.created_at).toLocaleDateString()}
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-red-500"
                onClick={async () => {
                  if (!window.confirm('Supprimer ce document ?')) return;
                  await raApi.workspaceDocumentDelete(workspaceId, d.id);
                  raApi.workspaceLibrary(workspaceId).then(setLib).catch(() => undefined);
                }}
              >
                Supprimer
              </Button>
            </Card>
          ))
        )}
      </div>
      </div>
    </div>
  );
};
