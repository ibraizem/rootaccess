// Allax — Connecteurs (5 kinds backend : S3 / GCS / Sheets / Supabase / Webhook).
// Permet de pousser automatiquement les leads extraits vers les outils du user.

import React, { useEffect, useState } from 'react';
import { Plug, Loader2, CheckCircle2, XCircle, PlugZap, RotateCcw, AlertTriangle } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import {
  raApi,
  type ConnectorRow,
  type ConnectorKind,
  type ConnectorConfig,
  type ConnectorCredentials,
  type ConnectorFormat,
  type SheetsMode,
} from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

const KIND_ORDER: ConnectorKind[] = ['sheets', 'webhook', 's3', 'gcs', 'supabase'];

const KIND_META: Record<ConnectorKind, { label: string; desc: string }> = {
  sheets: { label: 'Google Sheets', desc: 'Append ou overwrite sur un classeur partagé.' },
  webhook: { label: 'Webhook', desc: 'Endpoint HTTPS personnalisé, payload JSON.' },
  s3: { label: 'Amazon S3', desc: 'AWS S3 ou S3-compatible (R2, MinIO, Wasabi).' },
  gcs: { label: 'Google Cloud Storage', desc: 'Bucket GCS avec service account.' },
  supabase: { label: 'Supabase Storage', desc: 'Bucket Supabase avec service role.' },
};

export const Connectors: React.FC = () => {
  const { error: showError, success } = useToast();
  const [rows, setRows] = useState<ConnectorRow[]>([]);
  const [stage, setStage] = useState<'list' | 'pick' | { kind: ConnectorKind }>('list');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = () => {
    setLoading(true);
    setError(false);
    raApi
      .connectorsList()
      .then((r) => setRows(r))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  const remove = async (id: string) => {
    try {
      await raApi.connectorDelete(id);
      success('Destination supprimée.');
      reload();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    }
  };

  const test = async (id: string) => {
    setTestingId(id);
    try {
      const r = await raApi.connectorTest(id);
      if (r.ok) success(`Test OK (${r.latency_ms ?? '—'}ms)`);
      else showError(`Test KO${r.message ? ` · ${r.message}` : ''}`);
      reload();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Plug size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Connecteurs Allax
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Gestion des destinations d'export
              </p>
            </div>
          </div>
        }
        right={
          stage === 'list' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStage('pick')}
            >
              + Ajouter une destination
            </Button>
          ) : undefined
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
          Configurez les destinations une fois, attachez-les ensuite aux jobs. Identifiants chiffrés
          au repos (AES-256-GCM).
        </p>

      {stage === 'list' && loading && (
        <Card noPadding>
          <ul className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i} className="p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0 space-y-2">
                  <Skeleton variant="text" width="40%" height={16} />
                  <Skeleton variant="text" width="60%" height={12} />
                </div>
                <Skeleton width={64} height={28} />
                <Skeleton width={80} height={28} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {stage === 'list' && !loading && error && (
        <Card>
          <div className="flex flex-col items-center text-center py-8 gap-3">
            <AlertTriangle size={28} className="text-red-500" />
            <p className="text-sm font-semibold text-red-500">
              Impossible de charger les destinations.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Une erreur est survenue lors de la récupération de vos connecteurs.
            </p>
            <Button variant="outline" size="sm" onClick={reload} className="mt-1">
              <RotateCcw size={14} className="mr-1.5" />
              Réessayer
            </Button>
          </div>
        </Card>
      )}

      {stage === 'list' && !loading && !error && rows.length === 0 && (
        <Card>
          <div className="flex flex-col items-center text-center py-10 gap-3">
            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/60">
              <PlugZap size={28} className="text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Aucune destination d'export configurée.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Ajoutez une destination (Sheets, Webhook, S3, GCS ou Supabase) pour pousser
              automatiquement vos leads vers vos outils.
            </p>
            <Button variant="primary" size="sm" onClick={() => setStage('pick')} className="mt-1">
              + Ajouter une destination
            </Button>
          </div>
        </Card>
      )}

      {stage === 'list' && !loading && !error && rows.length > 0 && (
        <Card noPadding>
          <ul className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
            {rows.map((r) => (
                <li key={r.id} className="p-4 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{r.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>{KIND_META[r.kind].label}</span>
                      <span>·</span>
                      <span>{r.enabled ? 'actif' : 'désactivé'}</span>
                      <span>·</span>
                      <span>{r.push_count} push</span>
                      {r.last_test_ok === true && (
                        <CheckCircle2 size={12} className="text-emerald-500" />
                      )}
                      {r.last_test_ok === false && <XCircle size={12} className="text-red-500" />}
                    </div>
                    {r.last_test_ok === false && r.last_test_error && (
                      <div className="text-xs text-red-500 mt-1">{r.last_test_error}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={testingId === r.id}
                      onClick={() => test(r.id)}
                    >
                      {testingId === r.id ? <Loader2 size={12} className="animate-spin" /> : 'Test'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-500"
                      onClick={() => setConfirmDel(r.id)}
                    >
                      Supprimer
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
        </Card>
      )}

      {stage === 'pick' && (
        <div className="space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Choisissez un type :
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {KIND_ORDER.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setStage({ kind })}
                className="text-left"
              >
                <Card className="!p-4 hover:border-blue-500/40 transition cursor-pointer">
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {KIND_META[kind].label}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {KIND_META[kind].desc}
                  </p>
                </Card>
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => setStage('list')}>
            Annuler
          </Button>
        </div>
      )}

      {typeof stage === 'object' && 'kind' in stage && (
        <ConnectorForm
          kind={stage.kind}
          onCreated={() => {
            success('Destination créée.');
            setStage('list');
            reload();
          }}
          onCancel={() => setStage('pick')}
        />
      )}

      <ConfirmModal
        isOpen={!!confirmDel}
        title="Supprimer cette destination ?"
        message="Cette action est irréversible."
        confirmText="Supprimer"
        variant="danger"
        onConfirm={() => {
          if (confirmDel) {
            remove(confirmDel);
            setConfirmDel(null);
          }
        }}
        onClose={() => setConfirmDel(null)}
      />
      </div>
    </div>
  );
};

function ConnectorForm({
  kind,
  onCreated,
  onCancel,
}: {
  kind: ConnectorKind;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const { error: showError } = useToast();
  const [name, setName] = useState('');
  const [format, setFormat] = useState<ConnectorFormat>('jsonl');
  const [busy, setBusy] = useState(false);

  // Configs par kind (state local)
  const [s3, setS3] = useState({
    region: 'eu-west-3',
    bucket: '',
    prefix: '',
    endpoint: '',
    accessKey: '',
    secret: '',
    sessionToken: '',
  });
  const [gcs, setGcs] = useState({ bucket: '', prefix: '', saJson: '' });
  const [sheets, setSheets] = useState({
    id: '',
    sheetName: '',
    mode: 'append' as SheetsMode,
    saJson: '',
  });
  const [sup, setSup] = useState({ url: '', bucket: '', prefix: '', role: '' });
  const [wh, setWh] = useState({ url: '', method: 'POST', auth: '', hmac: '' });

  const buildPayload = (): {
    config: ConnectorConfig;
    credentials?: ConnectorCredentials;
  } | null => {
    switch (kind) {
      case 's3':
        if (!s3.bucket.trim() || !s3.accessKey.trim() || !s3.secret.trim()) return null;
        return {
          config: {
            kind: 's3',
            region: s3.region.trim() || 'us-east-1',
            bucket: s3.bucket.trim(),
            prefix: s3.prefix.trim() || undefined,
            endpoint: s3.endpoint.trim() || undefined,
          },
          credentials: {
            kind: 's3',
            access_key_id: s3.accessKey.trim(),
            secret_access_key: s3.secret.trim(),
            session_token: s3.sessionToken.trim() || undefined,
          },
        };
      case 'gcs':
        if (!gcs.bucket.trim() || !gcs.saJson.trim()) return null;
        return {
          config: { kind: 'gcs', bucket: gcs.bucket.trim(), prefix: gcs.prefix.trim() || undefined },
          credentials: { kind: 'gcs', service_account_json: gcs.saJson.trim() },
        };
      case 'sheets':
        if (!sheets.id.trim() || !sheets.saJson.trim()) return null;
        return {
          config: {
            kind: 'sheets',
            spreadsheet_id: sheets.id.trim(),
            sheet_name: sheets.sheetName.trim() || undefined,
            mode: sheets.mode,
          },
          credentials: { kind: 'sheets', service_account_json: sheets.saJson.trim() },
        };
      case 'supabase':
        if (!sup.url.trim() || !sup.bucket.trim() || !sup.role.trim()) return null;
        return {
          config: {
            kind: 'supabase',
            project_url: sup.url.trim(),
            bucket: sup.bucket.trim(),
            prefix: sup.prefix.trim() || undefined,
          },
          credentials: { kind: 'supabase', service_role_key: sup.role.trim() },
        };
      case 'webhook':
        if (!wh.url.trim()) return null;
        return {
          config: { kind: 'webhook', url: wh.url.trim(), method: wh.method || 'POST' },
          credentials:
            wh.auth.trim() || wh.hmac.trim()
              ? {
                  kind: 'webhook',
                  authorization: wh.auth.trim() || undefined,
                  hmac_secret: wh.hmac.trim() || undefined,
                }
              : undefined,
        };
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = buildPayload();
    if (!name.trim() || !p) return;
    setBusy(true);
    try {
      await raApi.connectorCreate({
        name: name.trim(),
        config: p.config,
        credentials: p.credentials,
        default_format: format,
      });
      onCreated();
    } catch (e) {
      showError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4 max-w-2xl">
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-500">
          {KIND_META[kind].label}
        </div>

        <Input
          label="Nom de la destination"
          placeholder="Mon export Sheets"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          required
        />

        <div>
          <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
            Format par défaut
          </label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ConnectorFormat)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={busy}
          >
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
            <option value="jsonl">JSONL</option>
            <option value="parquet">Parquet</option>
          </select>
        </div>

        {kind === 's3' && (
          <>
            <Input label="Région" placeholder="eu-west-3" value={s3.region} onChange={(e) => setS3({ ...s3, region: e.target.value })} disabled={busy} />
            <Input label="Bucket" value={s3.bucket} onChange={(e) => setS3({ ...s3, bucket: e.target.value })} disabled={busy} required />
            <Input label="Préfixe (optionnel)" placeholder="exports/leads/" value={s3.prefix} onChange={(e) => setS3({ ...s3, prefix: e.target.value })} disabled={busy} />
            <Input label="Endpoint custom (R2/MinIO/Wasabi)" placeholder="https://xxx.r2.cloudflarestorage.com" value={s3.endpoint} onChange={(e) => setS3({ ...s3, endpoint: e.target.value })} disabled={busy} />
            <Input label="Access key ID" value={s3.accessKey} onChange={(e) => setS3({ ...s3, accessKey: e.target.value })} disabled={busy} required />
            <Input label="Secret access key" type="password" value={s3.secret} onChange={(e) => setS3({ ...s3, secret: e.target.value })} disabled={busy} required />
            <Input label="Session token (STS, optionnel)" type="password" value={s3.sessionToken} onChange={(e) => setS3({ ...s3, sessionToken: e.target.value })} disabled={busy} />
          </>
        )}

        {kind === 'gcs' && (
          <>
            <Input label="Bucket" value={gcs.bucket} onChange={(e) => setGcs({ ...gcs, bucket: e.target.value })} disabled={busy} required />
            <Input label="Préfixe (optionnel)" value={gcs.prefix} onChange={(e) => setGcs({ ...gcs, prefix: e.target.value })} disabled={busy} />
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">
                Service account JSON (collez le contenu complet)
              </label>
              <textarea rows={6} value={gcs.saJson} onChange={(e) => setGcs({ ...gcs, saJson: e.target.value })} disabled={busy} required className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </>
        )}

        {kind === 'sheets' && (
          <>
            <Input label="ID du classeur" value={sheets.id} onChange={(e) => setSheets({ ...sheets, id: e.target.value })} disabled={busy} required />
            <p className="text-[10px] text-slate-500 -mt-2 ml-1">Dans l'URL Google Sheets : .../d/&lt;ID&gt;/edit</p>
            <Input label="Nom de la feuille (optionnel)" value={sheets.sheetName} onChange={(e) => setSheets({ ...sheets, sheetName: e.target.value })} disabled={busy} />
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">Mode</label>
              <select value={sheets.mode} onChange={(e) => setSheets({ ...sheets, mode: e.target.value as SheetsMode })} disabled={busy} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="append">append</option>
                <option value="replace">replace</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">Service account JSON</label>
              <textarea rows={6} value={sheets.saJson} onChange={(e) => setSheets({ ...sheets, saJson: e.target.value })} disabled={busy} required className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </>
        )}

        {kind === 'supabase' && (
          <>
            <Input label="URL projet" placeholder="https://xxx.supabase.co" value={sup.url} onChange={(e) => setSup({ ...sup, url: e.target.value })} disabled={busy} required />
            <Input label="Bucket" value={sup.bucket} onChange={(e) => setSup({ ...sup, bucket: e.target.value })} disabled={busy} required />
            <Input label="Préfixe (optionnel)" value={sup.prefix} onChange={(e) => setSup({ ...sup, prefix: e.target.value })} disabled={busy} />
            <Input label="Service role key" type="password" value={sup.role} onChange={(e) => setSup({ ...sup, role: e.target.value })} disabled={busy} required />
          </>
        )}

        {kind === 'webhook' && (
          <>
            <Input label="URL HTTPS" type="url" placeholder="https://api.exemple.com/webhook" value={wh.url} onChange={(e) => setWh({ ...wh, url: e.target.value })} disabled={busy} required />
            <div>
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 ml-1">Méthode</label>
              <select value={wh.method} onChange={(e) => setWh({ ...wh, method: e.target.value })} disabled={busy} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
              </select>
            </div>
            <Input label="Header Authorization (optionnel)" placeholder="Bearer xyz ou Basic …" value={wh.auth} onChange={(e) => setWh({ ...wh, auth: e.target.value })} disabled={busy} />
            <Input label="Secret HMAC (optionnel, header X-Signature)" type="password" value={wh.hmac} onChange={(e) => setWh({ ...wh, hmac: e.target.value })} disabled={busy} />
          </>
        )}

        <div className="flex items-center gap-2 pt-2">
          <Button type="submit" variant="primary" isLoading={busy} disabled={busy}>
            Créer
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            ← Choisir un autre type
          </Button>
        </div>
      </form>
    </Card>
  );
}
