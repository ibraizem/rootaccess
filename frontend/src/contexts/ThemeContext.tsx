/**
 * ThemeContext — Toggle dark phosphor / light parchment pour le dashboard.
 *
 * Persiste dans `localStorage` sous la clé `ra-theme`. Applique l'attribut
 * `data-theme` sur `<html>` → le CSS variables `terminal.css` switch.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light';

interface ThemeContextValue {
    theme: Theme;
    setTheme: (t: Theme) => void;
    toggle: () => void;
}

const Ctx = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'ra-theme';

function getInitial(): Theme {
    if (typeof window === 'undefined') return 'dark';
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    // Par défaut, on suit la pref système ; à défaut dark.
    if (window.matchMedia?.('(prefers-color-scheme: light)').matches) return 'light';
    return 'dark';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState<Theme>(getInitial);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        try { window.localStorage.setItem(STORAGE_KEY, theme); } catch { /* quotas */ }
    }, [theme]);

    const setTheme = (t: Theme) => setThemeState(t);
    const toggle = () => setThemeState(t => (t === 'dark' ? 'light' : 'dark'));

    return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeContextValue {
    const v = useContext(Ctx);
    if (!v) throw new Error('useTheme() must be used within <ThemeProvider>');
    return v;
}
