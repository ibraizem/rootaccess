// Allax Research — Détail d'un Brain : ingestion, sessions historiques,
// bibliothèque, paramètres. 3 onglets (aperçu, library, sessions).

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Brain, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { useToast } from '../../components/ui/Toast';
import {
  raApi,
  type Workspace,
  type ResearchSession,
  type WorkspaceLibrary,
} from '../../services/ra-api';
import { cn } from '../../lib/utils';
import { BriefingPanel } from '../../components/brain/BriefingPanel';
import { CampaignsPanel } from '../../components/brain/CampaignsPanel';
import { PageHeader } from '../../components/PageHeader';

type Tab = 'overview' | 'audit' | 'campaigns' | 'library' | 'sessions';

export const BrainDetail: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const nav = useNavigate();
  const { error: showError, success } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [w, setW] = useState<Workspace | null>(null);
  const [lib, setLib] = useState<WorkspaceLibrary | null>(null);
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [ingestUrl, setIngestUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!id) return;
    raApi.workspaceGet(id).then(setW).catch(() => undefined);
    raApi.workspaceLibrary(id).then(setLib).catch(() => undefined);
    raApi.workspaceSessions(id).then(setSessions).catch(() => undefined);
  }, [id]);

  const ingest = async () => {
    if (!ingestUrl.trim()) return;
    setBusy(true);
    try {
      await raApi.workspaceIngest(id, { source: 'url', url: ingestUrl.trim() });
      success('Source ingérée.');
      setIngestUrl('');
      raApi.workspaceLibrary(id).then(setLib).catch(() => undefined);
      raApi.workspaceGet(id).then(setW).catch(() => undefined);
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await raApi.workspaceDelete(id);
      nav('/research/brains');
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!w) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <p className="text-sm text-slate-500">Chargement…</p>
      </div>
    );
  }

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
                {w.name}
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Workspace RAG & documents ingérés
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => nav(`/research/new?workspace=${id}`)}>
              Nouvelle recherche
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-500 hover:text-red-600"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={12} className="mr-1" /> Supprimer
            </Button>
          </div>
        }
      />

      <div className="sticky top-[41px] z-10 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 -mx-4 px-4">
        <div className="max-w-7xl mx-auto flex gap-4">
          {(['overview', 'audit', 'campaigns', 'library', 'sessions'] as Tab[]).map((t) => {
            const label =
              t === 'overview'
                ? 'Aperçu'
                : t === 'audit'
                  ? 'Audit'
                  : t === 'campaigns'
                    ? 'Campagnes'
                    : t === 'library'
                      ? 'Bibliothèque'
                      : 'Sessions';
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
                  tab === t
                    ? "border-primary-500 text-primary-600 dark:text-primary-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4">

      {tab === 'overview' && (
        <div className="space-y-4 max-w-2xl">
          {w.description && <p className="text-sm text-slate-600 dark:text-slate-300">{w.description}</p>}
          <Card>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Stats
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-2xl font-bold text-blue-600">{w.document_count}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Docs</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-blue-600">{w.search_count}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Recherches</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-blue-600">
                  {w.last_used_at ? new Date(w.last_used_at).toLocaleDateString() : '—'}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Dernière utilisation
                </div>
              </div>
            </div>
          </Card>
          <Card>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Ingestion rapide d'URL
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  placeholder="https://example.com/article"
                  value={ingestUrl}
                  onChange={(e) => setIngestUrl(e.target.value)}
                />
              </div>
              <Button variant="primary" onClick={ingest} isLoading={busy} disabled={busy}>
                <Plus size={14} className="mr-1" /> Ingérer
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'audit' && <BriefingPanel workspaceId={id} />}

      {tab === 'campaigns' && <CampaignsPanel workspaceId={id} />}

      {tab === 'library' && lib && (
        <div className="space-y-2">
          {lib.documents.length === 0 && (
            <p className="text-sm text-slate-500">Aucun document pour le moment.</p>
          )}
          {lib.documents.map((d) => (
            <Card key={d.id} className="!p-4 flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                  {d.filename}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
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
                  await raApi.workspaceDocumentDelete(id, d.id);
                  raApi.workspaceLibrary(id).then(setLib).catch(() => undefined);
                }}
              >
                Supprimer
              </Button>
            </Card>
          ))}
        </div>
      )}

      {tab === 'sessions' && (
        <div className="space-y-2">
          {sessions.length === 0 && (
            <p className="text-sm text-slate-500">Aucune session pour le moment.</p>
          )}
          {sessions.map((s) => {
            const isOpen = openSessionId === s.id;
            return (
              <Card key={s.id} className="!p-4">
                <button
                  type="button"
                  onClick={() => setOpenSessionId(isOpen ? null : s.id)}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {s.depth} · {new Date(s.created_at).toLocaleDateString()}
                        {s.synthesis_model ? ` · ${s.synthesis_model}` : ''}
                      </div>
                      <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
                        {s.query}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {s.sources.length} sources · €{s.cost.toFixed(3)}
                    </div>
                  </div>
                </button>
                {isOpen && (
                  <div className="mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/50">
                    {s.answer_html ? (
                      <div
                        className="prose prose-sm dark:prose-invert max-w-none text-sm text-slate-700 dark:text-slate-300"
                        dangerouslySetInnerHTML={{ __html: s.answer_html }}
                      />
                    ) : (
                      <pre className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300 font-sans">
                        {s.answer || ''}
                      </pre>
                    )}
                    <div className="flex items-center gap-2 mt-3">
                      <a
                        href={raApi.workspaceSessionExportUrl(id, s.id, 'md')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Markdown <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      </div>

      <ConfirmModal
        isOpen={confirmDelete}
        title="Supprimer ce brain ?"
        message="Cette action est irréversible. Toutes les sources et sessions seront perdues."
        confirmText="Supprimer"
        variant="danger"
        onConfirm={() => {
          remove();
          setConfirmDelete(false);
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
};
