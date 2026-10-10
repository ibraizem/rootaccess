import React, { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
  key?: React.Key;
}

export const Card = ({ children, className, noPadding = false, ...props }: CardProps) => {
  return (
    <div
      className={cn(
        "bg-white/80 dark:bg-[#0f172a]/60 backdrop-blur-md rounded-3xl border border-slate-200/60 dark:border-slate-800/50 shadow-xl transition-all duration-300",
        !noPadding && "p-6",
        "hover:border-blue-500/20 hover:shadow-blue-500/5",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};