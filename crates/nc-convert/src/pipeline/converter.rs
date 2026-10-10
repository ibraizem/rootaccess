use crate::models::{ConversionPlan, ConversionStrategy, ModelConfig, QuantizationTarget};
use crate::reader::{ModelReader, SafetensorsReader};
use crate::writer::AicWriter;
use crate::error::{ConvertError, ConvertResult};
use indicatif::{ProgressBar, ProgressStyle};
use nc_common::format::TensorType;
use nc_quant_ffi::{quantize, quantize_row, GgmlType, QuantError};
use std::time::Instant;
use crossbeam_channel::{bounded, Receiver, Sender};
use std::thread;
use ed25519_dalek::SigningKey;

/// Adapte une [`QuantError`] FFI en [`ConvertError`] pipeline.
fn quant_err(e: QuantError) -> ConvertError {
    ConvertError::QuantizationFailed { reason: e.to_string() }
}

/// Orchestrateur principal du pipeline de conversion.
/// Gère le flux de données entre le lecteur source, les algorithmes de quantification et l'écrivain AIC.
pub struct Converter {
    reader: Box<dyn ModelReader>,
    _config: ModelConfig,
    plan: ConversionPlan,
    _strategy: ConversionStrategy,
    /// Callback optionnel pour notifier la progression à une UI ou un service externe.
    pub on_progress: Option<Box<dyn Fn(String, f32) + Send + Sync>>,
}

impl Converter {
    /// Initialise un nouveau convertisseur avec détection automatique du format source.
    pub fn new(
        model_path: &std::path::Path,
        config: ModelConfig,
        strategy: ConversionStrategy,
    ) -> ConvertResult<Self> {
        // Si on reçoit un dossier, on bascule sur le ShardedSafetensorsReader
        // (cas HuggingFace : config.json + tokenizer + model-*.safetensors).
        let reader: Box<dyn ModelReader> = if model_path.is_dir() {
            Box::new(crate::reader::ShardedSafetensorsReader::from_dir(model_path)?)
        } else {
            let ext = model_path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase();
            match ext.as_str() {
                "safetensors" => Box::new(SafetensorsReader::from_path(model_path)?),
                "gguf" => Box::new(crate::reader::GgufReader::from_path(model_path)?),
                _ => {
                    return Err(crate::error::ConvertError::UnsupportedFormat {
                        format: format!("Format inconnu (.{})", ext),
                    });
                }
            }
        };

        let tensor_names = reader.tensor_names()?;
        
        // Construction du plan de routage (quelles couches quantifier et comment)
        let plan = ConversionPlan::new(&config, &strategy, &tensor_names)?;

        Ok(Self {
            reader,
            _config: config,
            plan,
            _strategy: strategy,
            on_progress: None,
        })
    }

    /// Exécute le pipeline complet de conversion (Parallel SOTA V11.1).
    pub fn convert(&self, output_path: &std::path::Path, signing_key: Option<&SigningKey>) -> ConvertResult<()> {
        let start = Instant::now();
        
        let tensor_names = self.reader.tensor_names()?;
        let mut writer = AicWriter::create(output_path, tensor_names.len())?;
        writer.set_topology(&self._config);
        writer.detect_features(&tensor_names);
        writer.start()?; // Initialisation du Header et hachage initial v3
        let total_tensors = tensor_names.len();

        // 1. Préparation des métadonnées (Neuro + Source)
        let mut metadata_obj = serde_json::json!({
            "neuro_config": self._config,
            "architectures": self._config.architectures,
            "conversion_info": {
                "timestamp": Instant::now().elapsed().as_secs(),
                "engine": "NeuroOS-Convert-Parallel V11.1"
            }
        });

        if let Ok(source_meta) = self.reader.get_metadata() {
            if let Some(obj) = metadata_obj.as_object_mut() {
                if let Some(source_obj) = source_meta.as_object() {
                    for (k, v) in source_obj {
                        obj.insert(k.clone(), v.clone());
                    }
                }
            }
        }
        
        let metadata_json = serde_json::to_vec_pretty(&metadata_obj)
            .map_err(|e| crate::error::ConvertError::Internal(format!("Échec de sérialisation des métadonnées : {}", e)))?;

        // 2. Mise en place du pipeline asynchrone avec Backpressure.
        // Le channel porte Result<QuantizedTensor, ConvertError> pour que les
        // échecs de quantification soient PROPAGÉS au writer thread (avant on
        // les masquait avec .unwrap_or_default() → fichiers AIC corrompus en
        // silence).
        let (tx, rx): (
            Sender<Result<QuantizedTensor, ConvertError>>,
            Receiver<Result<QuantizedTensor, ConvertError>>,
        ) = bounded(4);

        // 2. Thread d'écriture dédié (I/O Bound)
        let signing_key_clone = signing_key.cloned();
        let writer_handle = thread::spawn(move || -> ConvertResult<()> {
            for q_tensor_result in rx {
                let q_tensor = q_tensor_result?;
                writer.add_tensor(&q_tensor.name, &q_tensor.shape, q_tensor.dtype, &q_tensor.data, q_tensor.checksum)?;
            }
            writer.finalize(Some(&metadata_json), signing_key_clone.as_ref())?;
            Ok(())
        });

        // 4. Pool de threads dédié pour la quantification (CPU Bound).
        // Stack étendue à 16 MB par worker : indispensable pour les modèles MoE
        // (ex. LiquidAI / Qwen3-MoE) où chaque tenseur expert peut faire 14+ MB
        // de Vec<f32>, et où l'imbrication par_iter_mut interne empile des
        // frames qui dépassent la stack par défaut (2 MB).
        let pool = rayon::ThreadPoolBuilder::new()
            .num_threads((num_cpus::get() - 1).max(1))
            .stack_size(16 * 1024 * 1024)
            .build()
            .map_err(|e| crate::error::ConvertError::Internal(format!("Échec de création du pool Rayon: {}", e)))?;

        // 5. Orchestration de la lecture
        let pb = ProgressBar::new(total_tensors as u64);
        pb.set_style(ProgressStyle::default_bar()
            .template("{spinner:.green} [{elapsed_precise}] [{bar:40.cyan/blue}] {pos}/{len} ({eta}) {msg}")
            .unwrap());

        for name in tensor_names.iter() {
            let name_clone = name.clone();
            let target = self.plan.get_target(name);
            let shape = self.reader.tensor_shape(name)?;
            
            pb.set_message(format!("Traitement de {}", name));
            
            // Scope de mémoire restreint pour éviter OOM
            let data_f32 = self.reader.load_tensor_f32(name)?;
            let tx_clone = tx.clone();

            pool.spawn(move || {
                // Quantification déléguée à nc-quant-ffi pour tous les schemes
                // GGML standard (Q*_K, IQ4_XS, Q8_0). Source de vérité bit-exact
                // avec llama.cpp/oul-c — c'est la lib C ggml-base linkée.
                // BitNet 1.58 reste pur Rust (pas dans ggml upstream).
                let result: Result<(Vec<u8>, TensorType), ConvertError> = match target {
                    QuantizationTarget::PrecisionF16 => {
                        let data_f16: Vec<half::f16> = data_f32.iter().map(|&x| half::f16::from_f32(x)).collect();
                        Ok((bytemuck::cast_slice(&data_f16).to_vec(), TensorType::F16))
                    },
                    QuantizationTarget::Q4Group => quantize(GgmlType::Q4K, &data_f32, None)
                        .map(|b| (b, TensorType::Q4K))
                        .map_err(quant_err),
                    QuantizationTarget::Q5K => quantize(GgmlType::Q5K, &data_f32, None)
                        .map(|b| (b, TensorType::Q5K))
                        .map_err(quant_err),
                    QuantizationTarget::Q6K => quantize(GgmlType::Q6K, &data_f32, None)
                        .map(|b| (b, TensorType::Q6K))
                        .map_err(quant_err),
                    QuantizationTarget::Q3K => quantize(GgmlType::Q3K, &data_f32, None)
                        .map(|b| (b, TensorType::Q3K))
                        .map_err(quant_err),
                    QuantizationTarget::Q2K => quantize(GgmlType::Q2K, &data_f32, None)
                        .map(|b| (b, TensorType::Q2K))
                        .map_err(quant_err),
                    QuantizationTarget::IQ4XS => quantize(GgmlType::Iq4Xs, &data_f32, None)
                        .map(|b| (b, TensorType::IQ4XS))
                        .map_err(quant_err),
                    QuantizationTarget::Q8Zero => quantize_row(GgmlType::Q8_0, &data_f32)
                        .map(|b| (b, TensorType::Q80))
                        .map_err(quant_err),
                    QuantizationTarget::BitNet158 => crate::quant::BitNetPacker::quantize(&data_f32)
                        .map(|(packed, beta)| {
                            let mut data = Vec::with_capacity(4 + packed.len());
                            data.extend_from_slice(&beta.to_le_bytes());
                            data.extend_from_slice(&packed);
                            (data, TensorType::BitNet158)
                        }),
                };

                let q_tensor = result.map(|(data, dtype)| {
                    let checksum = crc32fast::hash(&data);
                    QuantizedTensor {
                        name: name_clone,
                        shape,
                        dtype,
                        data,
                        checksum,
                    }
                });

                // Ignore l'erreur du send : si le writer thread a déjà panic
                // ou drop le receiver, on n'a plus personne à qui parler.
                let _ = tx_clone.send(q_tensor);
            });

            pb.inc(1);
        }

        drop(tx);
        writer_handle.join().map_err(|_| crate::error::ConvertError::Internal("Panique dans le thread d'écriture".to_string()))??;

        pb.finish_with_message(format!("Conversion SOTA V11.2 terminée avec succès en {:.2}s", start.elapsed().as_secs_f32()));
        Ok(())
    }
}

struct QuantizedTensor {
    name: String,
    shape: Vec<u64>,
    dtype: TensorType,
    data: Vec<u8>,
    checksum: u32,
}
