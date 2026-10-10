//! Erreurs du rendu Allax Research.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum ResearchRenderError {
    #[error("HTML d'entrée vide ou invalide")]
    EmptyHtml,

    /// Le payload String est réservé aux logs internes (contient des noms d'API
    /// de la lib upstream). Ne JAMAIS le propager dans une variante d'`ApiError`
    /// qui expose `msg` au client (ex `ApiError::Inference`) — mapper vers
    /// `ApiError::Internal` pour rendre une erreur générique côté HTTP.
    #[error("erreur PPTX writer : {0}")]
    Pptx(String),

    /// Voir [`Pptx`] — même contrainte de confinement du payload aux logs.
    #[error("erreur PDF renderer : {0}")]
    Pdf(String),

    #[error("Chromium pilot indisponible — aucun binaire Chrome trouvé")]
    ChromiumUnavailable,
}

pub type Result<T> = std::result::Result<T, ResearchRenderError>;
