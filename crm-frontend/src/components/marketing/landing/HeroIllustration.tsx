/**
 * Illustration composite premium du hero — 100% CSS/SVG.
 * Couches : halos diffus + grille radial-masquée + mockup app principal
 * en perspective 3D + carte flottante "Intent +12" + carte flottante
 * "6 leads sourced" avec ping animé + badge "Live" en overlap.
 *
 * Aucune photo. Aucune dep image externe. Tout est inliné.
 */

export function HeroIllustration() {
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        minHeight: 460,
        isolation: 'isolate',
      }}
    >
      <BgHalos />
      <BgGrid />
      <Mockup />
      <IntentCard />
      <SourcedCard />
      <LiveBadge />
    </div>
  );
}

function BgHalos() {
  return (
    <>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: -80,
          right: -60,
          width: 360,
          height: 360,
          background:
            'radial-gradient(circle, rgba(0,135,95,0.32), rgba(0,135,95,0) 65%)',
          filter: 'blur(60px)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          bottom: -100,
          left: -80,
          width: 320,
          height: 320,
          background:
            'radial-gradient(circle, rgba(236,72,153,0.22), rgba(236,72,153,0) 65%)',
          filter: 'blur(60px)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
    </>
  );
}

function BgGrid() {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: -40,
        backgroundImage:
          'linear-gradient(to right, rgba(14,14,20,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(14,14,20,0.05) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
        maskImage: 'radial-gradient(ellipse at center, rgba(0,0,0,0.65), rgba(0,0,0,0) 70%)',
        WebkitMaskImage:
          'radial-gradient(ellipse at center, rgba(0,0,0,0.65), rgba(0,0,0,0) 70%)',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}

function Mockup() {
  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1,
        borderRadius: 18,
        overflow: 'hidden',
        background: 'var(--ax-bg-card)',
        border: '1px solid var(--ax-border)',
        boxShadow:
          '0 50px 120px -30px rgba(14,14,20,0.30), 0 24px 56px -16px rgba(0,135,95,0.18)',
        transform: 'perspective(1800px) rotateY(-5deg) rotateX(2deg)',
        transformOrigin: 'center center',
      }}
    >
      {/* Window chrome */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '12px 16px',
          borderBottom: '1px solid var(--ax-border)',
          background: 'var(--ax-bg-soft)',
        }}
      >
        <span style={{ width: 11, height: 11, borderRadius: 999, background: '#ff5f56' }} />
        <span style={{ width: 11, height: 11, borderRadius: 999, background: '#ffbd2e' }} />
        <span style={{ width: 11, height: 11, borderRadius: 999, background: '#27c93f' }} />
        <span
          style={{
            marginLeft: 'auto',
            fontSize: 11,
            color: 'var(--ax-muted)',
            fontFamily: 'monospace',
          }}
        >
          app.allax.ai / lead / max / job-9f2c
        </span>
      </div>

      <div style={{ display: 'flex', minHeight: 400 }}>
        {/* Sidebar */}
        <div
          style={{
            width: 160,
            background: 'var(--ax-bg-soft)',
            borderRight: '1px solid var(--ax-border)',
            padding: '16px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: 12,
          }}
        >
          <SidebarGroup label="Lead" items={['Extract', 'Bulk', 'History', 'Connectors']} active={1} accent="var(--ax-lead)" />
          <div style={{ height: 16 }} />
          <SidebarGroup label="Research" items={['Brains', 'New search', 'Library']} accent="var(--ax-research)" />
        </div>

        {/* Main */}
        <div style={{ flex: 1, padding: '18px 22px', minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 16,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'var(--ax-muted)',
                }}
              >
                Scored shortlist
              </div>
              <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.015em', marginTop: 4 }}>
                B2B SaaS · Series A · EU
              </div>
            </div>
            <span
              style={{
                fontSize: 11,
                padding: '4px 10px',
                background: 'var(--ax-lead-soft)',
                color: 'var(--ax-lead)',
                borderRadius: 999,
                fontWeight: 700,
              }}
            >
              ● Running
            </span>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr>
                {['Company', 'Decision-maker', 'Signal', 'Intent'].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderBottom: '1px solid var(--ax-border)',
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color: 'var(--ax-muted)',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { co: 'Acmecloud', dm: 'Claire R.', sg: 'hiring × 4', i: 92 },
                { co: 'Northwind', dm: 'Jules M.', sg: 'series A · 12M$', i: 87 },
                { co: 'Clarity Labs', dm: 'Sam D.', sg: 'growth +28%', i: 78 },
                { co: 'Helios Group', dm: 'Marc B.', sg: 'expanded EU', i: 71 },
                { co: 'Atlas Bio', dm: 'Nora T.', sg: 'won 2 RFPs', i: 64 },
              ].map((r) => (
                <tr key={r.co}>
                  <td style={cellTd}><strong>{r.co}</strong></td>
                  <td style={{ ...cellTd, color: 'var(--ax-muted)' }}>{r.dm}</td>
                  <td style={cellTd}>
                    <span
                      style={{
                        fontSize: 10,
                        padding: '2px 8px',
                        background: 'var(--ax-bg-soft)',
                        color: 'var(--ax-ink-2)',
                        borderRadius: 999,
                        fontWeight: 600,
                      }}
                    >
                      {r.sg}
                    </span>
                  </td>
                  <td style={cellTd}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div
                        style={{
                          width: 56,
                          height: 5,
                          borderRadius: 999,
                          background: 'var(--ax-bg-soft)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${r.i}%`,
                            height: '100%',
                            background: 'var(--ax-lead)',
                          }}
                        />
                      </div>
                      <span style={{ fontWeight: 800, color: 'var(--ax-lead)' }}>{r.i}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SidebarGroup({
  label,
  items,
  active,
  accent,
}: {
  label: string;
  items: string[];
  active?: number;
  accent: string;
}) {
  return (
    <div>
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: 'var(--ax-muted)',
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      {items.map((it, i) => (
        <div
          key={it}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            background: i === active ? `${accent}1F` : 'transparent',
            color: i === active ? accent : 'var(--ax-ink-2)',
            fontWeight: i === active ? 600 : 500,
          }}
        >
          {it}
        </div>
      ))}
    </div>
  );
}

function IntentCard() {
  // Carte flottante top-left avec sparkline
  return (
    <div
      style={{
        position: 'absolute',
        top: -24,
        left: -28,
        zIndex: 2,
        background: 'var(--ax-bg-card)',
        border: '1px solid var(--ax-border)',
        borderRadius: 12,
        padding: '12px 14px',
        boxShadow: 'var(--ax-shadow-lg)',
        minWidth: 200,
        transform: 'rotate(-3deg)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 6,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: 'var(--ax-muted)',
          }}
        >
          Intent
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: 'var(--ax-lead)',
            padding: '2px 6px',
            background: 'var(--ax-lead-soft)',
            borderRadius: 999,
          }}
        >
          +12
        </span>
      </div>
      <div
        style={{
          fontSize: 22,
          fontWeight: 800,
          letterSpacing: '-0.02em',
          color: 'var(--ax-ink)',
        }}
      >
        87 / 100
      </div>
      <Sparkline />
    </div>
  );
}

function Sparkline() {
  // SVG sparkline ascendante
  const points = '0,18 12,16 24,12 36,14 48,10 60,11 72,6 84,8 96,3 108,2';
  return (
    <svg
      width="120"
      height="22"
      viewBox="0 0 120 22"
      aria-hidden
      style={{ marginTop: 6, display: 'block' }}
    >
      <polyline
        fill="none"
        stroke="var(--ax-lead)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      <circle cx="108" cy="2" r="2.6" fill="var(--ax-lead)" />
    </svg>
  );
}

function SourcedCard() {
  return (
    <div
      style={{
        position: 'absolute',
        bottom: -24,
        right: -28,
        zIndex: 2,
        background: 'var(--ax-bg-card)',
        border: '1px solid var(--ax-border)',
        borderRadius: 12,
        padding: '12px 16px',
        boxShadow: 'var(--ax-shadow-lg)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        transform: 'rotate(2deg)',
      }}
    >
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: 999,
          background: 'var(--ax-lead)',
          animation: 'ax-pulse-soft 1.4s ease-in-out infinite',
          flexShrink: 0,
        }}
      />
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ax-ink)' }}>
          6 leads sourced
        </div>
        <div style={{ fontSize: 11, color: 'var(--ax-muted)', marginTop: 2 }}>
          in 6 seconds · Live extraction
        </div>
      </div>
    </div>
  );
}

function LiveBadge() {
  // Petit badge "Live" en overlap top-right du mockup
  return (
    <div
      style={{
        position: 'absolute',
        top: 36,
        right: -14,
        zIndex: 3,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        background: 'var(--ax-research)',
        color: '#fff',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        boxShadow: '0 8px 24px -8px rgba(236,72,153,0.5)',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          background: '#fff',
          animation: 'ax-pulse-soft 1.2s ease-in-out infinite',
        }}
      />
      Live
    </div>
  );
}

const cellTd: React.CSSProperties = {
  padding: '10px 10px',
  borderBottom: '1px solid var(--ax-border)',
  color: 'var(--ax-ink)',
};
