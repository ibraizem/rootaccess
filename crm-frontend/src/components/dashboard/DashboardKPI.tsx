import React from 'react';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Card } from '../ui/Card';

interface DashboardKPIProps {
    title: string;
    value: string | number;
    subValue?: string;
    icon: LucideIcon;
    color?: 'primary' | 'green' | 'red' | 'orange' | 'indigo' | 'purple' | 'blue';
    className?: string;
    progress?: number;
    index?: number;
}

export const DashboardKPI: React.FC<DashboardKPIProps> = ({
    title,
    value,
    subValue,
    icon: Icon,
    color = 'primary',
    className,
    progress,
    index = 0
}) => {
    const colorClasses = {
        primary: 'border-b-primary-500 text-primary-500',
        green: 'border-b-green-500 text-green-500',
        red: 'border-b-red-500 text-red-500',
        orange: 'border-b-orange-500 text-orange-500',
        indigo: 'border-b-indigo-500 text-indigo-500',
        purple: 'border-b-purple-500 text-purple-500',
        blue: 'border-b-blue-500 text-blue-500',
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: index * 0.1 }}
            whileHover={{ y: -4, scale: 1.02 }}
            className="h-full"
        >
            <Card className={cn(
                "relative overflow-hidden border-b-2 h-full group transition-all duration-300 hover:shadow-md dark:hover:shadow-primary-500/10 p-3",
                colorClasses[color],
                className
            )} noPadding>
                <div className="relative z-10">
                    <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-0.5 group-hover:text-slate-500 transition-colors">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-1">
                        <span className={cn(
                            "text-base font-black tracking-tight",
                            color === 'primary' ? "text-slate-900 dark:text-white" : colorClasses[color].split(' ')[1]
                        )}>
                            {value}
                        </span>
                        {subValue && (
                            <span className="text-[8px] text-slate-500 font-bold uppercase tracking-tighter opacity-70">
                                {subValue}
                            </span>
                        )}
                    </div>

                    {progress !== undefined && (
                        <div className="mt-3 overflow-hidden">
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.min(100, progress)}%` }}
                                    transition={{ duration: 1, delay: 0.5 + (index * 0.1) }}
                                    className={cn(
                                        "h-full rounded-full shadow-sm",
                                        `bg-${color === 'primary' ? 'primary' : color}-500`
                                    )}
                                />
                            </div>
                        </div>
                    )}
                </div>

                <Icon
                    size={56}
                    className="absolute -right-4 -bottom-4 opacity-[0.03] group-hover:opacity-[0.07] group-hover:scale-110 transition-all duration-500"
                />

                {/* Subtle Glow Effect */}
                <div className={cn(
                    "absolute top-0 right-0 w-24 h-24 blur-3xl opacity-0 group-hover:opacity-10 transition-opacity duration-500 rounded-full -mr-12 -mt-12",
                    `bg-${color === 'primary' ? 'primary' : color}-500`
                )} />
            </Card>
        </motion.div>
    );
};
