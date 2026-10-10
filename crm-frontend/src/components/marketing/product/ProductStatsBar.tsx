interface Item {
  v: string;
  l: string;
}

interface Props {
  title: string;
  items: readonly Item[];
  accent: 'lead' | 'research';
}

export function ProductStatsBar({ title, items, accent }: Props) {
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';
  return (
    <section
      style={{
        paddingBlock: 'clamp(48px, 6vw, 80px)',
        borderTop: '1px solid var(--ax-border)',
        borderBottom: '1px solid var(--ax-border)',
        background: 'var(--ax-bg-card)',
      }}
    >
      <div className="ax-container">
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ax-muted)',
            textAlign: 'center',
            marginBottom: 32,
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 'clamp(16px, 2.5vw, 32px)',
          }}
        >
          {items.map((it, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3rem)',
                  fontWeight: 800,
                  letterSpacing: '-0.035em',
                  lineHeight: 1,
                  color: i % 2 === 0 ? accentVar : 'var(--ax-ink)',
                }}
              >
                {it.v}
              </span>
              <span style={{ fontSize: 14, color: 'var(--ax-muted)', lineHeight: 1.4, maxWidth: '24ch' }}>
                {it.l}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
