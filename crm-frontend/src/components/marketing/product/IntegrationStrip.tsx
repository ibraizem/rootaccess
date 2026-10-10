interface Props {
  eyebrow: string;
  title: string;
  sub: string;
}

const INTEGRATIONS = [
  'OnOff Business', 'Aircall', 'Outlook',
  'Teams', 'DocuSign', 'Yousign',
  'Google Calendar', 'LinkedIn', 'Slack',
  'X (Twitter)', 'Instagram', 'Facebook',
  'YouTube', 'TikTok', 'WordPress',
];

export function IntegrationStrip({ eyebrow, title, sub }: Props) {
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
              color: 'var(--ax-lead)',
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
          <p style={{ marginTop: 12, color: 'var(--ax-muted)', maxWidth: '60ch' }}>{sub}</p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 2,
            border: '1px solid var(--ax-border)',
            borderRadius: 12,
            overflow: 'hidden',
            background: 'var(--ax-border)',
          }}
        >
          {INTEGRATIONS.map((name) => (
            <div
              key={name}
              style={{
                background: 'var(--ax-bg-card)',
                padding: '24px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '-0.01em',
                color: 'var(--ax-ink-2)',
                minHeight: 72,
                transition: 'background 140ms ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--ax-bg-soft)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--ax-bg-card)')}
            >
              {name}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
