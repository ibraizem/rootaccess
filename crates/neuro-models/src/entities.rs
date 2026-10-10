//! Module des entités de base de données pour Neuro API's (RootAccess)
//!
//! Ce module définit toutes les structures de données représentant les entités
//! de la base de données PostgreSQL, utilisées pour la persistance des données.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

/// Représentation d'un utilisateur dans le système
///
/// Cette structure correspond à la table `users` et contient toutes les
/// informations d'authentification et de profil utilisateur.
#[derive(Debug, Clone, PartialEq, Eq, FromRow, Serialize, Deserialize)]
pub struct User {
    /// Identifiant unique de l'utilisateur
    pub id: Uuid,
    /// Adresse email (unique dans le système)
    pub email: String,
    /// Hash du mot de passe (optionnel pour OAuth)
    pub password_hash: Option<String>,
    /// ID Google pour l'authentification OAuth
    pub google_id: Option<String>,
    /// Référence vers l'organisation de l'utilisateur
    pub organization_id: String,
    /// Date de création du compte
    pub created_at: DateTime<Utc>,
    /// Date de dernière mise à jour
    pub updated_at: DateTime<Utc>,
    /// Date de vérification de l'email
    pub email_verified_at: Option<DateTime<Utc>>,
}

/// Représentation d'une organisation
///
/// Les organisations regroupent les utilisateurs et gèrent les abonnements
/// et les crédits disponibles pour les APIs RootAccess.
#[derive(Debug, Clone, PartialEq, Eq, FromRow, Serialize, Deserialize)]
pub struct Organization {
    /// Identifiant unique de l'organisation
    pub id: Uuid,
    /// Nom de l'organisation
    pub name: String,
    /// Slug unique pour les URLs (ex: "mon-entreprise")
    pub slug: String,
    /// Niveau d'abonnement actuel
    pub subscription_tier: SubscriptionTier,
    /// Crédits restants pour ce mois
    pub credits_remaining: i32,
    /// Crédits totaux alloués pour ce mois
    pub credits_total: i32,
    /// ID client Stripe pour les paiements
    pub stripe_customer_id: Option<String>,
    /// ID abonnement Stripe
    pub stripe_subscription_id: Option<String>,
    /// Date d'expiration de l'abonnement
    pub subscription_expires_at: Option<DateTime<Utc>>,
    /// Date de création
    pub created_at: DateTime<Utc>,
    /// Date de dernière mise à jour
    pub updated_at: DateTime<Utc>,
}

/// Niveaux d'abonnement disponibles
///
/// Définit les différents plans tarifaires avec leurs limitations
/// et fonctionnalités associées.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "subscription_tier", rename_all = "snake_case")]
pub enum SubscriptionTier {
    /// Plan gratuit avec limitations strictes
    Free,
    /// Plan de départ avec fonctionnalités de base
    Starter,
    /// Plan professionnel avec fonctionnalités avancées
    Pro,
    /// Plan entreprise avec toutes les fonctionnalités
    Enterprise,
}

/// Représentation d'une recherche de leads
///
/// Chaque recherche lancée par un utilisateur est trackée avec son
/// statut, résultats et consommation de crédits.
#[derive(Debug, Clone, PartialEq, Eq, FromRow, Serialize, Deserialize)]
pub struct Search {
    /// Identifiant unique de la recherche
    pub id: Uuid,
    /// Organisation propriétaire de la recherche
    pub organization_id: String,
    /// Utilisateur ayant lancé la recherche
    pub user_id: String,
    /// Terme de recherche principal
    pub query: String,
    /// Ville cible (optionnel pour recherche nationale)
    pub city: Option<String>,
    /// Secteur d'activité (optionnel pour affiner)
    pub activity: Option<String>,
    /// Statut actuel de traitement
    pub status: SearchStatus,
    /// Nombre total de leads trouvés
    pub total_leads_found: i32,
    /// Crédits consommés pour cette recherche
    pub credits_consumed: i32,
    /// Date de création de la recherche
    pub created_at: DateTime<Utc>,
    /// Date de completion (si terminée)
    pub completed_at: Option<DateTime<Utc>>,
}

/// Statuts possibles pour une recherche
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "search_status", rename_all = "snake_case")]
pub enum SearchStatus {
    /// Recherche en attente de traitement
    Pending,
    /// Recherche en cours de traitement
    Processing,
    /// Recherche terminée avec succès
    Completed,
    /// Recherche échouée
    Failed,
}

/// Représentation d'un lead extrait
///
/// Un lead contient toutes les données extraites d'une page web
/// lors du scraping, avec son statut dans le processus de qualification.
#[derive(Debug, Clone, PartialEq, Eq, FromRow, Serialize, Deserialize)]
pub struct Lead {
    /// Identifiant unique du lead
    pub id: Uuid,
    /// Organisation propriétaire
    pub organization_id: String,
    /// Recherche ayant généré ce lead
    pub search_id: Uuid,
    /// URL source où le lead a été trouvé
    pub source_url: String,
    /// Données extraites (format JSON flexible)
    pub data: serde_json::Value,
    /// Statut actuel dans le processus de qualification
    pub status: LeadStatus,
    /// Date de création
    pub created_at: DateTime<Utc>,
    /// Date de dernière mise à jour
    pub updated_at: DateTime<Utc>,
}

/// Statuts possibles pour un lead dans le processus de vente
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "lead_status", rename_all = "snake_case")]
pub enum LeadStatus {
    /// Lead nouvellement extrait, pas encore contacté
    New,
    /// Lead contacté, en attente de réponse
    Contacted,
    /// Lead qualifié comme prospect intéressant
    Qualified,
    /// Lead disqualifié (pas intéressé, etc.)
    Disqualified,
}

/// Données structurées extraites d'un lead
///
/// Structure optimisée pour les données de contact et entreprise,
/// utilisée par l'extracteur pour normaliser les informations.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LeadData {
    /// Nom de l'entreprise ou personne
    pub name: Option<String>,
    /// Adresse email principale
    pub email: Option<String>,
    /// Numéro de téléphone
    pub phone: Option<String>,
    /// Numéro SIRET (France)
    pub siret: Option<String>,
    /// Numéro SIREN (France)
    pub siren: Option<String>,
    /// Adresse postale
    pub address: Option<String>,
    /// URL du site web
    pub website: Option<String>,
    /// Code APE/NAF de l'activité
    pub activity_code: Option<String>,
    /// Libellé de l'activité
    pub activity_label: Option<String>,
    /// Liens vers réseaux sociaux
    pub social_links: Option<Vec<String>>,
    /// Technologies détectées sur le site
    pub extracted_technologies: Option<Vec<String>>,
    /// Proposition de valeur courte de l'entreprise
    pub company_value_proposition: Option<String>,
    /// Rôle exact dans l'entreprise (CEO, CFO, etc.)
    pub role: Option<String>,

    // ── Champs mentions légales (enrichissement V2) ──────────────────────

    /// Raison sociale officielle (ex: "M FRANCK TRUGLIO", "ACME SAS").
    /// Extrait du bloc mentions légales, plus fiable que `name` (qui vient du h1/title).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legal_name: Option<String>,
    /// Forme juridique (SAS, SARL, EURL, SA, SCI, SNC, SASU, EI, auto-entrepreneur...).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legal_form: Option<String>,
    /// Numéro d'inscription au RCS ou répertoire des métiers (ex: "Nice A 100402999").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rcs_number: Option<String>,
    /// Numéro d'assujettissement à la TVA intracommunautaire (ex: "FR50100402999").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tva_number: Option<String>,
    /// Capital social (ex: "10 000 €", "50000 euros").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capital: Option<String>,
    /// Nom du dirigeant / directeur de la publication / gérant / président.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub director_name: Option<String>,
}

/// Statuts possibles pour un modèle LLM
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "model_status", rename_all = "snake_case")]
pub enum ModelStatus {
    /// Importation des fichiers sources en cours
    Importing,
    /// Conversion AIC en cours
    Converting,
    /// Modèle prêt pour l'inférence
    Ready,
    /// Échec de l'importation ou de la conversion
    Failed,
}

/// Représentation d'un modèle LLM persistant
#[derive(Debug, Clone, PartialEq, Eq, FromRow, Serialize, Deserialize)]
pub struct LlmModel {
    pub id: Uuid,
    pub name: String,
    pub target: String,
    pub quantization: String,
    pub base_path: String,
    pub aic_path: String,
    pub config_path: String,
    pub tokenizer_path: String,
    pub status: ModelStatus,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}
