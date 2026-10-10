import { useEffect, useState, useCallback } from 'react';
import {
    Check, ExternalLink, Loader2, CreditCard, Zap,
    ReceiptText, RefreshCw, TrendingUp, ChevronRight, Plus
} from 'lucide-react';
import { api } from '../../services/api';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// ── Tier config (RootAccess tiers) ────────────────────────────────────────────

interface Tier {
    level: number;
    label: string;
    rpm: number;
    threshold: number;
}

// Baseline RPM (×1.0 = /v1/scrape) per tier. Other endpoints scale via
// multipliers — see /docs/rate-limits for the full matrix. Tier ladder calibrated
// to be 2× more generous than comparable market plans.
const TIERS: Tier[] = [
    { level: 0, label: 'Tier 0', rpm: 40,   threshold: 0 },
    { level: 1, label: 'Tier 1', rpm: 100,  threshold: 50 },
    { level: 2, label: 'Tier 2', rpm: 200,  threshold: 150 },
    { level: 3, label: 'Tier 3', rpm: 400,  threshold: 500 },
    { level: 4, label: 'Tier 4', rpm: 1000, threshold: 1500 },
    { level: 5, label: 'Tier 5', rpm: 2000, threshold: 5000 },
];

const FUND_PRESETS = [10, 25, 50, 100, 1000, 5000];

function currentTier(totalSpent: number): Tier {
    let tier = TIERS[0];
    for (const t of TIERS) if (totalSpent >= t.threshold) tier = t;
    return tier;
}

function nextTier(tier: Tier): Tier | null {
    return TIERS[tier.level + 1] ?? null;
}

function tierProgress(totalSpent: number, tier: Tier, next: Tier | null): number {
    if (!next) return 100;
    const range = next.threshold - tier.threshold;
    const done = totalSpent - tier.threshold;
    return Math.min((done / range) * 100, 100);
}

export function Billing() {
    const { t, i18n } = useTranslation();
    const sym = i18n.language?.startsWith('fr') ? '€' : '$';

    const [searchParams] = useSearchParams();
    const status = searchParams.get('billing');

    const [stats, setStats] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRedirecting, setIsRedirecting] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const [selectedPreset, setSelectedPreset] = useState<number | null>(null);
    const [customAmount, setCustomAmount] = useState('');
    const [isAddingFunds, setIsAddingFunds] = useState(false);

    const loadData = useCallback(async () => {
        try {
            const data = await api.getDashboardStats();
            setStats(data);
        } catch (err) {
            console.error('Failed to load billing stats', err);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const handleRefresh = async () => { setIsRefreshing(true); await loadData(); };

    const handleStripePortal = async () => {
        setIsRedirecting(true);
        try {
            const { url } = await api.createPortalSession();
            window.location.href = url;
        } catch {
            alert("Impossible d'ouvrir le portail Stripe");
            setIsRedirecting(false);
        }
    };

    const handleAddFunds = async () => {
        const amount = selectedPreset ?? Number(customAmount);
        if (!amount || amount < 2) { alert(`Montant minimum : ${sym}2`); return; }
        setIsAddingFunds(true);
        try {
            const { url } = await api.createAddFundsSession(amount);
            window.location.href = url;
        } catch {
            alert('Erreur lors de la redirection vers Stripe');
        } finally {
            setIsAddingFunds(false);
        }
    };

    const balance = stats ? stats.credits_remaining : 0;
    const totalSpent = stats ? (stats.credits_total - stats.credits_remaining) : 0;
    const curTier = currentTier(totalSpent);
    const nxtTier = nextTier(curTier);
    const pct = tierProgress(totalSpent, curTier, nxtTier);
    const remaining = nxtTier ? (nxtTier.threshold - totalSpent) : 0;
    const effectiveAmount = selectedPreset ?? (customAmount ? Number(customAmount) : 0);

    if (isLoading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 240 }}>
                <Loader2 className="animate-spin" size={32} style={{ color: 'var(--ra-accent)' }} />
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Success banner */}
            {status === 'success' && (
                <div className="ra-banner ra-banner-info">
                    <strong>{t('billing.success_title')}</strong> · {t('billing.success_sub')}
                </div>
            )}

            {/* Header */}
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="ra-card-icon"><CreditCard size={18} /></div>
                    <div>
                        <div className="ra-card-title" style={{ fontSize: 16 }}>{t('billing.title')}</div>
                        <div className="ra-helper" style={{ marginTop: 2 }}>{t('billing.description')}</div>
                    </div>
                </div>
                <button onClick={handleRefresh} className="ra-btn-ghost" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <RefreshCw size={11} className={isRefreshing ? 'animate-spin' : ''} />
                    {t('billing.refresh')}
                </button>
            </header>

            {/* Stat cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <StatCard label={t('billing.stats.balance')} value={`${sym}${balance.toFixed(5)}`} icon={<TrendingUp size={14} />} accent="var(--ra-accent)" />
                <StatCard label={t('billing.stats.current_tier')} value={curTier.label} icon={<Zap size={14} />} accent="var(--ra-warn)" />
                <StatCard label={t('billing.stats.rate_limit')} value={`${curTier.rpm} rpm`} icon={<Zap size={14} />} accent="var(--ra-info)" />
                <StatCard label={t('billing.stats.total_spent')} value={`${sym}${totalSpent.toFixed(2)}`} icon={<CreditCard size={14} />} accent="var(--ra-fg-1)" />
            </div>

            {/* Main grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: 16 }}>
                {/* LEFT */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {/* Add funds */}
                    <div className="ra-card">
                        <div className="ra-card-header">
                            <div className="ra-card-icon"><Plus size={18} /></div>
                            <div>
                                <div className="ra-card-title">{t('billing.add_funds.title')}</div>
                                <div className="ra-card-subtitle">{t('billing.add_funds.badge')}</div>
                            </div>
                        </div>
                        <div className="ra-helper" style={{ marginBottom: 14 }}>{t('billing.add_funds.description', { sym })}</div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
                            {FUND_PRESETS.map(amount => {
                                const isOn = selectedPreset === amount;
                                return (
                                    <button
                                        key={amount}
                                        onClick={() => { setSelectedPreset(amount); setCustomAmount(''); }}
                                        style={{
                                            padding: '10px 8px',
                                            background: isOn ? 'var(--ra-accent-bg)' : 'var(--ra-bg-0)',
                                            border: `1px solid ${isOn ? 'var(--ra-accent)' : 'var(--ra-border)'}`,
                                            color: isOn ? 'var(--ra-accent)' : 'var(--ra-fg-1)',
                                            fontFamily: 'inherit',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {sym}{amount.toLocaleString()}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="ra-field" style={{ marginBottom: 14 }}>
                            <label className="ra-label">{t('billing.add_funds.custom_label')}</label>
                            <div style={{ position: 'relative' }}>
                                <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--ra-fg-3)', fontSize: 13 }}>{sym}</span>
                                <input
                                    type="number"
                                    min={2}
                                    step={1}
                                    value={customAmount}
                                    onChange={(e) => { setCustomAmount(e.target.value); setSelectedPreset(null); }}
                                    placeholder={t('billing.add_funds.custom_placeholder')}
                                    className="ra-input"
                                    style={{ paddingLeft: 22 }}
                                />
                            </div>
                        </div>

                        <button
                            onClick={handleAddFunds}
                            disabled={isAddingFunds || effectiveAmount < 2}
                            className="ra-btn-primary"
                            style={{ width: '100%', justifyContent: 'center', padding: '12px 16px' }}
                        >
                            {isAddingFunds ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
                            {t('billing.add_funds.button')}
                            {effectiveAmount >= 2 && ` — ${sym}${effectiveAmount.toLocaleString()}`}
                        </button>
                    </div>

                    {/* Invoices */}
                    <div className="ra-card">
                        <div className="ra-card-header">
                            <div className="ra-card-icon"><ReceiptText size={18} /></div>
                            <div style={{ flex: 1 }}>
                                <div className="ra-card-title">{t('billing.invoices.title')}</div>
                                <div className="ra-card-subtitle">0 invoice</div>
                            </div>
                            <button
                                onClick={handleStripePortal}
                                disabled={isRedirecting}
                                className="ra-btn-ghost"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                                {isRedirecting ? <Loader2 size={11} className="animate-spin" /> : <ChevronRight size={11} />}
                                {t('billing.invoices.view_all')}
                            </button>
                        </div>
                        <div
                            style={{
                                padding: '24px 16px',
                                textAlign: 'center',
                                color: 'var(--ra-fg-3)',
                                fontSize: 12,
                                border: '1px dashed var(--ra-border)',
                            }}
                        >
                            {t('billing.invoices.empty')}
                        </div>
                    </div>

                    {/* Stripe portal */}
                    <div className="ra-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                            <div className="ra-card-title" style={{ marginBottom: 4 }}>
                                {t('billing.portal.title')} <span className="ra-pill" style={{ marginLeft: 6 }}>{t('billing.portal.badge')}</span>
                            </div>
                            <div className="ra-helper">{t('billing.portal.description')}</div>
                        </div>
                        <button
                            onClick={handleStripePortal}
                            disabled={isRedirecting}
                            className="ra-btn"
                            style={{ flexShrink: 0 }}
                        >
                            {isRedirecting ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
                            {t('billing.portal.button')}
                        </button>
                    </div>
                </div>

                {/* RIGHT: Tier progress */}
                <div className="ra-card">
                    <div className="ra-card-header">
                        <div className="ra-card-icon"><TrendingUp size={18} /></div>
                        <div>
                            <div className="ra-card-title">{t('billing.tier_progress.title')}</div>
                            {nxtTier && (
                                <div className="ra-card-subtitle">→ {nxtTier.label}</div>
                            )}
                        </div>
                    </div>

                    <div style={{ height: 6, background: 'var(--ra-bg-0)', border: '1px solid var(--ra-border)', marginBottom: 8 }}>
                        <div style={{ height: '100%', background: 'var(--ra-accent)', width: `${pct}%`, transition: 'width 700ms ease' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ra-fg-2)', marginBottom: 16 }}>
                        <span style={{ color: 'var(--ra-accent)', fontWeight: 600 }}>{curTier.label}</span>
                        {nxtTier ? (
                            <span style={{ color: 'var(--ra-warn)' }}>{sym}{remaining.toFixed(0)} {t('billing.tier_progress.remaining')}</span>
                        ) : (
                            <span style={{ color: 'var(--ra-accent)' }}>{t('billing.tier_progress.max_tier')}</span>
                        )}
                        {nxtTier && <span style={{ color: 'var(--ra-fg-1)', fontWeight: 600 }}>{nxtTier.label}</span>}
                    </div>

                    <div style={{ marginBottom: 14 }}>
                        <div className="ra-tiny" style={{ marginBottom: 8 }}>{t('billing.tier_progress.all_tiers')}</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {TIERS.map(tier => {
                                const isActive = tier.level === curTier.level;
                                const isReached = totalSpent >= tier.threshold;
                                return (
                                    <div
                                        key={tier.level}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '6px 10px',
                                            background: isActive ? 'var(--ra-accent-bg)' : 'transparent',
                                            border: `1px solid ${isActive ? 'var(--ra-accent)' : 'var(--ra-border)'}`,
                                            color: isActive ? 'var(--ra-accent)' : isReached ? 'var(--ra-fg-1)' : 'var(--ra-fg-3)',
                                            fontSize: 12,
                                        }}
                                    >
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                            {isActive && <span style={{ width: 6, height: 6, background: 'var(--ra-accent)' }} />}
                                            {isReached && !isActive && <Check size={10} style={{ color: 'var(--ra-accent)' }} />}
                                            {!isReached && <span style={{ width: 6, height: 6, background: 'var(--ra-border-strong)' }} />}
                                            <span style={{ fontWeight: 600 }}>{tier.label}</span>
                                        </span>
                                        <span style={{ fontSize: 11 }}>
                                            {tier.rpm} rpm
                                            {tier.threshold > 0 && <span style={{ color: 'var(--ra-fg-3)', marginLeft: 6 }}>{sym}{tier.threshold}</span>}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div style={{ paddingTop: 12, borderTop: '1px dashed var(--ra-border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 6 }}>
                            <span style={{ color: 'var(--ra-fg-2)' }}>{t('billing.tier_progress.credits_remaining')}</span>
                            <span style={{ color: 'var(--ra-fg-0)', fontWeight: 600 }}>
                                {sym}{(stats?.credits_remaining ?? 0).toFixed(2)} / {sym}{(stats?.credits_total ?? 0).toFixed(2)}
                            </span>
                        </div>
                        <div style={{ height: 4, background: 'var(--ra-bg-0)', border: '1px solid var(--ra-border)' }}>
                            <div
                                style={{
                                    height: '100%',
                                    background: 'var(--ra-info)',
                                    width: stats?.credits_total ? `${(stats.credits_remaining / stats.credits_total) * 100}%` : '0%',
                                    transition: 'width 1s ease',
                                }}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function StatCard({ label, value, icon, accent }: { label: string; value: string; icon: React.ReactNode; accent: string }) {
    return (
        <div className="ra-card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="ra-tiny">{label}</span>
                <span style={{ color: accent }}>{icon}</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--ra-fg-0)', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        </div>
    );
}
