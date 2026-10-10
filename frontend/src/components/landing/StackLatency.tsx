/**
 * StackLatency — stack + scope latence.
 * 6 spec cards + oscilloscope SVG live.
 * Conforme memory `no-internal-tech-leaks` : pas de fuite Obscura, oul-c, llama.cpp, FFI.
 * Classes CSS `.ra-lp-spec*` / `.ra-lp-scope*` + i18n FR/EN via t('landing_v2.stack.*').
 */

import { useTranslation } from 'react-i18next';

const SPECS = ['runtime', 'storage', 'cache', 'billing', 'streaming', 'observability'] as const;

export function StackLatency() {
    const { t } = useTranslation();

    return (
        <section className="ra-lp ra-lp-section ra-lp-section-alt">
            <div className="ra-lp-container ra-lp-grid-2">
                <div>
                    <div className="ra-lp-kicker">{t('landing_v2.stack.kicker', '// stack & latency')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.stack.title_a', 'One bearer token.')}{' '}
                        <em>{t('landing_v2.stack.title_b_em', 'p50 = 47ms.')}</em>
                    </h2>
                    <p className="ra-lp-lead" style={{ marginBottom: 28, maxWidth: 560 }}>
                        {t('landing_v2.stack.description', 'Plain HTTP + SSE.')}
                    </p>

                    <div className="ra-lp-specs-grid">
                        {SPECS.map((spec) => (
                            <article key={spec} className="ra-lp-spec">
                                <div className="ra-lp-spec-kicker">
                                    {t(`landing_v2.stack.spec_${spec}_kicker`, spec)}
                                </div>
                                <div className="ra-lp-spec-label">
                                    {t(`landing_v2.stack.spec_${spec}_label`, spec)}
                                </div>
                                <p className="ra-lp-spec-body">
                                    {t(`landing_v2.stack.spec_${spec}_body`, '')}
                                </p>
                            </article>
                        ))}
                    </div>
                </div>

                <Oscilloscope />
            </div>
        </section>
    );
}

function Oscilloscope() {
    const { t } = useTranslation();
    return (
        <div className="ra-lp-scope">
            <div className="ra-lp-scope-head">
                <span>// latency scope · /v1/answer</span>
                <span className="ra-lp-scope-live">● live</span>
            </div>
            <div className="ra-lp-scope-display">
                <svg
                    width="100%" height="100%"
                    style={{ position: 'absolute', inset: 0 }}
                    preserveAspectRatio="none"
                    viewBox="0 0 400 220"
                    aria-hidden
                >
                    {/* grid */}
                    {[0, 1, 2, 3, 4].map((i) => (
                        <line key={`h${i}`} x1="0" x2="400" y1={i * 44} y2={i * 44} stroke="var(--ra-lp-border)" strokeWidth="1" opacity="0.6" />
                    ))}
                    {Array.from({ length: 11 }).map((_, i) => (
                        <line key={`v${i}`} x1={i * 40} x2={i * 40} y1="0" y2="220" stroke="var(--ra-lp-border)" strokeWidth="1" opacity="0.4" />
                    ))}
                    {/* p50 target line */}
                    <line x1="0" x2="400" y1="110" y2="110" stroke="var(--ra-lp-accent)" strokeWidth="1" strokeDasharray="4 4" opacity="0.5" />
                    {/* animated waveform */}
                    <path
                        d={generateWave()}
                        stroke="var(--ra-lp-accent)"
                        strokeWidth="2"
                        fill="none"
                        style={{
                            filter: 'drop-shadow(0 0 6px var(--ra-lp-accent))',
                            animation: 'ra-lp-scope-scroll 4s linear infinite',
                        }}
                    />
                </svg>
                <div style={{
                    position: 'absolute', left: 6, top: 4, bottom: 4,
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                    fontSize: 9, color: 'var(--ra-lp-muted)',
                    fontFamily: 'var(--ra-lp-mono)',
                    pointerEvents: 'none',
                }}>
                    <span>100ms</span>
                    <span style={{ color: 'var(--ra-lp-accent)' }}>p50 47</span>
                    <span>0ms</span>
                </div>
            </div>

            <div className="ra-lp-scope-metrics">
                <Cell label="p50" value="47" unit="ms" />
                <Cell label="p99" value="412" unit="ms" />
                <Cell label="rps" value="12.4K" unit="" accent />
            </div>
            <p className="ra-lp-scope-note">{t('landing_v2.stack.scope_note', '// sampled across eu-west · 7-day rolling window')}</p>
        </div>
    );
}

function Cell({ label, value, unit, accent }: { label: string; value: string; unit: string; accent?: boolean }) {
    return (
        <div className="ra-lp-scope-cell">
            <div className="ra-lp-scope-cell-label">{label}</div>
            <div className={`ra-lp-scope-cell-value${accent ? ' is-accent' : ''}`}>
                {value}
                {unit && <span className="ra-lp-scope-cell-unit">{unit}</span>}
            </div>
        </div>
    );
}

function generateWave(): string {
    const points: string[] = [];
    const samples = 40;
    const width = 800;
    const amplitude = 40;
    const yMid = 110;
    for (let i = 0; i <= samples; i++) {
        const x = (i / samples) * width;
        const phase = (i / 8) * Math.PI;
        const y = yMid + Math.sin(phase) * amplitude * (0.6 + Math.sin(i * 0.3) * 0.3);
        points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return points.join(' ');
}

export default StackLatency;
