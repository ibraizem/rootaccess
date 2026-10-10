import { useTranslation } from 'react-i18next';

interface MetricItem {
  v: string;
  l: string;
  q: string;
  author: string;
  company: string;
}

export function MetricTestimonials() {
  const { t } = useTranslation();
  const items = t('metrics.items', { returnObjects: true }) as readonly MetricItem[];

  return (
    <section id="customers" className="ax-section">
      <div className="ax-container">
        <div style={{ maxWidth: 720, marginBottom: 'var(--ax-s-7)' }}>
          <span className="ax-eyebrow">{t('metrics.eyebrow')}</span>
          <h2
            className="ax-section-title"
            style={{ marginTop: 12, fontSize: 'clamp(1.875rem, 3vw, 2.5rem)' }}
          >
            {t('metrics.title')}
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 16,
          }}
        >
          {items.map((it, i) => (
            <MetricCard key={i} item={it} accent={i === 1} />
          ))}
        </div>
      </div>
    </section>
  );
}

function MetricCard({ item, accent }: { item: MetricItem; accent?: boolean }) {
  return (
    <article
      className="ax-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        position: 'relative',
        overflow: 'hidden',
        border: accent ? '1px solid var(--ax-lead)' : '1px solid var(--ax-border)',
        boxShadow: accent ? '0 20px 50px -20px rgba(0,135,95,0.25)' : 'none',
      }}
    >
      <div>
        <div
          style={{
            fontSize: 'clamp(2.75rem, 4vw, 3.5rem)',
            fontWeight: 800,
            letterSpacing: '-0.04em',
            lineHeight: 1,
            color: 'var(--ax-lead)',
          }}
        >
          {item.v}
        </div>
        <div
          style={{
            marginTop: 6,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: '0.02em',
            color: 'var(--ax-ink-2)',
          }}
        >
          {item.l}
        </div>
      </div>

      <blockquote
        style={{
          margin: 0,
          fontSize: 15,
          lineHeight: 1.55,
          color: 'var(--ax-ink-2)',
          borderLeft: '2px solid var(--ax-lead)',
          paddingLeft: 14,
        }}
      >
        « {item.q} »
      </blockquote>

      <figcaption
        style={{
          marginTop: 'auto',
          paddingTop: 14,
          borderTop: '1px solid var(--ax-border)',
          fontSize: 13,
        }}
      >
        <div style={{ fontWeight: 600, color: 'var(--ax-ink)' }}>{item.author}</div>
        <div style={{ color: 'var(--ax-muted)', marginTop: 2 }}>{item.company}</div>
      </figcaption>
    </article>
  );
}
