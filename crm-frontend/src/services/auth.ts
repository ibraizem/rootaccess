import { createAuthClient } from 'better-auth/client';
import { adminClient, twoFactorClient } from "better-auth/client/plugins";
import { cleanWorkspaceId } from '../lib/utils';

export const authClient = createAuthClient({
  // VITE_AUTH_URL absolu → utilisé tel quel
  // VITE_AUTH_URL relatif (ex: /api/auth) → préfixé avec l'origine (proxy Vite)
  // Fallback → auto-détection via hostname (LAN)
  baseURL: (() => {
    const envUrl = (import.meta as any).env?.VITE_AUTH_URL;
    if (envUrl?.startsWith('http')) return envUrl;
    if (envUrl) return `${globalThis.location?.origin || 'http://localhost:3002'}${envUrl}`;
    return `http://${globalThis.location?.hostname || 'localhost'}:3001/api/auth`;
  })(),
  credentials: 'include',
  plugins: [
    adminClient(),
    twoFactorClient()
  ]
});

export type UserRole = 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'SUPER_ADMIN' | 'PARTNER';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  image?: string;
  emailVerified?: boolean;
  workspaceId?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AuthSession {
  id: string;
  userId: string;
  expiresAt: Date;
  token: string;
  ipAddress?: string;
  userAgent?: string;
}

export class AuthService {
  async signUp(email: string, password: string, name: string, role?: UserRole) {
    const { data, error } = await authClient.signUp.email({
      email,
      password,
      name,
      ...(role && { additionalFields: { role } }),
      callbackURL: '/',
    });
    if (error) {
      throw new Error(error.message || "Erreur d'inscription");
    }
    return data;
  }

  async signIn(email: string, password: string) {
    const { data, error } = await authClient.signIn.email({
      email,
      password,
      callbackURL: '/',
    });
    if (error) {
      throw new Error(error.message || 'Erreur de connexion');
    }
    return data;
  }

  async getSession(): Promise<any> {
    const { data } = await authClient.getSession();
    return data;
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    const { data } = await authClient.getSession();
    if (!data) return null;
    
    // Nettoyer workspaceId: enlever les préfixes/suffixes incorrects
    const rawUser = data.user as any;
    if (rawUser.workspaceId) {
      rawUser.workspaceId = cleanWorkspaceId(rawUser.workspaceId);
    }
    
    return {
      ...rawUser,
      role: rawUser.role || 'AGENT'
    } as AuthUser;
  }

  async signOut() {
    return authClient.signOut();
  }

  async forgotPassword(email: string) {
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/update-password',
    });
    if (error) {
      throw new Error(error.message || "Erreur lors de la demande de réinitialisation");
    }
  }

  async resetPassword(token: string, password: string) {
    const { error } = await authClient.resetPassword({
      newPassword: password,
      token,
    });
    if (error) {
      throw new Error(error.message || "Erreur lors de la réinitialisation du mot de passe");
    }
  }

  async isAuthenticated(): Promise<boolean> {
    const session = await this.getSession();
    return !!session;
  }

  async listSessions() {
    return authClient.listSessions();
  }

  async revokeSession(sessionId: string) {
    return authClient.revokeSession({ token: sessionId });
  }

  async revokeOtherSessions() {
    return authClient.revokeOtherSessions();
  }

  // 2FA - Two Factor Authentication
  async enableTwoFactor(password: string) {
    const { data, error } = await authClient.twoFactor.enable({
      password
    });
    if (error) throw new Error(error.message || "Erreur lors de l'activation de la 2FA");
    return data;
  }

  async disableTwoFactor(password: string) {
    const { data, error } = await authClient.twoFactor.disable({
      password
    });
    if (error) throw new Error(error.message || "Erreur lors de la désactivation de la 2FA");
    return data;
  }

  async getTotpUri(password: string) {
    const { data, error } = await authClient.twoFactor.getTotpUri({
      password
    });
    if (error) throw new Error(error.message || "Erreur lors de la récupération du secret TOTP");
    return data;
  }

  async verifyTotp(code: string) {
    const { data, error } = await authClient.twoFactor.verifyTotp({
      code
    });
    if (error) throw new Error(error.message || "Code invalide");
    return data;
  }
}

export const authService = new AuthService();

