import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../hooks/ThemeContext';

export const ThemeToggle: React.FC = () => {
    const { theme, toggleTheme } = useTheme();

    return (
        <button
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 transition-all duration-200 border border-slate-200 dark:border-slate-700 shadow-sm"
            aria-label="Toggle theme"
        >
            {theme === 'light' ? (
                <Sun size={20} className="animate-in fade-in zoom-in duration-300" />
            ) : (
                <Moon size={20} className="animate-in fade-in zoom-in duration-300" />
            )}
        </button>
    );
};
