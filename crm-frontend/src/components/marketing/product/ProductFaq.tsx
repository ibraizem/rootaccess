import { useState } from 'react';

interface FaqItem {
  q: string;
  a: string;
}

interface Props {
  eyebrow: string;
  title: string;
  items: readonly FaqItem[];
  accent?: 'lead' | 'research';
}

export function ProductFaq({ eyebrow, title, items, accent = 'lead' }: Props) {
  const [open, setOpen] = useState<number | null>(0);
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';

  return (
    <section className="ax-section ax-section-soft">
      <div className="ax-container-narrow">
        <div style={{ marginBottom: 'var(--ax-s-6)' }}>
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
            border: '1px solid var(--ax-border)',
            borderRadius: 12,
            background: 'var(--ax-bg-card)',
            overflow: 'hidden',
          }}
        >
          {items.map((it, i) => {
            const isOpen = open === i;
            return (
              <div
                key={i}
                style={{ borderTop: i === 0 ? 'none' : '1px solid var(--ax-border)' }}
              >
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '20px 22px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: 16,
                    fontWeight: 600,
                    color: 'var(--ax-ink)',
                    border: 'none',
                  }}
                  aria-expanded={isOpen}
                >
                  <span>{it.q}</span>
                  <span
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      background: isOpen ? accentVar : 'var(--ax-bg-soft)',
                      color: isOpen ? '#fff' : 'var(--ax-ink)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 700,
                      transition: 'all 140ms ease',
                      flexShrink: 0,
                    }}
                  >
                    {isOpen ? '−' : '+'}
                  </span>
                </button>
                {isOpen && (
                  <div
                    style={{
                      padding: '0 22px 22px',
                      color: 'var(--ax-muted)',
                      fontSize: 15,
                      lineHeight: 1.6,
                    }}
                  >
                    {it.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
