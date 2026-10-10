import type { ReactNode } from 'react';

interface HeadlineProps {
  children: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function Headline({ children, as = 'h1', className }: HeadlineProps) {
  const Tag = as as 'h1' | 'h2' | 'h3';
  return <Tag className={`ax-headline ${className ?? ''}`.trim()}>{children}</Tag>;
}
