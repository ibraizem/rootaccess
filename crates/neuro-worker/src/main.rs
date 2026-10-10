//! Point d'entrée principal du worker Neuro Leads
//!
//! Ce programme démarre le worker qui traite les tâches de recherche de leads
//! en arrière-plan. Il gère la configuration, l'initialisation des connexions,
//! et le traitement continu des tâches via une boucle asynchrone.

use anyhow::{Context, Result};
use std::sync::Arc;
use tokio::signal;
use tokio::sync::oneshot;
use tracing::{error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[cfg(feature = "admin-cli")]
use clap::{Parser, Subcommand};

mod config;
mod jobs;
mod pilot_scraper;
mod pipeline;

use config::WorkerConfig;
use jobs::JobProcessor;

#[cfg(feature = "admin-cli")]
use jobs::SearchJob;

#[cfg(feature = "admin-cli")]
#[derive(Debug, Parser)]
#[command(name = "neuro-worker", disable_help_subcommand = true)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
}

#[cfg(feature = "admin-cli")]
#[derive(Debug, Subcommand)]
enum Command {
    /// Publie un job de recherche dans Redis Streams (utilitaire admin)
    PublishSearchJob {
        #[arg(long)]
        search_id: uuid::Uuid,

        #[arg(long)]
        organization_id: uuid::Uuid,

        #[arg(long)]
        query: String,

        #[arg(long)]
        max_leads: i32,

        #[arg(long)]
        city: Option<String>,

        #[arg(long)]
        activity: Option<String>,
    },
    /// Affiche les stats du consumer-group (XPENDING/XINFO)
    GroupStats,
    /// Nettoie le stream en supprimant les messages plus vieux que max-age-seconds
    CleanupStream {
        #[arg(long)]
        max_age_seconds: u64,
    },
}

#[cfg(feature = "admin-cli")]
async fn run_admin_command(cmd: Command) -> Result<()> {
    let config = WorkerConfig::from_env().context("Échec du chargement de la configuration")?;
    let processor = JobProcessor::new(config).await?;

    match cmd {
        Command::PublishSearchJob {
            search_id,
            organization_id,
            query,
            max_leads,
            city,
            activity,
        } => {
            let job = SearchJob {
                job_type: "search".to_string(),
                search_id,
                organization_id,
                query,
                city,
                activity,
                max_leads,
                attempt: 1,
                max_attempts: 3,
                leads_job_id: None,
                leads_job_query_index: None,
            };
            let msg_id = processor.publish_search_job(&job).await?;
            println!("{msg_id}");
        }
        Command::GroupStats => {
            let stats = processor.get_consumer_group_stats().await?;
            println!("{stats:?}");
        }
        Command::CleanupStream { max_age_seconds } => {
            let deleted = processor.cleanup_old_messages(max_age_seconds).await?;
            println!("{deleted}");
        }
    }

    Ok(())
}

/// Point d'entrée principal du worker
///
/// Le programme suit ces étapes :
/// 1. Configuration du système de logging
/// 2. Chargement de la configuration depuis les variables d'environnement
/// 3. Initialisation du processeur de tâches
/// 4. Démarrage de la boucle de traitement des tâches
/// 5. Gestion gracieuse de l'arrêt via signal Ctrl+C
///
/// # Variables d'environnement
/// Voir `WorkerConfig::from_env()` pour la liste des variables requises.
///
/// # Gestion des signaux
/// Le programme répond au signal SIGINT (Ctrl+C) pour un arrêt propre.
///
/// # Logging
/// Utilise `tracing` avec filtrage configurable via `RUST_LOG` ou défaut `neuro_worker=info`.
fn main() -> Result<()> {
    // Pile des threads worker élargie à 16 Mo. Le crawl `spider` + le parsing
    // HTML récursif sur des DOM profonds (gros sites de distribution / SPA)
    // débordaient la pile tokio par défaut (~2 Mo) → « tokio-rt-worker
    // overflowed its stack » qui ABORTAIT tout le process worker sur une seule
    // page pathologique. 16 Mo couvre les profondeurs réelles.
    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .thread_stack_size(16 * 1024 * 1024)
        .build()?;
    rt.block_on(async_main())
}

async fn async_main() -> Result<()> {
    // Charge le .env du repo racine si présent. Permet `cargo run -p neuro-worker`
    // depuis la racine sans `source .env` préalable.
    // `.ok()` car le .env est optionnel — le worker peut tourner uniquement
    // sur les env vars exportées en prod (Docker, systemd, etc.).
    let _ = dotenvy::dotenv();

    // Configuration du système de logging
    tracing_subscriber::registry()
        .with(
            // Filtrage des logs via variable d'environnement ou valeur par défaut
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "neuro_worker=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    #[cfg(feature = "admin-cli")]
    {
        let cli = Cli::parse();
        if let Some(cmd) = cli.command {
            return run_admin_command(cmd).await;
        }
    }

    info!("🚀 Démarrage du worker Neuro Leads");

    // Chargement de la configuration
    let config = WorkerConfig::from_env()
        .context("Échec du chargement de la configuration")?;

    info!(
        "✅ Configuration chargée - tentatives max: {}",
        config.max_delivery_attempts
    );

    // Initialisation du processeur de tâches
    let processor = Arc::new(JobProcessor::new(config).await?);

    info!("🔄 Worker initialisé avec succès");

    // Canal pour signaler l'arrêt propre
    let (shutdown_tx, mut shutdown_rx) = oneshot::channel();
    let (solar_shutdown_tx, mut solar_shutdown_rx) = oneshot::channel();

    // Clone pour la tâche asynchrone
    let processor_clone = processor.clone();
    let solar_processor = processor.clone();

    // Boucle dédiée au stream Solar batch (`neuro:solar:estimate`). Consumer
    // group distinct (`neuro-solar-workers`) → indépendante de la boucle leads.
    let solar_handle = tokio::spawn(async move {
        info!("☀️  Boucle Solar batch démarrée");
        loop {
            tokio::select! {
                result = solar_processor.process_next_solar_job() => {
                    if let Err(e) = result {
                        error!("❌ Erreur traitement Solar batch: {}", e);
                        tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
                    }
                }
                _ = &mut solar_shutdown_rx => {
                    info!("🛑 Signal d'arrêt reçu — arrêt boucle Solar");
                    break;
                }
            }
        }
        info!("☀️  Boucle Solar batch arrêtée proprement");
    });

    // Lancement de la boucle de traitement des tâches dans une tâche séparée
    let processor_handle = tokio::spawn(async move {
        info!("📋 Boucle de traitement des tâches démarrée");

        loop {
            tokio::select! {
                // Traitement normal d'une tâche
                result = processor_clone.process_next_job() => {
                    match result {
                        Ok(()) => {
                            // Traitement réussi, continuer
                        }
                        Err(e) => {
                            error!("❌ Erreur de traitement de tâche: {}", e);
                            // Pause avant retry pour éviter la surcharge
                            tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
                        }
                    }
                }
                // Signal d'arrêt reçu
                _ = &mut shutdown_rx => {
                    info!("🛑 Signal d'arrêt reçu - arrêt propre du processeur");
                    break;
                }
            }
        }

        info!("📋 Processeur de tâches arrêté proprement");
    });

    info!("🎯 Worker opérationnel. Appuyez sur Ctrl+C pour arrêter.");

    // Attente du signal d'arrêt
    match signal::ctrl_c().await {
        Ok(()) => {
            info!("🛑 Signal d'arrêt reçu, arrêt du worker...");
        }
        Err(e) => {
            warn!("⚠️ Erreur lors de l'attente du signal d'arrêt: {}", e);
        }
    }

    // Signal d'arrêt aux deux processeurs (leads + solar)
    let _ = shutdown_tx.send(());
    let _ = solar_shutdown_tx.send(());

    // Attendre que les processeurs terminent proprement
    if let Err(e) = processor_handle.await {
        error!("❌ Erreur lors de l'arrêt du processeur: {}", e);
    }
    if let Err(e) = solar_handle.await {
        error!("❌ Erreur lors de l'arrêt de la boucle Solar: {}", e);
    }

    // Nettoyage des connexions
    info!("🧹 Nettoyage des connexions...");

    // Forcer la fermeture des connexions en abandonnant les Arcs
    // Les connexions seront automatiquement fermées lors du drop
    drop(processor);

    info!("👋 Worker arrêté proprement avec nettoyage complet");

    Ok(())
}
