import { SIGNUP_URL } from '@/lib/crmUrl';

interface Props {
  title: string;
  sub: string;
  ctaPrimary: string;
  ctaSecondary?: string;
  accent?: 'lead' | 'research';
}

export function ProductCta({ title, sub, ctaPrimary, ctaSecondary, accent = 'lead' }: Props) {
  const primary = accent === 'research' ? '236,72,153' : '0,135,95';
  const secondary = accent === 'research' ? '0,135,95' : '236,72,153';
  const ctaClass = accent === 'research' ? 'ax-btn ax-btn-research' : 'ax-btn ax-btn-primary';

  return (
    <section
      style={{
        position: 'relative',
        overflow: 'hidden',
        paddingBlock: 'clamp(64px, 8vw, 112px)',
        background: 'var(--ax-bg-dark)',
        color: 'var(--ax-on-dark)',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: -200,
          left: '15%',
          width: 600,
          height: 600,
          background: `radial-gradient(circle, rgba(${primary},0.30), rgba(${primary},0) 60%)`,
          filter: 'blur(80px)',
          pointerEvents: 'none',
        }}
      />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          bottom: -240,
          right: '10%',
          width: 540,
          height: 540,
          background: `radial-gradient(circle, rgba(${secondary},0.18), rgba(${secondary},0) 60%)`,
          filter: 'blur(80px)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="ax-container"
        style={{ position: 'relative', zIndex: 1, textAlign: 'center', maxWidth: 800 }}
      >
        <h2
          style={{
            fontSize: 'clamp(1.875rem, 3.6vw, 2.75rem)',
            fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            color: 'var(--ax-on-dark)',
            maxWidth: '22ch',
            marginInline: 'auto',
          }}
        >
          {title}
        </h2>
        <p
          style={{
            marginTop: 16,
            color: 'rgba(245,245,240,0.7)',
            fontSize: 'clamp(1rem, 1.4vw, 1.125rem)',
            lineHeight: 1.5,
            maxWidth: '52ch',
            marginInline: 'auto',
          }}
        >
          {sub}
        </p>
        <div
          style={{
            marginTop: 28,
            display: 'flex',
            gap: 12,
            justifyContent: 'center',
            flexWrap: 'wrap',
          }}
        >
          <a href={SIGNUP_URL()} className={ctaClass} style={{ padding: '13px 26px' }}>
            {ctaPrimary} →
          </a>
          {ctaSecondary && (
            <a
              href="mailto:hello@allax.ai?subject=Sales%20Allax"
              className="ax-btn"
              style={{
                padding: '13px 26px',
                background: 'transparent',
                border: '1px solid rgba(245,245,240,0.2)',
                color: 'var(--ax-on-dark)',
              }}
            >
              {ctaSecondary}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
