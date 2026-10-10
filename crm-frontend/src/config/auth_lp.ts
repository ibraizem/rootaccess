/**
 * Configuration de l'authentification
 * Contient les constantes et configurations pour les flux d'authentification
 */

export const AUTH_ROUTES = {
  LOGIN: '/signin',
  REGISTER: '/signup',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/auth/reset-password',
  VERIFY_EMAIL: '/auth/verify',
  SUCCESS: '/auth/success',
  DASHBOARD: '/dashboard',
} as const;

export const SECURITY_CONFIG = {
  // Configuration pour la force brute
  MAX_LOGIN_ATTEMPTS: parseInt(import.meta.env.VITE_MAX_LOGIN_ATTEMPTS || '5', 10),
  LOCKOUT_DURATION: parseInt(import.meta.env.VITE_LOCKOUT_DURATION_MINUTES || '15', 10) * 60 * 1000, // en millisecondes
  
  // Configuration pour la validation des mots de passe
  PASSWORD: {
    MIN_LENGTH: parseInt(import.meta.env.VITE_PASSWORD_MIN_LENGTH || '8', 10),
    REQUIREMENTS: {
      hasUppercase: /[A-Z]/,
      hasLowercase: /[a-z]/,
      hasNumber: /[0-9]/,
      // Liste des caractères spéciaux acceptés: !"#$%&'()*+,-./:;<=>?@[\]^_`{|}~
      hasSpecialChar: /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/,
    },
  },
} as const;

export const ANIMATION_CONFIG = {
  // Configuration pour les animations de fond
  GRID_SIZE: 64, // Taille de la grille en pixels
  PARTICLES_COUNT: 40, // Nombre de particules flottantes
  SHAPES_COUNT: 5, // Nombre de formes géométriques flottantes
  
  // Durées d'animation (en secondes)
  DURATIONS: {
    PARTICLE: 20,
    SHAPE: 30,
    GRID: 60,
  },
} as const;
