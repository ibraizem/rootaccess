import { useState, useEffect, useCallback } from 'react';
import { authService, AuthUser, AuthSession } from '../services/auth';

interface AuthState {
  isAuthenticated: boolean;
  user: AuthUser | null;
  session: AuthSession | null;
  loading: boolean;
  error: string | null;
}

export const useAuth = () => {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    user: null,
    session: null,
    loading: true,
    error: null,
  });

  // Fonction pour rafraîchir l'état d'authentification
  const refreshAuth = useCallback(async () => {
    try {
      setAuthState(prev => ({ ...prev, loading: true, error: null }));

      const session = await authService.getSession();
      const isAuthenticated = await authService.isAuthenticated();
      const user = await authService.getCurrentUser();

      setAuthState({
        isAuthenticated,
        user,
        session,
        loading: false,
        error: null,
      });
    } catch (error) {
      setAuthState({
        isAuthenticated: false,
        user: null,
        session: null,
        loading: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
      });
    }
  }, []);

  // Connexion
  const signIn = useCallback(async (email: string, password: string) => {
    try {
      setAuthState(prev => ({ ...prev, loading: true, error: null }));

      await authService.signIn(email, password);
      await refreshAuth();

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur de connexion';
      setAuthState(prev => ({ ...prev, loading: false, error: errorMessage }));
      return false;
    }
  }, [refreshAuth]);

  // Inscription
  const signUp = useCallback(async (email: string, password: string, name?: string, role?: string) => {
    try {
      setAuthState(prev => ({ ...prev, loading: true, error: null }));

      await authService.signUp(email, password, name || '', role as any);
      await refreshAuth();

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Erreur d'inscription";
      setAuthState(prev => ({ ...prev, loading: false, error: errorMessage }));
      return false;
    }
  }, [refreshAuth]);

  // Déconnexion
  const signOut = useCallback(async () => {
    try {
      setAuthState(prev => ({ ...prev, loading: true }));

      await authService.signOut();

      setAuthState({
        isAuthenticated: false,
        user: null,
        session: null,
        loading: false,
        error: null,
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur de déconnexion';
      setAuthState(prev => ({ ...prev, loading: false, error: errorMessage }));
      return false;
    }
  }, []);

  // Effacer les erreurs
  const clearError = useCallback(() => {
    setAuthState(prev => ({ ...prev, error: null }));
  }, []);

  // Vérifier l'authentification au montage du composant
  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  return {
    ...authState,
    signIn,
    signUp,
    signOut,
    refreshAuth,
    clearError,
  };
};
