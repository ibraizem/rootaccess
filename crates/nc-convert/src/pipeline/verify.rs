use nc_common::loader::MmapBackend;
use anyhow::{Result, Context, anyhow};
use indicatif::{ProgressBar, ProgressStyle};
use std::path::Path;
use rayon::prelude::*;
use std::sync::{Arc, Mutex};

/// Service de vérification d'intégrité pour les modèles AIC.
pub struct AicVerifier;

impl AicVerifier {
    /// Parcourt l'intégralité d'un fichier AIC et vérifie les checksums CRC32.
    pub fn verify<P: AsRef<Path>>(path: P) -> Result<VerifyReport> {
        let path_ref = path.as_ref();
        
        let backend = MmapBackend::open(path_ref)
            .context("Échec de chargement du modèle pour vérification")?;
        
        let tensor_names: Vec<String> = backend.tensor_names().cloned().collect();
        let total_tensors = tensor_names.len();
        
        let pb = ProgressBar::new(total_tensors as u64);
        pb.set_style(ProgressStyle::default_bar()
            .template("{spinner:.green} [{elapsed_precise}] [{bar:40.cyan/blue}] {pos}/{len} ({eta}) {msg}")
            .unwrap());
        
        let corrupted_tensors = Arc::new(Mutex::new(Vec::new()));
        
        tensor_names.into_par_iter().for_each(|name| {
            pb.set_message(format!("Vérification: {}", name));
            
            if let Some(data) = backend.get_tensor_data(&name) {
                let computed = crc32fast::hash(data);
                if let Some(entry) = backend.get_tensor_entry(&name) {
                    if computed != entry.checksum {
                        let mut errors = corrupted_tensors.lock().unwrap();
                        errors.push(VerifyError {
                            tensor_name: name.clone(),
                            expected: entry.checksum,
                            computed,
                        });
                    }
                }
            } else {
                let mut errors = corrupted_tensors.lock().unwrap();
                errors.push(VerifyError {
                    tensor_name: name.clone(),
                    expected: 0, 
                    computed: 0,
                });
            }
            pb.inc(1);
        });
        
        pb.finish_with_message("Vérification terminée.");
        
        // Extraction sécurisée des résultats
        let errors = Arc::try_unwrap(corrupted_tensors)
            .map_err(|_| anyhow!("Échec de la récupération des erreurs (Arc lock)"))?
            .into_inner()
            .map_err(|_| anyhow!("Échec de la récupération des erreurs (Mutex poison)"))?;
        
        Ok(VerifyReport {
            total_tensors,
            corrupted_count: errors.len(),
            errors,
            model_path: path_ref.to_string_lossy().into_owned(),
        })
    }
}

#[derive(Debug)]
pub struct VerifyReport {
    pub total_tensors: usize,
    pub corrupted_count: usize,
    pub errors: Vec<VerifyError>,
    pub model_path: String,
}

#[derive(Debug)]
pub struct VerifyError {
    pub tensor_name: String,
    pub expected: u32,
    pub computed: u32,
}
