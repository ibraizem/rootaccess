//! Propage le rpath vers `libggml-base.so` au binaire `nc-validate` et aux
//! tests. Voir `crates/nc-convert/build.rs` pour la justification (limitation
//! cargo : le rpath de nc-quant-ffi ne se propage pas aux binaires des crates
//! qui en dépendent).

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

    println!("cargo:rustc-link-arg-bins=-Wl,-rpath,{lib_dir_str}");
    println!("cargo:rustc-link-arg-tests=-Wl,-rpath,{lib_dir_str}");
    println!("cargo:rerun-if-changed=build.rs");
}
