import type { ReactNode } from 'react';

interface MonoMetaProps {
  children: ReactNode;
  strong?: boolean;
  as?: 'span' | 'div' | 'p';
  className?: string;
}

/**
 * Label méta sobre — petite typo Plus Jakarta Sans uppercase tracking.
 * Plus de italic mono CLI vibe (refonte CEO/dir-comm).
 */
export function MonoMeta({ children, strong, as = 'span', className }: MonoMetaProps) {
  const Tag = as;
  return (
    <Tag
      className={className}
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        color: strong ? 'var(--ax-ink)' : 'var(--ax-muted)',
      }}
    >
      {children}
    </Tag>
  );
}
