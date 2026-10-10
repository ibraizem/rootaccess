//! Module de protection contre les pannes (circuit breaker)
//!
//! Ce module implémente le pattern circuit breaker pour protéger
//! les applications contre les défaillances des services externes.
//! Il empêche les appels répétés vers des services défaillants.
//!
//! # Fonctionnalités
//!
//! - **Protection automatique** : Détecte les pannes et bloque les appels
//! - **Récupération automatique** : Teste périodiquement la disponibilité
//! - **Configuration flexible** : Seuils personnalisables pour chaque service
//! - **Monitoring intégré** : Métriques détaillées pour l'observabilité
//! - **Gestion centralisée** : Registre pour gérer plusieurs circuits
//!
//! # Exemple d'utilisation de base
//! ```rust
//! use neuro_lib::circuit_breaker::{CircuitBreaker, CircuitBreakerConfig};
//!
//! let config = CircuitBreakerConfig::default();
//! let breaker = CircuitBreaker::new("api-service", config);
//!
//! if breaker.allow() {
//!     // Effectuer l'appel vers le service externe
//!     match call_external_service() {
//!         Ok(response) => {
//!             breaker.record_success();
//!             // Traiter la réponse
//!         }
//!         Err(_) => {
//!             breaker.record_failure();
//!             // Gérer l'erreur
//!         }
//!     }
//! } else {
//!     // Service indisponible, utiliser une alternative
//!     use_fallback_service();
//! }
//! ```
//!
//! # Configuration avancée avec builder pattern
//! ```rust
//! use std::time::Duration;
//! use neuro_lib::circuit_breaker::{CircuitBreakerConfig};
//!
//! let config = CircuitBreakerConfig::new()
//!     .failure_threshold(10)      // 10 échecs avant ouverture
//!     .reset_timeout(Duration::from_secs(60))  // 1 minute avant test
//!     .success_threshold(3);       // 3 succès pour fermer
//!
//! let breaker = CircuitBreaker::new("critical-service", config);
//! ```
//!
//! # Utilisation avec registre centralisé
//! ```rust
//! use neuro_lib::circuit_breaker::{CircuitRegistry, CircuitBreakerConfig};
//! use std::sync::Arc;
//!
//! let registry = Arc::new(CircuitRegistry::new());
//!
//! // Récupérer ou créer des circuits pour différents services
//! let api_breaker = registry.get_or_create("api", CircuitBreakerConfig::default());
//! let db_breaker = registry.get_or_create("database", CircuitBreakerConfig::new()
//!     .failure_threshold(3)
//!     .reset_timeout(Duration::from_secs(10)));
//!
//! // Utiliser les circuits dans différentes parties du code
//! if api_breaker.allow() {
//!     // Appeler l'API
//! }
//! ```

use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

/// États possibles du circuit breaker
///
/// Le circuit breaker change d'état selon les échecs et réussites observés.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CircuitState {
    /// État normal : les requêtes passent
    Closed,     // Fonctionnement normal
    /// État de panne : les requêtes sont rejetées
    Open,       // En panne, rejet des requêtes
    /// État de test : vérification si le service est rétabli
    HalfOpen,   // Test de récupération du service
}

/// Configuration du circuit breaker
///
/// Définit les seuils et délais pour la gestion des pannes.
/// Utilise des types optimisés pour réduire l'empreinte mémoire.
#[derive(Debug, Clone)]
pub struct CircuitBreakerConfig {
    /// Nombre d'échecs consécutifs avant d'ouvrir le circuit
    /// Utilise u16 pour économiser de la mémoire (valeur max: 65535)
    pub failure_threshold: u16,
    /// Délai avant de passer en half-open après ouverture
    pub reset_timeout: Duration,
    /// Nombre de réussites requises pour fermer le circuit depuis half-open
    /// Utilise u8 pour économiser de la mémoire (valeur max: 255)
    pub success_threshold: u8,
}

impl CircuitBreakerConfig {
    /// Crée une nouvelle configuration avec des valeurs par défaut
    pub fn new() -> Self {
        Self::default()
    }
    
    /// Définit le seuil d'échec
    pub fn failure_threshold(mut self, threshold: u16) -> Self {
        self.failure_threshold = threshold;
        self
    }
    
    /// Définit le délai de reset
    pub fn reset_timeout(mut self, timeout: Duration) -> Self {
        self.reset_timeout = timeout;
        self
    }
    
    /// Définit le seuil de succès
    pub fn success_threshold(mut self, threshold: u8) -> Self {
        self.success_threshold = threshold;
        self
    }
}

impl Default for CircuitBreakerConfig {
    /// Configuration par défaut recommandée
    ///
    /// - Seuil d'échec : 5
    /// - Délai de reset : 30 secondes
    /// - Seuil de succès : 2
    fn default() -> Self {
        Self {
            failure_threshold: 5,
            reset_timeout: Duration::from_secs(30),
            success_threshold: 2,
        }
    }
}

/// Circuit breaker pour les appels vers services externes
///
/// Ce struct surveille les appels vers un service externe et maintient
/// un état qui empêche les appels lorsque le service semble défaillant.
/// Il permet une récupération automatique lorsque le service redevient disponible.
/// Utilise des types atomiques optimisés pour réduire l'empreinte mémoire.
#[derive(Debug)]
pub struct CircuitBreaker {
    /// État actuel du circuit
    state: std::sync::RwLock<CircuitState>,
    /// Compteur d'échecs consécutifs (utilise AtomicU32 pour compatibilité avec u16)
    failures: std::sync::atomic::AtomicU32,
    /// Compteur de réussites consécutives (utilise AtomicU8 pour compatibilité avec u8)
    successes: std::sync::atomic::AtomicU8,
    /// Timestamp du dernier échec
    last_failure: std::sync::RwLock<Option<Instant>>,
    /// Configuration des seuils
    config: CircuitBreakerConfig,
    /// Nom du circuit (pour les logs)
    name: String,
}

impl CircuitBreaker {
    /// Crée un nouveau circuit breaker
    ///
    /// # Arguments
    /// * `name` - Nom identifiant du circuit (pour les logs)
    /// * `config` - Configuration des seuils et délais
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::circuit_breaker::{CircuitBreaker, CircuitBreakerConfig};
    ///
    /// let config = CircuitBreakerConfig::default();
    /// let breaker = CircuitBreaker::new("api-service", config);
    /// ```
    pub fn new(name: impl Into<String>, config: CircuitBreakerConfig) -> Self {
        Self {
            state: std::sync::RwLock::new(CircuitState::Closed),
            failures: std::sync::atomic::AtomicU32::new(0),
            successes: std::sync::atomic::AtomicU8::new(0),
            last_failure: std::sync::RwLock::new(None),
            config,
            name: name.into(),
        }
    }
    
    /// Vérifie si une requête peut être autorisée
    ///
    /// Selon l'état actuel :
    /// - Closed : toujours autorisé
    /// - Open : refusé sauf si le délai de reset est écoulé (passe alors en HalfOpen)
    /// - HalfOpen : autorisé pour tester la récupération
    ///
    /// # Retourne
    /// true si la requête est autorisée, false sinon
    ///
    /// # Erreurs
    /// Cette fonction ne panique pas en cas d'erreur de verrouillage,
    /// elle retourne false par sécurité.
    pub fn allow(&self) -> bool {
        let state = match self.state.try_read() {
            Ok(guard) => *guard,
            Err(_) => {
                tracing::error!("Impossible de lire l'état du circuit {}", self.name);
                return false;
            }
        };
        
        match state {
            CircuitState::Closed => true,
            CircuitState::Open => {
                // Vérifier si on doit passer en half-open
                let last_failure = match self.last_failure.try_read() {
                    Ok(guard) => *guard,
                    Err(_) => {
                        tracing::error!("Impossible de lire le timestamp du dernier échec pour {}", self.name);
                        return false;
                    }
                };
                if let Some(last) = last_failure {
                    if last.elapsed() >= self.config.reset_timeout {
                        if let Ok(mut state) = self.state.try_write() {
                            *state = CircuitState::HalfOpen;
                            self.failures.store(0, Ordering::SeqCst);
                            self.successes.store(0, Ordering::SeqCst);
                            tracing::info!("Circuit {} passe en HalfOpen", self.name);
                            return true;
                        } else {
                            tracing::error!("Impossible de modifier l'état du circuit {}", self.name);
                        }
                    }
                }
                false
            }
            CircuitState::HalfOpen => true,
        }
    }
    
    /// Enregistre une réussite
    ///
    /// Met à jour les compteurs selon l'état actuel.
    /// En HalfOpen, peut déclencher la fermeture du circuit.
    ///
    /// # Erreurs
    /// En cas d'erreur de verrouillage, l'opération est ignorée
    /// mais un message d'erreur est logué.
    pub fn record_success(&self) {
        let state = match self.state.try_read() {
            Ok(guard) => *guard,
            Err(_) => {
                tracing::error!("Impossible de lire l'état du circuit {} lors de l'enregistrement de réussite", self.name);
                return;
            }
        };
        
        match state {
            CircuitState::HalfOpen => {
                let successes = self.successes.fetch_add(1, Ordering::SeqCst) + 1;
                if successes >= self.config.success_threshold {
                    if let Ok(mut state) = self.state.try_write() {
                        *state = CircuitState::Closed;
                        self.failures.store(0, Ordering::SeqCst);
                        self.successes.store(0, Ordering::SeqCst);
                        tracing::info!("Circuit {} fermé après {} réussites", self.name, successes);
                    } else {
                        tracing::error!("Impossible de fermer le circuit {}", self.name);
                    }
                }
            }
            CircuitState::Closed => {
                // Reset des échecs sur réussite
                self.failures.store(0, Ordering::SeqCst);
            }
            _ => {}
        }
    }
    
    /// Enregistre un échec
    ///
    /// Met à jour les compteurs et peut déclencher l'ouverture du circuit.
    ///
    /// # Erreurs
    /// En cas d'erreur de verrouillage, l'opération est ignorée
    /// mais un message d'erreur est logué.
    pub fn record_failure(&self) {
        let state = match self.state.try_read() {
            Ok(guard) => *guard,
            Err(_) => {
                tracing::error!("Impossible de lire l'état du circuit {} lors de l'enregistrement d'échec", self.name);
                return;
            }
        };
        let failures = self.failures.fetch_add(1, Ordering::SeqCst) + 1;
        
        if self.last_failure.try_write().map(|mut guard| *guard = Some(Instant::now())).is_err() {
            tracing::error!("Impossible de mettre à jour le timestamp du dernier échec pour {}", self.name);
        }
        
        match state {
            CircuitState::Closed => {
                if failures >= self.config.failure_threshold as u32 {
                    if let Ok(mut state) = self.state.try_write() {
                        *state = CircuitState::Open;
                        tracing::warn!(
                            "Circuit {} ouvert après {} échecs",
                            self.name,
                            failures
                        );
                    } else {
                        tracing::error!("Impossible d'ouvrir le circuit {}", self.name);
                    }
                }
            }
            CircuitState::HalfOpen => {
                if let Ok(mut state) = self.state.try_write() {
                    *state = CircuitState::Open;
                    tracing::warn!("Circuit {} réouvert depuis half-open", self.name);
                } else {
                    tracing::error!("Impossible de réouvrir le circuit {}", self.name);
                }
            }
            _ => {}
        }
    }
    
    /// Retourne l'état actuel du circuit
    ///
    /// # Retourne
    /// L'état actuel (Closed, Open, ou HalfOpen)
    ///
    /// # Erreurs
    /// En cas d'erreur de verrouillage, retourne Closed par sécurité.
    pub fn state(&self) -> CircuitState {
        self.state.try_read()
            .map(|guard| *guard)
            .unwrap_or_else(|_| {
                tracing::error!("Impossible de lire l'état du circuit {}", self.name);
                CircuitState::Closed
            })
    }
    
    /// Retourne les métriques actuelles
    ///
    /// Fournit un instantané de l'état actuel du circuit breaker
    /// incluant les compteurs d'échecs et de réussites consécutives.
    ///
    /// # Retourne
    /// Structure `CircuitMetrics` avec l'état et les compteurs actuels
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::circuit_breaker::{CircuitBreaker, CircuitBreakerConfig};
    ///
    /// let breaker = CircuitBreaker::new("test", CircuitBreakerConfig::default());
    /// let metrics = breaker.metrics();
    /// println!("État: {:?}", metrics.state);
    /// println!("Échecs: {}", metrics.failures);
    /// ```
    pub fn metrics(&self) -> CircuitMetrics {
        CircuitMetrics {
            state: self.state(),
            failures: self.failures.load(Ordering::Relaxed),
            successes: self.successes.load(Ordering::Relaxed),
        }
    }
}

/// Métriques du circuit breaker
///
/// Fournit les statistiques actuelles du circuit pour le monitoring et le débogage.
/// Inclut l'état actuel et les compteurs d'échecs et de réussites consécutives.
/// Utilise des types optimisés pour réduire l'empreinte mémoire.
#[derive(Debug)]
pub struct CircuitMetrics {
    /// État actuel
    pub state: CircuitState,
    /// Nombre d'échecs consécutifs
    pub failures: u32,
    /// Nombre de réussites consécutives
    pub successes: u8,
}

/// Registre global des circuit breakers
///
/// Permet de gérer plusieurs circuits nommés de manière centralisée.
#[derive(Debug)]
pub struct CircuitRegistry {
    /// Map des circuits par nom
    breakers: std::sync::RwLock<std::collections::HashMap<String, std::sync::Arc<CircuitBreaker>>>,
}

impl CircuitRegistry {
    /// Crée un nouveau registre vide
    pub fn new() -> Self {
        Self {
            breakers: std::sync::RwLock::new(std::collections::HashMap::new()),
        }
    }
    
    /// Récupère ou crée un circuit breaker
    ///
    /// Si un circuit avec ce nom existe déjà, le retourne.
    /// Sinon, en crée un nouveau avec la configuration fournie.
    ///
    /// # Arguments
    /// * `name` - Nom du circuit
    /// * `config` - Configuration à utiliser si création nécessaire
    ///
    /// # Retourne
    /// Référence partagée vers le circuit breaker
    ///
    /// # Erreurs
    /// En cas d'erreur de verrouillage, la fonction panique car
    /// cela indique un problème critique dans la gestion du registre.
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::circuit_breaker::{CircuitRegistry, CircuitBreakerConfig};
    ///
    /// let registry = CircuitRegistry::new();
    /// let config = CircuitBreakerConfig::default();
    /// let breaker = registry.get_or_create("my-service", config);
    /// ```
    pub fn get_or_create(
        &self,
        name: &str,
        config: CircuitBreakerConfig,
    ) -> std::sync::Arc<CircuitBreaker> {
        match self.breakers.try_write() {
            Ok(mut breakers) => {
                breakers
                    .entry(name.to_string())
                    .or_insert_with(|| std::sync::Arc::new(CircuitBreaker::new(name, config)))
                    .clone()
            }
            Err(_) => {
                tracing::error!("Impossible d'accéder au registre de circuits");
                // En cas d'erreur critique, on crée un circuit temporaire
                std::sync::Arc::new(CircuitBreaker::new(name, config))
            }
        }
    }
}

impl Default for CircuitRegistry {
    /// Implémentation par défaut qui crée un registre vide
    fn default() -> Self {
        Self::new()
    }
}
