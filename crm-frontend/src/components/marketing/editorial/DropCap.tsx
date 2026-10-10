import type { ReactNode } from 'react';

interface DropCapProps {
  children: ReactNode;
}

export function DropCap({ children }: DropCapProps) {
  return <p className="ax-dropcap">{children}</p>;
}
