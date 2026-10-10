import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface DrawerProps {
    isOpen: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    children: React.ReactNode;
    width?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

const SIZE_MAP: Record<string, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-full',
};

export const Drawer: React.FC<DrawerProps> = ({
    isOpen,
    onClose,
    title,
    children,
    width,
    size,
}) => {
    const drawerRef = useRef<HTMLDivElement>(null);

    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };

        if (isOpen) {
            document.addEventListener('keydown', handleEscape);
            document.body.style.overflow = 'hidden';
        }

        return () => {
            document.removeEventListener('keydown', handleEscape);
            document.body.style.overflow = 'unset';
        };
    }, [isOpen, onClose]);

    if (!isOpen || !mounted) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end">
            <div
                className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
                onClick={onClose}
            ></div>
            <div
                ref={drawerRef}
                className={`relative w-full ${width || SIZE_MAP[size || 'md'] || 'max-w-2xl'} bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col transform transition-transform animate-slideInRight border-l border-slate-200 dark:border-slate-800`}
            >
                <div className="border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900 shrink-0 min-h-[57px]">
                    <div className="flex-1 min-w-0 h-full">
                        {typeof title === 'string' ? (
                            <h3 className="px-6 py-4 text-sm font-bold text-slate-900 dark:text-white truncate">{title}</h3>
                        ) : title}
                    </div>
                    <div className="px-4 shrink-0">
                        <button
                            onClick={onClose}
                            className="text-slate-400 hover:text-slate-900 dark:hover:text-white p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
};
