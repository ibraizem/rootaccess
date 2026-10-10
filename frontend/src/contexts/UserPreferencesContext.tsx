import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { api } from '../services/api';

/**
 * Préférences user — hydratées au boot du dashboard via GET /v1/user/preferences.
 * Mises à jour via PATCH (debounced 250ms côté Settings).
 *
 * Fallback localStorage (`ra:user-prefs`) pour rendre l'UI réactive avant le
 * fetch initial + survivre aux brèves coupures réseau.
 */

export type AnswerDepth = 'fast' | 'balanced' | 'deep';

export interface UserPreferences {
    answer_depth: AnswerDepth;
    extra: Record<string, unknown>;
}

const DEFAULTS: UserPreferences = {
    answer_depth: 'balanced',
    extra: {},
};

const LS_KEY = 'ra:user-prefs';

function readCache(): UserPreferences {
    try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return DEFAULTS;
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        return {
            answer_depth: (['fast', 'balanced', 'deep'] as const).includes(parsed.answer_depth as AnswerDepth)
                ? (parsed.answer_depth as AnswerDepth)
                : 'balanced',
            extra: typeof parsed.extra === 'object' && parsed.extra !== null ? parsed.extra as Record<string, unknown> : {},
        };
    } catch {
        return DEFAULTS;
    }
}

function writeCache(prefs: UserPreferences) {
    try {
        localStorage.setItem(LS_KEY, JSON.stringify(prefs));
    } catch {
        /* localStorage quota / private mode → no-op */
    }
}

interface UserPreferencesContextValue {
    prefs: UserPreferences;
    setAnswerDepth: (depth: AnswerDepth) => Promise<void>;
    /** True tant que le premier GET n'a pas terminé. L'UI peut utiliser le cache pendant ce temps. */
    loading: boolean;
}

const UserPreferencesContext = createContext<UserPreferencesContextValue | null>(null);

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
    const [prefs, setPrefs] = useState<UserPreferences>(() => readCache());
    const [loading, setLoading] = useState(true);

    // Hydrate depuis backend au mount.
    useEffect(() => {
        let cancelled = false;
        api.getUserPreferences()
            .then((server) => {
                if (cancelled) return;
                const merged: UserPreferences = {
                    answer_depth: server.answer_depth,
                    extra: server.extra ?? {},
                };
                setPrefs(merged);
                writeCache(merged);
            })
            .catch((err) => {
                // Pas critique : on garde le cache localStorage. L'user pourra
                // toujours modifier ses prefs, le PATCH retry au prochain submit.
                console.warn('[user-prefs] GET failed, using local cache:', err);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const setAnswerDepth = useCallback(async (depth: AnswerDepth) => {
        // Optimistic update : on update l'état immédiatement, on rollback si le PATCH échoue.
        const previous = prefs;
        const next: UserPreferences = { ...prefs, answer_depth: depth };
        setPrefs(next);
        writeCache(next);
        try {
            const server = await api.patchUserPreferences({ answer_depth: depth });
            const merged: UserPreferences = {
                answer_depth: server.answer_depth,
                extra: server.extra ?? {},
            };
            setPrefs(merged);
            writeCache(merged);
        } catch (err) {
            console.error('[user-prefs] PATCH failed, rollback:', err);
            setPrefs(previous);
            writeCache(previous);
            throw err;
        }
    }, [prefs]);

    return (
        <UserPreferencesContext.Provider value={{ prefs, setAnswerDepth, loading }}>
            {children}
        </UserPreferencesContext.Provider>
    );
}

export function useUserPreferences(): UserPreferencesContextValue {
    const ctx = useContext(UserPreferencesContext);
    if (!ctx) {
        throw new Error('useUserPreferences must be used within UserPreferencesProvider');
    }
    return ctx;
}
