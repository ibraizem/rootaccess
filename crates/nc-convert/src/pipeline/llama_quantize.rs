//! Wrapper sous-process autour du binaire `llama-quantize` de
//! `third_party/oul-c`. Évite de porter en Rust les ~500 lignes de
//! `llama_tensor_get_type_impl()` (politique de mixing Q4_K_M etc.) :
//! on délègue au binaire C++ qui est le source de vérité upstream.
//!
//! Le chemin du binaire est résolu :
//! 1. Via la variable d'env `LLAMA_QUANTIZE_BIN` (override pour CI / déploiement)
//! 2. Sinon depuis `${WORKSPACE_ROOT}/third_party/oul-c/build/bin/llama-quantize`
//!    (résolu à la compilation via `env!("CARGO_MANIFEST_DIR")`)
//! 3. Erreur claire si introuvable.
//!
//! `llama-quantize` doit être buildé avec `-DLLAMA_BUILD_TOOLS=ON` (cf.
//! `third_party/oul-c/README.md`).

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use crate::error::{ConvertError, ConvertResult};

/// Chemin du binaire `llama-quantize` résolu à la compilation. Pointe vers
/// `third_party/oul-c/build/bin/llama-quantize` relatif au workspace root.
const DEFAULT_BIN_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../third_party/oul-c/build/bin/llama-quantize"
);

/// Résout le chemin du binaire `llama-quantize` :
/// 1. `$LLAMA_QUANTIZE_BIN` si défini et le fichier existe
/// 2. Sinon `${WORKSPACE_ROOT}/third_party/oul-c/build/bin/llama-quantize`
pub fn resolve_binary() -> ConvertResult<PathBuf> {
    if let Ok(p) = std::env::var("LLAMA_QUANTIZE_BIN") {
        let path = PathBuf::from(&p);
        if path.exists() {
            return Ok(path);
        }
        return Err(ConvertError::Internal(format!(
            "LLAMA_QUANTIZE_BIN={p} ne pointe pas vers un fichier existant"
        )));
    }
    let path = PathBuf::from(DEFAULT_BIN_PATH);
    if !path.exists() {
        return Err(ConvertError::Internal(format!(
            "llama-quantize introuvable : {}\n\
             Build oul-c avec -DLLAMA_BUILD_TOOLS=ON :\n  \
             cd third_party/oul-c && cmake --build build -j --target llama-quantize\n\
             Ou définis LLAMA_QUANTIZE_BIN vers un chemin alternatif.",
            path.display(),
        )));
    }
    Ok(path)
}

/// Lance `llama-quantize <input> <output> <ftype>` en sous-process.
///
/// `ftype` est un nom textuel (`"Q4_K_M"`, `"Q5_K_S"`, etc.) — la liste
/// complète est dans `llama-quantize --help`.
///
/// `nthreads` = `None` laisse llama-quantize choisir (typiquement
/// `num_physical_cores`).
///
/// stdin du sous-process est `Stdio::null`. stdout / stderr sont **hérités**
/// → la barre de progression et les logs s'affichent en temps réel dans le
/// terminal de l'utilisateur.
///
/// Erreur si le sous-process exit avec un code non-zéro.
pub fn run(
    input: &Path,
    output: &Path,
    ftype: &str,
    nthreads: Option<usize>,
    extra_args: &[String],
) -> ConvertResult<()> {
    let bin = resolve_binary()?;

    if !input.exists() {
        return Err(ConvertError::InvalidInput(format!(
            "Input GGUF introuvable : {}",
            input.display()
        )));
    }
    if let Some(parent) = output.parent() {
        if !parent.exists() {
            return Err(ConvertError::InvalidInput(format!(
                "Dossier parent du output GGUF inexistant : {}",
                parent.display()
            )));
        }
    }

    let mut cmd = Command::new(&bin);
    for arg in extra_args {
        cmd.arg(arg);
    }
    cmd.arg(input).arg(output).arg(ftype);
    if let Some(n) = nthreads {
        cmd.arg(n.to_string());
    }

    let status = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .status()
        .map_err(|e| {
            ConvertError::Internal(format!("Échec spawn llama-quantize ({}): {e}", bin.display()))
        })?;

    if !status.success() {
        return Err(ConvertError::Internal(format!(
            "llama-quantize a échoué (exit code = {:?})",
            status.code()
        )));
    }
    Ok(())
}
