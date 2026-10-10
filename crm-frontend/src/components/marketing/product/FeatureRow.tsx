import type { ReactNode } from 'react';

interface Props {
  reverse?: boolean;
  eyebrow: string;
  title: string;
  body: string;
  bullets: readonly string[];
  mockup: ReactNode;
  accent?: 'lead' | 'research';
}

export function FeatureRow({
  reverse,
  eyebrow,
  title,
  body,
  bullets,
  mockup,
  accent = 'lead',
}: Props) {
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';

  return (
    <section style={{ paddingBlock: 'clamp(64px, 8vw, 112px)' }}>
      <div className="ax-container">
        <div
          className="ax-feature-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 'clamp(32px, 5vw, 64px)',
            alignItems: 'center',
          }}
        >
          {!reverse && <Copy eyebrow={eyebrow} title={title} body={body} bullets={bullets} accentVar={accentVar} accent={accent} />}
          <div>{mockup}</div>
          {reverse && <Copy eyebrow={eyebrow} title={title} body={body} bullets={bullets} accentVar={accentVar} accent={accent} />}
        </div>
      </div>
      <style>{`
        @media (max-width: 880px) {
          .ax-feature-grid { grid-template-columns: 1fr !important; }
          .ax-feature-grid > :first-child { order: 1 !important; }
          .ax-feature-grid > :last-child { order: 2 !important; }
        }
      `}</style>
    </section>
  );
}

function Copy({
  eyebrow,
  title,
  body,
  bullets,
  accentVar,
  accent,
}: {
  eyebrow: string;
  title: string;
  body: string;
  bullets: readonly string[];
  accentVar: string;
  accent: 'lead' | 'research';
}) {
  return (
    <div className="ax-stack-4">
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
          width: 'fit-content',
        }}
      >
        <span style={{ width: 24, height: 1, background: 'currentColor' }} />
        {eyebrow}
      </span>
      <h2
        style={{
          fontSize: 'clamp(1.625rem, 2.6vw, 2.25rem)',
          fontWeight: 800,
          letterSpacing: '-0.025em',
          lineHeight: 1.1,
          color: 'var(--ax-ink)',
        }}
      >
        {title}
      </h2>
      <p style={{ color: 'var(--ax-muted)', fontSize: 16, lineHeight: 1.6, maxWidth: '50ch' }}>
        {body}
      </p>
      <ul
        className={accent === 'research' ? 'ax-checklist ax-checklist--research' : 'ax-checklist'}
      >
        {bullets.map((b, i) => (
          <li key={i}>
            <span style={{ color: 'var(--ax-ink-2)' }}>{b}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
