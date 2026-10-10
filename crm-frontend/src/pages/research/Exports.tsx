import React, { useEffect, useState } from 'react';
import { Download, FileText, FileType, Loader2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { raApi, type Workspace, type ResearchSession } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

type Fmt = 'md' | 'pdf' | 'pptx';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      // eslint-disable-next-line no-misleading-character-class
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'research'
  );
}

export const Exports: React.FC = () => {
  const { error: showError } = useToast();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [busy, setBusy] = useState<{ id: string; format: Fmt } | null>(null);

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
    raApi.workspaceSessions(workspaceId).then(setSessions).catch(() => undefined);
  }, [workspaceId]);

  const download = async (s: ResearchSession, format: Fmt) => {
    setBusy({ id: s.id, format });
    try {
      const blob = await raApi.workspaceSessionExportBlob(workspaceId, s.id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(s.query)}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      showError(`Échec du téléchargement : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Download size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Exports
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Télécharger MD, PDF ou PPTX des sessions de recherche
              </p>
            </div>
          </div>
        }
        right={
          <select
            value={workspaceId}
            onChange={(e) => setWorkspaceId(e.target.value)}
            className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-xs"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">

      <div className="space-y-2">
        {sessions.length === 0 && (
          <p className="text-sm text-slate-500">Aucun export pour le moment.</p>
        )}
        {sessions.map((s) => {
          const isB = (f: Fmt) => busy?.id === s.id && busy.format === f;
          const isBAny = busy?.id === s.id;
          return (
            <Card key={s.id} className="!p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
                    {s.depth} · {new Date(s.created_at).toLocaleDateString()} · {s.sources.length}{' '}
                    sources
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {s.query}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isBAny}
                    onClick={() => download(s, 'md')}
                  >
                    {isB('md') ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <>
                        <FileText size={11} className="mr-1" /> MD
                      </>
                    )}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isBAny}
                    onClick={() => download(s, 'pdf')}
                  >
                    {isB('pdf') ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <>
                        <FileType size={11} className="mr-1" /> PDF
                      </>
                    )}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isBAny}
                    onClick={() => download(s, 'pptx')}
                  >
                    {isB('pptx') ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <>
                        <FileType size={11} className="mr-1" /> PPTX
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      </div>
    </div>
  );
};
