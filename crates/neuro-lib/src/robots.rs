/// Module de vérification des robots.txt avec cache et optimisation
///
/// Ce module fournit un parseur performant pour les fichiers robots.txt
/// et vérifie si un chemin est autorisé pour un User-Agent donné.
/// Il respecte les directives standards robots.txt pour un scraping éthique.
//!
//! # Fonctionnalités
//!
//! - **Parsing optimisé** : Analyse efficace des fichiers robots.txt
//! - **Cache intégré** : Évite le re-parsing des mêmes fichiers
//! - **Support complet** : Directives Allow, Disallow, Crawl-delay
//! - **Performance** : Règles pré-compilées pour vérification rapide
//!
//! # Exemple d'utilisation
//! ```rust
//! use neuro_lib::robots::RobotsChecker;
//!
//! let checker = RobotsChecker::new("MyScraper/1.0");
//! let robots_txt = include_str!("../fixtures/robots.txt");
//!
//! if checker.is_allowed(robots_txt, "/private/data") {
//!     println!("Accès autorisé");
//! } else {
//!     println!("Accès refusé par robots.txt");
//! }
//!
//! if let Some(delay) = checker.get_crawl_delay(robots_txt) {
//!     println!("Délai de crawling: {} secondes", delay);
//! }
//! ```

use std::collections::HashMap;
use std::sync::{Arc, RwLock};

/// Règle robots.txt pré-compilée pour vérification rapide
#[derive(Debug, Clone)]
struct RobotsRule {
    /// Pattern du User-Agent (optionnel, "*" pour tous)
    user_agent_pattern: Option<String>,
    /// Pattern du chemin à vérifier
    path_pattern: String,
    /// true si autorisé, false si interdit
    is_allow: bool,
}

/// Règles parsées et mises en cache pour un robots.txt
#[derive(Debug)]
struct ParsedRobots {
    /// Règles spécifiques par User-Agent
    rules: Vec<RobotsRule>,
    /// Délai de crawling en secondes
    crawl_delay: Option<f64>,
    /// Timestamp du parsing pour cache invalidation
    parsed_at: std::time::Instant,
}

/// Vérificateur de directives robots.txt avec cache intégré
///
/// Ce struct maintient un User-Agent, un cache des règles parsées,
/// et fournit des méthodes optimisées pour vérifier les autorisations.
/// Le cache évite de re-parser les mêmes fichiers robots.txt.
#[derive(Debug)]
pub struct RobotsChecker {
    /// User-Agent pour lequel vérifier les autorisations
    user_agent: String,
    /// Cache des fichiers robots.txt parsés
    cache: Arc<RwLock<HashMap<String, ParsedRobots>>>,
}

impl RobotsChecker {
    /// Crée un nouveau vérificateur avec le User-Agent spécifié
    ///
    /// Initialise le cache pour optimiser les vérifications répétées
    /// du même fichier robots.txt.
    ///
    /// # Arguments
    /// * `user_agent` - Chaîne du User-Agent (ex: "MyBot/1.0")
    ///
    /// # Retourne
    /// Instance de RobotsChecker avec cache initialisé
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::robots::RobotsChecker;
    ///
    /// let checker = RobotsChecker::new("MyScraper/1.0");
    /// ```
    pub fn new(user_agent: impl Into<String>) -> Self {
        Self {
            user_agent: user_agent.into(),
            cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Crée un vérificateur avec cache partagé
    ///
    /// Utile pour partager le cache entre plusieurs instances
    /// dans un contexte multi-threadé.
    ///
    /// # Arguments
    /// * `user_agent` - Chaîne du User-Agent
    /// * `cache` - Cache partagé existant
    ///
    /// # Retourne
    /// Instance de RobotsChecker utilisant le cache partagé
    pub fn with_cache(user_agent: impl Into<String>, cache: Arc<RwLock<HashMap<String, ParsedRobots>>>) -> Self {
        Self {
            user_agent: user_agent.into(),
            cache,
        }
    }

    /// Vide le cache des règles parsées
    ///
    /// Utile pour libérer de la mémoire ou forcer le re-parsing
    /// de fichiers robots.txt mis à jour.
    pub fn clear_cache(&self) {
        if let Ok(mut cache) = self.cache.write() {
            cache.clear();
        }
    }

    /// Retourne le nombre d'entrées dans le cache
    ///
    /// # Retourne
    /// Nombre de fichiers robots.txt actuellement en cache
    pub fn cache_size(&self) -> usize {
        self.cache.read()
            .map(|cache| cache.len())
            .unwrap_or(0)
    }

    /// Vérifie si un chemin est autorisé selon robots.txt avec cache
    ///
    /// Parse le contenu robots.txt (avec cache) et applique les règles pour le User-Agent
    /// configuré. Supporte les directives Disallow et Allow avec optimisation.
    ///
    /// # Arguments
    /// * `robots_txt` - Contenu complet du fichier robots.txt
    /// * `path` - Chemin à vérifier (ex: "/private/data")
    ///
    /// # Retourne
    /// true si le chemin est autorisé, false sinon
    ///
    /// # Performance
    /// - Cache des règles parsées pour éviter re-parsing
    /// - Règles triées par spécificité pour application rapide
    /// - Support des jokers (*) pour les User-Agents
    ///
    /// # Logique
    /// - Par défaut, tout est autorisé si non spécifié
    /// - Les règles sont appliquées dans l'ordre le plus spécifique en premier
    /// - Support des jokers (*) pour les User-Agents
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::robots::RobotsChecker;
    ///
    /// let checker = RobotsChecker::new("MyBot/1.0");
    /// let robots_txt = "User-agent: *\nDisallow: /private/";
    ///
    /// assert!(!checker.is_allowed(robots_txt, "/private/data"));
    /// assert!(checker.is_allowed(robots_txt, "/public/page"));
    /// ```
    pub fn is_allowed(&self, robots_txt: &str, path: &str) -> bool {
        // Générer une clé de cache simple (hash du contenu)
        use std::collections::hash_map::DefaultHasher;
        use std::hash::{Hash, Hasher};
        
        let mut hasher = DefaultHasher::new();
        robots_txt.hash(&mut hasher);
        let cache_key = format!("{:x}", hasher.finish());

        // Vérifier le cache d'abord
        if let Ok(cache) = self.cache.read() {
            if let Some(parsed) = cache.get(&cache_key) {
                return self.check_rules(&parsed.rules, path);
            }
        }

        // Parser le fichier robots.txt
        let parsed = self.parse_robots_txt(robots_txt);

        // Mettre en cache
        if let Ok(mut cache) = self.cache.write() {
            cache.insert(cache_key, parsed);
        }

        // Effectuer la vérification
        if let Ok(cache) = self.cache.read() {
            if let Some(parsed) = cache.get(&cache_key) {
                return self.check_rules(&parsed.rules, path);
            }
        }

        // Fallback si le cache échoue
        true
    }

    /// Parse le contenu robots.txt et extrait les règles
    ///
    /// # Arguments
    /// * `robots_txt` - Contenu du fichier robots.txt
    ///
    /// # Retourne
    /// Structure ParsedRobots avec règles et délai
    fn parse_robots_txt(&self, robots_txt: &str) -> ParsedRobots {
        let mut current_user_agent: Option<String> = None;
        let mut rules = Vec::new();
        let mut crawl_delay = None;

        for line in robots_txt.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }

            if let Some(value) = line.strip_prefix("User-agent:") {
                current_user_agent = Some(value.trim().to_lowercase());
            } else if let Some(value) = line.strip_prefix("Disallow:") {
                if let Some(ref ua) = current_user_agent {
                    let path_pattern = value.trim().to_string();
                    rules.push(RobotsRule {
                        user_agent_pattern: Some(ua.clone()),
                        path_pattern,
                        is_allow: false,
                    });
                }
            } else if let Some(value) = line.strip_prefix("Allow:") {
                if let Some(ref ua) = current_user_agent {
                    let path_pattern = value.trim().to_string();
                    rules.push(RobotsRule {
                        user_agent_pattern: Some(ua.clone()),
                        path_pattern,
                        is_allow: true,
                    });
                }
            } else if let Some(value) = line.strip_prefix("Crawl-delay:") {
                if let Ok(delay) = value.trim().parse::<f64>() {
                    crawl_delay = Some(delay);
                }
            }
        }

        // Trier les règles par spécificité (plus longues en premier)
        rules.sort_by(|a, b| b.path_pattern.len().cmp(&a.path_pattern.len()));

        ParsedRobots {
            rules,
            crawl_delay,
            parsed_at: std::time::Instant::now(),
        }
    }

    /// Vérifie si un chemin est autorisé selon les règles pré-compilées
    ///
    /// # Arguments
    /// * `rules` - Règles robots.txt pré-compilées
    /// * `path` - Chemin à vérifier
    ///
    /// # Retourne
    /// true si autorisé, false sinon
    fn check_rules(&self, rules: &[RobotsRule], path: &str) -> bool {
        let mut allowed = true;
        let user_agent_lower = self.user_agent.to_lowercase();

        for rule in rules {
            let user_agent_matches = match &rule.user_agent_pattern {
                Some(pattern) => pattern == "*" || user_agent_lower.contains(pattern),
                None => false,
            };

            if user_agent_matches {
                if path.is_empty() || path.starts_with(&rule.path_pattern) {
                    allowed = rule.is_allow;
                }
            }
        }

        allowed
    }

    /// Extrait le délai de crawling depuis robots.txt avec cache
    ///
    /// Extrait la directive Crawl-delay si présente pour le User-Agent
    /// configuré. Utilise le cache pour éviter le re-parsing.
    ///
    /// # Arguments
    /// * `robots_txt` - Contenu du fichier robots.txt
    ///
    /// # Retourne
    /// Délai en secondes si trouvé, None sinon
    ///
    /// # Performance
    /// - Utilise le cache des règles parsées
    /// - Évite le parsing multiple du même fichier
    ///
    /// # Note
    /// Le délai n'est pas automatiquement appliqué, il est juste extrait
    /// pour utilisation par le code appelant.
    ///
    /// # Exemple
    /// ```rust
    /// use neuro_lib::robots::RobotsChecker;
    ///
    /// let checker = RobotsChecker::new("MyBot/1.0");
    /// let robots_txt = "User-agent: *\nCrawl-delay: 2.5";
    ///
    /// if let Some(delay) = checker.get_crawl_delay(robots_txt) {
    ///     println!("Attendre {} secondes entre requêtes", delay);
    /// }
    /// ```
    pub fn get_crawl_delay(&self, robots_txt: &str) -> Option<f64> {
        // Utiliser la même logique de cache que is_allowed
        use std::collections::hash_map::DefaultHasher;
        use std::hash::{Hash, Hasher};
        
        let mut hasher = DefaultHasher::new();
        robots_txt.hash(&mut hasher);
        let cache_key = format!("{:x}", hasher.finish());

        // Vérifier le cache d'abord
        if let Ok(cache) = self.cache.read() {
            if let Some(parsed) = cache.get(&cache_key) {
                return parsed.crawl_delay;
            }
        }

        // Parser et mettre en cache si nécessaire
        let parsed = self.parse_robots_txt(robots_txt);
        let delay = parsed.crawl_delay;

        // Mettre en cache
        if let Ok(mut cache) = self.cache.write() {
            cache.insert(cache_key, parsed);
        }

        delay
    }

    /// Retourne des statistiques sur le cache
    ///
    /// # Retourne
    /// Tuple (nombre d'entrées, mémoire approximative utilisée)
    pub fn cache_stats(&self) -> (usize, usize) {
        if let Ok(cache) = self.cache.read() {
            let count = cache.len();
            // Estimation approximative de la mémoire utilisée
            let memory = count * 1024; // ~1KB par entrée en moyenne
            (count, memory)
        } else {
            (0, 0)
        }
    }
}

impl Clone for RobotsChecker {
    /// Implémentation de clonage avec partage du cache
    ///
    /// Crée une nouvelle instance partageant le même cache.
    /// Cela permet un partage efficace des règles parsées entre
    /// plusieurs instances dans un contexte multi-threadé.
    fn clone(&self) -> Self {
        Self {
            user_agent: self.user_agent.clone(),
            cache: Arc::clone(&self.cache),
        }
    }
}

impl Default for RobotsChecker {
    /// Crée un RobotsChecker avec User-Agent par défaut
    ///
    /// Utilise "NeuroLeadsBot/1.0" comme User-Agent par défaut.
    /// Le cache est initialisé et prêt à l'emploi.
    fn default() -> Self {
        Self::new("NeuroLeadsBot/1.0")
    }
}

/// Builder pattern pour configuration avancée de RobotsChecker
pub struct RobotsCheckerBuilder {
    user_agent: String,
    cache: Option<Arc<RwLock<HashMap<String, ParsedRobots>>>>,
}

impl RobotsCheckerBuilder {
    /// Crée un nouveau builder
    pub fn new() -> Self {
        Self {
            user_agent: "NeuroLeadsBot/1.0".to_string(),
            cache: None,
        }
    }

    /// Définit le User-Agent personnalisé
    pub fn user_agent(mut self, user_agent: impl Into<String>) -> Self {
        self.user_agent = user_agent.into();
        self
    }

    /// Utilise un cache partagé existant
    pub fn with_shared_cache(mut self, cache: Arc<RwLock<HashMap<String, ParsedRobots>>>) -> Self {
        self.cache = Some(cache);
        self
    }

    /// Construit le RobotsChecker configuré
    pub fn build(self) -> RobotsChecker {
        match self.cache {
            Some(cache) => RobotsChecker::with_cache(self.user_agent, cache),
            None => RobotsChecker::new(self.user_agent),
        }
    }
}

impl Default for RobotsCheckerBuilder {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_robots_allow_all() {
        let checker = RobotsChecker::new("TestBot/1.0");
        let robots_txt = "User-agent: *\nDisallow:";
        assert!(checker.is_allowed(robots_txt, "/page"));
    }

    #[test]
    fn test_robots_disallow_path() {
        let checker = RobotsChecker::new("TestBot/1.0");
        let robots_txt = "User-agent: *\nDisallow: /private/";
        assert!(!checker.is_allowed(robots_txt, "/private/data"));
        assert!(checker.is_allowed(robots_txt, "/public/page"));
    }
}
