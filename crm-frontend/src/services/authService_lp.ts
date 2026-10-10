// Wrapper compatibilité pour les pages auth portées depuis devlinkscrm (Next.js).
//
// Le code source utilisait Supabase ; côté crm-frontend on bridge sur le
// `authClient` better-auth existant (`@/services/auth`). API publique
// identique pour ne PAS toucher au code des pages portées.

import { authClient } from './auth';
import { toast } from 'react-hot-toast';
import { SECURITY_CONFIG } from '@/config/auth_lp';

// ─── In-memory lockout tracker ─────────────────────────────────────────
const loginAttempts = new Map<string, { attempts: number; lastAttempt: number }>();

export const validatePassword = (password: string): { isValid: boolean; message?: string } => {
    if (password.length < SECURITY_CONFIG.PASSWORD.MIN_LENGTH) {
        return {
            isValid: false,
            message: `Le mot de passe doit contenir au moins ${SECURITY_CONFIG.PASSWORD.MIN_LENGTH} caractères`,
        };
    }

    const requirements = [
        { test: SECURITY_CONFIG.PASSWORD.REQUIREMENTS.hasUppercase, message: 'au moins une majuscule' },
        { test: SECURITY_CONFIG.PASSWORD.REQUIREMENTS.hasLowercase, message: 'au moins une minuscule' },
        { test: SECURITY_CONFIG.PASSWORD.REQUIREMENTS.hasNumber, message: 'au moins un chiffre' },
        { test: SECURITY_CONFIG.PASSWORD.REQUIREMENTS.hasSpecialChar, message: 'au moins un caractère spécial' },
    ];

    const failed = requirements.filter(({ test }) => !test.test(password));
    if (failed.length > 0) {
        return {
            isValid: false,
            message: `Le mot de passe doit contenir ${failed.map((r) => r.message).join(', ')}`,
        };
    }
    return { isValid: true };
};

const isAccountLocked = (email: string): { locked: boolean; remainingTime?: number } => {
    const attempt = loginAttempts.get(email);
    if (!attempt) return { locked: false };
    const now = Date.now();
    const elapsed = now - attempt.lastAttempt;
    if (attempt.attempts >= SECURITY_CONFIG.MAX_LOGIN_ATTEMPTS) {
        if (elapsed < SECURITY_CONFIG.LOCKOUT_DURATION) {
            return {
                locked: true,
                remainingTime: Math.ceil((SECURITY_CONFIG.LOCKOUT_DURATION - elapsed) / 1000 / 60),
            };
        }
        loginAttempts.delete(email);
    }
    return { locked: false };
};

export const secureSignIn = async (email: string, password: string) => {
    const { locked, remainingTime } = isAccountLocked(email);
    if (locked) {
        throw new Error(`Trop de tentatives de connexion. Réessayez dans ${remainingTime} minutes.`);
    }

    // Pas de `callbackURL` ici : on contrôle la navigation post-login depuis
    // `LoginForm` (window.location → `/#/dashboard`). better-auth pourrait
    // sinon rediriger sur '/' qui correspond à la Landing publique (et non
    // plus au dashboard depuis l'absorption Allax CRM).
    const { data, error } = await authClient.signIn.email({ email, password });

    if (error) {
        const prev = loginAttempts.get(email) ?? { attempts: 0, lastAttempt: 0 };
        loginAttempts.set(email, { attempts: prev.attempts + 1, lastAttempt: Date.now() });
        throw new Error(error.message || 'Identifiants incorrects');
    }

    loginAttempts.delete(email);
    return data;
};

export const resetPassword = async (newPassword: string, accessToken?: string) => {
    const validation = validatePassword(newPassword);
    if (!validation.isValid) {
        throw new Error(validation.message || 'Mot de passe invalide');
    }
    const { error } = await authClient.resetPassword({
        newPassword,
        token: accessToken || '',
    });
    if (error) throw new Error(error.message || 'Erreur lors de la réinitialisation');
    toast.success('Mot de passe mis à jour');
};

export const secureSignOut = async () => {
    await authClient.signOut();
};
