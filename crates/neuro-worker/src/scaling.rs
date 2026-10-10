//! Module de mise à l'échelle horizontale des workers
//!
//! Ce module fournit les outils pour coordonner plusieurs instances de workers
//! en utilisant Redis comme système de coordination et de communication.

/// Support de mise à l'échelle horizontale des workers
/// Utilise Redis pour coordonner plusieurs instances de workers
pub mod worker_scaling {
    use redis::AsyncCommands;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    /// Coordinateur de workers pour la mise à l'échelle
    ///
    /// Ce struct gère l'enregistrement, la coordination et la surveillance
    /// de plusieurs instances de workers utilisant Redis comme backend.
    ///
    /// Principales fonctionnalités :
    /// - Enregistrement automatique des workers avec heartbeat
    /// - Répartition atomique des tâches entre workers
    /// - Statistiques de surveillance du pool de workers
    /// - Gestion des files d'attente distribuées
    #[derive(Debug)]
    pub struct WorkerCoordinator {
        /// Identifiant unique du worker (timestamp-based)
        worker_id: String,
        /// Connexion Redis multiplexée
        redis_conn: redis::aio::MultiplexedConnection,
    }

    impl WorkerCoordinator {
        /// Crée un nouveau coordinateur de worker
        ///
        /// Génère un ID unique basé sur le timestamp actuel et établit
        /// la connexion Redis pour la coordination.
        ///
        /// # Arguments
        /// * `redis_url` - URL de connexion à Redis
        ///
        /// # Erreurs
        /// Retourne une erreur si la connexion Redis échoue
        ///
        /// # Exemple
        /// ```rust
        /// use neuro_worker::scaling::worker_scaling::WorkerCoordinator;
        ///
        /// let coordinator = WorkerCoordinator::new("redis://localhost:6379").await?;
        /// ```
        pub async fn new(
            redis_url: &str,
        ) -> anyhow::Result<Self> {
            let client = redis::Client::open(redis_url)?;
            let redis_conn = client.get_multiplexed_async_connection().await?;

            let worker_id = format!(
                "worker-{}",
                SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .unwrap()
                    .as_millis()
            );

            Ok(Self {
                worker_id,
                redis_conn,
            })
        }

        /// Enregistre ce worker dans le pool actif
        ///
        /// Crée une clé Redis avec TTL pour indiquer que ce worker est actif.
        /// Cette clé expire automatiquement si le worker ne fait plus de heartbeat.
        ///
        /// # Erreurs
        /// Retourne une erreur si l'opération Redis échoue
        pub async fn register(&mut self) -> anyhow::Result<()> {
            let key = format!("workers:active:{}", self.worker_id);
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_secs();

            redis::cmd("SETEX")
                .arg(&key)
                .arg(60) // TTL de 60 secondes
                .arg(now.to_string())
                .query_async(&mut self.redis_conn)
                .await?;

            tracing::info!("Worker {} enregistré", self.worker_id);
            Ok(())
        }

        /// Rafraîchit le heartbeat du worker
        ///
        /// Alias pour `register()` - maintient le worker actif dans le pool.
        ///
        /// # Erreurs
        /// Retourne une erreur si l'opération Redis échoue
        pub async fn heartbeat(&mut self) -> anyhow::Result<()> {
            self.register().await
        }

        /// Obtient le nombre de workers actifs
        ///
        /// Compte les clés Redis correspondant au pattern des workers actifs.
        ///
        /// # Retourne
        /// Le nombre de workers actuellement actifs
        ///
        /// # Erreurs
        /// Retourne une erreur si l'opération Redis échoue
        pub async fn get_worker_count(&mut self) -> anyhow::Result<usize> {
            let pattern = "workers:active:*";
            let keys: Vec<String> = redis::cmd("KEYS")
                .arg(pattern)
                .query_async(&mut self.redis_conn)
                .await?;
            Ok(keys.len())
        }

        /// Revendique des tâches depuis la file d'attente
        ///
        /// Utilise des opérations Redis atomiques (RPOP) pour éviter les conflits
        /// entre workers concurrents. Revendique jusqu'à `batch_size` tâches.
        ///
        /// # Arguments
        /// * `batch_size` - Nombre maximum de tâches à revendiquer
        ///
        /// # Retourne
        /// Liste des tâches revendiquées (sérialisées en JSON)
        ///
        /// # Erreurs
        /// Retourne une erreur si l'opération Redis échoue
        pub async fn claim_jobs(&mut self, batch_size: usize) -> anyhow::Result<Vec<String>> {
            let mut jobs = Vec::new();

            for _ in 0..batch_size {
                // Opération atomique RPOP pour revendiquer une tâche
                let job: Option<String> = redis::cmd("RPOP")
                    .arg("search:jobs")
                    .query_async(&mut self.redis_conn)
                    .await?;

                if let Some(job) = job {
                    jobs.push(job);
                } else {
                    break; // Plus de tâches disponibles
                }
            }

            if !jobs.is_empty() {
                tracing::info!(
                    "Worker {} a revendiqué {} tâches",
                    self.worker_id,
                    jobs.len()
                );
            }

            Ok(jobs)
        }

        /// Obtient les statistiques du worker
        ///
        /// Récupère diverses métriques sur l'état du système :
        /// - Nombre de workers actifs
        /// - Nombre de tâches en attente
        /// - Nombre de tâches mortes (échec définitif)
        ///
        /// # Retourne
        /// Structure `WorkerStats` avec les statistiques actuelles
        pub async fn get_stats(&mut self) -> WorkerStats {
            let worker_count = self.get_worker_count().await.unwrap_or(0);

            let pending_jobs: i64 = redis::cmd("LLEN")
                .arg("search:jobs")
                .query_async(&mut self.redis_conn)
                .await
                .unwrap_or(0);

            let dead_jobs: i64 = redis::cmd("LLEN")
                .arg("search:jobs:dead")
                .query_async(&mut self.redis_conn)
                .await
                .unwrap_or(0);

            WorkerStats {
                worker_id: self.worker_id.clone(),
                worker_count,
                pending_jobs,
                dead_jobs,
            }
        }
    }

    /// Statistiques du worker et du système
    ///
    /// Contient les métriques de surveillance pour un worker
    /// et l'état général du système de traitement.
    #[derive(Debug)]
    pub struct WorkerStats {
        /// ID du worker rapportant les statistiques
        pub worker_id: String,
        /// Nombre total de workers actifs
        pub worker_count: usize,
        /// Nombre de tâches en attente de traitement
        pub pending_jobs: i64,
        /// Nombre de tâches ayant échoué définitivement
        pub dead_jobs: i64,
    }
}
