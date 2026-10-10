//! Link neuro-api against `libllama.so` from third_party/oul-c (port maison de
//! llama.cpp). Pure plumbing — pas de compute Rust. Build prérequis :
//!
//!   cd third_party/oul-c
//!   cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON \
//!         -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
//!         -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF
//!   cmake --build build -j
//!
//! Puis `cargo build -p neuro-api` ramasse les `.so` via rpath.

use std::path::PathBuf;

fn main() {
    // Déclare les cfg attendus pour éviter les warnings unknown_cfg sur Rust 1.79+.
    println!("cargo:rustc-check-cfg=cfg(mtmd_enabled)");
    // `crispasr_enabled` : bindings TTS Qwen3 (hors scope V2). Déclaration
    // uniquement pour calmer unknown_cfg ; le cfg n'est jamais défini.
    println!("cargo:rustc-check-cfg=cfg(crispasr_enabled)");
    // `whisper_enabled` : speech-to-text (whisper.cpp FFI).
    println!("cargo:rustc-check-cfg=cfg(whisper_enabled)");

    let crate_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    // crates/neuro-api → repo root → third_party/oul-c
    let repo_root = crate_dir
        .parent()
        .and_then(|p| p.parent())
        .expect("repo root from crates/neuro-api");
    let llama_root = repo_root.join("third_party/oul-c");
    let lib_dir = llama_root.join("build/bin");

    let lib_path = lib_dir.join("libllama.so");
    if !lib_path.exists() {
        // Première build (avant cmake) : on ne fait pas planter cargo, on émet
        // juste un warning. Le link échouera de toute façon, le message aide.
        println!(
            "cargo:warning=libllama.so introuvable dans {} — build oul-c d'abord (cmake --build build -j).",
            lib_dir.display()
        );
        return;
    }

    println!("cargo:rerun-if-changed={}", lib_path.display());

    println!("cargo:rustc-link-search=native={}", lib_dir.display());
    println!("cargo:rustc-link-lib=dylib=llama");
    println!("cargo:rustc-link-lib=dylib=ggml");
    println!("cargo:rustc-link-lib=dylib=ggml-base");
    println!("cargo:rustc-link-lib=dylib=ggml-cpu");

    // mtmd : multimodal (vision) — optionnel, dépend de -DLLAMA_BUILD_TOOLS=ON
    let mtmd_path = lib_dir.join("libmtmd.so");
    if mtmd_path.exists() {
        println!("cargo:rustc-link-lib=dylib=mtmd");
        println!("cargo:rustc-cfg=mtmd_enabled");
        println!("cargo:rerun-if-changed={}", mtmd_path.display());
    } else {
        println!("cargo:warning=libmtmd.so absent — vision désactivée (rebuild oul-c avec -DLLAMA_BUILD_TOOLS=ON pour l'activer).");
    }

    // libwhisper.so : speech-to-text (whisper.cpp)
    let whisper_path = lib_dir.join("libwhisper.so");
    if whisper_path.exists() {
        println!("cargo:rustc-link-lib=dylib=whisper");
        println!("cargo:rustc-cfg=whisper_enabled");
        println!("cargo:rerun-if-changed={}", whisper_path.display());
    } else {
        println!("cargo:warning=libwhisper.so absent — STT disabled (rebuild oul-c pour activer).");
    }

    // rpath embed pour que le binaire trouve les .so au runtime.
    println!("cargo:rustc-link-arg=-Wl,-rpath,{}", lib_dir.display());
    println!("cargo:rustc-link-lib=pthread");
    println!("cargo:rustc-link-lib=m");
    println!("cargo:rustc-link-lib=dl");
}
