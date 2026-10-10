import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
    <div className={cn("animate-pulse bg-slate-200 dark:bg-slate-800 rounded-md", className)} />
);

export const DashboardSkeleton: React.FC = () => {
    return (
        <div className="space-y-6 pb-12 px-4 md:px-6">
            {/* Header Skeleton */}
            <div className="flex justify-between items-center">
                <div className="space-y-2">
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-4 w-48" />
                </div>
                <Skeleton className="h-10 w-48" />
            </div>

            {/* KPI Grid Skeleton */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                ))}
            </div>

            {/* Main Section Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Skeleton className="lg:col-span-2 h-[400px] rounded-2xl" />
                <Skeleton className="h-[400px] rounded-2xl" />
            </div>

            {/* Funnel Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Skeleton className="lg:col-span-2 h-[300px] rounded-2xl" />
                <Skeleton className="h-[300px] rounded-2xl" />
            </div>
        </div>
    );
};
