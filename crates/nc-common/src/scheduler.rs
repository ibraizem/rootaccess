// Suppression de l'import obsolète PhysicalBlockIndex

/// Représente les différents états d'une séquence de tokens dans le scheduler.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SequenceState {
    /// En attente de ressources CPU/GPU.
    Waiting,
    /// En cours de traitement actif (Inférence).
    Running,
    /// Traitement terminé (EOS détecté ou limite atteinte).
    Done,
    /// Suspendue temporairement pour libérer de la mémoire (Swap-out).
    Preempted,
}

/// Structure fondamentale représentant une requête d'inférence unique.
pub struct Sequence {
    /// Identifiant unique de la séquence.
    pub id: u64,
    /// Tokens initiaux fournis par l'utilisateur.
    pub prompt_tokens: Vec<u32>,
    /// Tokens générés par le modèle au fil du temps.
    pub generated_tokens: Vec<u32>,
    /// État actuel de progression.
    pub state: SequenceState,
    /// Table de correspondance vers les blocs de mémoire physique (PagedAttention).
    pub block_table: Vec<usize>,
}

impl Sequence {
    /// Crée une nouvelle séquence à partir d'un prompt.
    pub fn new(id: u64, prompt_tokens: Vec<u32>) -> Self {
        Self {
            id,
            prompt_tokens,
            generated_tokens: Vec::new(),
            state: SequenceState::Waiting,
            block_table: Vec::new(),
        }
    }

    /// Retourne la longueur totale de la séquence (Prompt + Générés).
    pub fn get_len(&self) -> usize {
        self.prompt_tokens.len() + self.generated_tokens.len()
    }

    /// Concatène et retourne tous les IDs de tokens (Prompt + Générés).
    /// **NOTE** : Cette opération peut être coûteuse sur de très longues séquences.
    pub fn get_token_ids(&self) -> Vec<u32> {
        let mut ids = self.prompt_tokens.clone();
        ids.extend(&self.generated_tokens);
        ids
    }

    /// Marque la séquence comme terminée.
    pub fn mark_done(&mut self) {
        self.state = SequenceState::Done;
    }
}

/// Groupe de séquences liées (ex: Beam Search ou requêtes par lots).
pub struct SequenceGroup {
    /// Identifiant unique du groupe.
    pub id: u64,
    /// Liste des séquences appartenant au groupe.
    pub sequences: Vec<Sequence>,
    /// Moment de réception de la requête (pour calcul de latence/priorité).
    pub arrival_time: std::time::Instant,
}

impl SequenceGroup {
    /// Initialise un nouveau groupe avec une séquence maîtresse.
    pub fn new(id: u64, prompt_tokens: Vec<u32>) -> Self {
        Self {
            id,
            sequences: vec![Sequence::new(id, prompt_tokens)],
            arrival_time: std::time::Instant::now(),
        }
    }

    /// Vérifie si toutes les séquences du groupe ont terminé leur exécution.
    pub fn is_done(&self) -> bool {
        self.sequences
            .iter()
            .all(|s| s.state == SequenceState::Done)
    }
}

/// Structure de données optimisée transmise au Kernel pour exécution parallèle.
pub struct Batch {
    /// Buffer plat contenant tous les tokens à traiter dans ce cycle.
    pub token_ids: Vec<u32>,
    /// Indices de position dans la séquence (RoPE/Positional Encoding).
    pub position_ids: Vec<u32>,
    /// Mapping des slots mémoire vers le KV-cache physique.
    pub slot_mapping: Vec<usize>,
    /// IDs des séquences incluses dans le lot.
    pub seq_ids: Vec<u64>,
    /// Longueurs individuelles de chaque séquence active.
    pub seq_lens: Vec<usize>,
}

impl Batch {
    /// Vérifie si le lot est vide (aucune séquence à traiter).
    pub fn is_empty(&self) -> bool {
        self.seq_ids.is_empty()
    }
}
