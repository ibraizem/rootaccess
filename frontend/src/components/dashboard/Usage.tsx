import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    BarChart2, Calendar, Key, Cpu, RefreshCw,
    TrendingUp, Zap, Server, Activity, Globe
} from 'lucide-react';
import { api } from '../../services/api';
import { useTranslation } from 'react-i18next';

// ── Types ──────────────────────────────────────────────────────────────────────

interface DailyUsage {
    date: string;
    models_cost: number;
    rootaccess_cost: number;
    input_tokens: number;
    output_tokens: number;
    requests: number;
}

interface ModelBreakdown {
    model: string;
    cost: number;
    requests: number;
    pct: number;
}

interface UsageData {
    total_cost: number;
    models_cost: number;
    rootaccess_cost: number;
    total_requests: number;
    daily: DailyUsage[];
    by_model: ModelBreakdown[];
    last_updated: string;
}

function fmt(n: number, sym: string, decimals = 6) {
    return `${sym}${n.toFixed(decimals)}`;
}

function pastMonths(): { value: string; label: string }[] {
    const result = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleString('default', { month: 'long', year: 'numeric' });
        result.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
    }
    return result;
}

export function Usage() {
    const { t, i18n } = useTranslation();
    const sym = i18n.language?.startsWith('fr') ? '€' : '$';
    const months = useMemo(() => pastMonths(), []);

    const [selectedMonth, setSelectedMonth] = useState(months[0].value);
    const [selectedKey, setSelectedKey] = useState('all');

    const [data, setData] = useState<UsageData | null>(null);
    const [keys, setKeys] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

    const fetchKeys = useCallback(async () => {
        try { setKeys(await api.getKeys()); } catch { /* silent */ }
    }, []);

    const fetchUsage = useCallback(async () => {
        setLoading(true);
        try {
            const result = await api.getUsage(selectedMonth, selectedKey);
            setData(result);
            setLastRefresh(new Date());
        } catch {
            setData({
                total_cost: 0, models_cost: 0, rootaccess_cost: 0, total_requests: 0,
                daily: [], by_model: [], last_updated: new Date().toISOString(),
            });
        } finally { setLoading(false); }
    }, [selectedMonth, selectedKey]);

    useEffect(() => { fetchKeys(); }, [fetchKeys]);
    useEffect(() => { fetchUsage(); }, [fetchUsage]);
    useEffect(() => {
        const interval = setInterval(fetchUsage, 10 * 60 * 1000);
        return () => clearInterval(interval);
    }, [fetchUsage]);

    const keyOptions = [
        { value: 'all', label: t('usage.filters.all_keys') },
        ...keys.map(k => ({ value: k.id || k.key, label: k.name })),
    ];
    const currentMonthLabel = months.find(m => m.value === selectedMonth)?.label ?? '';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Header */}
            <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="ra-card-icon ra-card-icon-info"><BarChart2 size={18} /></div>
                <div>
                    <div className="ra-card-title" style={{ fontSize: 16 }}>{t('usage.title')}</div>
                    <div className="ra-helper" style={{ marginTop: 2 }}>{t('usage.description')}</div>
                </div>
            </header>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="ra-pill ra-pill-active">● ACTIVE</span>
                <span className="ra-tiny">
                    {t('usage.updates_every')} · {t('usage.last_refresh')}: {lastRefresh.toLocaleTimeString()}
                </span>
            </div>

            {/* Filters */}
            <div className="ra-card">
                <div className="ra-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                    <Activity size={11} /> {t('usage.filters.title')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
                    <div className="ra-field" style={{ minWidth: 180 }}>
                        <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Calendar size={10} /> {t('usage.filters.month')}
                        </label>
                        <select className="ra-select" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
                            {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                    </div>
                    <div className="ra-field" style={{ minWidth: 180 }}>
                        <label className="ra-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Key size={10} /> {t('usage.filters.api_key')}
                        </label>
                        <select className="ra-select" value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)}>
                            {keyOptions.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
                        </select>
                    </div>
                    <button onClick={fetchUsage} disabled={loading} className="ra-btn">
                        <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
                        {t('usage.filters.refresh')}
                    </button>
                </div>
            </div>

            {/* Stat cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <StatCard label={t('usage.stats.total_usage')} value={fmt(data?.total_cost ?? 0, sym, 5)} icon={<TrendingUp size={14} />} accent="var(--ra-accent)" loading={loading} />
                <StatCard label={t('usage.stats.models_usage')} value={fmt(data?.models_cost ?? 0, sym, 6)} icon={<Cpu size={14} />} accent="var(--ra-info)" loading={loading} />
                <StatCard label={t('usage.stats.rootaccess_usage')} value={fmt(data?.rootaccess_cost ?? 0, sym, 3)} icon={<Server size={14} />} accent="var(--ra-info)" loading={loading} />
                <StatCard label={t('usage.stats.requests')} value={(data?.total_requests ?? 0).toLocaleString()} icon={<Zap size={14} />} accent="var(--ra-warn)" loading={loading} />
            </div>

            {/* Charts */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 12 }}>
                <div className="ra-card">
                    <div className="ra-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                        <BarChart2 size={11} /> {t('usage.chart.daily_trend')}
                        <span style={{ marginLeft: 'auto', color: 'var(--ra-fg-3)', fontSize: 10 }}>{currentMonthLabel}</span>
                    </div>
                    <BarChart daily={data?.daily ?? []} field="requests" color="var(--ra-info)" />
                </div>
                <div className="ra-card">
                    <div className="ra-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                        <Activity size={11} /> {t('usage.chart.token_trend')}
                        <span style={{ marginLeft: 'auto', color: 'var(--ra-fg-3)', fontSize: 10 }}>{currentMonthLabel}</span>
                    </div>
                    <BarChart daily={data?.daily ?? []} field="input_tokens" color="var(--ra-accent)" />
                </div>
            </div>

            {/* Daily details table */}
            <div className="ra-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--ra-border)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={11} style={{ color: 'var(--ra-fg-2)' }} />
                    <span className="ra-tiny">{t('usage.table.title')}</span>
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--ra-border)', color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                                <th style={{ padding: '8px 14px', textAlign: 'left' }}>{t('usage.table.date')}</th>
                                <th style={{ padding: '8px 14px', textAlign: 'right' }}>{t('usage.table.models_cost')}</th>
                                <th style={{ padding: '8px 14px', textAlign: 'right' }}>{t('usage.table.rootaccess')}</th>
                                <th style={{ padding: '8px 14px', textAlign: 'right' }}>{t('usage.table.input')}</th>
                                <th style={{ padding: '8px 14px', textAlign: 'right' }}>{t('usage.table.output')}</th>
                                <th style={{ padding: '8px 14px', textAlign: 'right' }}>{t('usage.table.requests')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data?.daily ?? []).length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '40px 14px', textAlign: 'center', color: 'var(--ra-fg-3)' }}>
                                        {t('usage.table.empty')}
                                    </td>
                                </tr>
                            ) : (
                                (data?.daily ?? []).map((row) => (
                                    <tr key={row.date} style={{ borderBottom: '1px solid var(--ra-border)' }}>
                                        <td style={{ padding: '8px 14px', color: 'var(--ra-fg-1)' }}>{row.date}</td>
                                        <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ra-info)' }}>{fmt(row.models_cost, sym, 6)}</td>
                                        <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ra-info)' }}>{fmt(row.rootaccess_cost, sym, 3)}</td>
                                        <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ra-fg-2)' }}>{row.input_tokens.toLocaleString()}</td>
                                        <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ra-fg-2)' }}>{row.output_tokens.toLocaleString()}</td>
                                        <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ra-warn)', fontWeight: 600 }}>{row.requests.toLocaleString()}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* By model */}
            <div className="ra-card">
                <div className="ra-section-title" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                    <Globe size={11} /> {t('usage.by_model.title')}
                    <span className="ra-pill" style={{ marginLeft: 'auto' }}>{(data?.by_model ?? []).length} {t('usage.by_model.models')}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {(data?.by_model ?? []).length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 24, color: 'var(--ra-fg-3)', fontSize: 12 }}>
                            {t('usage.by_model.empty')}
                        </div>
                    ) : (
                        (data?.by_model ?? []).map((m) => <ModelBar key={m.model} entry={m} sym={sym} />)
                    )}
                </div>
            </div>
        </div>
    );
}

function StatCard({ label, value, icon, accent, loading }: { label: string; value: string; icon: React.ReactNode; accent: string; loading: boolean }) {
    return (
        <div className="ra-card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="ra-tiny">{label}</span>
                <span style={{ color: accent }}>{icon}</span>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ra-fg-0)', fontVariantNumeric: 'tabular-nums', opacity: loading ? 0.4 : 1 }}>
                {value}
            </div>
        </div>
    );
}

function BarChart({ daily, field, color }: { daily: DailyUsage[]; field: keyof DailyUsage; color: string }) {
    const W = 560, H = 120, PAD = 8;
    if (daily.length === 0) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 120, color: 'var(--ra-fg-3)', fontSize: 11 }}>
                aucune donnée pour cette période
            </div>
        );
    }
    const values = daily.map(d => Number(d[field]) || 0);
    const maxVal = Math.max(...values, 1);
    const barW = (W - PAD * 2) / daily.length - 2;
    return (
        <svg viewBox={`0 0 ${W} ${H + 20}`} style={{ width: '100%', height: 140 }}>
            <line x1={PAD} y1={H} x2={W - PAD} y2={H} stroke="var(--ra-border)" strokeWidth="1" />
            {daily.map((d, i) => {
                const val = Number(d[field]) || 0;
                const barH = Math.max((val / maxVal) * (H - PAD), val > 0 ? 3 : 0);
                const x = PAD + i * ((W - PAD * 2) / daily.length);
                const y = H - barH;
                const isToday = d.date === new Date().toISOString().split('T')[0];
                return (
                    <g key={d.date}>
                        <rect x={x} y={y} width={barW} height={barH} fill={isToday ? 'var(--ra-fg-0)' : color} fillOpacity={isToday ? 0.9 : 0.65} />
                        {(i % 5 === 0 || i === daily.length - 1) && (
                            <text x={x + barW / 2} y={H + 14} textAnchor="middle" fontSize={9} fill="var(--ra-fg-3)" fontFamily="monospace">
                                {d.date.slice(8)}
                            </text>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

function ModelBar({ entry, sym }: { entry: ModelBreakdown; sym: string }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--ra-fg-1)' }}>{entry.model}</span>
                <div style={{ display: 'flex', gap: 12 }}>
                    <span className="ra-tiny">{entry.pct.toFixed(1)}%</span>
                    <span style={{ color: 'var(--ra-info)', fontWeight: 600 }}>{fmt(entry.cost, sym, 6)}</span>
                </div>
            </div>
            <div style={{ height: 4, background: 'var(--ra-bg-0)', border: '1px solid var(--ra-border)' }}>
                <div style={{ height: '100%', background: 'var(--ra-info)', width: `${Math.max(entry.pct, 0.5)}%`, transition: 'width 700ms ease' }} />
            </div>
            <div className="ra-tiny">{entry.requests.toLocaleString()} requests</div>
        </div>
    );
}
