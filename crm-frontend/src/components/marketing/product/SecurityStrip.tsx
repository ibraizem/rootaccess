interface Item {
  name: string;
  body: string;
}

interface Props {
  eyebrow: string;
  title: string;
  items: readonly Item[];
  accent?: 'lead' | 'research';
}

const ICONS = ['◈', '⛬', '◊', '☷'];

export function SecurityStrip({ eyebrow, title, items, accent = 'lead' }: Props) {
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';
  const accentSoft = accent === 'research' ? 'var(--ax-research-soft)' : 'var(--ax-lead-soft)';

  return (
    <section className="ax-section">
      <div className="ax-container">
        <div style={{ maxWidth: 720, marginBottom: 'var(--ax-s-6)' }}>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: accentVar,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span style={{ width: 24, height: 1, background: 'currentColor' }} />
            {eyebrow}
          </span>
          <h2
            style={{
              marginTop: 12,
              fontSize: 'clamp(1.5rem, 2.4vw, 2rem)',
              fontWeight: 700,
              letterSpacing: '-0.025em',
              lineHeight: 1.1,
            }}
          >
            {title}
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          {items.map((it, i) => (
            <div key={i} className="ax-card">
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: accentSoft,
                  color: accentVar,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  marginBottom: 14,
                }}
              >
                {ICONS[i % ICONS.length]}
              </div>
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: '-0.015em',
                  color: 'var(--ax-ink)',
                  marginBottom: 6,
                }}
              >
                {it.name}
              </h3>
              <p style={{ color: 'var(--ax-muted)', fontSize: 14, lineHeight: 1.5 }}>{it.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
