interface DividerProps {
  variant?: 'oxblood' | 'line';
  className?: string;
}

export function Divider({ variant = 'oxblood', className }: DividerProps) {
  return (
    <div
      role="separator"
      className={`${variant === 'oxblood' ? 'ax-divider-oxblood' : 'ax-divider'} ${className ?? ''}`.trim()}
    />
  );
}
