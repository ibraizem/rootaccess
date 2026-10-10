use nc_convert::models::ModelConfig;
use nc_convert::pipeline::{safetensors_to_gguf, GgufConvertOpts};
use nc_convert::writer::WriteDtype;
use std::path::PathBuf;

fn main() -> anyhow::Result<()> {
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 3 {
        eprintln!("Usage: test_gguf_fix <hf-dir> <output.gguf>");
        std::process::exit(1);
    }
    let model_dir = PathBuf::from(&args[1]);
    let output = PathBuf::from(&args[2]);
    let cfg = ModelConfig::from_file(&model_dir.join("config.json"))?;

    let opts = GgufConvertOpts {
        dtype: WriteDtype::F16,
        include_tokenizer: true,
    };

    println!("→ {} → {}", model_dir.display(), output.display());
    safetensors_to_gguf(&model_dir, &cfg, opts, &output)?;

    let size = std::fs::metadata(&output)?.len();
    println!("✓ écrit {} ({} bytes)", output.display(), size);
    Ok(())
}
