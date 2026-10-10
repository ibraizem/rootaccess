import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, ExternalLink, Download } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { raApi, type Workspace, type ResearchSession } from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

type Depth = 'fast' | 'balanced' | 'deep';

export const NewSearch: React.FC = () => {
  const { error: showError } = useToast();
  const [search] = useSearchParams();
  const presetWs = search.get('workspace') || '';
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState(presetWs);
  const [query, setQuery] = useState('');
  const [depth, setDepth] = useState<Depth>('balanced');
  const [includeWeb, setIncludeWeb] = useState(true);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<ResearchSession | null>(null);

  useEffect(() => {
    raApi
      .workspacesList()
      .then((ws) => {
        setWorkspaces(ws);
        if (!workspaceId && ws.length > 0) setWorkspaceId(ws[0].id);
      })
      .catch(() => undefined);
  }, []);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !query.trim()) return;
    setLoading(true);
    setSession(null);
    try {
      const r = await raApi.workspaceSearch(workspaceId, {
        query: query.trim(),
        depth,
        include_web: includeWeb,
      });
      setSession(r);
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
            <Search size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Lancer une recherche
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Deep Research & Synthèse RAG
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">

      <Card>
        <form onSubmit={run} className="space-y-4 max-w-3xl">
          <div>
            <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
              Espace (Brain)
            </label>
            <select
              value={workspaceId}
              onChange={(e) => setWorkspaceId(e.target.value)}
              disabled={loading}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— choisir un Brain —</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
              Requête
            </label>
            <textarea
              rows={3}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Quelles stratégies de pricing utilisent les SaaS mid-market en 2026 ?"
              disabled={loading}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
              Profondeur
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {(['fast', 'balanced', 'deep'] as Depth[]).map((d) => (
                <Button
                  key={d}
                  type="button"
                  variant={depth === d ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setDepth(d)}
                >
                  {d}
                </Button>
              ))}
              <span className="text-xs text-slate-500 ml-2 font-mono">€0,20 / session</span>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeWeb}
              onChange={(e) => setIncludeWeb(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300"
            />
            Inclure la recherche web ouverte
          </label>

          <Button
            type="submit"
            variant="primary"
            isLoading={loading}
            disabled={loading || !workspaceId || !query.trim()}
          >
            Lancer la recherche
          </Button>
        </form>
      </Card>

      {session && (
        <Card className="space-y-4">
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {session.depth} · {session.sources.length} sources · €{session.cost.toFixed(3)} ·{' '}
            {session.duration_ms ?? '—'}ms
            {session.synthesis_model ? ` · ${session.synthesis_model}` : ''}
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">{session.query}</h3>

          <div className="grid grid-cols-1 lg:grid-cols-[1.6fr,1fr] gap-6">
            <div>
              {session.answer_html ? (
                <div
                  className="prose prose-sm dark:prose-invert max-w-none text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: session.answer_html }}
                />
              ) : (
                <pre className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300 font-sans leading-relaxed">
                  {session.answer || ''}
                </pre>
              )}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Sources
              </div>
              {session.sources.map((s, i) => (
                <div
                  key={i}
                  className="border border-slate-200/60 dark:border-slate-800/50 rounded-lg p-2.5 text-xs"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {s.kind} · score {s.score.toFixed(2)}
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 line-clamp-2">
                    {s.title}
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {s.snippet}
                  </p>
                  {s.url && (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline mt-1"
                    >
                      Ouvrir <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={raApi.workspaceSessionExportUrl(workspaceId, session.id, 'md')}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" size="sm">
                <Download size={12} className="mr-1" /> Markdown
              </Button>
            </a>
          </div>
        </Card>
      )}
      </div>
    </div>
  );
};
