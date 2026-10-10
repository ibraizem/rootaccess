import { useEffect, useRef, useState } from 'react';

/**
 * useToolPrefs — persiste les paramètres d'un tool / playground en localStorage.
 *
 * Clé localStorage : `ra:prefs:<toolId>`. Sauvegarde 250 ms après chaque modif
 * (debounce léger pour éviter d'écrire à chaque keystroke). Restauration au
 * mount avec merge sur les defaults (les clés inconnues côté localStorage sont
 * ignorées, les clés manquantes sont fournies par defaults).
 *
 *   Usage :
 *     const [prefs, setPrefs] = useToolPrefs('search', {
 *         country: 'us', limit: 10, denoise: false,
 *     });
 *     setPrefs(p => ({ ...p, country: 'fr' }));
 *
 * Retour : tuple `[prefs, setPrefs, resetPrefs]` — le 3e élément remet les
 * defaults et purge localStorage.
 */
export function useToolPrefs<T extends Record<string, unknown>>(
    toolId: string,
    defaults: T,
): [T, (updater: T | ((prev: T) => T)) => void, () => void] {
    const storageKey = `ra:prefs:${toolId}`;

    // Restauration au mount (synchronously to avoid a flash of defaults).
    const [prefs, setPrefsState] = useState<T>(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            if (typeof parsed !== 'object' || parsed === null) return defaults;
            // Merge : on garde uniquement les clés connues côté defaults.
            const merged: Record<string, unknown> = { ...defaults };
            for (const k of Object.keys(defaults)) {
                if (k in parsed) merged[k] = parsed[k];
            }
            return merged as T;
        } catch {
            return defaults;
        }
    });

    // Debounce write to localStorage.
    const writeTimer = useRef<number | null>(null);
    useEffect(() => {
        if (writeTimer.current != null) window.clearTimeout(writeTimer.current);
        writeTimer.current = window.setTimeout(() => {
            try {
                localStorage.setItem(storageKey, JSON.stringify(prefs));
            } catch {
                /* quota exceeded or storage disabled — silent */
            }
        }, 250);
        return () => {
            if (writeTimer.current != null) window.clearTimeout(writeTimer.current);
        };
    }, [prefs, storageKey]);

    const setPrefs = (updater: T | ((prev: T) => T)) => {
        setPrefsState((prev) =>
            typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater,
        );
    };

    const resetPrefs = () => {
        try {
            localStorage.removeItem(storageKey);
        } catch { /* silent */ }
        setPrefsState(defaults);
    };

    return [prefs, setPrefs, resetPrefs];
}

export default useToolPrefs;
