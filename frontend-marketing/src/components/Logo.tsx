interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Logo({ size = 'md', className = '' }: LogoProps) {
  const dims = size === 'sm' ? 28 : size === 'md' ? 32 : 40;
  const fontSize = size === 'sm' ? 11 : size === 'md' ? 12 : 14;

  return (
    <svg
      width={dims}
      height={dims}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="#22c55e" />
      <text
        x="16"
        y="21"
        textAnchor="middle"
        fill="white"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
        fontSize={fontSize}
      >
        RA
      </text>
    </svg>
  );
}
