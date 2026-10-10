import type { ReactNode } from 'react';

interface BlockQuoteProps {
  children: ReactNode;
  cite?: string;
}

/**
 * Citation sobre Plus Jakarta Sans — plus de serif italic.
 */
export function BlockQuote({ children, cite }: BlockQuoteProps) {
  return (
    <blockquote
      style={{
        margin: 0,
        paddingLeft: 20,
        borderLeft: '2px solid var(--ax-lead)',
        fontSize: 18,
        fontWeight: 500,
        color: 'var(--ax-ink)',
        lineHeight: 1.5,
      }}
    >
      « {children} »
      {cite && (
        <cite
          style={{
            display: 'block',
            marginTop: 10,
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--ax-muted)',
            letterSpacing: '0.02em',
            fontStyle: 'normal',
          }}
        >
          — {cite}
        </cite>
      )}
    </blockquote>
  );
}
