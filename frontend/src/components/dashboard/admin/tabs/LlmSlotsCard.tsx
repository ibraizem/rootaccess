/**
 * Card unique pour un slot LLM public (`ra_rapide`, `ra_equilibre`, `ra_profonde` ou `ra_max`).
 *
 * Affiche :
 *   - Status (configured / empty)
 *   - Si configured : main GGUF, draft GGUF, mmproj, params, stats live, buttons "Reconfigurer" + "Clear"
 *   - Si empty     : form de configuration (3 dropdowns + params)
 *
 * Aucun nom de fichier GGUF interne n'est exposé côté user public — c'est
 * uniquement l'admin qui voit (via ce composant). L'API publique ne connaît
 * que `ra_rapide` / `ra_equilibre` / `ra_profonde` / `ra_max`.
 */

import { useState, useCallback } from 'react';
import { Cpu, Loader2, Play, Trash2, RefreshCw, Activity, Eye, Zap, AlertCircle } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';

const BTN_GHOST = {
    display: 'inline-flex' as const,
    alignItems: 'center' as const,
    gap: 6,
    padding: '5px 10px',
    fontSize: 11,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    background: 'transparent',
    color: 'var(--ra-fg-1)',
    border: '1px solid var(--ra-border)',
    cursor: 'pointer' as const,
};
const BTN_PRIMARY = {
    ...BTN_GHOST,
    color: 'var(--ra-accent)',
    borderColor: 'var(--ra-accent)',
};
const BTN_DANGER = {
    ...BTN_GHOST,
    color: 'var(--ra-error, #f88)',
    borderColor: 'rgba(255,82,82,0.3)',
};

// Presets hardcodés (mirroir du backend llm_slots.rs)
interface SlotPreset {
    n_ctx: number;
    kv_mode: string | null;
    n_seq_max: number;
    threads: number | null;
    recommended_gguf: string;
    recommended_draft: string | null;
}

const SLOT_PRESETS: Record<string, SlotPreset> = {
    ra_rapide:       { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 4,  threads: null, recommended_gguf: 'LFM2-1.2B-RAG-Q5_K_M.gguf',       recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_equilibre:    { n_ctx: 16384, kv_mode: 'q8_0', n_seq_max: 4,  threads: 8,    recommended_gguf: 'LFM2-1.2B-RAG-Q5_K_M.gguf',       recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_profonde:     { n_ctx: 32768, kv_mode: 'q8_0', n_seq_max: 2,  threads: 8,    recommended_gguf: 'LFM2.5-8B-A1B-Q4_K_M.gguf',       recommended_draft: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf' },
    ra_max:          { n_ctx: 32768, kv_mode: 'f16',  n_seq_max: 1,  threads: 8,    recommended_gguf: 'LFM2.5-8B-A1B-Q4_K_M.gguf',       recommended_draft: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf' },
    ra_rephrase:     { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 8,  threads: null, recommended_gguf: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf', recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_translate:    { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 8,  threads: null, recommended_gguf: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf', recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_transcript:   { n_ctx: 16384, kv_mode: 'q8_0', n_seq_max: 4,  threads: 8,    recommended_gguf: 'LFM2-2.6B-Transcript-Q4_K_M.gguf',   recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_extract:      { n_ctx: 16384, kv_mode: 'q8_0', n_seq_max: 4,  threads: 8,    recommended_gguf: 'LFM2-350M-Extract-Q8_0.gguf',      recommended_draft: null },
    ra_chat:         { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 16, threads: null, recommended_gguf: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf', recommended_draft: 'LFM2.5-350M-Q8_0.gguf' },
    ra_classify:     { n_ctx: 4096,  kv_mode: 'q8_0', n_seq_max: 32, threads: null, recommended_gguf: 'LFM2-ColBERT-350M-Q8_0.gguf',       recommended_draft: null },
    ra_expand:       { n_ctx: 4096,  kv_mode: 'q8_0', n_seq_max: 32, threads: null, recommended_gguf: 'LFM2.5-350M-Q8_0.gguf',           recommended_draft: null },
    ra_colbert:      { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 16, threads: null, recommended_gguf: 'LFM2-ColBERT-350M-Q8_0.gguf',       recommended_draft: null },
    ra_scoring:      { n_ctx: 8192,  kv_mode: 'q8_0', n_seq_max: 8,  threads: null, recommended_gguf: 'LFM2.5-350M-Q8_0.gguf',           recommended_draft: null },
    ra_documents:    { n_ctx: 16384, kv_mode: 'q8_0', n_seq_max: 4,  threads: 8,    recommended_gguf: 'LFM2.5-230M-F16.gguf',           recommended_draft: null },
};

function getSlotPreset(slotName: string): SlotPreset | undefined {
    return SLOT_PRESETS[slotName];
}

interface SlotDataConfig {
    main_gguf_path: string;
    draft_gguf_path?: string;
    mmproj_path?: string;
    n_ctx: number;
    kv_mode?: string;
    n_seq_max: number;
    threads?: number;
    preset?: string; // 'fast' | 'balanced' | 'deep' | 'max' | 'rephrase' | 'translate' | 'transcript' | 'extract' | 'chat' | 'classify' | 'expand' | 'colbert' | 'scoring' | 'documents'
}

interface SlotData {
    name: string;
    configured: boolean;
    config?: SlotDataConfig;
    stats?: {
        active_seqs: number;
        pending_submits: number;
        pending_vision: number;
        pending_spec: number;
        n_seq_max: number;
        total_decode_ticks: number;
        total_seqs_served: number;
        drain_barrier_ticks: number;
        vision_wait_p99_ms: number;
    };
    has_draft: boolean;
    has_vision: boolean;
}

interface AvailableGguf {
    label: string;
    value: string;
}

export function LlmSlotsCard({
    slot,
    availableGguf,
    onRefresh,
}: {
    slot: SlotData;
    availableGguf: AvailableGguf[];
    onRefresh: () => void;
}) {
    const [editing, setEditing] = useState(false);

    return (
        <AdminCard
            icon={<Cpu size={14} />}
            title={`Slot ${slot.name}`}
            subtitle={
                slot.configured
                    ? `Configuré · main GGUF + ${slot.has_draft ? 'draft (speculative)' : 'pas de draft'}${slot.has_vision ? ' + vision' : ''}`
                    : 'Vide — clique "Configurer" pour charger un modèle'
            }
            actions={
                <button onClick={onRefresh} style={BTN_GHOST}>
                    <RefreshCw size={11} /> Refresh
                </button>
            }
        >
            {!slot.configured && !editing && (
                <EmptySlotView onConfigure={() => setEditing(true)} />
            )}

            {slot.configured && !editing && slot.config && (
                <ConfiguredSlotView
                    slot={slot}
                    config={slot.config}
                    onEdit={() => setEditing(true)}
                    onRefresh={onRefresh}
                />
            )}

            {editing && (
                <ConfigureSlotForm
                    slotName={slot.name}
                    availableGguf={availableGguf}
                    initial={slot.config}
                    onCancel={() => setEditing(false)}
                    onSaved={() => { setEditing(false); onRefresh(); }}
                />
            )}
        </AdminCard>
    );
}

/* ─── Empty state ─────────────────────────────────────────────────────── */

function EmptySlotView({ onConfigure }: { onConfigure: () => void }) {
    return (
        <div style={{ padding: '24px 14px', textAlign: 'center', color: 'var(--ra-fg-3)' }}>
            <AlertCircle size={20} style={{ marginBottom: 8 }} />
            <div style={{ fontSize: 12, marginBottom: 12 }}>
                Aucun modèle configuré pour ce slot.
                <br />
                Les requêtes user qui demandent ce nom feront un fallback inverse ou Cerebras.
            </div>
            <button onClick={onConfigure} style={BTN_PRIMARY}>
                <Play size={11} /> Configurer
            </button>
        </div>
    );
}

/* ─── Configured state ─────────────────────────────────────────────────── */

function ConfiguredSlotView({
    slot,
    config,
    onEdit,
    onRefresh,
}: {
    slot: SlotData;
    config: SlotDataConfig;
    onEdit: () => void;
    onRefresh: () => void;
}) {
    const [clearing, setClearing] = useState(false);

    const handleClear = async () => {
        if (!confirm(`Vider le slot "${slot.name}" ? Les requêtes en vol terminent, les nouvelles font fallback.`)) return;
        setClearing(true);
        try {
            await api.llmSlotsClear(slot.name);
            onRefresh();
        } catch (e: any) {
            alert(e?.message ?? 'clear failed');
        } finally {
            setClearing(false);
        }
    };

    const fileBasename = (p: string) => p.split('/').pop() ?? p;

    return (
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Preset badge */}
            {config.preset && (
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px',
                    background: 'var(--ra-accent)',
                    color: '#000',
                    fontSize: 10,
                    fontWeight: 600,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                    borderRadius: 4,
                    width: 'fit-content',
                    textTransform: 'uppercase',
                }}>
                    {config.preset === 'ra_rapide' && '⚡ Fast'}
                    {config.preset === 'ra_equilibre' && '⚖️ Balanced'}
                    {config.preset === 'ra_profonde' && '🧠 Deep'}
                    {config.preset === 'ra_max' && '🏆 Max'}
                    {config.preset === 'ra_rephrase' && '📝 Rephrase'}
                    {config.preset === 'ra_translate' && '🌐 Translate'}
                    {config.preset === 'ra_transcript' && '🎙️ Transcript'}
                    {config.preset === 'ra_extract' && '📦 Extract'}
                    {config.preset === 'ra_chat' && '💬 Chat'}
                    {config.preset === 'ra_classify' && '🏷️ Classify'}
                    {config.preset === 'ra_expand' && '🔍 Expand'}
                    {config.preset === 'ra_colbert' && '🔬 Colbert'}
                    {config.preset === 'ra_scoring' && '📊 Scoring'}
                    {config.preset === 'ra_documents' && '📄 Documents'}
                </div>
            )}
            {/* Files */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: '120px 1fr',
                gap: 8,
                fontSize: 11,
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            }}>
                <span style={{ color: 'var(--ra-fg-3)' }}>main</span>
                <span style={{ color: 'var(--ra-fg-1)' }}>{fileBasename(config.main_gguf_path)}</span>

                <span style={{ color: 'var(--ra-fg-3)' }}>draft</span>
                <span style={{ color: config.draft_gguf_path ? 'var(--ra-accent)' : 'var(--ra-fg-3)' }}>
                    {config.draft_gguf_path ? `${fileBasename(config.draft_gguf_path)} (speculative actif)` : '— aucun'}
                </span>

                <span style={{ color: 'var(--ra-fg-3)' }}>mmproj</span>
                <span style={{ color: config.mmproj_path ? 'var(--ra-accent)' : 'var(--ra-fg-3)' }}>
                    {config.mmproj_path ? `${fileBasename(config.mmproj_path)} (vision active)` : '— aucun'}
                </span>

                <span style={{ color: 'var(--ra-fg-3)' }}>n_ctx</span>
                <span style={{ color: 'var(--ra-fg-1)' }}>{config.n_ctx}</span>

                <span style={{ color: 'var(--ra-fg-3)' }}>kv_mode</span>
                <span style={{ color: 'var(--ra-fg-1)' }}>{config.kv_mode ?? 'f16'}</span>

                <span style={{ color: 'var(--ra-fg-3)' }}>n_seq_max</span>
                <span style={{ color: 'var(--ra-fg-1)' }}>{config.n_seq_max}</span>
            </div>

            {/* Stats live */}
            {slot.stats && (
                <div style={{
                    background: 'var(--ra-bg-2)',
                    padding: 10,
                    border: '1px solid var(--ra-border)',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                    gap: 8,
                    fontSize: 10,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    <Stat label="active seqs" value={`${slot.stats.active_seqs} / ${slot.stats.n_seq_max}`} icon={<Activity size={10} />} />
                    <Stat label="pending" value={slot.stats.pending_submits} />
                    {slot.has_vision && (
                        <Stat label="pending vision" value={slot.stats.pending_vision} icon={<Eye size={10} />} />
                    )}
                    {slot.has_draft && (
                        <Stat label="pending spec" value={slot.stats.pending_spec} icon={<Zap size={10} />} />
                    )}
                    <Stat label="total served" value={slot.stats.total_seqs_served} />
                    <Stat label="decode ticks" value={slot.stats.total_decode_ticks} />
                    <Stat label="drain barrier" value={slot.stats.drain_barrier_ticks} />
                    {slot.has_vision && slot.stats.vision_wait_p99_ms > 0 && (
                        <Stat label="vision p99" value={`${slot.stats.vision_wait_p99_ms} ms`} />
                    )}
                </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={onEdit} style={BTN_PRIMARY}>
                    <Play size={11} /> Reconfigurer
                </button>
                <button onClick={handleClear} disabled={clearing} style={BTN_DANGER}>
                    {clearing ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Clear
                </button>
            </div>
        </div>
    );
}

function Stat({ label, value, icon }: { label: string; value: number | string; icon?: React.ReactNode }) {
    return (
        <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--ra-fg-3)', marginBottom: 2 }}>
                {icon}<span>{label}</span>
            </div>
            <div style={{ color: 'var(--ra-fg-0)', fontSize: 12 }}>{value}</div>
        </div>
    );
}

/* ─── Configure form ───────────────────────────────────────────────────── */

function ConfigureSlotForm({
    slotName,
    availableGguf,
    initial,
    onCancel,
    onSaved,
}: {
    slotName: string;
    availableGguf: AvailableGguf[];
    initial?: SlotDataConfig;
    onCancel: () => void;
    onSaved: () => void;
}) {
    const preset = getSlotPreset(slotName);

    const [mainPath, setMainPath] = useState(initial?.main_gguf_path ?? '');
    
    // Auto-select recommended draft if available
    const [draftPath, setDraftPath] = useState(() => {
        if (preset?.recommended_draft) {
            const match = availableGguf.find(g => g.value.includes(preset.recommended_draft!));
            if (match) return match.value;
        }
        return initial?.draft_gguf_path ?? '';
    });
    
    const [mmprojPath, setMmprojPath] = useState(initial?.mmproj_path ?? '');
    // Engine params — initialisés depuis la config existante ou le preset
    const [nCtx, setNCtx] = useState(initial?.n_ctx ?? preset?.n_ctx ?? 8192);
    const [kvMode, setKvMode] = useState(initial?.kv_mode ?? preset?.kv_mode ?? 'q8_0');
    const [nSeqMax, setNSeqMax] = useState(initial?.n_seq_max ?? preset?.n_seq_max ?? 8);
    const [threads, setThreads] = useState(initial?.threads ?? preset?.threads ?? null as number | null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Liste pour draft/mmproj : exclut le main path sélectionné
    const draftOptions = availableGguf.filter((g) => g.value !== mainPath);
    const mmprojOptions = availableGguf.filter((g) => g.value !== mainPath && g.value !== draftPath);

    const submit = useCallback(async () => {
        if (!mainPath) {
            setError('Sélectionne un fichier GGUF main');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await api.llmSlotsConfigure(slotName, {
                main_gguf_path: mainPath,
                draft_gguf_path: draftPath || undefined,
                mmproj_path: mmprojPath || undefined,
                n_ctx: nCtx,
                kv_mode: kvMode === 'f16' ? undefined : kvMode,
                n_seq_max: nSeqMax,
                threads: threads ?? undefined,
            });
            onSaved();
        } catch (e: any) {
            setError(e?.message ?? 'configure failed');
        } finally {
            setBusy(false);
        }
    }, [slotName, mainPath, draftPath, mmprojPath, nCtx, kvMode, nSeqMax, threads, onSaved]);

    return (
        <div style={{
            padding: 14,
            background: 'var(--ra-bg-2)',
            borderLeft: '2px solid var(--ra-accent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
        }}>
            {/* Preset info (read-only) */}
            {preset && (
                <div style={{
                    padding: '10px 12px',
                    background: 'var(--ra-bg-0)',
                    border: '1px solid var(--ra-border)',
                    marginBottom: 4,
                    fontSize: 11,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    <strong style={{ color: 'var(--ra-accent)' }}>Preset optimisé pour {slotName}</strong>
                    <div style={{ marginTop: 6, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                        <span>n_ctx: <strong>{preset.n_ctx}</strong></span>
                        <span>kv_mode: <strong>{preset.kv_mode ?? 'f16'}</strong></span>
                        <span>n_seq_max: <strong>{preset.n_seq_max}</strong></span>
                        <span>threads: <strong>{preset.threads ?? 'auto'}</strong></span>
                    </div>
                    <div style={{ marginTop: 6, color: 'var(--ra-fg-2)' }}>
                        Modèle recommandé: <code>{preset.recommended_gguf}</code>
                        {preset.recommended_draft && (
                            <> · Draft: <code>{preset.recommended_draft}</code></>
                        )}
                    </div>
                </div>
            )}

            {/* Main GGUF */}
            <Field label="Main GGUF *">
                <select
                    value={mainPath}
                    onChange={(e) => setMainPath(e.target.value)}
                    style={SELECT_STYLE}
                >
                    <option value="">— sélectionner —</option>
                    {availableGguf.map((g) => (
                        <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                </select>
            </Field>

            {/* Draft (speculative) */}
            <Field
                label="Draft GGUF (speculative decoding, optionnel)"
                hint="Gain 1.5–3× sur génération. Skip pour MoE (déjà rapide)."
            >
                <select
                    value={draftPath}
                    onChange={(e) => setDraftPath(e.target.value)}
                    style={SELECT_STYLE}
                >
                    <option value="">— aucun (pas de speculative) —</option>
                    {draftOptions.map((g) => (
                        <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                </select>
            </Field>

            {/* mmproj (vision) */}
            <Field
                label="mmproj GGUF (vision encoder, optionnel)"
                hint="Active la vision (text + images). Slot text-only sinon."
            >
                <select
                    value={mmprojPath}
                    onChange={(e) => setMmprojPath(e.target.value)}
                    style={SELECT_STYLE}
                >
                    <option value="">— aucun (pas de vision) —</option>
                    {mmprojOptions.map((g) => (
                        <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                </select>
            </Field>

            {/* ── Engine params ─────────────────────────────────── */}
            <div style={{
                padding: '10px 12px',
                background: 'var(--ra-bg-0)',
                border: '1px solid var(--ra-border)',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
            }}>
                <Field label="n_ctx (contexte tokens)">
                    <input
                        type="number"
                        min={256}
                        max={1048576}
                        value={nCtx}
                        onChange={(e) => setNCtx(Number(e.target.value))}
                        style={INPUT_STYLE}
                    />
                </Field>

                <Field label="n_seq_max (séquences concurrentes)">
                    <input
                        type="number"
                        min={1}
                        max={256}
                        value={nSeqMax}
                        onChange={(e) => setNSeqMax(Number(e.target.value))}
                        style={INPUT_STYLE}
                    />
                </Field>

                <Field label="kv_mode (quantization KV)">
                    <select
                        value={kvMode ?? ''}
                        onChange={(e) => setKvMode(e.target.value || 'q8_0')}
                        style={SELECT_STYLE}
                    >
                        <option value="q8_0">q8_0</option>
                        <option value="f16">f16</option>
                        <option value="q5_0">q5_0</option>
                        <option value="q4_0">q4_0</option>
                        <option value="iq4_nl">iq4_nl</option>
                        <option value="">— défaut (f16) —</option>
                    </select>
                </Field>

                <Field label="threads (CPU)">
                    <input
                        type="number"
                        min={1}
                        max={128}
                        value={threads ?? ''}
                        placeholder="auto"
                        onChange={(e) => setThreads(e.target.value ? Number(e.target.value) : null)}
                        style={INPUT_STYLE}
                    />
                </Field>
            </div>

            {error && (
                <div style={{
                    padding: '8px 10px',
                    background: 'rgba(255,82,82,0.1)',
                    border: '1px solid rgba(255,82,82,0.3)',
                    color: 'var(--ra-error, #f88)',
                    fontSize: 11,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    {error}
                </div>
            )}

            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button onClick={onCancel} style={BTN_GHOST}>Annuler</button>
                <button onClick={submit} disabled={busy || !mainPath} style={BTN_PRIMARY}>
                    {busy ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                    {busy ? 'Chargement...' : 'Appliquer'}
                </button>
            </div>

            {busy && (
                <div style={{ fontSize: 10, color: 'var(--ra-fg-3)', fontStyle: 'italic' }}>
                    Le chargement peut prendre 30–60s pour un modèle 7B+. L'ancien slot reste actif jusqu'au succès.
                </div>
            )}
        </div>
    );
}

const INPUT_STYLE = {
    width: '100%',
    background: 'var(--ra-bg-0)',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-0)',
    padding: '6px 8px',
    fontSize: 11,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
};
const SELECT_STYLE = { ...INPUT_STYLE };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{
                fontSize: 10,
                color: 'var(--ra-fg-3)',
                textTransform: 'uppercase' as const,
                letterSpacing: '0.1em',
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            }}>{label}</span>
            {children}
            {hint && (
                <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', fontStyle: 'italic' }}>{hint}</span>
            )}
        </label>
    );
}
