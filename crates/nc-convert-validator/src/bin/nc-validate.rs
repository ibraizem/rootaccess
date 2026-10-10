//! `nc-validate <ref.gguf> <ours.gguf>` — compare deux fichiers GGUF.
//!
//! Exit code :
//! - `0` : équivalence complète (header + KV + tenseurs identiques)
//! - `1` : divergence détectée
//! - `2` : erreur d'I/O ou de parse (fichier illisible / format invalide)

use std::path::PathBuf;
use std::process::ExitCode;

use clap::Parser;
use nc_convert_validator::{diff, format_report, GgufFile};

#[derive(Parser)]
#[command(
    name = "nc-validate",
    version,
    about = "Diff structurel + numérique entre deux fichiers GGUF.",
    long_about = "Compare deux fichiers GGUF (header, KV metadata, tenseurs) pour \
                  valider que nc-convert produit du bit-exact équivalent à \
                  convert_hf_to_gguf.py du mainline llama.cpp.\n\n\
                  Usage typique :\n  \
                    nc-validate ref.gguf ours.gguf\n\n\
                  Exit code 0 = équivalent, 1 = diverge, 2 = erreur lecture."
)]
struct Args {
    /// Fichier GGUF de référence (typiquement la sortie de convert_hf_to_gguf.py).
    reference: PathBuf,
    /// Fichier GGUF à valider (la sortie de nc-convert).
    ours: PathBuf,
    /// Affiche toutes les entrées divergentes sans troncature (défaut : 20 max).
    #[arg(short, long)]
    verbose: bool,
}

fn main() -> ExitCode {
    let args = Args::parse();

    let reference = match GgufFile::load(&args.reference) {
        Ok(f) => f,
        Err(e) => {
            eprintln!(
                "Erreur lecture référence {:?} : {e}",
                args.reference
            );
            return ExitCode::from(2);
        }
    };

    let ours = match GgufFile::load(&args.ours) {
        Ok(f) => f,
        Err(e) => {
            eprintln!("Erreur lecture ours {:?} : {e}", args.ours);
            return ExitCode::from(2);
        }
    };

    let report = diff(&reference, &ours);
    println!("{}", format_report(&report, args.verbose));

    if report.is_equivalent() {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(1)
    }
}
