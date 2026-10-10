/**
 * AutoTableChart — rendu Recharts isolé pour pouvoir être lazy-loadé.
 *
 * Pourquoi un fichier séparé :
 *   - Recharts touche à `window.ResizeObserver` dès l'import → KO en SSR.
 *   - `React.lazy(() => import('./AutoTableChart'))` permet de retarder
 *     l'évaluation de ces imports jusqu'au runtime client (pas de SSR-crash).
 *   - Vite/Rollup mettent ce chunk dans `vendor-charts` (manualChunks), donc
 *     les visiteurs qui ne demandent jamais le toggle Chart ne paient pas
 *     le coût Recharts.
 *
 * Export DEFAULT pour rester compatible avec React.lazy.
 */

import {
    BarChart, Bar,
    LineChart, Line,
    XAxis, YAxis,
    Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from 'recharts';

interface ChartData {
    data: Array<Record<string, string | number | null>>;
    series: string[];
    labelKey: string;
    kind: 'bar' | 'line';
}

const SERIES_COLORS = [
    '#d6ff3a', // lime accent
    '#ff9d00', // saffron
    '#0891b2', // cyan
    '#a855f7', // violet
    '#ec4899', // pink
    '#22c55e', // green
];

export default function AutoTableChart({ chart }: { chart: ChartData }) {
    return (
        <ResponsiveContainer width="100%" height={280}>
            {chart.kind === 'line' ? (
                <LineChart data={chart.data} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#1f1f28" strokeDasharray="3 3" />
                    <XAxis dataKey={chart.labelKey} stroke="#7a7a85" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    <YAxis stroke="#7a7a85" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    <Tooltip
                        contentStyle={{
                            background: '#13131a',
                            border: '1px solid #2d2d3a',
                            borderRadius: 6,
                            fontFamily: 'JetBrains Mono',
                            fontSize: 11,
                        }}
                        labelStyle={{ color: '#ececf0' }}
                    />
                    {chart.series.length > 1 && (
                        <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    )}
                    {chart.series.map((s, i) => (
                        <Line
                            key={s}
                            type="monotone"
                            dataKey={s}
                            stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                            strokeWidth={2}
                            dot={{ r: 3, strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                        />
                    ))}
                </LineChart>
            ) : (
                <BarChart data={chart.data} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#1f1f28" strokeDasharray="3 3" />
                    <XAxis dataKey={chart.labelKey} stroke="#7a7a85" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    <YAxis stroke="#7a7a85" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    <Tooltip
                        contentStyle={{
                            background: '#13131a',
                            border: '1px solid #2d2d3a',
                            borderRadius: 6,
                            fontFamily: 'JetBrains Mono',
                            fontSize: 11,
                        }}
                        labelStyle={{ color: '#ececf0' }}
                        cursor={{ fill: 'rgba(214,255,58,0.06)' }}
                    />
                    {chart.series.length > 1 && (
                        <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
                    )}
                    {chart.series.map((s, i) => (
                        <Bar
                            key={s}
                            dataKey={s}
                            fill={SERIES_COLORS[i % SERIES_COLORS.length]}
                            radius={[3, 3, 0, 0]}
                        />
                    ))}
                </BarChart>
            )}
        </ResponsiveContainer>
    );
}
