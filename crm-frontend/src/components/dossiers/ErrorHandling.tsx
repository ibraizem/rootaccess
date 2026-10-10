import React, { memo, useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle, X, RefreshCw, AlertTriangle, Wifi, WifiOff } from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

interface ErrorState {
  id: string;
  type: 'error' | 'warning' | 'success';
  title: string;
  message: string;
  timestamp: Date;
  persistent?: boolean;
  retryAction?: () => void;
}

interface NetworkStatus {
  isOnline: boolean;
  lastCheck: Date;
  retryCount: number;
}

interface ErrorHandlingProps {
  onError?: (error: ErrorState) => void;
  onClearError?: (errorId: string) => void;
  className?: string;
}

export const ErrorHandling = memo<ErrorHandlingProps>(({ onError, onClearError, className = '' }) => {
  const [errors, setErrors] = useState<ErrorState[]>([]);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>({
    isOnline: navigator.onLine,
    lastCheck: new Date(),
    retryCount: 0
  });

  // Gestion centralisée des erreurs
  const handleError = useCallback((error: ErrorState) => {
    setErrors(prev => {
      // Vérifier les doublons
      const isDuplicate = prev.some(e => e.message === error.message && e.title === error.title);
      if (isDuplicate) return prev;

      const newErrors = [...prev, error];
      
      // Limiter le nombre d'erreurs affichées
      if (newErrors.length > 10) {
        newErrors.shift();
      }

      return newErrors;
    });

    onError?.(error);
  }, [onError]);

  // Gestion des erreurs réseau
  const handleNetworkError = useCallback((error: any) => {
    const networkError: ErrorState = {
      id: `network-${Date.now()}`,
      type: 'error',
      title: 'Erreur réseau',
      message: error?.message || 'Connexion impossible au serveur',
      timestamp: new Date(),
      retryAction: () => window.location.reload()
    };

    handleError(networkError);
  }, [handleError]);

  // Gestion des erreurs API
  const handleApiError = useCallback((error: any) => {
    const apiError: ErrorState = {
      id: `api-${Date.now()}`,
      type: 'error',
      title: 'Erreur API',
      message: error?.response?.data?.message || error?.message || 'Erreur lors de la requête',
      timestamp: new Date(),
      retryAction: () => window.location.reload()
    };

    handleError(apiError);
  }, [handleError]);

  // Gestion des erreurs métier
  const handleBusinessError = useCallback((error: any) => {
    const businessError: ErrorState = {
      id: `business-${Date.now()}`,
      type: 'warning',
      title: 'Erreur métier',
      message: error?.message || 'Opération impossible',
      timestamp: new Date(),
      persistent: true
    };

    handleError(businessError);
  }, [handleError]);

  // Gestion des succès
  const handleSuccess = useCallback((message: string) => {
    const success: ErrorState = {
      id: `success-${Date.now()}`,
      type: 'success',
      title: 'Succès',
      message,
      timestamp: new Date(),
      persistent: false
    };

    handleError(success);

    // Auto-clear les succès après 3 secondes
    setTimeout(() => {
      clearError(success.id);
    }, 3000);
  }, [handleError]);

  // Suppression d'une erreur
  const clearError = useCallback((errorId: string) => {
    setErrors(prev => prev.filter(error => error.id !== errorId));
    onClearError?.(errorId);
  }, [onClearError]);

  // Suppression de toutes les erreurs
  const clearAllErrors = useCallback(() => {
    setErrors([]);
  }, []);

  // Vérification de la connectivité réseau
  const checkNetworkStatus = useCallback(() => {
    const isOnline = navigator.onLine;
    const now = new Date();

    setNetworkStatus(prev => ({
      ...prev,
      isOnline,
      lastCheck: now,
      retryCount: isOnline ? 0 : prev.retryCount + 1
    }));

    if (!isOnline) {
      const networkOffline: ErrorState = {
        id: 'network-offline',
        type: 'warning',
        title: 'Connexion perdue',
        message: 'Vous êtes hors ligne. Certaines fonctionnalités peuvent être limitées.',
        timestamp: now,
        persistent: true
      };
      handleError(networkOffline);
    }
  }, [handleError]);

  // Réessayer une action
  const retryAction = useCallback((error: ErrorState) => {
    if (error.retryAction) {
      error.retryAction();
      clearError(error.id);
    }
  }, [clearError]);

  // Icône selon le type d'erreur
  const getErrorIcon = (type: ErrorState['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle size={20} className="text-emerald-500" />;
      case 'warning':
        return <AlertTriangle size={20} className="text-amber-500" />;
      case 'error':
      default:
        return <AlertCircle size={20} className="text-rose-500" />;
    }
  };

  // Couleur de fond selon le type
  const getErrorBgColor = (type: ErrorState['type']) => {
    switch (type) {
      case 'success':
        return 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50';
      case 'warning':
        return 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50';
      case 'error':
      default:
        return 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800/50';
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Status réseau */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`flex items-center justify-between p-3 rounded-lg border ${
          networkStatus.isOnline 
            ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50' 
            : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50'
        }`}
      >
        <div className="flex items-center gap-3">
          {networkStatus.isOnline ? (
            <Wifi size={20} className="text-emerald-500" />
          ) : (
            <WifiOff size={20} className="text-amber-500" />
          )}
          <div>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {networkStatus.isOnline ? 'Connecté' : 'Hors ligne'}
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dernière vérification: {networkStatus.lastCheck.toLocaleTimeString()}
            </p>
          </div>
        </div>
        
        {!networkStatus.isOnline && (
          <Button
            onClick={checkNetworkStatus}
            variant="outline"
            className="text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw size={14} className="mr-1" />
            Vérifier
          </Button>
        )}
      </motion.div>

      {/* Liste des erreurs */}
      <AnimatePresence>
        {errors.map((error) => (
          <motion.div
            key={error.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className={`p-4 rounded-lg border ${getErrorBgColor(error.type)} shadow-sm`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 flex-1">
                <div className="mt-0.5">
                  {getErrorIcon(error.type)}
                </div>
                
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-bold text-slate-900 dark:text-white">{error.title}</h4>
                    {error.persistent && (
                      <Badge variant="outline" className="text-xs font-bold border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        Persistant
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{error.message}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {error.timestamp.toLocaleTimeString()} - {error.timestamp.toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                {error.retryAction && (
                  <Button
                    onClick={() => retryAction(error)}
                    variant="outline"
                    className="text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RefreshCw size={14} className="mr-1" />
                    Réessayer
                  </Button>
                )}
                
                <Button
                  onClick={() => clearError(error.id)}
                  variant="ghost"
                  className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                >
                  <X size={16} className="text-slate-500" />
                </Button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Actions globales */}
      {errors.length > 0 && (
        <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
          <span className="text-sm text-slate-600 dark:text-slate-300 font-bold">
            {errors.length} erreur(s) active(s)
          </span>
          <div className="flex items-center gap-2">
            <Button
              onClick={clearAllErrors}
              variant="outline"
              className="text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Tout effacer
            </Button>
            <Button
              onClick={checkNetworkStatus}
              variant="outline"
              className="text-xs font-bold border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw size={14} className="mr-1" />
              Vérifier réseau
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});

ErrorHandling.displayName = 'ErrorHandling';

// Hook pour l'utilisation des fonctions de gestion d'erreurs
export const useErrorHandler = () => {
  const [errorHandlingRef, setErrorHandlingRef] = useState<any>(null);

  const showError = useCallback((error: ErrorState) => {
    errorHandlingRef?.handleError(error);
  }, [errorHandlingRef]);

  const showNetworkError = useCallback((error: any) => {
    errorHandlingRef?.handleNetworkError(error);
  }, [errorHandlingRef]);

  const showApiError = useCallback((error: any) => {
    errorHandlingRef?.handleApiError(error);
  }, [errorHandlingRef]);

  const showBusinessError = useCallback((error: any) => {
    errorHandlingRef?.handleBusinessError(error);
  }, [errorHandlingRef]);

  const showSuccess = useCallback((message: string) => {
    errorHandlingRef?.handleSuccess(message);
  }, [errorHandlingRef]);

  return {
    setErrorHandlingRef,
    showError,
    showNetworkError,
    showApiError,
    showBusinessError,
    showSuccess
  };
};