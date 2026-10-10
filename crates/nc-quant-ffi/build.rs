//! Build script qui localise `libggml-base.so` produit par
//! `third_party/oul-c/build/` et instruit le linker.
//!
//! Convention RootAccess : oul-c est buildé manuellement via :
//!     cd third_party/oul-c
//!     cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON ...
//!     cmake --build build -j
//!
//! Les fonctions `quantize_q*_K` et `quantize_iq*` sont exportées par
//! `libggml-base.so` (vérifié via `nm -D`). `libggml.so` n'est PAS
//! nécessaire pour les quantizers.

use std::env;
use std::path::PathBuf;

fn main() {
    let manifest_dir = env::var("CARGO_MANIFEST_DIR")
        .expect("CARGO_MANIFEST_DIR non défini par cargo");
    let workspace_root = PathBuf::from(&manifest_dir)
        .parent()
        .and_then(|p| p.parent())
        .expect("Impossible de remonter au workspace root")
        .to_path_buf();

    let lib_dir = workspace_root.join("third_party/oul-c/build/bin");
    let lib_path = lib_dir.join("libggml-base.so");

    if !lib_path.exists() {
        panic!(
            "\n\n\
            ========================================================\n\
            libggml-base.so introuvable : {}\n\
            ========================================================\n\
            \n\
            nc-quant-ffi dépend des symboles quantize_q*_K et quantize_iq*\n\
            exportés par third_party/oul-c. Build oul-c d'abord :\n\
            \n\
                cd third_party/oul-c\n\
                cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON \\\n\
                      -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \\\n\
                      -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF \\\n\
                      -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_SERVER=OFF\n\
                cmake --build build -j$(nproc)\n\
            \n\
            ========================================================\n",
            lib_path.display()
        );
    }

    let lib_dir_str = lib_dir.to_str()
        .expect("Chemin libggml-base.so contient des caractères non-UTF8");

    println!("cargo:rustc-link-search=native={}", lib_dir_str);
    println!("cargo:rustc-link-lib=dylib=ggml-base");

    // rpath absolu pour que les binaires et tests trouvent libggml-base.so
    // au runtime sans avoir besoin de LD_LIBRARY_PATH.
    println!("cargo:rustc-link-arg=-Wl,-rpath,{}", lib_dir_str);

    // Re-run si la lib est rebuildée ou si build.rs change.
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed={}", lib_path.display());
}
