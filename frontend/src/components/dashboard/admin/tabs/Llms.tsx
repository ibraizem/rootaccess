/**
 * LLMs tab — gestion runtime des LLM accessibles via l'API publique.
 *
 *   (a) Slots LLM locaux V3 — `ra_rapide` + `ra_equilibre` + `ra_profonde` + `ra_max` configurés via
 *       dropdowns (main + draft + mmproj), params engine, stats live.
 *       Le user externe ne voit que ces 2 noms publics ; admin choisit
 *       le GGUF derrière, change quand il veut, rien ne casse côté user.
 *   (b) Clés providers remote chiffrées (Cerebras, Groq, Gemini, OpenAI,
 *       Anthropic) — BYOK admin pour la revente.
 */

import { useEffect, useState } from 'react';
import { Cpu, RefreshCw, Zap, Key, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import { LlmSlotsCard } from './LlmSlotsCard';
import type { ProviderKeyInfo } from '../types';

export function LlmsTab() {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <LocalSlots />
            <RemoteProviders />
        </div>
    );
}

/* ─── (a) Slots LLM locaux V3 — ra_rapide + ra_equilibre + ra_profonde + ra_max ──────── */

function LocalSlots() {
    const [slots, setSlots] = useState<any[]>([]);
    const [availableGguf, setAvailableGguf] = useState<Array<{ label: string; value: string }>>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refresh = async () => {
        setLoading(true);
        setError(null);
        try {
            const [slotsRes, registered, orphans] = await Promise.all([
                api.llmSlotsList(),
                api.listLaboratoryModels(),
                api.scanLaboratoryOrphans(),
            ]);
            setSlots(slotsRes.slots);

            // Construit la liste des .gguf dispos (registered + orphans) pour
            // alimenter les dropdowns main/draft/mmproj des cards.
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
        } catch (e: any) {
            setError(e?.message ?? 'failed to load slots');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    // Poll toutes les 5s pour rafraîchir les stats live (active_seqs, etc.).
    useEffect(() => {
        const id = setInterval(refresh, 5000);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (loading && slots.length === 0) {
        return (
            <AdminCard
                icon={<Cpu size={14} />}
                title="Slots LLM publics"
                subtitle="chargement..."
            >
                <div style={{ padding: 14, color: 'var(--ra-fg-3)', fontSize: 12 }}>Chargement...</div>
            </AdminCard>
        );
    }

    if (error) {
        return (
            <AdminCard
                icon={<AlertTriangle size={14} />}
                title="Slots LLM publics — erreur"
                subtitle={error}
            >
                <button onClick={refresh} style={{
                    margin: 14,
                    padding: '6px 10px',
                    fontSize: 11,
                    border: '1px solid var(--ra-border)',
                    background: 'transparent',
                    color: 'var(--ra-fg-1)',
                    cursor: 'pointer',
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    <RefreshCw size={11} /> Retry
                </button>
            </AdminCard>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{
                padding: '10px 14px',
                background: 'var(--ra-bg-2)',
                border: '1px solid var(--ra-border)',
                fontSize: 11,
                color: 'var(--ra-fg-3)',
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            }}>
                <span style={{ color: 'var(--ra-accent)' }}>›</span>{' '}
                <strong style={{ color: 'var(--ra-fg-1)' }}>Slots publics</strong> — les users API ne voient que <code>ra_rapide</code>, <code>ra_equilibre</code>, <code>ra_profonde</code> et <code>ra_max</code>.
                Tu choisis le GGUF main + draft (speculative) + mmproj (vision) derrière chaque slot.
                Si tous slots vides, fallback Cerebras automatique côté <code>/v1/answer</code>.
            </div>
            {slots.map((slot) => (
                <LlmSlotsCard
                    key={slot.name}
                    slot={slot}
                    availableGguf={availableGguf}
                    onRefresh={refresh}
                />
            ))}
        </div>
    );
}


/* ─── (b) Providers remote — Cerebras uniquement ─────────────────────── */

const PROVIDER_META: Record<string, { label: string; defaultModel: string; latencyHint: string }> = {
    cerebras:  { label: 'Cerebras',  defaultModel: 'qwen-3-235b-a22b-thinking-2507', latencyHint: 'ultra rapide (LPU)' },
};

const PROVIDER_MODELS: Record<string, Array<{ value: string; label: string }>> = {
    cerebras: [
        { value: 'qwen-3-235b-a22b-thinking-2507', label: 'qwen-3-235b-a22b-thinking-2507' },
        { value: 'llama-3.1-8b',                    label: 'llama-3.1-8b' },
        { value: 'llama-3.1-70b',                   label: 'llama-3.1-70b' },
    ],
};

function RemoteProviders() {
    const [providers, setProviders] = useState<ProviderKeyInfo[] | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refresh = async () => {
        setRefreshing(true);
        try {
            const list = await api.listProviders();
            setProviders(list);
        } catch (e: any) {
            setError(e?.message ?? 'failed to load providers');
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    return (
        <AdminCard
            icon={<Key size={14} />}
            title="Providers remote (BYOK admin)"
            subtitle="clé Cerebras chiffrée (AES-256-GCM via BYOK_ENCRYPTION_KEY) · fallback unique"
            tone="default"
            actions={
                <button onClick={refresh} style={BTN_GHOST}>
                    <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} /> Refresh
                </button>
            }
        >
            {error && (
                <div style={{
                    padding: '10px 14px',
                    color: 'var(--ra-error)',
                    background: 'rgba(255,82,82,0.08)',
                    fontSize: 12,
                    marginBottom: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            )}

            {!providers && !error && (
                <div style={{ color: 'var(--ra-fg-3)', textAlign: 'center', padding: 30, fontSize: 13 }}>
                    chargement…
                </div>
            )}

            {providers && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {providers.map((p) => (
                        <ProviderRow
                            key={p.provider}
                            info={p}
                            onChange={refresh}
                        />
                    ))}
                </div>
            )}
        </AdminCard>
    );
}

function ProviderRow({ info, onChange }: { info: ProviderKeyInfo; onChange: () => void }) {
    const [editing, setEditing] = useState(false);
    const [apiKey, setApiKey] = useState('');
    const [defaultModel, setDefaultModel] = useState(info.default_model ?? PROVIDER_META[info.provider]?.defaultModel ?? '');
    const [busy, setBusy] = useState<'save' | 'test' | 'delete' | null>(null);
    const meta = PROVIDER_META[info.provider] ?? { label: info.provider, defaultModel: '', latencyHint: '' };
    const modelOptions = PROVIDER_MODELS[info.provider] ?? [];

    const save = async () => {
        if (!apiKey.trim()) return;
        setBusy('save');
        try {
            await api.upsertProviderKey(info.provider, { api_key: apiKey, default_model: defaultModel || undefined });
            setApiKey('');
            setEditing(false);
            onChange();
        } catch (e: any) {
            alert(e?.message ?? 'save failed');
        } finally {
            setBusy(null);
        }
    };

    const test = async () => {
        setBusy('test');
        try {
            await api.testProviderKey(info.provider);
            onChange();
        } catch (e: any) {
            alert(e?.message ?? 'test failed');
        } finally {
            setBusy(null);
        }
    };

    const remove = async () => {
        if (!confirm(`Supprimer la clé '${info.provider}' ?`)) return;
        setBusy('delete');
        try {
            await api.deleteProviderKey(info.provider);
            onChange();
        } catch (e: any) {
            alert(e?.message ?? 'delete failed');
        } finally {
            setBusy(null);
        }
    };

    return (
        <div style={{
            padding: 14,
            background: 'var(--ra-bg-0)',
            border: '1px solid var(--ra-border)',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <span style={{
                    color: 'var(--ra-fg-0)',
                    fontSize: 14,
                    fontWeight: 600,
                    fontFamily: 'var(--ra-font-display, "Fraunces", serif)',
                    minWidth: 110,
                }}>
                    {meta.label}
                </span>
                <StatusBadge variant={info.configured ? 'ok' : 'idle'}>
                    {info.configured ? 'configurée' : 'non configurée'}
                </StatusBadge>
                {info.last_test_ok != null && (
                    <StatusBadge variant={info.last_test_ok ? 'ok' : 'error'}>
                        {info.last_test_ok ? (
                            <>ping {info.last_ping_ms}ms <CheckCircle2 size={9} /></>
                        ) : (
                            <>ping failed <AlertTriangle size={9} /></>
                        )}
                    </StatusBadge>
                )}
                <span style={{
                    color: 'var(--ra-fg-3)',
                    fontSize: 11,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                    marginLeft: 'auto',
                }}>
                    {meta.latencyHint}
                </span>
            </div>

            {!editing ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ color: 'var(--ra-fg-2)', fontSize: 12, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                        default: {info.default_model ?? meta.defaultModel ?? '—'}
                    </span>
                    <div style={{ flex: 1 }} />
                    <button onClick={() => setEditing(true)} style={BTN_GHOST}>
                        {info.configured ? 'remplacer la clé' : 'ajouter la clé'}
                    </button>
                    {info.configured && (
                        <>
                            <button onClick={test} disabled={busy === 'test'} style={BTN_GHOST}>
                                <Zap size={11} /> {busy === 'test' ? 'test…' : 'test ping'}
                            </button>
                            <button
                                onClick={remove}
                                disabled={busy === 'delete'}
                                style={{ ...BTN_GHOST, color: 'var(--ra-error)', borderColor: 'rgba(255,82,82,0.3)' }}
                            >
                                {busy === 'delete' ? '…' : 'delete'}
                            </button>
                        </>
                    )}
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={`${meta.label} API key`}
                        style={INPUT}
                        autoFocus
                    />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                            default model
                        </span>
                        <select
                            value={defaultModel}
                            onChange={(e) => setDefaultModel(e.target.value)}
                            style={INPUT}
                        >
                            <option value="">— défaut du provider —</option>
                            {modelOptions.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                        </select>
                    </div>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button onClick={() => { setEditing(false); setApiKey(''); }} style={BTN_GHOST}>
                            cancel
                        </button>
                        <button
                            onClick={save}
                            disabled={!apiKey.trim() || busy === 'save'}
                            style={{
                                background: 'var(--ra-accent)',
                                color: '#000',
                                border: 'none',
                                padding: '6px 14px',
                                cursor: !apiKey.trim() || busy === 'save' ? 'not-allowed' : 'pointer',
                                fontSize: 11,
                                fontWeight: 500,
                                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                textTransform: 'uppercase',
                                letterSpacing: '0.08em',
                                opacity: !apiKey.trim() ? 0.5 : 1,
                            }}
                        >
                            {busy === 'save' ? 'saving…' : 'save (encrypted)'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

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
const INPUT: React.CSSProperties = {
    background: 'var(--ra-bg-1)',
    color: 'var(--ra-fg-0)',
    border: '1px solid var(--ra-border)',
    padding: '8px 10px',
    fontSize: 13,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    outline: 'none',
};
