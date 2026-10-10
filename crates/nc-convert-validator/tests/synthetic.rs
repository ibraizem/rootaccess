//! Tests sur des GGUF fabriqués à la main pour vérifier le comportement du
//! validator. On ne télécharge pas de modèle réel — chaque fixture fait
//! quelques centaines d'octets, suffisant pour couvrir chaque branche du
//! diff (identical, shape mismatch, dtype mismatch, bytes differ, KV diff).

use std::io::Write;
use std::path::Path;

use nc_convert_validator::{diff, GgufFile};

const GGUF_MAGIC: u32 = 0x46554747;
const GGUF_VERSION: u32 = 3;

// ── Builder GGUF minimal ─────────────────────────────────────────────────────

#[derive(Clone)]
struct TensorSpec {
    name: String,
    dims: Vec<u64>,
    /// Bytes bruts (déjà au format ggml). Pour F32 : 4 bytes/elt.
    data: Vec<u8>,
    /// Type GGML (0=F32, 1=F16, ...).
    ggml_type: u32,
}

#[derive(Clone)]
enum KvSpec {
    U32(String, u32),
    String(String, String),
}

fn build_gguf(path: &Path, kvs: &[KvSpec], tensors: &[TensorSpec]) {
    let mut buf = Vec::<u8>::new();

    // Header
    buf.extend_from_slice(&GGUF_MAGIC.to_le_bytes());
    buf.extend_from_slice(&GGUF_VERSION.to_le_bytes());
    buf.extend_from_slice(&(tensors.len() as u64).to_le_bytes());
    buf.extend_from_slice(&(kvs.len() as u64).to_le_bytes());

    // KV
    for kv in kvs {
        match kv {
            KvSpec::U32(key, v) => {
                write_string(&mut buf, key);
                buf.extend_from_slice(&4u32.to_le_bytes()); // type id Uint32
                buf.extend_from_slice(&v.to_le_bytes());
            }
            KvSpec::String(key, v) => {
                write_string(&mut buf, key);
                buf.extend_from_slice(&8u32.to_le_bytes()); // type id String
                write_string(&mut buf, v);
            }
        }
    }

    // Tensor info, avec offsets calculés après alignment
    let alignment = 32u64;
    let mut tensor_offsets = Vec::with_capacity(tensors.len());
    {
        let mut cumulative = 0u64;
        for t in tensors {
            tensor_offsets.push(cumulative);
            let padded = (t.data.len() as u64 + alignment - 1) & !(alignment - 1);
            cumulative += padded;
        }
    }

    for (t, off) in tensors.iter().zip(tensor_offsets.iter()) {
        write_string(&mut buf, &t.name);
        buf.extend_from_slice(&(t.dims.len() as u32).to_le_bytes());
        for d in &t.dims {
            buf.extend_from_slice(&d.to_le_bytes());
        }
        buf.extend_from_slice(&t.ggml_type.to_le_bytes());
        buf.extend_from_slice(&off.to_le_bytes());
    }

    // Pad jusqu'à alignment
    let pos = buf.len() as u64;
    let pad = (alignment - (pos % alignment)) % alignment;
    buf.extend(std::iter::repeat(0u8).take(pad as usize));

    // Data tenseurs (chacun aligné)
    for t in tensors {
        let start = buf.len() as u64;
        buf.extend_from_slice(&t.data);
        let padded = (t.data.len() as u64 + alignment - 1) & !(alignment - 1);
        let pad = padded - t.data.len() as u64;
        buf.extend(std::iter::repeat(0u8).take(pad as usize));
        let _ = start; // marker pour debug
    }

    let mut f = std::fs::File::create(path).unwrap();
    f.write_all(&buf).unwrap();
}

fn write_string(buf: &mut Vec<u8>, s: &str) {
    let bytes = s.as_bytes();
    buf.extend_from_slice(&(bytes.len() as u64).to_le_bytes());
    buf.extend_from_slice(bytes);
}

fn f32_bytes(vals: &[f32]) -> Vec<u8> {
    let mut out = Vec::with_capacity(vals.len() * 4);
    for v in vals {
        out.extend_from_slice(&v.to_le_bytes());
    }
    out
}

// ── Tests ────────────────────────────────────────────────────────────────────

#[test]
fn identical_files_report_equivalence() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![
        KvSpec::String("general.architecture".into(), "llama".into()),
        KvSpec::U32("general.alignment".into(), 32),
        KvSpec::U32("llama.block_count".into(), 4),
    ];
    let tensors = vec![TensorSpec {
        name: "blk.0.attn_q.weight".into(),
        dims: vec![4, 4],
        data: f32_bytes(&(0..16).map(|i| i as f32).collect::<Vec<_>>()),
        ggml_type: 0, // F32
    }];

    let ref_path = tmp.path().join("ref.gguf");
    let our_path = tmp.path().join("ours.gguf");
    build_gguf(&ref_path, &kvs, &tensors);
    build_gguf(&our_path, &kvs, &tensors);

    let r = GgufFile::load(&ref_path).unwrap();
    let o = GgufFile::load(&our_path).unwrap();
    let report = diff(&r, &o);

    assert!(
        report.is_equivalent(),
        "Identical files should report equivalence, got: {report:?}"
    );
    assert_eq!(report.kv.matching.len(), 3);
    assert_eq!(report.tensors.matching.len(), 1);
    let counts = report.summary_counts();
    assert_eq!(counts.data_identical, 1);
    assert_eq!(counts.data_different, 0);
}

#[test]
fn detects_kv_value_difference() {
    let tmp = tempfile::tempdir().unwrap();
    let tensors = vec![TensorSpec {
        name: "t".into(),
        dims: vec![4],
        data: f32_bytes(&[1.0, 2.0, 3.0, 4.0]),
        ggml_type: 0,
    }];
    let ref_kvs = vec![KvSpec::U32("llama.block_count".into(), 4)];
    let our_kvs = vec![KvSpec::U32("llama.block_count".into(), 8)]; // diff

    build_gguf(&tmp.path().join("a.gguf"), &ref_kvs, &tensors);
    build_gguf(&tmp.path().join("b.gguf"), &our_kvs, &tensors);

    let r = GgufFile::load(tmp.path().join("a.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("b.gguf")).unwrap();
    let report = diff(&r, &o);

    assert!(!report.is_equivalent());
    assert_eq!(report.kv.differing.len(), 1);
    assert_eq!(report.kv.differing[0].key, "llama.block_count");
}

#[test]
fn detects_missing_tensor_in_ours() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![];
    let t1 = TensorSpec {
        name: "t1".into(),
        dims: vec![4],
        data: f32_bytes(&[1.0, 2.0, 3.0, 4.0]),
        ggml_type: 0,
    };
    let t2 = TensorSpec {
        name: "t2".into(),
        dims: vec![4],
        data: f32_bytes(&[5.0, 6.0, 7.0, 8.0]),
        ggml_type: 0,
    };

    build_gguf(&tmp.path().join("ref.gguf"), &kvs, &[t1.clone(), t2.clone()]);
    build_gguf(&tmp.path().join("ours.gguf"), &kvs, &[t1.clone()]);

    let r = GgufFile::load(tmp.path().join("ref.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("ours.gguf")).unwrap();
    let report = diff(&r, &o);

    assert!(!report.is_equivalent());
    assert_eq!(report.tensors.missing_in_ours, vec!["t2"]);
    assert_eq!(report.tensors.matching, vec!["t1"]);
}

#[test]
fn detects_shape_mismatch() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![];
    let ref_t = TensorSpec {
        name: "weight".into(),
        dims: vec![4, 4],
        data: f32_bytes(&[0.0; 16]),
        ggml_type: 0,
    };
    let our_t = TensorSpec {
        name: "weight".into(),
        dims: vec![2, 8], // même nb d'elts, shape différente
        data: f32_bytes(&[0.0; 16]),
        ggml_type: 0,
    };

    build_gguf(&tmp.path().join("a.gguf"), &kvs, &[ref_t]);
    build_gguf(&tmp.path().join("b.gguf"), &kvs, &[our_t]);

    let r = GgufFile::load(tmp.path().join("a.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("b.gguf")).unwrap();
    let report = diff(&r, &o);

    assert!(!report.is_equivalent());
    assert_eq!(report.tensors.shape_mismatch.len(), 1);
    assert_eq!(report.tensors.shape_mismatch[0].name, "weight");
    assert_eq!(report.tensors.shape_mismatch[0].reference, vec![4, 4]);
    assert_eq!(report.tensors.shape_mismatch[0].ours, vec![2, 8]);
}

#[test]
fn detects_dtype_mismatch() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![];
    let ref_t = TensorSpec {
        name: "w".into(),
        dims: vec![8],
        data: f32_bytes(&[0.0; 8]),
        ggml_type: 0, // F32
    };
    // Note : pour matcher byte size avec F16 sur 8 elts, on devrait écrire 16 bytes.
    // Mais ici on teste juste le dtype_mismatch (avant le data diff).
    let our_t = TensorSpec {
        name: "w".into(),
        dims: vec![8],
        data: vec![0u8; 16], // 8 elts × 2 bytes F16
        ggml_type: 1,        // F16
    };

    build_gguf(&tmp.path().join("a.gguf"), &kvs, &[ref_t]);
    build_gguf(&tmp.path().join("b.gguf"), &kvs, &[our_t]);

    let r = GgufFile::load(tmp.path().join("a.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("b.gguf")).unwrap();
    let report = diff(&r, &o);

    assert!(!report.is_equivalent());
    assert_eq!(report.tensors.dtype_mismatch.len(), 1);
    assert_eq!(report.tensors.dtype_mismatch[0].name, "w");
}

#[test]
fn detects_bytes_differ_with_numerical_metric() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![];
    let ref_t = TensorSpec {
        name: "w".into(),
        dims: vec![4],
        data: f32_bytes(&[1.0, 2.0, 3.0, 4.0]),
        ggml_type: 0,
    };
    let our_t = TensorSpec {
        name: "w".into(),
        dims: vec![4],
        data: f32_bytes(&[1.0, 2.0, 3.0, 4.5]), // diff sur le 4e
        ggml_type: 0,
    };

    build_gguf(&tmp.path().join("a.gguf"), &kvs, &[ref_t]);
    build_gguf(&tmp.path().join("b.gguf"), &kvs, &[our_t]);

    let r = GgufFile::load(tmp.path().join("a.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("b.gguf")).unwrap();
    let report = diff(&r, &o);

    assert!(!report.is_equivalent());
    assert_eq!(report.tensor_data.len(), 1);
    match &report.tensor_data[0] {
        nc_convert_validator::TensorDataDiff::BytesDifferent {
            name,
            bytes_differ_count,
            max_abs_diff,
            ..
        } => {
            assert_eq!(name, "w");
            assert!(*bytes_differ_count > 0);
            let max = max_abs_diff.expect("F32 should be decodable for numerical diff");
            assert!((max - 0.5).abs() < 1e-6, "max_abs_diff should be 0.5, got {max}");
        }
        other => panic!("expected BytesDifferent, got {other:?}"),
    }
}

#[test]
fn report_format_contains_verdict() {
    let tmp = tempfile::tempdir().unwrap();
    let kvs = vec![];
    let tensors = vec![TensorSpec {
        name: "t".into(),
        dims: vec![4],
        data: f32_bytes(&[1.0, 2.0, 3.0, 4.0]),
        ggml_type: 0,
    }];
    build_gguf(&tmp.path().join("a.gguf"), &kvs, &tensors);
    build_gguf(&tmp.path().join("b.gguf"), &kvs, &tensors);

    let r = GgufFile::load(tmp.path().join("a.gguf")).unwrap();
    let o = GgufFile::load(tmp.path().join("b.gguf")).unwrap();
    let report = diff(&r, &o);
    let text = nc_convert_validator::format_report(&report, false);
    assert!(text.contains("FULL EQUIVALENCE"));
    assert!(text.contains("Header"));
    assert!(text.contains("Tensor data"));
}
