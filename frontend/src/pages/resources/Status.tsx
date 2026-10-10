import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Activity, Globe, Loader2, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ServiceStatusPayload {
    name: string;
    status: 'operational' | 'degraded' | 'down' | string;
    latency_ms: number;
}

interface RegionStatusPayload {
    name: string;
    status: string;
}

interface StatusResponse {
    global_status: 'operational' | 'degraded' | 'down' | string;
    last_check: string;
    services: ServiceStatusPayload[];
    regions: RegionStatusPayload[];
    uptime_global: number;
}

const POLL_INTERVAL_MS = 30_000;

interface ServiceDef {
    key: string;
    cat: 'core' | 'advanced' | 'platform';
}

const ALL_SERVICES: ServiceDef[] = [
    // Core APIs
    { key: 'answer',       cat: 'core' },
    { key: 'search',       cat: 'core' },
    { key: 'scrape',       cat: 'core' },
    { key: 'crawl',        cat: 'core' },
    { key: 'map',          cat: 'core' },
    { key: 'maps',         cat: 'core' },
    { key: 'documents',    cat: 'core' },
    { key: 'transcript',   cat: 'core' },
    // Advanced
    { key: 'route',        cat: 'advanced' },
    { key: 'translate',    cat: 'advanced' },
    { key: 'rephrase',     cat: 'advanced' },
    { key: 'embed',        cat: 'advanced' },
    { key: 'brand',        cat: 'advanced' },
    { key: 'diff',         cat: 'advanced' },
    { key: 'batch',        cat: 'advanced' },
    { key: 'monitor',      cat: 'advanced' },
    { key: 'lead_gen',     cat: 'advanced' },
    // Platform
    { key: 'auth',         cat: 'platform' },
    { key: 'dashboard',    cat: 'platform' },
    { key: 'mcp',          cat: 'platform' },
];

const CATEGORIES: { key: string; cat: string; badge: string }[] = [
    { key: 'section_core',     cat: 'core',     badge: 'from-green-500/10 text-green-500 border-green-500/20' },
    { key: 'section_advanced', cat: 'advanced', badge: 'from-blue-500/10 text-blue-500 border-blue-500/20' },
    { key: 'section_platform', cat: 'platform', badge: 'from-purple-500/10 text-purple-500 border-purple-500/20' },
];

function statusKey(status: string): string {
    if (status === 'operational') return 'resource_pages.status.operational';
    if (status === 'degraded')    return 'resource_pages.status.degraded';
    if (status === 'down')        return 'resource_pages.status.down';
    return '';
}

function statusFallback(status: string): string {
    if (status === 'operational') return 'Operational';
    if (status === 'degraded')    return 'Degraded';
    if (status === 'down')        return 'Down';
    return status;
}

function statusBadgeColor(s: string): string {
    if (s === 'operational') return 'green';
    if (s === 'degraded')    return 'yellow';
    return 'red';
}

const badgeCls: Record<string, string> = {
    green:  'bg-green-500/10 text-green-500 border-green-500/20',
    yellow: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20',
    red:    'bg-red-500/10 text-red-500 border-red-500/20',
};

const dotCls: Record<string, string> = {
    green:  'bg-green-500',
    yellow: 'bg-yellow-500',
    red:    'bg-red-500',
};

const iconCls: Record<string, string> = {
    green:  'text-green-500',
    yellow: 'text-yellow-500',
    red:    'text-red-500',
};

export function StatusPage() {
    const { t } = useTranslation();
    const [data, setData] = useState<StatusResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;

        const fetchOnce = async () => {
            try {
                const res = await fetch('/v1/status', {
                    headers: { Accept: 'application/json' },
                    signal: AbortSignal.timeout(5000),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const json = (await res.json()) as StatusResponse;
                if (alive) {
                    setData(json);
                    setError(null);
                }
            } catch (e: any) {
                if (alive) setError(e?.message || 'Network error');
            } finally {
                if (alive) setLoading(false);
            }
        };

        fetchOnce();
        const id = window.setInterval(fetchOnce, POLL_INTERVAL_MS);
        return () => { alive = false; window.clearInterval(id); };
    }, []);

    const lastUpdateLabel = useMemo(() => {
        if (!data?.last_check) return '—';
        try {
            const d = new Date(data.last_check);
            return d.toLocaleString(undefined, {
                hour: '2-digit', minute: '2-digit', second: '2-digit',
                day: '2-digit', month: 'short', year: 'numeric',
                timeZone: 'UTC',
            }) + ' UTC';
        } catch {
            return data.last_check;
        }
    }, [data?.last_check]);

    const globalStatus = data?.global_status ?? (error ? 'down' : 'operational');
    const globalGradient = globalStatus === 'operational' ? 'from-green-500/20'
        : globalStatus === 'degraded' ? 'from-yellow-500/20'
        : 'from-red-500/20';
    const globalColor = statusBadgeColor(globalStatus);
    const gkey = statusKey(globalStatus);
    const globalLabel = error
        ? t('resource_pages.status.network_error', 'Network error — last check failed')
        : gkey
            ? t(gkey, statusFallback(globalStatus))
            : globalStatus;
    const uptimeDisplay = data?.uptime_global !== undefined ? data.uptime_global.toFixed(3) : '—';

    const serviceMap = useMemo(() => {
        const m = new Map<string, ServiceStatusPayload>();
        for (const s of data?.services ?? []) m.set(s.name, s);
        return m;
    }, [data?.services]);

    const GlobalIcon = () => {
        if (globalStatus === 'operational') return <CheckCircle2 className="w-5 h-5 text-green-500" />;
        if (globalStatus === 'degraded') return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
        return <XCircle className="w-5 h-5 text-red-500" />;
    };

    return (
        <div className="min-h-screen bg-[#050508] font-sans text-white">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] ${globalGradient} via-[#050508] to-[#050508]`} />
                <div className="max-w-6xl mx-auto relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-10">
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    {loading ? (
                                        <div className="p-3 rounded-2xl bg-white/5 ring-1 ring-white/10">
                                            <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
                                        </div>
                                    ) : (
                                        <div className="p-3 rounded-2xl bg-white/5 ring-1 ring-white/10">
                                            <GlobalIcon />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <h1 className="text-2xl md:text-4xl font-black tracking-tight">
                                        {globalStatus === 'operational'
                                            ? t('resource_pages.status.all_operational')
                                            : globalLabel}
                                    </h1>
                                    <p className={`text-sm ${iconCls[globalColor]}/70 mt-1`}>
                                        {t('resource_pages.status.last_update')} • {lastUpdateLabel}
                                    </p>
                                </div>
                            </div>
                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/5 bg-white/[0.03] text-xs text-gray-500 font-mono">
                                <Activity className="w-3 h-3 text-green-500" />
                                {t('resource_pages.status.uptime_global')}: {uptimeDisplay}%
                            </div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Product Categories */}
            <section className="px-4 py-16">
                <div className="max-w-6xl mx-auto space-y-16">
                    {CATEGORIES.map((catCfg) => {
                        const items = ALL_SERVICES.filter(s => s.cat === catCfg.cat);
                        if (items.length === 0) return null;
                        return (
                            <div key={catCfg.cat}>
                                <div className="flex items-center gap-3 mb-8">
                                    <span className={`text-[10px] font-bold font-mono uppercase tracking-wider px-3 py-1.5 rounded-full border ${catCfg.badge}`}>
                                        {t(`resource_pages.status.${catCfg.key}`)}
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {items.map((svc, idx) => {
                                        const api = serviceMap.get(svc.key);
                                        const hasData = !!api;
                                        const color = hasData ? statusBadgeColor(api!.status) : 'gray';
                                        const borderHover = color === 'green' ? 'hover:border-green-500/20'
                                            : color === 'yellow' ? 'hover:border-yellow-500/20'
                                            : color === 'red' ? 'hover:border-red-500/20'
                                            : 'hover:border-white/10';
                                        const gradFrom = color === 'green' ? 'from-green-500/10'
                                            : color === 'yellow' ? 'from-yellow-500/10'
                                            : color === 'red' ? 'from-red-500/10'
                                            : 'from-white/5';
                                        const dot = hasData ? dotCls[color] : 'bg-gray-600';
                                        const latency = hasData ? `${api!.latency_ms}ms` : '—';
                                        const statusText = hasData
                                            ? (statusKey(api!.status)
                                                ? t(statusKey(api!.status), statusFallback(api!.status))
                                                : api!.status)
                                            : null;
                                        return (
                                            <motion.div
                                                key={svc.key}
                                                initial={{ opacity: 0, y: 8 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ delay: idx * 0.03, duration: 0.3 }}
                                                className={`group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-all ${borderHover}`}
                                            >
                                                <div className={`absolute inset-0 bg-gradient-to-b ${gradFrom} to-transparent opacity-0 group-hover:opacity-100 transition-opacity`} />
                                                <div className="relative p-5 flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-2 h-2 rounded-full ${dot}`} />
                                                        <span className="text-sm font-bold text-white uppercase tracking-tight">
                                                            {t(`resource_pages.status.endpoints.${svc.key}`, svc.key)}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <span className="text-[11px] text-gray-500 font-mono">
                                                            {t('resource_pages.status.latency')}: {latency}
                                                        </span>
                                                        {statusText && (
                                                            <span className={`text-[10px] font-bold font-mono uppercase tracking-wider px-2.5 py-1 rounded-full border ${hasData ? badgeCls[color] : ''}`}>
                                                                {statusText}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </motion.div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}

                    {/* Regions + SOTA */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div>
                            <div className="flex items-center gap-2 px-3 py-1.5 border border-white/5 bg-white/[0.03] text-xs font-mono tracking-wider text-gray-500 uppercase w-fit mb-6">
                                <Globe className="w-3 h-3 text-green-500" />
                                {t('resource_pages.status.regions_title')}
                            </div>
                            <div className="space-y-3">
                                {(data?.regions ?? []).map((region, idx) => (
                                    <motion.div
                                        key={region.name}
                                        initial={{ opacity: 0, x: 12 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: 0.15 + idx * 0.06, duration: 0.3 }}
                                        className="flex items-center justify-between p-4 rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] transition-all"
                                    >
                                        <span className="text-sm text-gray-300">
                                            {t(`resource_pages.status.regions.${region.name}`, region.name)}
                                        </span>
                                        <div className={`w-2.5 h-2.5 rounded-full ${dotCls[statusBadgeColor(region.status)]}`} />
                                    </motion.div>
                                ))}
                            </div>
                        </div>

                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.35, duration: 0.4 }}
                            className="group relative overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-blue-500/20 transition-all self-start"
                        >
                            <div className="absolute inset-0 bg-gradient-to-b from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <div className="relative p-6">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="p-2 rounded-xl bg-blue-500/10 ring-1 ring-blue-500/20">
                                        <Zap className="w-4 h-4 text-yellow-500" />
                                    </div>
                                    <h3 className="text-xs font-black text-white uppercase tracking-tight">
                                        {t('resource_pages.status.sota_active')}
                                    </h3>
                                </div>
                                <p className="text-xs text-gray-400 leading-relaxed">
                                    {t('resource_pages.status.sota_desc')}
                                </p>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>
        </div>
    );
}
