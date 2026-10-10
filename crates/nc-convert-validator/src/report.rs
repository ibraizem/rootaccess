//! Rendu texte du [`DiffReport`] pour la sortie console.
//!
//! Trois niveaux de verbosité :
//! - `summary` : 1 ligne de bilan + sections de comptes
//! - `normal` : ajoute les listes des entrées qui divergent (clés KV
//!   différentes, tenseurs manquants, etc.) jusqu'à 20 par catégorie
//! - `verbose` : toutes les entrées sans troncature

use std::fmt::Write;

use crate::diff::{DiffReport, TensorDataDiff};

pub fn format_report(report: &DiffReport, verbose: bool) -> String {
    let mut out = String::new();
    let limit = if verbose { usize::MAX } else { 20 };

    let header_status = if report.header.is_match() { "✓" } else { "✗" };
    let kv_status = if report.kv.is_match() { "✓" } else { "✗" };
    let tensors_status = if report.tensors.is_match() { "✓" } else { "✗" };
    let data_status = if report.tensor_data.iter().all(|d| d.is_match()) {
        "✓"
    } else {
        "✗"
    };

    let overall = if report.is_equivalent() {
        "✓ FULL EQUIVALENCE (bit-pour-bit, KV identiques, tenseurs identiques)"
    } else {
        "✗ DIVERGENCE — voir détails ci-dessous"
    };

    let _ = writeln!(out, "═══════════════════════════════════════════════════════");
    let _ = writeln!(out, "  GGUF Round-Trip Validation Report");
    let _ = writeln!(out, "═══════════════════════════════════════════════════════");
    let _ = writeln!(out);
    let _ = writeln!(out, "Verdict : {overall}");
    let _ = writeln!(out);

    // ─── Header ──────────────────────────────────────────────────────────────
    let _ = writeln!(out, "─── Header {header_status} ──────────────────────────────────────");
    let _ = writeln!(
        out,
        "  Version          : ref={} ours={}",
        report.header.version.0, report.header.version.1
    );
    let _ = writeln!(
        out,
        "  Tensor count     : ref={} ours={}",
        report.header.tensor_count.0, report.header.tensor_count.1
    );
    let _ = writeln!(
        out,
        "  KV count         : ref={} ours={}",
        report.header.kv_count.0, report.header.kv_count.1
    );
    let _ = writeln!(
        out,
        "  Data offset      : ref={} ours={} (informatif, peut diverger)",
        report.header.data_offset.0, report.header.data_offset.1
    );
    let _ = writeln!(out);

    // ─── KV metadata ─────────────────────────────────────────────────────────
    let counts = report.summary_counts();
    let _ = writeln!(out, "─── KV metadata {kv_status} ──────────────────────────────");
    let _ = writeln!(
        out,
        "  {} matching / {} total",
        counts.kv_match, counts.kv_total
    );
    if !report.kv.differing.is_empty() {
        let _ = writeln!(out, "  {} differing :", counts.kv_differ);
        for entry in report.kv.differing.iter().take(limit) {
            let _ = writeln!(
                out,
                "    • {}",
                entry.key
            );
            let _ = writeln!(out, "        ref  = {}", entry.reference.summary());
            let _ = writeln!(out, "        ours = {}", entry.ours.summary());
        }
        if report.kv.differing.len() > limit {
            let _ = writeln!(
                out,
                "    ... +{} autres (utilise --verbose pour tout voir)",
                report.kv.differing.len() - limit
            );
        }
    }
    if !report.kv.missing_in_ours.is_empty() {
        let _ = writeln!(
            out,
            "  {} missing in ours :",
            counts.kv_missing_in_ours
        );
        for key in report.kv.missing_in_ours.iter().take(limit) {
            let _ = writeln!(out, "    • {key}");
        }
        if report.kv.missing_in_ours.len() > limit {
            let _ = writeln!(
                out,
                "    ... +{} autres",
                report.kv.missing_in_ours.len() - limit
            );
        }
    }
    if !report.kv.extra_in_ours.is_empty() {
        let _ = writeln!(
            out,
            "  {} extra in ours :",
            counts.kv_extra_in_ours
        );
        for key in report.kv.extra_in_ours.iter().take(limit) {
            let _ = writeln!(out, "    • {key}");
        }
        if report.kv.extra_in_ours.len() > limit {
            let _ = writeln!(out, "    ... +{} autres", report.kv.extra_in_ours.len() - limit);
        }
    }
    let _ = writeln!(out);

    // ─── Tensor list ─────────────────────────────────────────────────────────
    let _ = writeln!(out, "─── Tensor list {tensors_status} ─────────────────────────────");
    let _ = writeln!(
        out,
        "  {} matching / {} total (mêmes nom + shape + dtype)",
        counts.tensors_match, counts.tensors_total
    );
    if !report.tensors.shape_mismatch.is_empty() {
        let _ = writeln!(out, "  {} shape mismatch :", counts.tensors_shape_mismatch);
        for sm in report.tensors.shape_mismatch.iter().take(limit) {
            let _ = writeln!(
                out,
                "    • {} : ref={:?} ours={:?}",
                sm.name, sm.reference, sm.ours
            );
        }
        if report.tensors.shape_mismatch.len() > limit {
            let _ = writeln!(out, "    ... +{} autres", report.tensors.shape_mismatch.len() - limit);
        }
    }
    if !report.tensors.dtype_mismatch.is_empty() {
        let _ = writeln!(out, "  {} dtype mismatch :", counts.tensors_dtype_mismatch);
        for dm in report.tensors.dtype_mismatch.iter().take(limit) {
            let _ = writeln!(
                out,
                "    • {} : ref={:?} ours={:?}",
                dm.name, dm.reference, dm.ours
            );
        }
        if report.tensors.dtype_mismatch.len() > limit {
            let _ = writeln!(out, "    ... +{} autres", report.tensors.dtype_mismatch.len() - limit);
        }
    }
    if !report.tensors.missing_in_ours.is_empty() {
        let _ = writeln!(out, "  {} missing in ours :", counts.tensors_missing_in_ours);
        for n in report.tensors.missing_in_ours.iter().take(limit) {
            let _ = writeln!(out, "    • {n}");
        }
        if report.tensors.missing_in_ours.len() > limit {
            let _ = writeln!(out, "    ... +{} autres", report.tensors.missing_in_ours.len() - limit);
        }
    }
    if !report.tensors.extra_in_ours.is_empty() {
        let _ = writeln!(out, "  {} extra in ours :", counts.tensors_extra_in_ours);
        for n in report.tensors.extra_in_ours.iter().take(limit) {
            let _ = writeln!(out, "    • {n}");
        }
        if report.tensors.extra_in_ours.len() > limit {
            let _ = writeln!(out, "    ... +{} autres", report.tensors.extra_in_ours.len() - limit);
        }
    }
    let _ = writeln!(out);

    // ─── Tensor data ─────────────────────────────────────────────────────────
    let _ = writeln!(out, "─── Tensor data {data_status} ────────────────────────────────");
    let _ = writeln!(
        out,
        "  {} byte-identical, {} different, {} incomparable",
        counts.data_identical, counts.data_different, counts.data_incomparable
    );

    if counts.data_different > 0 {
        let _ = writeln!(out, "  Differing tensors :");
        for d in report.tensor_data.iter().take(usize::MAX) {
            if let TensorDataDiff::BytesDifferent {
                name,
                bytes_differ_count,
                max_abs_diff,
                mean_abs_diff,
            } = d
            {
                let numeric = match (max_abs_diff, mean_abs_diff) {
                    (Some(m), Some(a)) => format!("max_abs={m:.6e} mean_abs={a:.6e}"),
                    _ => "(dequantize indisponible pour ce dtype)".to_string(),
                };
                let _ = writeln!(
                    out,
                    "    • {name} : {bytes_differ_count} octets diffèrent, {numeric}"
                );
            }
        }
    }
    if counts.data_incomparable > 0 {
        let _ = writeln!(out, "  Incomparable tensors :");
        for d in report.tensor_data.iter() {
            if let TensorDataDiff::Incomparable { name, reason } = d {
                let _ = writeln!(out, "    • {name} : {reason}");
            }
        }
    }
    let _ = writeln!(out);
    let _ = writeln!(out, "═══════════════════════════════════════════════════════");

    out
}
