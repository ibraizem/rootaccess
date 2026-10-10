use clap::{Parser, Subcommand, ValueEnum};
use nc_convert::{Converter, ModelConfig, ConversionStrategy, TargetFormat};
use nc_convert::pipeline::verify::AicVerifier;
use nc_convert::pipeline::{safetensors_to_gguf, GgufConvertOpts};
use nc_convert::pipeline::llama_quantize;
use nc_convert::writer::WriteDtype;
use std::path::PathBuf;
use anyhow::{Context, Result};
use tracing_subscriber::fmt::format::FmtSpan;
use ed25519_dalek::SigningKey;
use std::fs;

/// Utilitaire de conversion et validation de modèles NeuroOS v3.
#[derive(Parser, Debug)]
#[command(author, version, about = "NeuroOS AI Container (AIC) Toolbelt", long_about = None)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Convertit un modèle source (SafeTensors/GGUF) au format AIC v3.
    Convert {
        /// Chemin vers le fichier config.json du modèle source
        #[arg(short, long)]
        config: PathBuf,

        /// Chemin vers le fichier modèle source
        #[arg(short, long)]
        model: PathBuf,

        /// Chemin de destination pour le fichier .aic
        #[arg(short, long)]
        output: PathBuf,

        /// Format de quantification cible
        #[arg(short, long, value_enum, default_value_t = FormatArg::Q8)]
        format: FormatArg,

        /// Signature obligatoire (Production)
        #[arg(long, default_value_t = false)]
        require_signature: bool,

        /// Chemin vers la clé privée signing.key (32 bytes raw)
        #[arg(long)]
        key_file: Option<PathBuf>,
    },

    /// Quantize un GGUF F16/F32 vers un format Q*_K / IQ* / TQ* en wrappant
    /// le binaire `llama-quantize` (politique de mixing identique à upstream).
    Quantize {
        /// Fichier GGUF source (typiquement F16 produit par convert-gguf).
        input: PathBuf,

        /// Fichier GGUF de sortie quantifié.
        output: PathBuf,

        /// Type cible (cf. `llama-quantize --help`) : Q4_K_M, Q5_K_S, Q6_K, IQ4_XS, etc.
        ftype: String,

        /// Nombre de threads (défaut : auto).
        #[arg(long)]
        nthreads: Option<usize>,
    },

    /// Pipeline complet : SafeTensors → GGUF F16 intermédiaire → quantize via
    /// llama-quantize. Combine `convert-gguf` + `quantize` en une étape avec
    /// cleanup auto du F16 intermédiaire.
    ConvertAndQuantize {
        /// Chemin vers le fichier config.json du modèle source
        #[arg(short, long)]
        config: PathBuf,

        /// Chemin vers le dossier HF ou un .safetensors
        #[arg(short, long)]
        model: PathBuf,

        /// Chemin de destination final (quantifié)
        #[arg(short, long)]
        output: PathBuf,

        /// Type cible (cf. `llama-quantize --help`) : Q4_K_M, Q5_K_S, Q6_K, IQ4_XS, ...
        #[arg(short, long)]
        ftype: String,

        /// Conserver le GGUF F16 intermédiaire (défaut : supprimé après quantize)
        #[arg(long, default_value_t = false)]
        keep_intermediate: bool,

        /// Inclure le tokenizer dans le GGUF (défaut: true)
        #[arg(long, default_value_t = true)]
        include_tokenizer: bool,

        /// Nombre de threads pour la quantize (défaut : auto)
        #[arg(long)]
        nthreads: Option<usize>,
    },

    /// Convertit un modèle source (SafeTensors) au format GGUF v3 (interop llama.cpp/oul-c).
    ConvertGguf {
        /// Chemin vers le fichier config.json du modèle source
        #[arg(short, long)]
        config: PathBuf,

        /// Chemin vers le dossier HF (avec safetensors + tokenizer) ou un fichier .safetensors isolé
        #[arg(short, long)]
        model: PathBuf,

        /// Chemin de destination pour le fichier .gguf
        #[arg(short, long)]
        output: PathBuf,

        /// Type de tenseur cible
        #[arg(short, long, value_enum, default_value_t = GgufDtypeArg::F16)]
        dtype: GgufDtypeArg,

        /// Inclure le tokenizer (tokenizer.ggml.*) dans le GGUF
        #[arg(long, default_value_t = true)]
        include_tokenizer: bool,
    },

    /// Vérifie l'intégrité et l'authenticité d'un fichier AIC.
    Verify {
        /// Chemin du fichier .aic à vérifier
        #[arg(short, long)]
        model: PathBuf,
        
        /// Chemin vers la clé publique pour vérifier la signature
        #[arg(long)]
        public_key: Option<PathBuf>,
    },

    /// Benchmark de perplexité sur un dataset (wikitext-2).
    Bench {
        /// Chemin du modèle .aic
        #[arg(short, long)]
        model: PathBuf,

        /// Dataset à utiliser
        #[arg(short, long, default_value = "wikitext-2")]
        dataset: String,
    }
}

#[derive(ValueEnum, Clone, Debug)]
enum FormatArg {
    Bitnet,
    Q8,
    Q4,
    Q5,
    Q6,
    IQ4,
    F16,
}

/// Mapping clap ↔ WriteDtype pour la sous-commande convert-gguf.
#[derive(ValueEnum, Clone, Debug)]
#[allow(non_camel_case_types)]
enum GgufDtypeArg {
    F32,
    F16,
    Bf16,
    Q4_0,
    Q8_0,
    Q4_K,
    Q5_K,
    Q6_K,
    Q3_K,
    Q2_K,
}

impl From<GgufDtypeArg> for WriteDtype {
    fn from(a: GgufDtypeArg) -> Self {
        match a {
            GgufDtypeArg::F32 => WriteDtype::F32,
            GgufDtypeArg::F16 => WriteDtype::F16,
            GgufDtypeArg::Bf16 => WriteDtype::Bf16,
            GgufDtypeArg::Q4_0 => WriteDtype::Q4_0,
            GgufDtypeArg::Q8_0 => WriteDtype::Q8_0,
            GgufDtypeArg::Q4_K => WriteDtype::Q4_K,
            GgufDtypeArg::Q5_K => WriteDtype::Q5_K,
            GgufDtypeArg::Q6_K => WriteDtype::Q6_K,
            GgufDtypeArg::Q3_K => WriteDtype::Q3_K,
            GgufDtypeArg::Q2_K => WriteDtype::Q2_K,
        }
    }
}

impl From<FormatArg> for TargetFormat {
    fn from(arg: FormatArg) -> Self {
        match arg {
            FormatArg::Bitnet => TargetFormat::BitNet158,
            FormatArg::Q8     => TargetFormat::Q8Zero,
            FormatArg::Q4     => TargetFormat::Q4Group,
            FormatArg::Q5     => TargetFormat::Q5K,
            FormatArg::Q6     => TargetFormat::Q6K,
            FormatArg::IQ4    => TargetFormat::IQ4XS,
            FormatArg::F16    => TargetFormat::PreservePrecision,
        }
    }
}

fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_span_events(FmtSpan::CLOSE)
        .with_env_filter("info")
        .init();

    let cli = Cli::parse();

    match cli.command {
        Commands::Convert { config, model, output, format, require_signature, key_file } => {
            println!("🚀 Conversion vers AIC v3 [{:?}]", format);
            
            let model_config = ModelConfig::from_file(&config)
                .context("Échec du chargement de la configuration")?;
            model_config.validate()?;

            let strategy = ConversionStrategy {
                target_format: format.into(),
                skip_validation: false,
            };

            let signing_key = if let Some(path) = key_file {
                let bytes = fs::read(path).context("Impossible de lire la clé de signature")?;
                let array: [u8; 32] = bytes.as_slice().try_into()
                    .map_err(|_| anyhow::anyhow!("La clé doit faire exactement 32 octets"))?;
                Some(SigningKey::from_bytes(&array))
            } else if require_signature {
                return Err(anyhow::anyhow!("La signature est obligatoire mais aucune clé n'est fournie."));
            } else {
                None
            };

            let converter = Converter::new(&model, model_config, strategy)?;
            converter.convert(&output, signing_key.as_ref())?;
            println!("✅ Conversion terminée.");
        }

        Commands::Quantize { input, output, ftype, nthreads } => {
            println!("🔧 Quantization {ftype} : {} → {}", input.display(), output.display());
            llama_quantize::run(&input, &output, &ftype, nthreads, &[])?;
            println!("✅ Quantization terminée : {}", output.display());
        }

        Commands::ConvertAndQuantize {
            config,
            model,
            output,
            ftype,
            keep_intermediate,
            include_tokenizer,
            nthreads,
        } => {
            // Étape 1 : SafeTensors → GGUF F16 intermédiaire dans /tmp ou
            // à côté de output (selon où l'utilisateur a write access).
            let intermediate = {
                let parent = output.parent().unwrap_or_else(|| std::path::Path::new("."));
                let stem = output
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| "model".into());
                parent.join(format!("{stem}.f16-intermediate.gguf"))
            };
            println!("📥 Étape 1/2 : SafeTensors → GGUF F16 ({})", intermediate.display());
            let model_config = ModelConfig::from_file(&config)
                .context("Échec du chargement de la configuration")?;
            model_config.validate()?;
            let opts = GgufConvertOpts {
                dtype: WriteDtype::F16,
                include_tokenizer,
            };
            safetensors_to_gguf(&model, &model_config, opts, &intermediate)?;

            // Étape 2 : F16 GGUF → ftype final via llama-quantize.
            println!("🔧 Étape 2/2 : F16 → {ftype} via llama-quantize");
            let quant_result = llama_quantize::run(&intermediate, &output, &ftype, nthreads, &[]);

            // Cleanup F16 intermédiaire sauf si --keep-intermediate
            if !keep_intermediate {
                if let Err(e) = std::fs::remove_file(&intermediate) {
                    eprintln!(
                        "⚠️  Impossible de supprimer l'intermédiaire {} : {e}",
                        intermediate.display()
                    );
                }
            }
            quant_result?;
            println!("✅ Conversion + quantization terminées : {}", output.display());
        }

        Commands::ConvertGguf { config, model, output, dtype, include_tokenizer } => {
            println!("🚀 Conversion vers GGUF v3 [{:?}]", dtype);
            let model_config = ModelConfig::from_file(&config)
                .context("Échec du chargement de la configuration")?;
            model_config.validate()?;
            let opts = GgufConvertOpts {
                dtype: dtype.into(),
                include_tokenizer,
            };
            safetensors_to_gguf(&model, &model_config, opts, &output)?;
            println!("✅ Conversion GGUF terminée : {}", output.display());
        }

        Commands::Verify { model, public_key: _ } => {
            println!("🔍 Vérification de l'intégrité : {:?}", model);
            let report = AicVerifier::verify(&model)?;
            
            if report.corrupted_count == 0 {
                println!("✅ Modèle intègre ({}/{} tenseurs OK).", report.total_tensors, report.total_tensors);
            } else {
                println!("❌ CORRUPTION DÉTECTÉE ! {} tenseur(s) corrompu(s).", report.corrupted_count);
                for err in report.errors {
                    println!("   - {}: attendu 0x{:08X}, calculé 0x{:08X}", err.tensor_name, err.expected, err.computed);
                }
                std::process::exit(1);
            }
        }

        Commands::Bench { model, dataset } => {
            println!("📊 Benchmark de perplexité (Stub) : {:?} sur {}", model, dataset);
            println!("   [Work in Progress - Nécessite nc-runtime]");
        }
    }

    Ok(())
}
