interface Item {
  persona: string;
  scenario: string;
  outcome: string;
}

interface Props {
  eyebrow: string;
  title: string;
  sub: string;
  items: readonly Item[];
  accent?: 'lead' | 'research';
}

export function UseCaseGrid({ eyebrow, title, sub, items, accent = 'lead' }: Props) {
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';
  const accentSoft = accent === 'research' ? 'var(--ax-research-soft)' : 'var(--ax-lead-soft)';

  return (
    <section className="ax-section ax-section-soft">
      <div className="ax-container">
        <div style={{ maxWidth: 720, marginBottom: 'var(--ax-s-7)' }}>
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
              fontSize: 'clamp(1.875rem, 3vw, 2.5rem)',
              fontWeight: 800,
              letterSpacing: '-0.025em',
              lineHeight: 1.1,
              color: 'var(--ax-ink)',
            }}
          >
            {title}
          </h2>
          <p
            style={{
              marginTop: 14,
              fontSize: 'var(--ax-ts-lead)',
              color: 'var(--ax-muted)',
              maxWidth: '60ch',
              lineHeight: 1.5,
            }}
          >
            {sub}
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 16,
          }}
        >
          {items.map((it, i) => (
            <article
              key={i}
              className="ax-card ax-card-hover"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: accentVar,
                  padding: '4px 10px',
                  background: accentSoft,
                  borderRadius: 999,
                  alignSelf: 'flex-start',
                }}
              >
                {it.persona}
              </span>
              <p style={{ color: 'var(--ax-ink)', fontWeight: 500, lineHeight: 1.5, fontSize: 15 }}>
                {it.scenario}
              </p>
              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 12,
                  borderTop: '1px solid var(--ax-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: accentVar,
                }}
              >
                <span>✓</span>
                <span>{it.outcome}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
