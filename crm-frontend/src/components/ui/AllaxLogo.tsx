import React from 'react';
import { cn } from '../../lib/utils';

interface AllaxLogoProps {
    className?: string;
    showSlogan?: boolean;
    variant?: 'light' | 'dark' | 'auto' | 'blue';
    isCollapsed?: boolean;
}

export const AllaxLogo: React.FC<AllaxLogoProps> = ({
    className,
    isCollapsed = false
}) => {
    return (
        <div className={cn("flex items-center justify-center transition-all select-none", className)}>
            {isCollapsed ? (
                <img src="/logo2.png" alt="Allax" className="h-7 w-7 object-contain rounded-md" />
            ) : (
                <img src="/logo.png" alt="Allax" className="h-7 w-auto" />
            )}
        </div>
    );
};
