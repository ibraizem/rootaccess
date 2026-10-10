// Shim Supabase → better-auth.
//
// Les pages auth portées 1:1 depuis devlinkscrm (forgot, reset, verify)
// utilisent `supabase.auth.*`. Plutôt que les réécrire, on expose un objet
// `supabase` dont l'API mime celle de Supabase mais délègue à `authClient`
// (better-auth) en dessous. Préserve le code source tel quel.

import { authClient } from '@/services/auth';

type SbResult<T> = { data: T; error: { message: string } | null };

async function getSession(): Promise<SbResult<{ session: any; user: any }>> {
    try {
        const { data } = await authClient.getSession();
        if (!data) return { data: { session: null, user: null }, error: null };
        return {
            data: { session: data, user: data.user ?? null },
            error: null,
        };
    } catch (e) {
        return {
            data: { session: null, user: null },
            error: { message: e instanceof Error ? e.message : 'Erreur session' },
        };
    }
}

async function getUser(): Promise<SbResult<{ user: any }>> {
    const { data } = await getSession();
    return { data: { user: data.user }, error: null };
}

async function resetPasswordForEmail(
    email: string,
    options?: { redirectTo?: string },
): Promise<SbResult<null>> {
    try {
        const res: any = await authClient.requestPasswordReset({
            email,
            redirectTo: options?.redirectTo || `${window.location.origin}/#/reset-password`,
        });
        if (res?.error) {
            return { data: null, error: { message: res.error.message || 'Erreur reset password' } };
        }
        return { data: null, error: null };
    } catch (e) {
        return {
            data: null,
            error: { message: e instanceof Error ? e.message : 'Erreur reset password' },
        };
    }
}

async function resend(args: { type: string; email: string; options?: any }): Promise<SbResult<null>> {
    try {
        const res: any = await authClient.sendVerificationEmail({
            email: args.email,
            callbackURL: args.options?.emailRedirectTo || `${window.location.origin}/#/auth/success`,
        });
        if (res?.error) {
            return { data: null, error: { message: res.error.message || 'Erreur renvoi email' } };
        }
        return { data: null, error: null };
    } catch (e) {
        return {
            data: null,
            error: { message: e instanceof Error ? e.message : 'Erreur renvoi email' },
        };
    }
}

async function updatePassword(newPassword: string): Promise<SbResult<{ user: any }>> {
    try {
        // Sans token explicite : nécessite session active. better-auth.changePassword
        // exige l'ancien password. Pour le flow reset-password, le token vient
        // de l'URL (params) et on appelle `resetPassword({ token, newPassword })`.
        const res: any = await (authClient as any).changePassword?.({ newPassword });
        if (res?.error) {
            return { data: { user: null }, error: { message: res.error.message } };
        }
        return { data: { user: res?.data?.user ?? null }, error: null };
    } catch (e) {
        return {
            data: { user: null },
            error: { message: e instanceof Error ? e.message : 'Erreur update password' },
        };
    }
}

async function adminUpdateUserById(
    _userId: string,
    attrs: { password?: string; email_confirm?: boolean; [k: string]: any },
): Promise<SbResult<{ user: any }>> {
    // Le flow reset-password reçoit un token via URL params. On bypass cette
    // méthode admin en utilisant `authClient.resetPassword({ token, newPassword })`
    // côté caller. Ici on tente avec changePassword si session active.
    if (!attrs.password) {
        return { data: { user: null }, error: { message: 'Password manquant' } };
    }
    return updatePassword(attrs.password);
}

export const supabase = {
    auth: {
        getSession,
        getUser,
        resetPasswordForEmail,
        resend,
        updatePassword,
        admin: {
            updateUserById: adminUpdateUserById,
        },
    },
};
