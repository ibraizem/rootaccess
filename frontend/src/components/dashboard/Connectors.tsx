/**
 * Connectors page — gestion des destinations d'export (S3 / GCS / Sheets /
 * Supabase / Webhook). Utilisé par les jobs async `/v1/leads/jobs`,
 * `/v1/maps/jobs`, `/v1/crawl/stream` pour pousser les résultats en fin de job.
 *
 * Credentials chiffrés AES-256-GCM côté backend via la BYOK master key.
 * Côté UI on n'affiche jamais les credentials, juste un flag `has_credentials`.
 */

import { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Check, X, Loader2, RefreshCw, Trash2, Cloud, Database, FileSpreadsheet, Globe, Webhook } from 'lucide-react';
import { api } from '../../services/api';

interface ConnectorRow {
    id: string;
    name: string;
    kind: 's3' | 'gcs' | 'sheets' | 'supabase' | 'webhook';
    config: Record<string, unknown>;
    default_format: 'csv' | 'json' | 'jsonl' | 'parquet';
    enabled: boolean;
    has_credentials: boolean;
    last_test_at: string | null;
    last_test_ok: boolean | null;
    last_test_error: string | null;
    last_push_at: string | null;
    push_count: number;
    created_at: string;
}

const KIND_ICONS: Record<string, React.ReactNode> = {
    s3: <Cloud size={14} />,
    gcs: <Cloud size={14} />,
    sheets: <FileSpreadsheet size={14} />,
    supabase: <Database size={14} />,
    webhook: <Webhook size={14} />,
};

const KIND_LABELS: Record<string, string> = {
    s3: 'AWS S3 (ou compatible : MinIO, R2, Wasabi)',
    gcs: 'Google Cloud Storage',
    sheets: 'Google Sheets',
    supabase: 'Supabase Storage',
    webhook: 'Webhook HTTP',
};

export function Connectors() {
    const { t } = useTranslation();
    const [rows, setRows] = useState<ConnectorRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showCreate, setShowCreate] = useState(false);
    const [testingId, setTestingId] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await api.connectorsList();
            setRows(list as ConnectorRow[]);
        } catch (e) {
            setError(String(e instanceof Error ? e.message : e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    const handleTest = async (id: string) => {
        setTestingId(id);
        try {
            await api.connectorsTest(id);
            await refresh();
        } catch (e) {
            alert(`Test failed: ${e}`);
        } finally {
            setTestingId(null);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`${t('connectors.confirm_delete', 'Supprimer le connector')} "${name}" ?`)) return;
        try {
            await api.connectorsDelete(id);
            await refresh();
        } catch (e) {
            alert(`Delete failed: ${e}`);
        }
    };

    return (
        <div style={{ padding: 24 }}>
            <header style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div>
                    <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--ra-fg-0)', margin: 0 }}>
                        {t('connectors.title', 'Connectors')}
                    </h1>
                    <p style={{ fontSize: 13, color: 'var(--ra-fg-3)', marginTop: 4 }}>
                        {t('connectors.subtitle', 'Destinations d\'export pour les jobs async (leads, maps, crawl). Credentials chiffrés AES-256-GCM.')}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button
                        onClick={refresh}
                        className="ra-btn-secondary"
                        disabled={loading}
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        {t('connectors.refresh', 'Rafraîchir')}
                    </button>
                    <button
                        onClick={() => setShowCreate((v) => !v)}
                        className="ra-btn-primary"
                    >
                        <Plus size={14} />
                        {t('connectors.new', 'Nouveau connector')}
                    </button>
                </div>
            </header>

            {error && (
                <div className="ra-banner-error" style={{ marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {showCreate && (
                <CreateConnectorForm
                    onCreated={() => { setShowCreate(false); refresh(); }}
                    onCancel={() => setShowCreate(false)}
                />
            )}

            {loading && rows.length === 0 ? (
                <div style={{ color: 'var(--ra-fg-3)', textAlign: 'center', padding: 60 }}>
                    <Loader2 size={20} className="animate-spin" />
                    <div style={{ marginTop: 8 }}>{t('connectors.loading', 'Chargement...')}</div>
                </div>
            ) : rows.length === 0 ? (
                <div className="ra-card" style={{ textAlign: 'center', padding: 40, color: 'var(--ra-fg-3)' }}>
                    {t('connectors.empty', 'Aucun connector configuré. Cliquez sur "Nouveau" pour en créer un.')}
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {rows.map((row) => (
                        <article key={row.id} className="ra-card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 14 }}>
                            <div style={{
                                width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: row.enabled ? 'var(--ra-accent-bg, rgba(190,242,100,0.1))' : 'var(--ra-bg-1)',
                                color: row.enabled ? 'var(--ra-accent)' : 'var(--ra-fg-3)',
                                border: '1px solid var(--ra-border)',
                            }}>
                                {KIND_ICONS[row.kind] ?? <Globe size={14} />}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                    <span style={{ fontWeight: 500, color: 'var(--ra-fg-0)' }}>{row.name}</span>
                                    <span style={{ fontSize: 10, fontFamily: 'JetBrains Mono', color: 'var(--ra-fg-3)', textTransform: 'uppercase' }}>
                                        {row.kind}
                                    </span>
                                    {!row.enabled && (
                                        <span style={{ fontSize: 10, color: 'var(--ra-error, #f88)', textTransform: 'uppercase' }}>
                                            désactivé
                                        </span>
                                    )}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--ra-fg-3)', marginTop: 2 }}>
                                    {KIND_LABELS[row.kind] ?? row.kind} · format défaut: {row.default_format} · {row.push_count} push(s) total
                                </div>
                                {row.last_test_at && (
                                    <div style={{ fontSize: 10, fontFamily: 'JetBrains Mono', marginTop: 2, color: row.last_test_ok ? 'var(--ra-accent)' : 'var(--ra-error, #f88)' }}>
                                        {row.last_test_ok ? '✓' : '✗'} dernier test : {new Date(row.last_test_at).toLocaleString()}
                                        {row.last_test_error && ` — ${row.last_test_error.slice(0, 80)}`}
                                    </div>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                    onClick={() => handleTest(row.id)}
                                    disabled={testingId === row.id}
                                    className="ra-btn-secondary"
                                    style={{ fontSize: 11 }}
                                >
                                    {testingId === row.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                                    test
                                </button>
                                <button
                                    onClick={() => handleDelete(row.id, row.name)}
                                    className="ra-btn-secondary"
                                    style={{ fontSize: 11, color: 'var(--ra-error, #f88)' }}
                                >
                                    <Trash2 size={11} />
                                </button>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}

/* Form minimaliste pour les 5 backends. Pour Webhook (le plus simple) on
   propose un quick-start ; pour S3/GCS/Sheets/Supabase on accepte juste
   les inputs requis sans deviner. */
function CreateConnectorForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
    const { t } = useTranslation();
    const [name, setName] = useState('');
    const [kind, setKind] = useState<'s3' | 'gcs' | 'sheets' | 'supabase' | 'webhook'>('webhook');
    const [configJson, setConfigJson] = useState('');
    const [credsJson, setCredsJson] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Templates par kind pour aider l'user.
    const templates: Record<string, { config: string; credentials: string }> = {
        webhook: {
            config: JSON.stringify({ kind: 'webhook', url: 'https://your-server.com/webhook', method: 'POST' }, null, 2),
            credentials: JSON.stringify({ kind: 'webhook', authorization: 'Bearer YOUR_TOKEN' }, null, 2),
        },
        s3: {
            config: JSON.stringify({ kind: 's3', region: 'eu-west-3', bucket: 'my-bucket', prefix: 'exports/' }, null, 2),
            credentials: JSON.stringify({ kind: 's3', access_key_id: 'AKIA...', secret_access_key: '...' }, null, 2),
        },
        gcs: {
            config: JSON.stringify({ kind: 'gcs', bucket: 'my-bucket', prefix: 'exports/' }, null, 2),
            credentials: JSON.stringify({ kind: 'gcs', service_account_json: '{...full GCP service account JSON...}' }, null, 2),
        },
        sheets: {
            config: JSON.stringify({ kind: 'sheets', spreadsheet_id: '1AbcDef...', sheet_name: 'Leads', mode: 'append' }, null, 2),
            credentials: JSON.stringify({ kind: 'sheets', service_account_json: '{...full GCP service account JSON...}' }, null, 2),
        },
        supabase: {
            config: JSON.stringify({ kind: 'supabase', project_url: 'https://xxx.supabase.co', bucket: 'exports', prefix: 'leads/' }, null, 2),
            credentials: JSON.stringify({ kind: 'supabase', service_role_key: 'eyJ...' }, null, 2),
        },
    };

    const onKindChange = (k: typeof kind) => {
        setKind(k);
        setConfigJson(templates[k].config);
        setCredsJson(templates[k].credentials);
    };

    useEffect(() => {
        if (!configJson) onKindChange('webhook');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const submit = async () => {
        setSubmitting(true);
        setError(null);
        try {
            const config = JSON.parse(configJson);
            const credentials = credsJson.trim() ? JSON.parse(credsJson) : undefined;
            await api.connectorsCreate({ name, config, credentials });
            onCreated();
        } catch (e) {
            setError(String(e instanceof Error ? e.message : e));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ra-card" style={{ padding: 16, marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <strong style={{ color: 'var(--ra-fg-0)', fontSize: 13 }}>{t('connectors.create.title', 'Nouveau connector')}</strong>
                <button onClick={onCancel} className="ra-btn-secondary" style={{ padding: 4 }}><X size={12} /></button>
            </header>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase' }}>nom</span>
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Production S3 exports"
                    className="ra-input"
                    style={{ fontFamily: 'JetBrains Mono', fontSize: 12, padding: 8 }}
                />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase' }}>type</span>
                <select
                    value={kind}
                    onChange={(e) => onKindChange(e.target.value as typeof kind)}
                    className="ra-input"
                    style={{ padding: 8, fontSize: 12 }}
                >
                    <option value="webhook">webhook (POST HTTP)</option>
                    <option value="s3">s3 (AWS / R2 / MinIO / Wasabi)</option>
                    <option value="gcs">gcs (Google Cloud Storage)</option>
                    <option value="sheets">sheets (Google Sheets)</option>
                    <option value="supabase">supabase (Storage)</option>
                </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase' }}>config (JSON)</span>
                <textarea
                    value={configJson}
                    onChange={(e) => setConfigJson(e.target.value)}
                    rows={6}
                    className="ra-input"
                    style={{ fontFamily: 'JetBrains Mono', fontSize: 11, padding: 8 }}
                />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', textTransform: 'uppercase' }}>credentials (JSON, chiffrés en DB)</span>
                <textarea
                    value={credsJson}
                    onChange={(e) => setCredsJson(e.target.value)}
                    rows={5}
                    className="ra-input"
                    style={{ fontFamily: 'JetBrains Mono', fontSize: 11, padding: 8 }}
                />
            </label>

            {error && <div className="ra-banner-error">{error}</div>}

            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button onClick={onCancel} className="ra-btn-secondary">{t('connectors.create.cancel', 'Annuler')}</button>
                <button onClick={submit} disabled={!name.trim() || submitting} className="ra-btn-primary">
                    {submitting ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                    {t('connectors.create.submit', 'Créer')}
                </button>
            </div>
        </div>
    );
}
