/**
 * ByokPasserelle — la singularité tarifaire BYOK (refonte UI 2026-05-17).
 *
 * Architecture visuelle :
 *   ┌─ Header centré (kicker + titre h2 + lead)
 *   ├─ Grid 2 cols
 *   │   ◤ Gauche : comparaison HERO (2 tuiles prix + savings bar + CTA)
 *   │   ◥ Droite : flow vertical (providers → gateway glow → agent)
 *   └─ Notes bottom (encryption / no markup / instant)
 *
 * Pas de tech leak interne. Conforme palette RootAccess (vert SOTA + bleu électrique).
 * i18n FR/EN via t('landing_v2.byok.*').
 */

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const PROVIDERS = [
    { name: 'Anthropic', model: 'claude-*',  color: '#22c55e' },
    { name: 'OpenAI',    model: 'gpt-*',     color: '#3b82f6' },
    { name: 'Cerebras',  model: 'llama-*',   color: '#10b981' },
    { name: 'Groq',      model: 'groq/*',    color: '#f97316' },
    { name: 'Gemini',    model: 'gemini-*',  color: '#a78bfa' },
];

export function ByokPasserelle() {
    const { t } = useTranslation();

    const calls = 100000;
    const bundledCost = calls * 0.0045;
    const byokCost    = calls * 0.0;
    const savings     = bundledCost - byokCost;
    const pct         = Math.round((savings / bundledCost) * 100);
    const byokPctOfBundled = Math.round((byokCost / bundledCost) * 100); // 0%

    return (
        <section className="ra-lp ra-lp-section">
            <div className="ra-lp-container">
                {/* ─── Header centré ─────────────────────────────────────────── */}
                <header className="ra-lp-byok-v2-header">
                    <div className="ra-lp-kicker">
                        {t('landing_v2.byok.kicker', '// byok passthrough')}
                    </div>
                    <h2 className="ra-lp-h2 ra-lp-byok-v2-title">
                        {t('landing_v2.byok.title_a', 'Your provider key.')}{' '}
                        <em>{t('landing_v2.byok.title_b_em', 'Our gateway.')}</em>{' '}
                        {t('landing_v2.byok.title_c', 'Free passthrough.')}
                    </h2>
                    <p className="ra-lp-lead ra-lp-byok-v2-lead">
                        {t(
                            'landing_v2.byok.body',
                            'Bring your existing Anthropic, OpenAI, or Cerebras key. Pure gateway — provider charges land on YOUR invoice, we charge nothing for routing.',
                        )}
                    </p>
                </header>

                {/* ─── Grid principal 2 cols ─────────────────────────────────── */}
                <div className="ra-lp-byok-v2-grid">

                    {/* ── Gauche : comparaison visuelle prix ─────────────────── */}
                    <div className="ra-lp-byok-v2-comparison">
                        <div className="ra-lp-byok-v2-comparison-head">
                            {t('landing_v2.byok.math_title', '// example: 100,000 calls / month')}
                        </div>

                        {/* 2 tuiles côte à côte */}
                        <div className="ra-lp-byok-v2-tiles">
                            <div className="ra-lp-byok-v2-tile is-bundled">
                                <div className="ra-lp-byok-v2-tile-label">
                                    {t('landing_v2.byok.tile_bundled_label', 'Bundled tier')}
                                </div>
                                <div className="ra-lp-byok-v2-tile-rate">
                                    €0,0045 <span className="ra-lp-byok-v2-tile-rate-unit">/ call</span>
                                </div>
                                <div className="ra-lp-byok-v2-tile-price">
                                    € {bundledCost.toFixed(0)}
                                </div>
                                <div className="ra-lp-byok-v2-tile-foot">
                                    {t('landing_v2.byok.tile_bundled_foot', 'provider cost included')}
                                </div>
                            </div>

                            <div className="ra-lp-byok-v2-tile is-byok">
                                <div className="ra-lp-byok-v2-tile-badge">
                                    {t('landing_v2.byok.tile_byok_badge', 'BYOK')}
                                </div>
                                <div className="ra-lp-byok-v2-tile-label">
                                    {t('landing_v2.byok.tile_byok_label', 'Passthrough')}
                                </div>
                                <div className="ra-lp-byok-v2-tile-rate">
                                    €0,00 <span className="ra-lp-byok-v2-tile-rate-unit">/ call</span>
                                </div>
                                <div className="ra-lp-byok-v2-tile-price is-accent">
                                    € {byokCost.toFixed(0)}
                                </div>
                                <div className="ra-lp-byok-v2-tile-foot">
                                    {t('landing_v2.byok.tile_byok_foot', '+ provider invoice')}
                                </div>
                            </div>
                        </div>

                        {/* Savings bar */}
                        <div className="ra-lp-byok-v2-savings">
                            <div className="ra-lp-byok-v2-savings-head">
                                <span className="ra-lp-byok-v2-savings-label">
                                    {t('landing_v2.byok.savings_label', 'You save')}
                                </span>
                                <span className="ra-lp-byok-v2-savings-value">
                                    € {savings.toFixed(0)}
                                    <span className="ra-lp-byok-v2-savings-pct">−{pct}%</span>
                                </span>
                            </div>
                            <div className="ra-lp-byok-v2-savings-bar">
                                <div
                                    className="ra-lp-byok-v2-savings-bar-fill"
                                    style={{ width: `${byokPctOfBundled}%` }}
                                />
                            </div>
                            <div className="ra-lp-byok-v2-savings-scale">
                                <span>{byokPctOfBundled}%</span>
                                <span>100%</span>
                            </div>
                        </div>

                        <Link to="/dashboard?tab=byok" className="ra-lp-btn ra-lp-btn-primary ra-lp-byok-v2-cta">
                            {t('landing_v2.byok.register_cta', 'register your key →')}
                        </Link>
                    </div>

                    {/* ── Droite : flow vertical (providers → gateway → agent) ─ */}
                    <div className="ra-lp-byok-v2-flow">
                        <div className="ra-lp-byok-v2-flow-head">
                            {t('landing_v2.byok.flow_head', '// data flow')}
                        </div>

                        {/* Node 1 : providers */}
                        <div className="ra-lp-byok-v2-node is-providers">
                            <div className="ra-lp-byok-v2-node-label">
                                {t('landing_v2.byok.flow_providers', 'your providers')}
                            </div>
                            <div className="ra-lp-byok-v2-providers-chips">
                                {PROVIDERS.map((p) => (
                                    <div
                                        key={p.name}
                                        className="ra-lp-byok-v2-chip"
                                        style={{
                                            borderColor: p.color,
                                            boxShadow: `0 0 12px ${p.color}33, inset 0 0 8px ${p.color}15`,
                                        }}
                                    >
                                        <span
                                            className="ra-lp-byok-v2-chip-dot"
                                            style={{ background: p.color, boxShadow: `0 0 6px ${p.color}` }}
                                        />
                                        <span className="ra-lp-byok-v2-chip-name">{p.name}</span>
                                        <span className="ra-lp-byok-v2-chip-model">{p.model}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Flèche SVG descendante 1 */}
                        <FlowArrow />

                        {/* Node 2 : RootAccess gateway (HERO) */}
                        <div className="ra-lp-byok-v2-node is-gateway">
                            <span className="ra-lp-byok-v2-gateway-pill">
                                {t('landing_v2.byok.flow_gateway_fee', 'free passthrough')}
                            </span>
                            <div className="ra-lp-byok-v2-gateway-brand">
                                <span className="ra-lp-byok-v2-gateway-brand-mark">R</span>
                                <span className="ra-lp-byok-v2-gateway-brand-name">RootAccess</span>
                            </div>
                            <div className="ra-lp-byok-v2-gateway-desc">
                                {t('landing_v2.byok.flow_gateway_desc', 'gateway · auth · rate-limits · SSE')}
                            </div>
                        </div>

                        {/* Flèche SVG descendante 2 */}
                        <FlowArrow />

                        {/* Node 3 : your agent */}
                        <div className="ra-lp-byok-v2-node is-agent">
                            <div className="ra-lp-byok-v2-node-label">
                                {t('landing_v2.byok.flow_agent', 'your agent')}
                            </div>
                            <div className="ra-lp-byok-v2-agent-cmd">
                                <span className="ra-lp-byok-v2-agent-cmd-prompt">$</span> ai chat
                            </div>
                            <div className="ra-lp-byok-v2-agent-meta">
                                {t('landing_v2.byok.flow_agent_meta', 'zero markup · streaming')}
                            </div>
                        </div>
                    </div>
                </div>

                {/* ─── Notes bottom (3 garanties horizontales) ───────────────── */}
                <div className="ra-lp-byok-v2-notes">
                    <div className="ra-lp-byok-v2-note">
                        <span className="ra-lp-byok-v2-note-icon">$</span>
                        <span className="ra-lp-byok-v2-note-text">
                            {t('landing_v2.byok.flow_note_1', 'Provider charges land on provider invoice.')}
                        </span>
                    </div>
                    <div className="ra-lp-byok-v2-note">
                        <span className="ra-lp-byok-v2-note-icon">→</span>
                        <span className="ra-lp-byok-v2-note-text">
                            {t('landing_v2.byok.flow_note_2', 'RootAccess charges nothing for routing your key.')}
                        </span>
                    </div>
                    <div className="ra-lp-byok-v2-note">
                        <span className="ra-lp-byok-v2-note-icon">⌥</span>
                        <span className="ra-lp-byok-v2-note-text">
                            {t('landing_v2.byok.flow_note_3', 'Keys encrypted at rest (AES-256-GCM).')}
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ─── FlowArrow : SVG descendant avec dashed line + chevron ───────────── */
function FlowArrow() {
    return (
        <svg
            className="ra-lp-byok-v2-arrow"
            viewBox="0 0 24 56"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id="ra-byok-arrow-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity="0.25" />
                </linearGradient>
            </defs>
            <line
                x1="12" y1="2" x2="12" y2="46"
                stroke="url(#ra-byok-arrow-grad)"
                strokeWidth="2"
                strokeDasharray="4 3"
                strokeLinecap="round"
            />
            <path
                d="M 6 42 L 12 52 L 18 42"
                fill="none"
                stroke="#22c55e"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export default ByokPasserelle;
