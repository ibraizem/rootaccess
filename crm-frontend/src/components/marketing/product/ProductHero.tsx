import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SIGNUP_URL } from '@/lib/crmUrl';

interface ProductHeroProps {
  i18nKey: string;
  accent: 'lead' | 'research';
  mockup: ReactNode;
}

export function ProductHero({ i18nKey, accent, mockup }: ProductHeroProps) {
  const { t } = useTranslation();
  const accentVar = accent === 'research' ? 'var(--ax-research)' : 'var(--ax-lead)';
  const accentSoft = accent === 'research' ? 'var(--ax-research-soft)' : 'var(--ax-lead-soft)';
  const ctaClass = accent === 'research' ? 'ax-btn ax-btn-research' : 'ax-btn ax-btn-primary';

  const etymology = t(`${i18nKey}.etymology`, { defaultValue: '' });

  return (
    <section
      style={{
        position: 'relative',
        overflow: 'hidden',
        paddingBlock: 'clamp(48px, 6vw, 88px) clamp(56px, 6vw, 112px)',
      }}
    >
      <BgGlow accent={accent} />

      <div className="ax-container" style={{ position: 'relative', zIndex: 1 }}>
        <div
          className="ax-hero-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '5fr 6fr',
            gap: 'clamp(32px, 5vw, 64px)',
            alignItems: 'center',
          }}
        >
          <div className="ax-stack-5 ax-reveal">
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
              {t(`${i18nKey}.eyebrow`)}
            </span>

            <h1
              style={{
                fontSize: 'clamp(2.25rem, 4.8vw, 4rem)',
                fontWeight: 800,
                letterSpacing: '-0.035em',
                lineHeight: 1.05,
                color: 'var(--ax-ink)',
              }}
            >
              {t(`${i18nKey}.headline_pre`)}
              <em style={{ fontStyle: 'normal', color: accentVar }}>
                {t(`${i18nKey}.headline_emph`)}
              </em>
              {t(`${i18nKey}.headline_post`)}
            </h1>

            <p
              style={{
                fontSize: 'clamp(1rem, 1.4vw, 1.125rem)',
                lineHeight: 1.55,
                color: 'var(--ax-muted)',
                maxWidth: '52ch',
              }}
            >
              {t(`${i18nKey}.sub`)}
            </p>

            {etymology && (
              <p
                style={{
                  fontSize: 13,
                  fontStyle: 'italic',
                  color: 'var(--ax-muted)',
                  marginTop: -8,
                }}
              >
                {etymology}
              </p>
            )}

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <a href={SIGNUP_URL()} className={ctaClass} style={{ padding: '14px 24px', fontSize: 15 }}>
                {t(`${i18nKey}.cta_primary`)} →
              </a>
              <a
                href="mailto:hello@allax.ai?subject=Demo%20Allax"
                className="ax-btn ax-btn-ghost"
                style={{ padding: '14px 24px', fontSize: 15 }}
              >
                {t(`${i18nKey}.cta_secondary`)}
              </a>
            </div>

            <TrustInline
              rating={t(`${i18nKey}.rating`)}
              ratingLabel={t(`${i18nKey}.rating_label`)}
              gdpr={t(`${i18nKey}.gdpr`)}
              accentVar={accentVar}
              accentSoft={accentSoft}
            />
          </div>

          <div className="ax-reveal" style={{ animationDelay: '120ms' }}>
            {mockup}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 980px) {
          .ax-hero-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </section>
  );
}

function TrustInline({
  rating,
  ratingLabel,
  gdpr,
  accentVar,
}: {
  rating: string;
  ratingLabel: string;
  gdpr: string;
  accentVar: string;
  accentSoft: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 14,
        fontSize: 13,
        color: 'var(--ax-muted)',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <Stars color={accentVar} />
        <strong style={{ color: 'var(--ax-ink)', fontWeight: 700 }}>{rating}</strong>
        <span>·</span>
        <span>{ratingLabel}</span>
      </span>
      <span style={{ color: 'var(--ax-border-strong)' }}>|</span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 10px',
          border: '1px solid var(--ax-border)',
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--ax-ink-2)',
          background: 'var(--ax-bg-card)',
        }}
      >
        <span style={{ color: accentVar }}>✓</span> {gdpr}
      </span>
    </div>
  );
}

function Stars({ color }: { color: string }) {
  return (
    <span style={{ display: 'inline-flex', gap: 1, color }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M12 17.27l5.18 3.04-1.37-5.86 4.55-3.94-5.99-.52L12 4.5 9.63 9.99l-5.99.52 4.55 3.94-1.37 5.86z" />
        </svg>
      ))}
    </span>
  );
}

function BgGlow({ accent }: { accent: 'lead' | 'research' }) {
  const primary = accent === 'research' ? '236,72,153' : '0,135,95';
  const secondary = accent === 'research' ? '0,135,95' : '236,72,153';
  return (
    <>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: -240,
          right: -160,
          width: 720,
          height: 720,
          background: `radial-gradient(circle, rgba(${primary},0.18), rgba(${primary},0) 60%)`,
          filter: 'blur(80px)',
          pointerEvents: 'none',
        }}
      />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 200,
          left: -200,
          width: 480,
          height: 480,
          background: `radial-gradient(circle, rgba(${secondary},0.10), rgba(${secondary},0) 60%)`,
          filter: 'blur(70px)',
          pointerEvents: 'none',
        }}
      />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(to right, rgba(14,14,20,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(14,14,20,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse at top, rgba(0,0,0,0.5), rgba(0,0,0,0) 70%)',
          WebkitMaskImage: 'radial-gradient(ellipse at top, rgba(0,0,0,0.5), rgba(0,0,0,0) 70%)',
          pointerEvents: 'none',
        }}
      />
    </>
  );
}
