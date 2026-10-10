import { useEffect, useState } from 'react';
import { User, Building, Save, Loader2, Mail, ShieldAlert, Zap, Sparkles, Telescope } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useUserPreferences, type AnswerDepth } from '../../contexts/UserPreferencesContext';

export function Settings() {
    const { user } = useAuth();
    const [orgName, setOrgName] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        if (user?.organization_name) {
            setOrgName(user.organization_name);
        }
    }, [user]);

    const handleSave = async () => {
        if (!orgName.trim()) return;
        setIsSaving(true);
        setMessage(null);
        try {
            await api.updateOrgSettings(orgName);
            setMessage({ text: 'Organisation mise à jour', type: 'success' });
        } catch {
            setMessage({ text: 'Erreur lors de la mise à jour', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 960 }}>
            <div>
                <h1 className="ra-h1" style={{ marginBottom: 4 }}>platform settings</h1>
                <p className="ra-body" style={{ margin: 0 }}>Manage your account and organization preferences.</p>
            </div>

            {/* Profile */}
            <div className="ra-card">
                <div className="ra-card-header">
                    <div className="ra-card-icon ra-card-icon-info"><User size={18} /></div>
                    <div>
                        <div className="ra-card-title">Your Profile</div>
                        <div className="ra-card-subtitle">read-only</div>
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                    <div className="ra-field">
                        <label className="ra-label">Email</label>
                        <div
                            className="ra-input"
                            style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'default' }}
                        >
                            <Mail size={14} style={{ color: 'var(--ra-fg-3)' }} />
                            <span style={{ color: 'var(--ra-fg-1)' }}>{user?.email}</span>
                        </div>
                    </div>
                    <div className="ra-field">
                        <label className="ra-label">Role</label>
                        <div
                            className="ra-input"
                            style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'default' }}
                        >
                            <ShieldAlert size={14} style={{ color: 'var(--ra-fg-3)' }} />
                            <span style={{ color: 'var(--ra-fg-1)', textTransform: 'lowercase' }}>{user?.role || 'user'}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Organization */}
            <div className="ra-card">
                <div className="ra-card-header">
                    <div className="ra-card-icon"><Building size={18} /></div>
                    <div>
                        <div className="ra-card-title">Organization</div>
                        <div className="ra-card-subtitle">display name</div>
                    </div>
                </div>
                <div className="ra-field">
                    <label className="ra-label">Display Name</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <input
                            type="text"
                            value={orgName}
                            onChange={(e) => setOrgName(e.target.value)}
                            className="ra-input"
                            placeholder="My Organization"
                            style={{ flex: 1 }}
                        />
                        <button
                            onClick={handleSave}
                            disabled={isSaving || !orgName.trim() || orgName === user?.organization_name}
                            className="ra-btn-primary"
                        >
                            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                            save
                        </button>
                    </div>
                    {message && (
                        <div
                            className={message.type === 'success' ? 'ra-banner ra-banner-info' : 'ra-banner ra-banner-error'}
                            style={{ marginTop: 8 }}
                        >
                            {message.text}
                        </div>
                    )}
                </div>
            </div>

            {/* Answer API preferences */}
            <AnswerPreferencesCard />
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// AnswerPreferencesCard — sélecteur 3 niveaux pour /v1/answer (synced backend)
// ─────────────────────────────────────────────────────────────────────────────

const DEPTH_OPTIONS: ReadonlyArray<{
    value: AnswerDepth;
    label: string;
    latency: string;
    description: string;
    Icon: typeof Zap;
}> = [
    { value: 'fast',     label: 'Rapide',    latency: '~1,5–2 s',  description: '3 sources, 1 appel LLM. Idéal pour des réponses live.',     Icon: Zap },
    { value: 'balanced', label: 'Équilibré', latency: '~2–3 s',    description: '5 sources, 1 appel LLM. Recommandé pour le tout-terrain.', Icon: Sparkles },
    { value: 'deep',     label: 'Profonde',  latency: '~15–25 s',  description: '5–8 sub-queries × 5–10 sources, 2 gap-checks. Pour la veille rigoureuse.', Icon: Telescope },
];

function AnswerPreferencesCard() {
    const { prefs, setAnswerDepth, loading } = useUserPreferences();
    const [pending, setPending] = useState<AnswerDepth | null>(null);
    const [error, setError] = useState<string | null>(null);

    const handlePick = async (depth: AnswerDepth) => {
        if (depth === prefs.answer_depth || pending) return;
        setPending(depth);
        setError(null);
        try {
            await setAnswerDepth(depth);
        } catch {
            setError('Sync failed — please retry');
        } finally {
            setPending(null);
        }
    };

    return (
        <div className="ra-card">
            <div className="ra-card-header">
                <div className="ra-card-icon"><Sparkles size={18} /></div>
                <div>
                    <div className="ra-card-title">Answer API preferences</div>
                    <div className="ra-card-subtitle">profondeur de recherche par défaut</div>
                </div>
            </div>
            <p className="ra-body" style={{ margin: '0 0 12px 0' }}>
                Choisissez la profondeur de recherche utilisée par <code className="ra-mono">/v1/answer</code> quand
                votre requête ne précise pas <code className="ra-mono">depth</code>. Ce réglage s'applique à toutes vos
                requêtes Answer (dashboard + SDKs + appels directs).
            </p>
            <div
                role="radiogroup"
                aria-label="Search depth"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}
            >
                {DEPTH_OPTIONS.map(({ value, label, latency, description, Icon }) => {
                    const active = prefs.answer_depth === value;
                    const isPending = pending === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={loading || pending !== null}
                            onClick={() => handlePick(value)}
                            style={{
                                textAlign: 'left',
                                padding: 14,
                                border: active ? '1px solid var(--ra-accent, #84cc16)' : '1px solid rgba(255,255,255,.08)',
                                background: active ? 'rgba(132,204,22,.08)' : 'rgba(255,255,255,.02)',
                                borderRadius: 10,
                                cursor: loading || pending ? 'not-allowed' : 'pointer',
                                opacity: loading || (pending && !isPending) ? 0.5 : 1,
                                color: 'var(--ra-fg-1)',
                                transition: 'all 150ms ease',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                                <Icon size={16} style={{ color: active ? 'var(--ra-accent, #84cc16)' : 'var(--ra-fg-3)' }} />
                                <strong style={{ fontWeight: 600 }}>{label}</strong>
                                {isPending && <Loader2 size={12} className="animate-spin" style={{ marginLeft: 'auto' }} />}
                                {active && !isPending && (
                                    <span
                                        style={{
                                            marginLeft: 'auto',
                                            fontSize: 10,
                                            color: 'var(--ra-accent, #84cc16)',
                                            textTransform: 'uppercase',
                                            letterSpacing: 0.5,
                                        }}
                                    >
                                        actif
                                    </span>
                                )}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--ra-fg-3)', marginBottom: 6, fontFamily: 'var(--ra-font-mono, monospace)' }}>
                                latence : {latency}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--ra-fg-2)', lineHeight: 1.45 }}>
                                {description}
                            </div>
                        </button>
                    );
                })}
            </div>
            {error && (
                <div className="ra-banner ra-banner-error" style={{ marginTop: 10 }}>
                    {error}
                </div>
            )}
            <p className="ra-body" style={{ marginTop: 12, fontSize: 11, color: 'var(--ra-fg-3)' }}>
                Le tarif Answer (0,0025 € → 0,0050 € selon le modèle) est <strong>forfaitaire par requête</strong> et ne dépend pas du mode.
                Le coût search est facturé séparément à 0,001 €/query (1 query en Rapide/Équilibré, 5–10 en Profonde).
            </p>
        </div>
    );
}
