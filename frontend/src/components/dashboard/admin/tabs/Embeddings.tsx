import { useEffect, useState } from 'react';
import {
    Boxes, RefreshCw, AlertTriangle, CheckCircle2,
    Star, Trash2, Download, Cpu,
} from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import type { EmbeddingSlotsList, EmbeddingSlotStatus } from '../types';

const COMMON_HF_REPOS: Array<{ value: string; dim: number; langs: string }> = [
    { value: 'BAAI/bge-small-en-v1.5',         dim: 384,  langs: 'EN' },
    { value: 'BAAI/bge-base-en-v1.5',          dim: 768,  langs: 'EN' },
    { value: 'BAAI/bge-large-en-v1.5',         dim: 1024, langs: 'EN' },
    { value: 'BAAI/bge-m3',                    dim: 1024, langs: '100+' },
    { value: 'intfloat/multilingual-e5-small', dim: 384,  langs: '100+' },
    { value: 'intfloat/multilingual-e5-base',  dim: 768,  langs: '100+' },
    { value: 'intfloat/multilingual-e5-large', dim: 1024, langs: '100+' },
    { value: 'sentence-transformers/all-MiniLM-L6-v2', dim: 384, langs: 'EN' },
    { value: 'Alibaba-NLP/gte-base-en-v1.5',   dim: 768,  langs: 'EN' },
    { value: 'Alibaba-NLP/gte-large-en-v1.5',  dim: 1024, langs: 'EN' },
];

const KV_OPTIONS = [
    { value: 'f16',    label: 'F16 — qualité max, RAM++' },
    { value: 'q8_0',   label: 'Q8_0 — recommandé' },
    { value: 'q5_0',   label: 'Q5_0' },
    { value: 'q4_0',   label: 'Q4_0' },
    { value: 'iq4_nl', label: 'IQ4_NL — RAM--' },
];

const SLOT_DEFS: Record<string, {
    label: string;
    purpose: string;
    suggestedRepo: string;
    isGguf: boolean;
}> = {
    allax_embed_fast: {
        label: 'allax_embed_fast',
        purpose: 'Standard fast — ranking + search rerank EN-centric, ultra-rapide (Candle)',
        suggestedRepo: 'BAAI/bge-small-en-v1.5',
        isGguf: false,
    },
    allax_embed_multi: {
        label: 'allax_embed_multi',
        purpose: 'Standard multilingue — RAG, leads, /v1/embed public (Candle)',
        suggestedRepo: 'BAAI/bge-m3',
        isGguf: false,
    },
    ra_embed: {
        label: 'ra_embed',
        purpose: 'GGUF — ton modèle Liquid AI fine-tuné via llama.cpp embeddings',
        suggestedRepo: '',
        isGguf: true,
    },
};

export function EmbeddingsTab() {
    const [list, setList] = useState<EmbeddingSlotsList | null>(null);
    const [availableGguf, setAvailableGguf] = useState<Array<{ label: string; value: string }>>([]);
    const [loading, setLoading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [msg, setMsg] = useState<string | null>(null);
    const [forms, setForms] = useState<Record<string, any>>({});

    const refresh = async () => {
        try {
            const [data, registered, orphans] = await Promise.all([
                api.listEmbeddingSlots(),
                api.listLaboratoryModels(),
                api.scanLaboratoryOrphans(),
            ]);
            setList(data);

            const ggufs: Array<{ label: string; value: string }> = [];
            for (const r of (registered ?? []) as any[]) {
                const p = r.aic_path ?? r.gguf_path ?? r.path;
                if (!p) continue;
                const name = r.name ?? p.split('/').pop() ?? p;
                ggufs.push({ value: p, label: `${name}  ·  ${p.split('/').pop()}` });
            }
            for (const o of (orphans?.orphans ?? []) as any[]) {
                const p = o.path ?? o;
                if (!p || ggufs.some((x) => x.value === p)) continue;
                ggufs.push({ value: p, label: `(orphan)  ${p.split('/').pop()}` });
            }
            setAvailableGguf(ggufs);

            setForms((prev) => {
                const next = { ...prev };
                for (const slot of data.slots) {
                    const key = slot.name;
                    const def = SLOT_DEFS[key];
                    if (!def) continue;
                    if (!next[key]) {
                        if (def.isGguf) {
                            next[key] = {
                                mode: 'gguf',
                                main_gguf_path: '',
                                n_ctx: '4096',
                                kv_mode: 'q8_0',
                                n_seq_max: '4',
                                set_as_default: false,
                            };
                        } else {
                            next[key] = {
                                mode: 'candle',
                                hf_repo: '',
                                hf_revision: '',
                                max_seq_len: '',
                                set_as_default: false,
                            };
                        }
                    }
                    if (slot.configured && slot.config) {
                        const cfg = slot.config;
                        if (cfg.mode === 'gguf' || def.isGguf) {
                            next[key] = {
                                mode: 'gguf',
                                main_gguf_path: cfg.main_gguf_path ?? '',
                                n_ctx: cfg.n_ctx?.toString() ?? '4096',
                                kv_mode: cfg.kv_mode ?? 'q8_0',
                                n_seq_max: cfg.n_seq_max?.toString() ?? '4',
                                set_as_default: slot.is_default,
                            };
                        } else {
                            next[key] = {
                                mode: 'candle',
                                hf_repo: cfg.hf_repo ?? '',
                                hf_revision: cfg.hf_revision ?? '',
                                max_seq_len: cfg.max_seq_len?.toString() ?? '',
                                set_as_default: slot.is_default,
                            };
                        }
                    }
                }
                return next;
            });
        } catch (e: any) {
            setError(e?.message ?? 'failed to load embedding slots');
        }
    };

    useEffect(() => { refresh(); }, []);

    const flashMsg = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000); };

    const handleLoad = async (slotName: string) => {
        const form = forms[slotName];
        if (!form) return;
        const def = SLOT_DEFS[slotName];
        if (!def) return;
        setError(null);
        setMsg(null);
        setLoading(slotName);
        try {
            const body: any = { mode: form.mode, set_as_default: form.set_as_default };
            if (def.isGguf) {
                if (!form.main_gguf_path) { setError('Sélectionne un GGUF'); return; }
                body.main_gguf_path = form.main_gguf_path;
                body.n_ctx = parseInt(form.n_ctx, 10) || 4096;
                body.kv_mode = form.kv_mode || undefined;
                body.n_seq_max = parseInt(form.n_seq_max, 10) || 4;
            } else {
                if (!form.hf_repo) { setError('Sélectionne un repo HF'); return; }
                body.hf_repo = form.hf_repo;
                body.hf_revision = form.hf_revision || undefined;
                body.max_seq_len = form.max_seq_len ? parseInt(form.max_seq_len, 10) : undefined;
            }
            await api.configureEmbeddingSlot(slotName, body);
            flashMsg(`slot ${slotName} chargé`);
            await refresh();
        } catch (e: any) {
            setError(e?.message ?? `load ${slotName} failed`);
        } finally {
            setLoading(null);
        }
    };

    const handleUnload = async (slotName: string) => {
        if (!confirm(`Décharger ${slotName} ? Les requêtes en cours terminent leur batch.`)) return;
        setError(null);
        setMsg(null);
        setLoading(slotName);
        try {
            await api.clearEmbeddingSlot(slotName);
            flashMsg(`slot ${slotName} déchargé`);
            await refresh();
        } catch (e: any) {
            setError(e?.message ?? `unload ${slotName} failed`);
        } finally {
            setLoading(null);
        }
    };

    const handleSetDefault = async (slotName: string) => {
        setError(null);
        setMsg(null);
        setLoading(slotName);
        try {
            await api.setDefaultEmbeddingSlot(slotName);
            flashMsg(`default → ${slotName}`);
            await refresh();
        } catch (e: any) {
            setError(e?.message ?? 'set-default failed');
        } finally {
            setLoading(null);
        }
    };

    const slotsByName: Record<string, EmbeddingSlotStatus | undefined> = {};
    if (list) {
        for (const s of list.slots) slotsByName[s.name] = s;
    }

    const slotKeys = Object.keys(SLOT_DEFS);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <AdminCard
                icon={<Boxes size={14} />}
                title="Slots embedding publics"
                subtitle="allax_embed_fast / allax_embed_multi (Candle) · ra_embed (GGUF)"
                status={
                    list ? (
                        <StatusBadge variant={list.default_slot ? 'ok' : 'warn'}>
                            {list.default_slot ? `default · ${list.default_slot}` : 'aucun default'}
                        </StatusBadge>
                    ) : null
                }
                actions={
                    <button onClick={refresh} style={BTN_GHOST}>
                        <RefreshCw size={11} /> Refresh
                    </button>
                }
            >
                {msg && (
                    <div style={ALERT_OK}>
                        <CheckCircle2 size={12} /> {msg}
                    </div>
                )}
                {error && (
                    <div style={ALERT_ERR}>
                        <AlertTriangle size={12} /> {error}
                    </div>
                )}
            </AdminCard>

            {slotKeys.map((key) => {
                const def = SLOT_DEFS[key];
                const slot = slotsByName[key];
                const form = forms[key];
                if (!def || !form) return null;

                return (
                    <AdminCard
                        key={key}
                        icon={def.isGguf ? <Cpu size={14} /> : <Boxes size={14} />}
                        title={def.label}
                        subtitle={def.purpose}
                        status={
                            slot?.configured ? (
                                <StatusBadge variant={slot.is_default ? 'ok' : 'idle'}>
                                    {slot.is_default ? '⭐ default' : 'loaded'}
                                </StatusBadge>
                            ) : (
                                <StatusBadge variant="idle">vide</StatusBadge>
                            )
                        }
                    >
                        {slot?.configured && slot.config && (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                                gap: 1,
                                background: 'var(--ra-border)',
                                border: '1px solid var(--ra-border)',
                                marginBottom: 12,
                            }}>
                                {def.isGguf ? (
                                    <>
                                        <Cell k="mode" v="gguf" />
                                        <Cell k="gguf" v={slot.config.main_gguf_path?.split('/').pop() ?? '—'} mono />
                                        <Cell k="n_ctx" v={slot.config.n_ctx?.toString() ?? '4096'} />
                                        <Cell k="kv_mode" v={slot.config.kv_mode ?? 'q8_0'} />
                                        <Cell k="n_seq_max" v={slot.config.n_seq_max?.toString() ?? '4'} />
                                        <Cell k="dim" v={slot.embedding_dim?.toString() ?? '—'} />
                                    </>
                                ) : (
                                    <>
                                        <Cell k="mode" v="candle" />
                                        <Cell k="hf_repo" v={slot.config.hf_repo ?? '—'} mono />
                                        <Cell k="revision" v={slot.config.hf_revision ?? 'main'} />
                                        <Cell k="max_seq_len" v={slot.config.max_seq_len?.toString() ?? '— (default)'} />
                                        <Cell k="dim" v={slot.embedding_dim?.toString() ?? '—'} />
                                    </>
                                )}
                            </div>
                        )}

                        {def.isGguf ? (
                            <GgufForm
                                form={form}
                                setForm={(upd) => setForms((p) => ({ ...p, [key]: { ...p[key], ...upd } }))}
                                availableGguf={availableGguf}
                            />
                        ) : (
                            <CandleForm
                                form={form}
                                setForm={(upd) => setForms((p) => ({ ...p, [key]: { ...p[key], ...upd } }))}
                                suggested={def.suggestedRepo}
                            />
                        )}

                        <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => handleLoad(key)}
                                disabled={loading === key}
                                style={{
                                    ...BTN_PRIMARY,
                                    cursor: loading === key ? 'wait' : 'pointer',
                                }}
                            >
                                <Download size={12} className={loading === key ? 'animate-spin' : ''} />
                                {loading === key ? 'chargement…' : slot?.configured ? 'reload (swap)' : 'load'}
                            </button>
                            {slot?.configured && !slot.is_default && (
                                <button onClick={() => handleSetDefault(key)} disabled={loading === key} style={BTN_GHOST}>
                                    <Star size={11} /> set default
                                </button>
                            )}
                            {slot?.configured && (
                                <button onClick={() => handleUnload(key)} disabled={loading === key} style={BTN_DANGER}>
                                    <Trash2 size={11} /> unload
                                </button>
                            )}
                        </div>

                        {def.isGguf && (
                            <p style={{ fontSize: 11, color: 'var(--ra-fg-3)', margin: '12px 0 0', lineHeight: 1.5 }}>
                                Charge ton GGUF Liquid AI via llama.cpp (embeddings=true). Les requêtes en cours
                                sur l'ancien modèle terminent leur batch puis la RAM se libère.
                            </p>
                        )}
                        {!def.isGguf && (
                            <p style={{ fontSize: 11, color: 'var(--ra-fg-3)', margin: '12px 0 0', lineHeight: 1.5 }}>
                                Le download HF peut prendre 5–60s au premier appel (cache local{' '}
                                <code style={CODE}>~/.cache/huggingface/</code>). Les requêtes en cours sur l'ancien
                                modèle terminent leur batch puis la RAM se libère automatiquement.
                            </p>
                        )}
                    </AdminCard>
                );
            })}

            <AdminCard
                icon={<Boxes size={14} />}
                title="Endpoints qui utilisent ces slots"
                subtitle="branchements internes (default slot transparent)"
            >
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ra-fg-2)', fontSize: 13, lineHeight: 1.7 }}>
                    <li><code style={CODE}>POST /v1/embed</code> — embeddings publics facturés</li>
                    <li><code style={CODE}>POST /v1/route/classify</code> — classification zéro-shot par cosine similarity</li>
                    <li><code style={CODE}>POST /v1/search</code> (mode Pro) — rerank des résultats web par cosine</li>
                    <li><code style={CODE}>POST /v1/answer</code> (Balanced/Deep) — rerank des sources RAG par cosine</li>
                    <li><code style={CODE}>POST /v1/leads/extract</code> — rank des pages contact-likely</li>
                    <li><code style={CODE}>POST /v1/corpus/.../search</code> — query embeddings + pgvector cosine</li>
                </ul>
            </AdminCard>
        </div>
    );
}

/* ─── Form sous-composants ──────────────────────────────────────────────── */

function CandleForm({ form, setForm, suggested }: {
    form: any; setForm: (upd: any) => void; suggested: string;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Field label="mode">
                <span style={{ fontSize: 12, color: 'var(--ra-fg-2)', fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>candle</span>
            </Field>
            <Field label="hf_repo">
                <select value={form.hf_repo} onChange={(e) => setForm({ hf_repo: e.target.value })} style={INPUT}>
                    <option value="">— sélectionner un modèle —</option>
                    {COMMON_HF_REPOS.map((r) => (
                        <option key={r.value} value={r.value}>{r.value} ({r.dim}-dim · {r.langs})</option>
                    ))}
                </select>
                <span style={HINT}>suggéré : <code style={CODE}>{suggested}</code></span>
            </Field>
            <Field label="hf_revision (optionnel)">
                <input type="text" value={form.hf_revision} onChange={(e) => setForm({ hf_revision: e.target.value })} placeholder="main, ou commit hash pour pin prod" style={INPUT} />
            </Field>
            <Field label="max_seq_len (optionnel, 64–8192)">
                <input type="number" min={64} max={8192} value={form.max_seq_len} onChange={(e) => setForm({ max_seq_len: e.target.value })} placeholder="default tokenizer" style={INPUT} />
            </Field>
            <Checkbox label="Promouvoir ce slot comme default après le load" checked={form.set_as_default} onChange={(v) => setForm({ set_as_default: v })} />
        </div>
    );
}

function GgufForm({ form, setForm, availableGguf }: {
    form: any; setForm: (upd: any) => void; availableGguf: Array<{ label: string; value: string }>;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Field label="mode">
                <span style={{ fontSize: 12, color: 'var(--ra-accent)', fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>gguf</span>
            </Field>
            <Field label="GGUF model *">
                <select value={form.main_gguf_path} onChange={(e) => setForm({ main_gguf_path: e.target.value })} style={INPUT}>
                    <option value="">— sélectionner un GGUF —</option>
                    {availableGguf.map((g) => (
                        <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                </select>
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <Field label="n_ctx">
                    <input type="number" value={form.n_ctx} onChange={(e) => setForm({ n_ctx: e.target.value })} style={INPUT} />
                </Field>
                <Field label="kv_mode">
                    <select value={form.kv_mode} onChange={(e) => setForm({ kv_mode: e.target.value })} style={INPUT}>
                        {KV_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </select>
                </Field>
                <Field label="n_seq_max">
                    <input type="number" value={form.n_seq_max} onChange={(e) => setForm({ n_seq_max: e.target.value })} style={INPUT} />
                </Field>
            </div>
            <Checkbox label="Promouvoir ce slot comme default après le load" checked={form.set_as_default} onChange={(v) => setForm({ set_as_default: v })} />
        </div>
    );
}

/* ─── Helpers UI ────────────────────────────────────────────────────────── */

function Cell({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
    return (
        <div style={{ background: 'var(--ra-bg-1)', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12 }}>
            <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{k}</span>
            <span style={{ color: 'var(--ra-fg-0)', fontWeight: 600, fontFamily: mono ? 'var(--ra-font-mono, "JetBrains Mono", monospace)' : 'inherit' }}>{v}</span>
        </div>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</label>
            {children}
        </div>
    );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ra-fg-2)', cursor: 'pointer' }}>
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
            {label}
        </label>
    );
}

const INPUT: React.CSSProperties = {
    background: 'var(--ra-bg-1)',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-0)',
    padding: '7px 10px',
    fontSize: 12,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
};
const HINT: React.CSSProperties = { fontSize: 11, color: 'var(--ra-fg-3)', lineHeight: 1.5 };
const CODE: React.CSSProperties = {
    background: 'var(--ra-bg-0)', color: 'var(--ra-accent)',
    padding: '1px 6px', fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)', fontSize: 11,
};
const BTN_PRIMARY: React.CSSProperties = {
    background: 'var(--ra-accent)', color: '#000', border: 'none',
    padding: '8px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 600,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    letterSpacing: '0.06em', textTransform: 'uppercase',
    display: 'inline-flex', alignItems: 'center', gap: 6,
};
const BTN_GHOST: React.CSSProperties = {
    background: 'transparent', border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-2)', padding: '7px 12px', cursor: 'pointer',
    fontSize: 11, fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 5,
};
const BTN_DANGER: React.CSSProperties = {
    ...BTN_GHOST, color: 'var(--ra-error)', borderColor: 'rgba(255,82,82,0.3)',
};
const ALERT_OK: React.CSSProperties = {
    padding: '8px 12px', border: '1px solid var(--ra-accent)',
    background: 'rgba(214,255,58,0.08)', color: 'var(--ra-accent)',
    fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8,
};
const ALERT_ERR: React.CSSProperties = {
    padding: '8px 12px', border: '1px solid var(--ra-error)',
    background: 'rgba(255,82,82,0.08)', color: 'var(--ra-error)',
    fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8,
};
