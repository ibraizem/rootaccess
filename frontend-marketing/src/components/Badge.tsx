interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'accent' | 'electric' | 'warning' | 'free';
  shimmer?: boolean;
  className?: string;
}

const variantStyles: Record<string, string> = {
  default:  'bg-[#18181b] border-[#27272a] text-[#a1a1aa]',
  accent:   'bg-[#22c55e]/10 border-[#22c55e]/30 text-[#22c55e]',
  electric: 'bg-[#3b82f6]/10 border-[#3b82f6]/30 text-[#3b82f6]',
  warning:  'bg-[#eab308]/10 border-[#eab308]/30 text-[#eab308]',
  free:     'bg-[#22c55e]/15 border-[#22c55e]/40 text-[#22c55e] font-bold',
};

export function Badge({ children, variant = 'default', shimmer = false, className = '' }: BadgeProps) {
  return (
    <span
      className={`
        inline-flex items-center gap-1.5 px-2.5 py-0.5
        text-[11px] font-mono font-medium uppercase tracking-wider
        border rounded-full
        ${variantStyles[variant]}
        ${shimmer ? 'badge-shimmer' : ''}
        ${className}
      `}
    >
      {children}
    </span>
  );
}
