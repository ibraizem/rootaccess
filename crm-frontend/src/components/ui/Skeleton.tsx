import React from 'react';

interface SkeletonProps {
    className?: string;
    variant?: 'text' | 'circular' | 'rectangular';
    width?: string | number;
    height?: string | number;
    count?: number;
}

export const Skeleton: React.FC<SkeletonProps> = ({
    className = '',
    variant = 'rectangular',
    width,
    height,
    count = 1,
}) => {
    const baseClass = 'animate-pulse bg-slate-200 dark:bg-slate-800';

    const variantClass = {
        text: 'rounded',
        circular: 'rounded-full',
        rectangular: 'rounded-lg',
    }[variant];

    const style: React.CSSProperties = {
        width: width || '100%',
        height: height || (variant === 'text' ? '1rem' : '100%'),
    };

    const items = Array.from({ length: count }, (_, i) => (
        <div
            key={i}
            className={`${baseClass} ${variantClass} ${className}`}
            style={style}
        />
    ));

    return count === 1 ? items[0] : <div className="space-y-2">{items}</div>;
};

// Pre-built skeleton components
export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
    <div className={`p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl ${className}`}>
        <div className="flex justify-between items-start mb-4">
            <Skeleton variant="circular" width={40} height={40} />
            <Skeleton width={80} height={24} />
        </div>
        <Skeleton variant="text" className="mb-2" height={20} />
        <Skeleton variant="text" width="60%" height={14} />
        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-4">
                <Skeleton height={40} />
                <Skeleton height={40} />
            </div>
        </div>
    </div>
);

export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <Skeleton width={200} height={24} />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 p-4">
                    <Skeleton variant="circular" width={32} height={32} />
                    <div className="flex-1 space-y-2">
                        <Skeleton variant="text" width="40%" />
                        <Skeleton variant="text" width="20%" height={12} />
                    </div>
                    <Skeleton width={80} height={24} />
                </div>
            ))}
        </div>
    </div>
);

export const SkeletonStats: React.FC = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="flex justify-between items-start">
                    <div className="space-y-2 flex-1">
                        <Skeleton variant="text" width="60%" height={14} />
                        <Skeleton variant="text" width="40%" height={28} />
                    </div>
                    <Skeleton variant="circular" width={40} height={40} />
                </div>
                <div className="mt-4">
                    <Skeleton variant="text" width="80%" height={12} />
                </div>
            </div>
        ))}
    </div>
);
