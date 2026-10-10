import { useEffect, useState, useCallback } from 'react';
import {
    Key, Plus, Trash2, Copy, Check, ShieldCheck, Loader2, X,
    Globe, Pencil, Lock, Clock, Zap, AlertTriangle,
    Search, Database, Map, Youtube, FileText, BarChart2,
    MapPin, GitBranch, Plug, Languages, PenLine, Activity,
    Sparkles, Palette, GitCompare, Layers,
} from 'lucide-react';
import { api } from '../../services/api';

interface ApiKey {
    id: string;
    name: string;
    prefix: string;
    status: 'active' | 'revoked';
    created_at: string;
    last_used_at: string | null;
    rate_limit_rpm: number | null;
    allowed_endpoints: string[] | null;
    ip_whitelist: string[] | null;
    expires_at: string | null;
}

interface KeyFormState {
    name: string;
    rate_limit_rpm: number | null;
    allEndpoints: boolean;
    endpoints: Set<string>;
    ipWhitelistRaw: string;
    expirationMode: 'never' | '30d' | '90d' | '1y' | 'custom';
    customExpiry: string;
}

// Synchronisé avec crates/neuro-api/src/handlers/keys.rs::VALID_ENDPOINTS
// (18 endpoints facturables + MCP gratuit). Toute addition côté front doit
// avoir son pendant dans la whitelist backend, sinon création de clé → 400.
const ALL_ENDPOINTS = [
    { id: 'answer', label: '/v1/answer', icon: <Zap size={12} /> },
    { id: 'search', label: '/v1/search', icon: <Search size={12} /> },
    { id: 'scrape', label: '/v1/scrape', icon: <Database size={12} /> },
    { id: 'crawl', label: '/v1/crawl', icon: <Globe size={12} /> },
    { id: 'map', label: '/v1/map', icon: <Map size={12} /> },
    { id: 'maps', label: '/v1/maps', icon: <MapPin size={12} /> },
    { id: 'documents', label: '/v1/documents', icon: <FileText size={12} /> },
    { id: 'transcript', label: '/v1/transcript', icon: <Youtube size={12} /> },
    { id: 'translate', label: '/v1/translate', icon: <Languages size={12} /> },
    { id: 'rephrase', label: '/v1/rephrase', icon: <PenLine size={12} /> },
    { id: 'route', label: '/v1/route', icon: <GitBranch size={12} /> },
    { id: 'embed', label: '/v1/embed', icon: <Sparkles size={12} /> },
    { id: 'brand', label: '/v1/brand', icon: <Palette size={12} /> },
    { id: 'diff', label: '/v1/diff', icon: <GitCompare size={12} /> },
    { id: 'batch', label: '/v1/batch', icon: <Layers size={12} /> },
    { id: 'monitor', label: '/v1/monitor', icon: <Activity size={12} /> },
    { id: 'mcp', label: '/v1/mcp', icon: <Plug size={12} /> },
];

const RPM_OPTIONS = [
    { value: null, label: 'Héritage du tier' },
    { value: 10, label: '10 rpm' },
    { value: 20, label: '20 rpm' },
    { value: 50, label: '50 rpm' },
    { value: 100, label: '100 rpm' },
    { value: 200, label: '200 rpm' },
    { value: 500, label: '500 rpm' },
    { value: 1000, label: '1 000 rpm' },
];

function defaultForm(): KeyFormState {
    return {
        name: '',
        rate_limit_rpm: null,
        allEndpoints: true,
        endpoints: new Set(ALL_ENDPOINTS.map(e => e.id)),
        ipWhitelistRaw: '',
        expirationMode: 'never',
        customExpiry: '',
    };
}

function resolveExpiry(form: KeyFormState): string | null {
    const now = new Date();
    switch (form.expirationMode) {
        case '30d': { const d = new Date(now); d.setDate(d.getDate() + 30); return d.toISOString(); }
        case '90d': { const d = new Date(now); d.setDate(d.getDate() + 90); return d.toISOString(); }
        case '1y': { const d = new Date(now); d.setFullYear(d.getFullYear() + 1); return d.toISOString(); }
        case 'custom': return form.customExpiry ? new Date(form.customExpiry).toISOString() : null;
        default: return null;
    }
}

function parseIPs(raw: string): string[] | null {
    const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
    return lines.length > 0 ? lines : null;
}

export function ApiKeys() {
    const [keys, setKeys] = useState<ApiKey[]>([]);
    const [stats, setStats] = useState({ active: 0, credits: 0, rpm: 20 });
    const [isLoading, setIsLoading] = useState(true);
    const [copied, setCopied] = useState<string | null>(null);

    const [showCreate, setShowCreate] = useState(false);
    const [editKey, setEditKey] = useState<ApiKey | null>(null);
    const [newlyCreatedKey, setNewlyCreated] = useState<string | null>(null);

    const [form, setForm] = useState<KeyFormState>(defaultForm());
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        try {
            const [keysData, statsData] = await Promise.all([
                api.getKeys(),
                api.getDashboardStats(),
            ]);
            setKeys(keysData);
            setStats({
                active: keysData.filter((k: ApiKey) => k.status === 'active').length,
                credits: statsData.credits_remaining,
                rpm: statsData.rate_limit_rpm ?? 20,
            });
        } catch (err) {
            console.error('Failed to load keys:', err);
        } finally { setIsLoading(false); }
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const handleOpenCreate = () => { setForm(defaultForm()); setFormError(null); setShowCreate(true); };

    const handleOpenEdit = (key: ApiKey) => {
        setForm({
            name: key.name,
            rate_limit_rpm: key.rate_limit_rpm,
            allEndpoints: !key.allowed_endpoints,
            endpoints: new Set(key.allowed_endpoints ?? ALL_ENDPOINTS.map(e => e.id)),
            ipWhitelistRaw: (key.ip_whitelist ?? []).join('\n'),
            expirationMode: 'never',
            customExpiry: key.expires_at ? key.expires_at.split('T')[0] : '',
        });
        setFormError(null);
        setEditKey(key);
    };

    const handleSubmitCreate = async () => {
        if (!form.name.trim()) { setFormError('Le nom est requis.'); return; }
        setIsSubmitting(true); setFormError(null);
        try {
            const result = await api.createKey({
                name: form.name.trim(),
                rate_limit_rpm: form.rate_limit_rpm,
                allowed_endpoints: form.allEndpoints ? null : [...form.endpoints],
                ip_whitelist: parseIPs(form.ipWhitelistRaw),
                expires_at: resolveExpiry(form),
            });
            setNewlyCreated(result.secret_key);
            setShowCreate(false);
            setForm(defaultForm());
            await loadData();
        } catch (e: any) {
            setFormError(e?.message ?? 'Erreur lors de la création');
        } finally { setIsSubmitting(false); }
    };

    const handleSubmitEdit = async () => {
        if (!editKey) return;
        setIsSubmitting(true); setFormError(null);
        try {
            await api.updateKey(editKey.id, {
                name: form.name.trim() || undefined,
                rate_limit_rpm: form.rate_limit_rpm,
                allowed_endpoints: form.allEndpoints ? null : [...form.endpoints],
                ip_whitelist: parseIPs(form.ipWhitelistRaw),
                expires_at: resolveExpiry(form),
            });
            setEditKey(null);
            await loadData();
        } catch (e: any) {
            setFormError(e?.message ?? 'Erreur lors de la mise à jour');
        } finally { setIsSubmitting(false); }
    };

    const handleRevoke = async (id: string) => {
        if (!confirm('Révoquer cette clé ? Cette action est irréversible.')) return;
        try { await api.revokeKey(id); await loadData(); }
        catch { alert('Erreur lors de la révocation'); }
    };

    const handleCopy = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(text);
        setTimeout(() => setCopied(null), 2000);
    };

    const toggleEndpoint = (id: string) => {
        setForm(prev => {
            const next = new Set(prev.endpoints);
            next.has(id) ? next.delete(id) : next.add(id);
            return { ...prev, endpoints: next, allEndpoints: next.size === ALL_ENDPOINTS.length };
        });
    };

    const showModal = showCreate || editKey !== null;

    if (isLoading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 240 }}>
                <Loader2 className="animate-spin" size={32} style={{ color: 'var(--ra-accent)' }} />
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Newly created key dialog */}
            {newlyCreatedKey && (
                <div
                    style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)',
                        zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
                    }}
                >
                    <div className="ra-card" style={{ maxWidth: 520, width: '100%' }}>
                        <div className="ra-card-header">
                            <div className="ra-card-icon ra-card-icon-info"><ShieldCheck size={18} /></div>
                            <div>
                                <div className="ra-card-title">Clé API créée</div>
                                <div className="ra-card-subtitle">copy now or lose it</div>
                            </div>
                        </div>
                        <div className="ra-banner ra-banner-warn" style={{ marginBottom: 12 }}>
                            ⚠ Copiez cette clé maintenant — elle ne sera plus jamais affichée.
                        </div>
                        <div
                            className="ra-box-tight"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, color: 'var(--ra-accent)', wordBreak: 'break-all', fontSize: 13 }}
                        >
                            <span>{newlyCreatedKey}</span>
                            <button
                                onClick={() => handleCopy(newlyCreatedKey)}
                                style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6 }}
                            >
                                {copied === newlyCreatedKey ? <Check size={16} /> : <Copy size={16} />}
                            </button>
                        </div>
                        <button
                            onClick={() => setNewlyCreated(null)}
                            className="ra-btn-primary"
                            style={{ width: '100%', marginTop: 12, justifyContent: 'center' }}
                        >
                            J'ai sauvegardé ma clé ✓
                        </button>
                    </div>
                </div>
            )}

            {/* Create / Edit modal */}
            {showModal && (
                <div
                    style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
                        zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
                        overflow: 'auto',
                    }}
                    onClick={() => { setShowCreate(false); setEditKey(null); }}
                >
                    <div
                        className="ra-card"
                        style={{ width: '100%', maxWidth: 640, padding: 0 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '14px 18px', borderBottom: '1px solid var(--ra-border)',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div className="ra-card-icon ra-card-icon-info"><Key size={16} /></div>
                                <div>
                                    <div className="ra-card-title">{editKey ? 'Modifier la clé' : 'Nouvelle clé API'}</div>
                                    <div className="ra-card-subtitle">permissions + restrictions</div>
                                </div>
                            </div>
                            <button
                                onClick={() => { setShowCreate(false); setEditKey(null); }}
                                style={{
                                    background: 'transparent', border: 'none', color: 'var(--ra-fg-2)',
                                    cursor: 'pointer', padding: 6,
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '70vh', overflow: 'auto' }}>
                            {/* Nom */}
                            <div className="ra-field">
                                <label className="ra-label">Nom de la clé *</label>
                                <input
                                    autoFocus
                                    type="text"
                                    value={form.name}
                                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                                    placeholder="Production Backend, Staging App..."
                                    maxLength={120}
                                    className="ra-input"
                                />
                            </div>

                            {/* Rate Limit */}
                            <div className="ra-field">
                                <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Zap size={10} /> Rate Limit (override du tier)
                                </label>
                                <select
                                    value={form.rate_limit_rpm === null ? '' : form.rate_limit_rpm}
                                    onChange={e => setForm(p => ({
                                        ...p,
                                        rate_limit_rpm: e.target.value === '' ? null : Number(e.target.value),
                                    }))}
                                    className="ra-select"
                                >
                                    {RPM_OPTIONS.map(opt => (
                                        <option key={String(opt.value)} value={opt.value ?? ''}>{opt.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Endpoints */}
                            <div className="ra-field">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                        <Lock size={10} /> Endpoints autorisés
                                    </label>
                                    <button
                                        onClick={() => setForm(p => ({
                                            ...p,
                                            allEndpoints: !p.allEndpoints,
                                            endpoints: !p.allEndpoints ? new Set(ALL_ENDPOINTS.map(e => e.id)) : new Set(),
                                        }))}
                                        style={{
                                            background: 'transparent', border: 'none', color: 'var(--ra-accent)',
                                            fontSize: 11, cursor: 'pointer', fontFamily: 'inherit',
                                        }}
                                    >
                                        {form.allEndpoints ? 'Restreindre' : 'Tout autoriser'}
                                    </button>
                                </div>
                                {form.allEndpoints ? (
                                    <div className="ra-banner ra-banner-info" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <Check size={12} /> Tous les endpoints autorisés
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                                        {ALL_ENDPOINTS.map(ep => {
                                            const active = form.endpoints.has(ep.id);
                                            return (
                                                <button
                                                    key={ep.id}
                                                    onClick={() => toggleEndpoint(ep.id)}
                                                    style={{
                                                        display: 'flex', alignItems: 'center', gap: 8,
                                                        padding: '8px 10px',
                                                        background: active ? 'var(--ra-accent-bg)' : 'var(--ra-bg-0)',
                                                        border: `1px solid ${active ? 'var(--ra-accent)' : 'var(--ra-border)'}`,
                                                        color: active ? 'var(--ra-accent)' : 'var(--ra-fg-2)',
                                                        cursor: 'pointer', fontFamily: 'inherit', fontSize: 12,
                                                    }}
                                                >
                                                    {ep.icon}
                                                    <span>{ep.label}</span>
                                                    {active && <Check size={11} style={{ marginLeft: 'auto' }} />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* IP Whitelist */}
                            <div className="ra-field">
                                <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Globe size={10} /> IP Whitelist (optionnel — 1 ligne par IP/CIDR)
                                </label>
                                <textarea
                                    rows={3}
                                    value={form.ipWhitelistRaw}
                                    onChange={e => setForm(p => ({ ...p, ipWhitelistRaw: e.target.value }))}
                                    placeholder={'192.168.1.0/24\n10.0.0.1\n0.0.0.0/0'}
                                    className="ra-input"
                                    style={{ resize: 'none', fontFamily: 'inherit' }}
                                />
                            </div>

                            {/* Expiration */}
                            <div className="ra-field">
                                <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Clock size={10} /> Expiration
                                </label>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {(['never', '30d', '90d', '1y', 'custom'] as const).map(opt => {
                                        const isOn = form.expirationMode === opt;
                                        return (
                                            <button
                                                key={opt}
                                                onClick={() => setForm(p => ({ ...p, expirationMode: opt }))}
                                                style={{
                                                    padding: '6px 12px',
                                                    background: isOn ? 'var(--ra-warn-bg)' : 'var(--ra-bg-0)',
                                                    border: `1px solid ${isOn ? 'var(--ra-warn)' : 'var(--ra-border)'}`,
                                                    color: isOn ? 'var(--ra-warn)' : 'var(--ra-fg-2)',
                                                    cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, fontWeight: 600,
                                                }}
                                            >
                                                {{ never: 'Jamais', '30d': '30 jours', '90d': '90 jours', '1y': '1 an', custom: 'Custom' }[opt]}
                                            </button>
                                        );
                                    })}
                                </div>
                                {form.expirationMode === 'custom' && (
                                    <input
                                        type="date"
                                        value={form.customExpiry}
                                        onChange={e => setForm(p => ({ ...p, customExpiry: e.target.value }))}
                                        min={new Date().toISOString().split('T')[0]}
                                        className="ra-input"
                                        style={{ marginTop: 8 }}
                                    />
                                )}
                            </div>

                            {formError && <div className="ra-banner ra-banner-error">{formError}</div>}

                            <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                                <button
                                    onClick={() => { setShowCreate(false); setEditKey(null); }}
                                    className="ra-btn-ghost"
                                    style={{ flex: 1, justifyContent: 'center' }}
                                >
                                    Annuler
                                </button>
                                <button
                                    onClick={editKey ? handleSubmitEdit : handleSubmitCreate}
                                    disabled={isSubmitting || !form.name.trim()}
                                    className="ra-btn-primary"
                                    style={{ flex: 1, justifyContent: 'center' }}
                                >
                                    {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                                    {editKey ? 'Mettre à jour' : 'Générer la clé'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Header */}
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="ra-card-icon ra-card-icon-info"><Key size={18} /></div>
                    <div>
                        <div className="ra-card-title" style={{ fontSize: 16 }}>API Keys</div>
                        <div className="ra-helper" style={{ marginTop: 2 }}>permissions, scopes, IP whitelisting</div>
                    </div>
                </div>
                <button onClick={handleOpenCreate} className="ra-btn-primary">
                    <Plus size={14} /> create new key
                </button>
            </header>

            {/* Stat cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                <KeyStat label="Active Keys" value={stats.active.toString()} icon={<Key size={14} />} accent="var(--ra-info)" />
                <KeyStat label="Credits Remaining" value={stats.credits.toLocaleString()} icon={<BarChart2 size={14} />} accent="var(--ra-accent)" />
                <KeyStat label="Current Rate Limit" value={`${stats.rpm} rpm`} icon={<AlertTriangle size={14} />} accent="var(--ra-warn)" />
            </div>

            {/* Keys table */}
            <div className="ra-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--ra-border)', color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                                <th style={th}>Nom</th>
                                <th style={th}>Statut</th>
                                <th style={th}>Préfixe</th>
                                <th style={th}>Rate Limit</th>
                                <th style={th}>Endpoints</th>
                                <th style={th}>Expiration</th>
                                <th style={th}>Créée le</th>
                                <th style={{ ...th, textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {keys.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ padding: '40px 14px', textAlign: 'center', color: 'var(--ra-fg-3)' }}>
                                        Aucune clé API — cliquez sur "create new key"
                                    </td>
                                </tr>
                            ) : (
                                keys.map(key => (
                                    <tr key={key.id} style={{ borderBottom: '1px solid var(--ra-border)' }}>
                                        <td style={td}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <ShieldCheck size={13} style={{ color: key.status === 'active' ? 'var(--ra-accent)' : 'var(--ra-error)' }} />
                                                <span style={{ color: 'var(--ra-fg-0)', fontWeight: 600 }}>{key.name}</span>
                                            </div>
                                        </td>
                                        <td style={td}>
                                            <span className={key.status === 'active' ? 'ra-pill ra-pill-active' : 'ra-pill ra-pill-error'}>
                                                {key.status === 'active' ? '● active' : 'revoked'}
                                            </span>
                                        </td>
                                        <td style={td}>
                                            <span
                                                className="ra-box-tight"
                                                style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px',
                                                    color: 'var(--ra-fg-1)', fontSize: 11, width: 'fit-content',
                                                }}
                                            >
                                                {key.prefix}
                                                <button
                                                    onClick={() => handleCopy(key.prefix)}
                                                    style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                                                >
                                                    {copied === key.prefix ? <Check size={11} style={{ color: 'var(--ra-accent)' }} /> : <Copy size={11} />}
                                                </button>
                                            </span>
                                        </td>
                                        <td style={{ ...td, color: 'var(--ra-warn)', fontWeight: 600 }}>
                                            {key.rate_limit_rpm != null ? `${key.rate_limit_rpm} rpm` : 'Tier'}
                                        </td>
                                        <td style={td}>
                                            {!key.allowed_endpoints ? (
                                                <span className="ra-pill">all</span>
                                            ) : (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                                                    {key.allowed_endpoints.slice(0, 3).map(ep => (
                                                        <span key={ep} className="ra-pill">{ep}</span>
                                                    ))}
                                                    {key.allowed_endpoints.length > 3 && (
                                                        <span className="ra-tiny">+{key.allowed_endpoints.length - 3}</span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td style={td}>
                                            {key.expires_at ? <ExpiresAt date={key.expires_at} /> : <span className="ra-tiny">jamais</span>}
                                        </td>
                                        <td style={{ ...td, color: 'var(--ra-fg-2)' }}>
                                            {new Date(key.created_at).toLocaleDateString('fr-FR')}
                                        </td>
                                        <td style={{ ...td, textAlign: 'right' }}>
                                            {key.status === 'active' && (
                                                <div style={{ display: 'inline-flex', gap: 4 }}>
                                                    <button
                                                        onClick={() => handleOpenEdit(key)}
                                                        title="Modifier"
                                                        style={{ background: 'transparent', border: '1px solid var(--ra-border)', color: 'var(--ra-fg-2)', cursor: 'pointer', padding: 6 }}
                                                    >
                                                        <Pencil size={12} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleRevoke(key.id)}
                                                        title="Révoquer"
                                                        style={{ background: 'transparent', border: '1px solid var(--ra-border)', color: 'var(--ra-error)', cursor: 'pointer', padding: 6 }}
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

const th: React.CSSProperties = { padding: '8px 14px', textAlign: 'left', fontWeight: 600 };
const td: React.CSSProperties = { padding: '10px 14px' };

function ExpiresAt({ date }: { date: string }) {
    const d = new Date(date);
    const now = new Date();
    const expired = d < now;
    const daysLeft = Math.ceil((d.getTime() - now.getTime()) / 86_400_000);
    const color = expired ? 'var(--ra-error)' : daysLeft < 7 ? 'var(--ra-warn)' : 'var(--ra-fg-2)';
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color, fontSize: 11 }}>
            <Clock size={10} />
            {expired ? 'expiré' : daysLeft < 1 ? "aujourd'hui" : `J-${daysLeft}`}
        </span>
    );
}

function KeyStat({ label, value, icon, accent }: { label: string; value: string; icon: React.ReactNode; accent: string }) {
    return (
        <div className="ra-card" style={{ padding: 14, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div>
                <div className="ra-tiny" style={{ marginBottom: 6 }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--ra-fg-0)', fontVariantNumeric: 'tabular-nums' }}>
                    {value}
                </div>
            </div>
            <span style={{ color: accent, padding: 6, border: `1px solid ${accent}`, background: 'transparent' }}>
                {icon}
            </span>
        </div>
    );
}

export default ApiKeys;
