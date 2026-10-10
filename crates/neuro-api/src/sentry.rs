//! Intégration Sentry pour suivi d'erreurs
//!
//! Ce module fournit une intégration complète avec Sentry pour
//! le suivi d'erreurs, les performances et les logs en production.

use std::fmt;
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;

/// Couche Sentry pour tracing_subscriber
///
/// Capture automatiquement les événements de log et les envoie à Sentry
/// selon la configuration (niveau d'erreur, tags, contexte).
pub struct SentryLayer {
    /// Niveau minimum pour capturer les événements
    min_level: Level,
    /// Tags supplémentaires à ajouter aux événements
    tags: std::collections::HashMap<String, String>,
}

impl SentryLayer {
    /// Crée une nouvelle couche Sentry
    ///
    /// # Arguments
    /// * `min_level` - Niveau minimum de log à capturer (par défaut ERROR)
    pub fn new(min_level: Level) -> Self {
        Self {
            min_level,
            tags: std::collections::HashMap::new(),
        }
    }

    /// Ajoute un tag global aux événements capturés
    ///
    /// # Arguments
    /// * `key` - Clé du tag
    /// * `value` - Valeur du tag
    pub fn with_tag(mut self, key: impl Into<String>, value: impl Into<String>) -> Self {
        self.tags.insert(key.into(), value.into());
        self
    }

    /// Crée une couche avec configuration par défaut
    ///
    /// Capture les événements ERROR et WARN avec tags de base.
    pub fn default_config() -> Self {
        Self::new(Level::ERROR).with_tag("service", "neuro-api")
    }
}

impl Default for SentryLayer {
    fn default() -> Self {
        Self::default_config()
    }
}

impl<S> Layer<S> for SentryLayer
where
    S: Subscriber,
{
    fn on_event(&self, event: &Event<'_>, ctx: tracing_subscriber::layer::Context<'_, S>) {
        // Vérifier si le niveau de l'événement justifie une capture
        if *event.metadata().level() < self.min_level {
            return;
        }

        // Construire le message d'erreur
        let mut message = format!(
            "{}: {}",
            event.metadata().target(),
            event.metadata().name()
        );

        // Ajouter les champs de l'événement
        let mut visitor = FieldVisitor::new();
        event.record(&mut visitor);

        if !visitor.fields.is_empty() {
            message.push_str(" - ");
            message.push_str(&visitor.fields);
        }

        // Déterminer le niveau Sentry selon le niveau tracing
        let sentry_level = match *event.metadata().level() {
            Level::ERROR => sentry::Level::Error,
            Level::WARN => sentry::Level::Warning,
            Level::INFO => sentry::Level::Info,
            Level::DEBUG | Level::TRACE => sentry::Level::Debug,
        };

        // Créer et envoyer l'événement Sentry
        let mut sentry_event = sentry::protocol::Event::new();
        sentry_event.level = sentry_level;
        sentry_event.message = Some(message.into());
        sentry_event.logger = Some(event.metadata().target().into());

        // Ajouter les tags
        for (key, value) in &self.tags {
            sentry_event.tags.insert(key.clone(), value.clone());
        }

        // Ajouter des tags contextuels
        if let Ok(hostname) = std::env::var("HOSTNAME") {
            sentry_event.tags.insert("hostname".into(), hostname);
        }

        sentry_event.tags.insert(
            "environment".into(),
            std::env::var("ENVIRONMENT").unwrap_or_else(|_| "unknown".into()),
        );

        // Ajouter les champs comme extra data
        for (key, value) in visitor.extras {
            sentry_event.extra.insert(key, value.into());
        }

        // Capturer l'événement
        sentry::capture_event(sentry_event);

        // Pour les erreurs, ajouter aussi la stack trace si disponible
        if *event.metadata().level() == Level::ERROR {
            // Capturer la stack trace via backtrace crate si configuré
            #[cfg(feature = "backtrace")]
            {
                let bt = backtrace::Backtrace::new();
                sentry::configure_scope(|scope| {
                    scope.set_extra("backtrace", format!("{:?}", bt).into());
                });
            }
        }
    }
}

/// Visiteur pour extraire les champs des événements tracing
struct FieldVisitor {
    fields: String,
    extras: std::collections::HashMap<String, String>,
}

impl FieldVisitor {
    fn new() -> Self {
        Self {
            fields: String::new(),
            extras: std::collections::HashMap::new(),
        }
    }
}

impl tracing::field::Visit for FieldVisitor {
    fn record_debug(&mut self, field: &tracing::field::Field, value: &dyn fmt::Debug) {
        if field.name() == "message" {
            // Le message principal
            if self.fields.is_empty() {
                self.fields = format!("{:?}", value);
            }
        } else {
            // Champs supplémentaires
            self.extras.insert(field.name().to_string(), format!("{:?}", value));
        }
    }

    fn record_str(&mut self, field: &tracing::field::Field, value: &str) {
        if field.name() == "message" {
            if self.fields.is_empty() {
                self.fields = value.to_string();
            }
        } else {
            self.extras.insert(field.name().to_string(), value.to_string());
        }
    }
}

/// Initialise Sentry avec configuration avancée
///
/// Configure Sentry avec :
/// - DSN depuis les variables d'environnement
/// - Informations de release et environnement
/// - Intégration avec les panics Rust
/// - Sampling pour les performances
/// - Tags et contexte utilisateur
///
/// # Variables d'environnement
/// - `SENTRY_DSN` : DSN Sentry (obligatoire pour activation)
/// - `ENVIRONMENT` : Environnement (production, staging, development)
/// - `SENTRY_SAMPLE_RATE` : Taux d'échantillonnage (0.0-1.0, défaut 1.0)
///
/// # Retourne
/// Some(guard) si Sentry est activé, None sinon
pub fn init_sentry() -> Option<sentry::ClientInitGuard> {
    let dsn = std::env::var("SENTRY_DSN").ok()?;

    // Configuration avancée de Sentry
    let mut options = sentry::ClientOptions {
        dsn: Some(dsn.parse().ok()?),
        release: sentry::release_name!(),
        environment: Some(
            std::env::var("ENVIRONMENT")
                .unwrap_or_else(|_| "development".into())
                .into()
        ),
        sample_rate: std::env::var("SENTRY_SAMPLE_RATE")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(1.0),
        ..Default::default()
    };

    // Intégration des panics
    options.default_integrations = true;

    // Configuration des hooks de panique
    std::panic::set_hook(Box::new(|panic_info| {
        let payload = if let Some(location) = panic_info.location() {
            format!(
                "Panic at {}:{}: {}",
                location.file(),
                location.line(),
                panic_info.payload().downcast_ref::<&str>()
                    .map(|s| *s)
                    .or_else(|| panic_info.payload().downcast_ref::<String>().map(|s| s.as_str()))
                    .unwrap_or("Unknown panic")
            )
        } else {
            format!("Panic: {:?}", panic_info.payload())
        };

        sentry::capture_message(&payload, sentry::Level::Fatal);
    }));

    let guard = sentry::init(options);

    // Configuration du scope global
    sentry::configure_scope(|scope| {
        scope.set_tag("service", "neuro-api");
        scope.set_tag("version", env!("CARGO_PKG_VERSION"));

        // Ajouter des informations système
        if let Ok(hostname) = std::env::var("HOSTNAME") {
            scope.set_tag("hostname", hostname);
        }

        // Contexte utilisateur si disponible
        if let Ok(user) = std::env::var("USER") {
            scope.set_user(Some(sentry::User {
                username: Some(user),
                ..Default::default()
            }));
        }
    });

    tracing::info!("Sentry initialisé avec DSN configuré");
    Some(guard)
}

/// Fonctions utilitaires pour Sentry
pub mod utils {
    use sentry::protocol::{Event, Level};
    use std::collections::BTreeMap;

    /// Capture une erreur avec contexte personnalisé
    ///
    /// # Arguments
    /// * `error` - Erreur à capturer
    /// * `context` - Contexte supplémentaire (key-value)
    pub fn capture_error_with_context<E: std::error::Error>(
        error: &E,
        context: BTreeMap<String, serde_json::Value>,
    ) {
        sentry::configure_scope(|scope| {
            for (key, value) in context {
                scope.set_extra(&key, value);
            }
        });

        sentry::capture_error(error);
    }

    /// Capture un message avec niveau personnalisé
    ///
    /// # Arguments
    /// * `message` - Message à capturer
    /// * `level` - Niveau de sévérité
    pub fn capture_message_with_level(message: &str, level: Level) {
        sentry::capture_message(message, level);
    }

    /// Ajoute des breadcrumbs pour le debugging
    ///
    /// # Arguments
    /// * `message` - Message du breadcrumb
    /// * `category` - Catégorie du breadcrumb
    pub fn add_breadcrumb(message: &str, category: &str) {
        sentry::add_breadcrumb(sentry::Breadcrumb {
            message: Some(message.to_string()),
            category: Some(category.to_string()),
            level: sentry::Level::Info,
            ..Default::default()
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sentry_layer_creation() {
        let layer = SentryLayer::new(Level::ERROR);
        assert_eq!(layer.min_level, Level::ERROR);
    }

    #[test]
    fn test_sentry_layer_with_tags() {
        let layer = SentryLayer::new(Level::WARN)
            .with_tag("service", "test")
            .with_tag("version", "1.0");

        assert!(layer.tags.contains_key("service"));
        assert!(layer.tags.contains_key("version"));
    }
}
