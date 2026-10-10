//! Propage le rpath vers `libggml-base.so` aux binaires produits par ce crate.
//!
//! `nc-quant-ffi` déclare le `rustc-link-lib` qui fait que le binaire embarque
//! une dépendance dynamique sur `libggml-base.so.0`. Mais le `rustc-link-arg`
//! qui set le rpath ne se propage PAS depuis nc-quant-ffi vers les binaires
//! des crates qui en dépendent (limitation cargo). Donc on duplique l'émission
//! du rpath ici, ciblée sur les binaires de ce crate uniquement.

use std::env;
use std::path::PathBuf;

fn main() {
    let manifest_dir = env::var("CARGO_MANIFEST_DIR")
        .expect("CARGO_MANIFEST_DIR non défini");
    let workspace_root = PathBuf::from(&manifest_dir)
        .parent()
        .and_then(|p| p.parent())
        .expect("Impossible de remonter au workspace root")
        .to_path_buf();
    let lib_dir = workspace_root.join("third_party/oul-c/build/bin");
    let lib_dir_str = lib_dir.to_str().expect("Chemin non-UTF8");

    // Le binaire `nc-convert` embarque ce rpath ; les tests aussi (rustc-link-arg-tests).
    println!("cargo:rustc-link-arg-bins=-Wl,-rpath,{lib_dir_str}");
    println!("cargo:rustc-link-arg-tests=-Wl,-rpath,{lib_dir_str}");
    println!("cargo:rerun-if-changed=build.rs");
}
