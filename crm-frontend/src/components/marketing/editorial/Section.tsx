import type { ReactNode } from 'react';

interface SectionProps {
  number?: string;
  eyebrow?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  tight?: boolean;
  className?: string;
  id?: string;
}

export function Section({ number, eyebrow, title, subtitle, children, tight, className, id }: SectionProps) {
  return (
    <section
      id={id}
      className={`${tight ? 'ax-section-tight' : 'ax-section'} ${className ?? ''}`.trim()}
    >
      <div className="ax-container">
        {(number || eyebrow || title || subtitle) && (
          <header className="ax-section-header">
            {(number || eyebrow) && (
              <span className="ax-section-number">
                {number}
                {number && eyebrow ? ' · ' : ''}
                {eyebrow}
              </span>
            )}
            {title && <h2 className="ax-section-title">{title}</h2>}
            {subtitle && <p className="ax-section-subtitle">{subtitle}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}
