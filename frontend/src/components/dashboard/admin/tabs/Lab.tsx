/**
 * Lab tab — conversion safetensors → GGUF + inventory disque + scan orphans.
 *
 * Backend :
 *  - POST /admin/lab/model/import        (multipart : weights + config + tokenizer)
 *  - POST /admin/lab/model/import-direct (GGUF déjà préparé)
 *  - GET  /admin/lab/models              (liste DB)
 *  - DELETE /admin/lab/models/:id
 *  - GET  /admin/lab/scan                (orphans FS vs DB)
 *  - POST /admin/lab/scan/register       (importer un orphan en DB)
 *  - POST /admin/lab/model/load          (charger en pool)
 */

import { Fragment, useEffect, useState } from 'react';
import { Beaker, Upload, Database, RefreshCw, Trash2, Play, Archive, AlertTriangle, CheckCircle2, X, Cpu } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import type { Diag } from '../types';

interface Props { diag: Diag | null; active: boolean }

export function LabTab({ active }: Props) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ConvertCard />
            <InventoryCard active={active} />
        </div>
    );
}

/* ─── Conversion safetensors → GGUF ───────────────────────────────────── */

function ConvertCard() {
    const [name, setName] = useState('');
    const [target, setTarget] = useState<'main' | 'draft'>('main');
    const [precision, setPrecision] = useState('q6_k');
    const [weights, setWeights] = useState<File[]>([]);
    const [config, setConfig] = useState<File | null>(null);
    const [tokenizer, setTokenizer] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    const reset = () => {
        setName(''); setWeights([]); setConfig(null); setTokenizer(null);
    };

    const submit = async () => {
        if (weights.length === 0 || !config) {
            setMsg({ text: 'weights + config.json requis', type: 'error' });
            return;
        }
        setBusy(true);
        setMsg(null);
        const fd = new FormData();
        if (name.trim()) fd.append('name', name.trim());
        fd.append('target', target);
        fd.append('precision', precision);
        for (const w of weights) fd.append('weights', w, w.name);
        fd.append('config', config, config.name);
        if (tokenizer) fd.append('tokenizer', tokenizer, tokenizer.name);

        try {
            const token = localStorage.getItem('zl_token') ?? '';
            const resp = await fetch(`${import.meta.env.VITE_API_URL || ''}/admin/lab/model/import`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: fd,
            });
            if (!resp.ok) {
                const txt = await resp.text();
                throw new Error(`${resp.status} — ${txt.slice(0, 240)}`);
            }
            const j = await resp.json();
            setMsg({ text: `Converti : ${j.aic_path ?? j.path ?? 'OK'}`, type: 'success' });
            reset();
        } catch (e: any) {
            setMsg({ text: e?.message ?? 'conversion échouée', type: 'error' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <AdminCard
            icon={<Beaker size={14} />}
            title="Convertir un modèle HuggingFace → GGUF"
            subtitle="safetensors (FP16/BF16/FP32/FP8 E4M3/E5M2) → GGUF quantisé"
            tone="saffron"
            status={busy ? <StatusBadge variant="warn" pulse>conversion…</StatusBadge> : null}
        >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <TextField label="Nom (optionnel)" placeholder="qwen-3-0.6b-q6k" value={name} onChange={setName} />
                <SelectField
                    label="Précision GGUF"
                    value={precision}
                    onChange={setPrecision}
                    options={[
                        { value: 'f16',  label: 'F16 (no quant)' },
                        { value: 'bf16', label: 'BF16' },
                        { value: 'f32',  label: 'F32 (raw)' },
                        { value: 'q8_0', label: 'Q8_0 (8-bit)' },
                        { value: 'q6_k', label: 'Q6_K (recommandé)' },
                        { value: 'q5_k', label: 'Q5_K' },
                        { value: 'q4_k', label: 'Q4_K_M' },
                        { value: 'q4_0', label: 'Q4_0' },
                        { value: 'q3_k', label: 'Q3_K_M' },
                        { value: 'q2_k', label: 'Q2_K' },
                    ]}
                />
                <SelectField
                    label="Target"
                    value={target}
                    onChange={(v) => setTarget(v as 'main' | 'draft')}
                    options={[
                        { value: 'main',  label: 'main (modèle principal)' },
                        { value: 'draft', label: 'draft (spec decoding)' },
                    ]}
                />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 12 }}>
                <FilePicker
                    label="Weights (.safetensors)"
                    sub={weights.length > 0 ? `${weights.length} fichier(s) · ${formatBytes(weights.reduce((s, f) => s + f.size, 0))}` : 'shardés OK'}
                    accept=".safetensors"
                    multiple
                    onChange={(files) => setWeights(files)}
                />
                <FilePicker
                    label="config.json"
                    sub={config ? config.name : 'requis'}
                    accept=".json"
                    onChange={(f) => setConfig(f[0] ?? null)}
                />
                <FilePicker
                    label="tokenizer.json"
                    sub={tokenizer ? tokenizer.name : 'optionnel'}
                    accept=".json"
                    onChange={(f) => setTokenizer(f[0] ?? null)}
                />
            </div>

            {msg && (
                <div style={{
                    marginTop: 12,
                    padding: '8px 12px',
                    border: `1px solid ${msg.type === 'success' ? 'var(--ra-accent)' : 'var(--ra-error)'}`,
                    background: msg.type === 'success' ? 'rgba(214,255,58,0.08)' : 'rgba(255,82,82,0.08)',
                    color: msg.type === 'success' ? 'var(--ra-accent)' : 'var(--ra-error)',
                    fontSize: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    {msg.type === 'success' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                    {msg.text}
                </div>
            )}

            <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                <button
                    onClick={submit}
                    disabled={busy || weights.length === 0 || !config}
                    style={{
                        background: 'var(--ra-accent)',
                        color: '#000',
                        border: 'none',
                        padding: '9px 16px',
                        cursor: busy ? 'wait' : (weights.length === 0 || !config) ? 'not-allowed' : 'pointer',
                        opacity: (weights.length === 0 || !config) ? 0.5 : 1,
                        fontSize: 12,
                        fontWeight: 500,
                        fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                    }}
                >
                    <Upload size={12} /> {busy ? 'conversion…' : 'convertir → GGUF'}
                </button>
                <button onClick={reset} disabled={busy} style={BTN_GHOST}>reset</button>
            </div>
        </AdminCard>
    );
}

/* ─── Inventory + orphans scan ────────────────────────────────────────── */

/** Config éditable au chargement d'un modèle (admin-only). */
interface LoadConfig {
    rowId: string;
    name: string;
    ggufPath: string;
    nCtx: string;
    kvMode: string;
    nSeqMax: string;
    setAsDefault: boolean;
    draftPath: string;
    mmprojPath: string;
    busy: boolean;
    error: string | null;
}

const DEFAULT_LOAD_CONFIG = (m: any): LoadConfig => ({
    rowId: m.id,
    name: m.name ?? '',
    ggufPath: m.aic_path ?? m.gguf_path ?? m.path ?? '',
    nCtx: '4096',
    kvMode: 'q8_0',
    nSeqMax: '16',
    setAsDefault: false,
    draftPath: '',
    mmprojPath: '',
    busy: false,
    error: null,
});

function InventoryCard({ active }: { active: boolean }) {
    const [registered, setRegistered] = useState<any[]>([]);
    const [orphans, setOrphans] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [loadConfig, setLoadConfig] = useState<LoadConfig | null>(null);

    const refresh = async () => {
        try {
            const [r, s] = await Promise.all([
                api.listLaboratoryModels(),
                api.scanLaboratoryOrphans(),
            ]);
            setRegistered(r ?? []);
            setOrphans(s?.orphans ?? []);
        } catch (e: any) {
            setError(e?.message ?? 'inventory load failed');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (active) refresh();
    }, [active]);

    const handleDelete = async (id: string) => {
        if (!confirm('Supprimer ce modèle (DB + fichier GGUF) ?')) return;
        try {
            await api.deleteLaboratoryModel(id);
            refresh();
        } catch (e: any) {
            alert(e?.message ?? 'delete failed');
        }
    };

    const handleOpenLoad = (m: any) => {
        const ggufPath = m.aic_path ?? m.gguf_path ?? m.path;
        if (!ggufPath) {
            alert('Path GGUF introuvable sur cette entrée');
            return;
        }
        setLoadConfig(DEFAULT_LOAD_CONFIG(m));
    };

    const handleConfirmLoad = async () => {
        if (!loadConfig) return;
        const nCtx = parseInt(loadConfig.nCtx, 10);
        const nSeqMax = parseInt(loadConfig.nSeqMax, 10);
        if (!Number.isFinite(nCtx) || nCtx < 256 || nCtx > 1_048_576) {
            setLoadConfig({ ...loadConfig, error: 'n_ctx invalide (256–1 048 576)' });
            return;
        }
        if (!Number.isFinite(nSeqMax) || nSeqMax < 1 || nSeqMax > 256) {
            setLoadConfig({ ...loadConfig, error: 'n_seq_max invalide (1–256)' });
            return;
        }
        setLoadConfig({ ...loadConfig, busy: true, error: null });
        try {
            await api.loadLaboratoryModel({
                gguf_path: loadConfig.ggufPath,
                name: loadConfig.name || undefined,
                n_ctx: nCtx,
                kv_mode: loadConfig.kvMode || undefined,
                n_seq_max: nSeqMax,
                set_as_default: loadConfig.setAsDefault,
                draft_gguf_path: loadConfig.draftPath.trim() || undefined,
                mmproj_path: loadConfig.mmprojPath.trim() || undefined,
            });
            setLoadConfig(null);
            alert(`Modèle '${loadConfig.name}' chargé. Va dans l'onglet LLMs.`);
            refresh();
        } catch (e: any) {
            setLoadConfig({ ...loadConfig, busy: false, error: e?.message ?? 'load failed' });
        }
    };

    const handleRegisterOrphan = async (path: string) => {
        const name = prompt('Nom à enregistrer :', path.split('/').pop()?.replace('.gguf', '') ?? '');
        if (!name) return;
        try {
            await api.registerOrphan({ path, name });
            refresh();
        } catch (e: any) {
            alert(e?.message ?? 'register failed');
        }
    };

    return (
        <AdminCard
            icon={<Database size={14} />}
            title={`Inventory GGUF (${registered.length} enregistrés · ${orphans.length} orphans)`}
            subtitle="modèles disponibles sur disque vs registered en DB"
            actions={
                <button onClick={refresh} disabled={loading} style={BTN_GHOST}>
                    <RefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            }
            bodyPadding={0}
        >
            {error && (
                <div style={{ padding: '10px 14px', color: 'var(--ra-error)', fontSize: 12 }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            )}

            {loading && (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--ra-fg-3)' }}>chargement…</div>
            )}

            {!loading && (
                <div>
                    {registered.map((m) => (
                        <Fragment key={m.id}>
                            <div style={ROW_STYLE}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ color: 'var(--ra-fg-0)', fontSize: 13, fontWeight: 600 }}>
                                        {m.name ?? '—'}
                                    </div>
                                    <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                                        {m.aic_path ?? m.path ?? '—'} · {m.quantization ?? '?'}
                                    </div>
                                </div>
                                <StatusBadge variant={m.status === 'ready' ? 'ok' : 'idle'}>
                                    {m.status ?? 'unknown'}
                                </StatusBadge>
                                <button
                                    onClick={() => handleOpenLoad(m)}
                                    disabled={loadConfig?.rowId === m.id}
                                    style={BTN_GHOST}
                                >
                                    <Play size={11} /> {loadConfig?.rowId === m.id ? 'config…' : 'load'}
                                </button>
                                <button
                                    onClick={() => handleDelete(m.id)}
                                    style={{ ...BTN_GHOST, color: 'var(--ra-error)', borderColor: 'rgba(255,82,82,0.3)' }}
                                >
                                    <Trash2 size={11} />
                                </button>
                            </div>
                            {loadConfig && loadConfig.rowId === m.id && (
                                <LoadConfigForm
                                    config={loadConfig}
                                    onChange={setLoadConfig}
                                    onCancel={() => setLoadConfig(null)}
                                    onConfirm={handleConfirmLoad}
                                    availableGguf={collectAvailableGguf(registered, orphans, m)}
                                />
                            )}
                        </Fragment>
                    ))}

                    {orphans.length > 0 && (
                        <div style={{ padding: '10px 14px', background: 'var(--ra-bg-2)', borderTop: '1px solid var(--ra-border)' }}>
                            <div style={{ color: 'var(--ra-warn)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 }}>
                                <Archive size={11} style={{ display: 'inline', marginRight: 4 }} />
                                Orphans détectés ({orphans.length})
                            </div>
                            {orphans.map((o, i) => (
                                <div key={i} style={ROW_STYLE}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ color: 'var(--ra-fg-0)', fontSize: 13 }}>{o.name_hint ?? '—'}</div>
                                        <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                                            {o.path} · {formatBytes(o.size_bytes)}
                                        </div>
                                    </div>
                                    <button onClick={() => handleRegisterOrphan(o.path)} style={BTN_GHOST}>
                                        <Upload size={11} /> register
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {registered.length === 0 && orphans.length === 0 && !error && (
                        <div style={{ padding: 32, textAlign: 'center', color: 'var(--ra-fg-3)', fontSize: 13 }}>
                            Aucun modèle. Utilise le converter ci-dessus pour en créer un.
                        </div>
                    )}
                </div>
            )}
        </AdminCard>
    );
}

/* ─── Inventory helper : agrège tous les .gguf disponibles ───────────────
 * Concatène les modèles registered (déjà import en DB) + orphans (présents
 * dans le dossier mais non encore registered). Exclut le main courant (on ne
 * peut pas s'auto-utiliser comme draft). Renvoie une liste `{ label, value }`
 * pour alimenter un SelectField. */
function collectAvailableGguf(
    registered: any[],
    orphans: any[],
    excludeMain: any,
): Array<{ label: string; value: string }> {
    const mainPath = excludeMain?.aic_path ?? excludeMain?.gguf_path ?? excludeMain?.path ?? '';
    const out: Array<{ label: string; value: string }> = [];

    for (const r of registered) {
        const p = r.aic_path ?? r.gguf_path ?? r.path;
        if (!p || p === mainPath) continue;
        const name = r.name ?? p.split('/').pop() ?? p;
        out.push({ value: p, label: `${name}  ·  ${p.split('/').pop()}` });
    }
    for (const o of orphans) {
        const p = o.path ?? o;
        if (!p || p === mainPath) continue;
        // skip si déjà dans registered
        if (out.some((x) => x.value === p)) continue;
        out.push({ value: p, label: `(orphan)  ${p.split('/').pop()}` });
    }
    return out;
}

/* ─── Load config form (inline dialog) ────────────────────────────────── */

function LoadConfigForm({
    config,
    onChange,
    onCancel,
    onConfirm,
    availableGguf,
}: {
    config: LoadConfig;
    onChange: (c: LoadConfig) => void;
    onCancel: () => void;
    onConfirm: () => void;
    availableGguf: Array<{ label: string; value: string }>;
}) {
    return (
        <div style={{
            padding: '14px 16px',
            background: 'var(--ra-bg-2)',
            borderBottom: '1px solid var(--ra-border)',
            borderLeft: '2px solid var(--ra-accent)',
        }}>
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
                color: 'var(--ra-accent)',
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            }}>
                <Cpu size={12} />
                Paramètres engine — `{config.name}`
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 12,
                marginBottom: 12,
            }}>
                <TextField
                    label="n_ctx (taille contexte)"
                    placeholder="4096"
                    value={config.nCtx}
                    onChange={(v) => onChange({ ...config, nCtx: v })}
                />
                <SelectField
                    label="kv_mode (quant KV cache)"
                    value={config.kvMode}
                    onChange={(v) => onChange({ ...config, kvMode: v })}
                    options={[
                        { value: 'f16',    label: 'F16 (qualité max, RAM++)' },
                        { value: 'q8_0',   label: 'Q8_0 (recommandé)' },
                        { value: 'q5_0',   label: 'Q5_0' },
                        { value: 'q4_0',   label: 'Q4_0' },
                        { value: 'iq4_nl', label: 'IQ4_NL (RAM--)' },
                    ]}
                />
                <TextField
                    label="n_seq_max (concurrence CB)"
                    placeholder="16"
                    value={config.nSeqMax}
                    onChange={(v) => onChange({ ...config, nSeqMax: v })}
                />
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
                marginBottom: 12,
            }}>
                <SelectField
                    label="draft model (speculative decoding, optionnel)"
                    value={config.draftPath}
                    onChange={(v) => onChange({ ...config, draftPath: v })}
                    options={[
                        { value: '', label: '— aucun (pas de speculative) —' },
                        ...availableGguf,
                    ]}
                />
                <SelectField
                    label="mmproj (vision encoder, optionnel)"
                    value={config.mmprojPath}
                    onChange={(v) => onChange({ ...config, mmprojPath: v })}
                    options={[
                        { value: '', label: '— aucun (pas de vision) —' },
                        ...availableGguf,
                    ]}
                />
            </div>

            <label style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
                color: 'var(--ra-fg-1)',
                fontSize: 12,
                cursor: 'pointer',
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            }}>
                <input
                    type="checkbox"
                    checked={config.setAsDefault}
                    onChange={(e) => onChange({ ...config, setAsDefault: e.target.checked })}
                    style={{ accentColor: 'var(--ra-accent)' }}
                />
                set_as_default — devient le modèle par défaut pour les requêtes sans `model` explicite
            </label>

            {config.error && (
                <div style={{
                    padding: '8px 12px',
                    marginBottom: 12,
                    border: '1px solid var(--ra-error)',
                    background: 'rgba(255,82,82,0.08)',
                    color: 'var(--ra-error)',
                    fontSize: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <AlertTriangle size={12} /> {config.error}
                </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
                <button
                    onClick={onConfirm}
                    disabled={config.busy}
                    style={{
                        background: 'var(--ra-accent)',
                        color: '#000',
                        border: 'none',
                        padding: '8px 14px',
                        cursor: config.busy ? 'wait' : 'pointer',
                        opacity: config.busy ? 0.6 : 1,
                        fontSize: 12,
                        fontWeight: 500,
                        fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    <Play size={11} /> {config.busy ? 'chargement…' : 'load engine'}
                </button>
                <button onClick={onCancel} disabled={config.busy} style={BTN_GHOST}>
                    <X size={11} /> cancel
                </button>
            </div>
        </div>
    );
}

/* ─── Form helpers ────────────────────────────────────────────────────── */

function TextField({ label, placeholder, value, onChange }: {
    label: string; placeholder?: string; value: string; onChange: (v: string) => void;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={F_LABEL}>{label}</span>
            <input type="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={F_INPUT} />
        </div>
    );
}
function SelectField({ label, value, onChange, options }: {
    label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={F_LABEL}>{label}</span>
            <select value={value} onChange={(e) => onChange(e.target.value)} style={F_INPUT}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
        </div>
    );
}
function FilePicker({ label, sub, accept, multiple = false, onChange }: {
    label: string; sub: string; accept: string; multiple?: boolean; onChange: (files: File[]) => void;
}) {
    return (
        <label style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            padding: 12,
            background: 'var(--ra-bg-0)',
            border: '1px dashed var(--ra-border)',
            cursor: 'pointer',
            transition: 'border-color 100ms linear',
        }}>
            <span style={F_LABEL}>{label}</span>
            <span style={{ color: 'var(--ra-fg-2)', fontSize: 11, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>{sub}</span>
            <input
                type="file"
                accept={accept}
                multiple={multiple}
                onChange={(e) => onChange(Array.from(e.target.files ?? []))}
                style={{ display: 'none' }}
            />
        </label>
    );
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const F_LABEL: React.CSSProperties = {
    color: 'var(--ra-fg-3)',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
};
const F_INPUT: React.CSSProperties = {
    background: 'var(--ra-bg-0)',
    color: 'var(--ra-fg-0)',
    border: '1px solid var(--ra-border)',
    padding: '8px 10px',
    fontSize: 13,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    outline: 'none',
};
const ROW_STYLE: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 14px',
    borderBottom: '1px solid var(--ra-border)',
};
const BTN_GHOST: React.CSSProperties = {
    background: 'transparent',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-2)',
    padding: '5px 10px',
    cursor: 'pointer',
    fontSize: 11,
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
};
