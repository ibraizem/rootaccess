//! Encodage des records dans le format demandé (CSV / JSON / JSONL / Parquet).

use crate::connectors::config::Format;
use crate::connectors::{Error, Result};
use serde_json::Value as JsonValue;
use std::collections::BTreeSet;

/// Encode un vecteur de records selon le format. Retourne (bytes, content_type).
pub fn encode(records: &[JsonValue], format: Format) -> Result<(Vec<u8>, &'static str)> {
    let bytes = match format {
        Format::Json => encode_json(records)?,
        Format::Jsonl => encode_jsonl(records)?,
        Format::Csv => encode_csv(records)?,
        Format::Parquet => return Err(Error::Format(
            "Parquet output not implemented yet — use jsonl + external conversion".to_string(),
        )),
    };
    Ok((bytes, format.content_type()))
}

fn encode_json(records: &[JsonValue]) -> Result<Vec<u8>> {
    let array = JsonValue::Array(records.to_vec());
    serde_json::to_vec_pretty(&array)
        .map_err(|e| Error::Format(format!("json encode: {e}")))
}

fn encode_jsonl(records: &[JsonValue]) -> Result<Vec<u8>> {
    let mut out = Vec::with_capacity(records.len() * 256);
    for r in records {
        let line = serde_json::to_string(r)
            .map_err(|e| Error::Format(format!("jsonl line encode: {e}")))?;
        out.extend_from_slice(line.as_bytes());
        out.push(b'\n');
    }
    Ok(out)
}

/// CSV (RFC 4180) : colonnes = union ordonnée des clés top-level de tous
/// les records. Les nested objects sont sérialisés en JSON inline. NULL → vide.
/// Encodeur manuel pour éviter d'ajouter `csv` crate (réduit collisions Cargo.toml).
fn encode_csv(records: &[JsonValue]) -> Result<Vec<u8>> {
    if records.is_empty() {
        return Ok(Vec::new());
    }
    let mut cols: BTreeSet<String> = BTreeSet::new();
    for r in records {
        if let JsonValue::Object(map) = r {
            for k in map.keys() {
                cols.insert(k.clone());
            }
        }
    }
    let cols_vec: Vec<String> = cols.into_iter().collect();

    let mut out = Vec::with_capacity(records.len() * 128);
    // Header
    write_csv_row(&mut out, cols_vec.iter().map(|c| c.as_str()));

    for r in records {
        let obj = match r {
            JsonValue::Object(m) => m,
            _ => continue,
        };
        let fields: Vec<String> = cols_vec
            .iter()
            .map(|c| match obj.get(c) {
                None | Some(JsonValue::Null) => String::new(),
                Some(JsonValue::String(s)) => s.clone(),
                Some(JsonValue::Bool(b)) => b.to_string(),
                Some(JsonValue::Number(n)) => n.to_string(),
                Some(v) => v.to_string(),
            })
            .collect();
        write_csv_row(&mut out, fields.iter().map(String::as_str));
    }
    Ok(out)
}

fn write_csv_row<'a, I: Iterator<Item = &'a str>>(out: &mut Vec<u8>, fields: I) {
    let mut first = true;
    for f in fields {
        if !first {
            out.push(b',');
        }
        first = false;
        let needs_quote = f.contains([',', '"', '\n', '\r']);
        if needs_quote {
            out.push(b'"');
            for ch in f.chars() {
                if ch == '"' {
                    out.extend_from_slice(b"\"\"");
                } else {
                    let mut buf = [0u8; 4];
                    out.extend_from_slice(ch.encode_utf8(&mut buf).as_bytes());
                }
            }
            out.push(b'"');
        } else {
            out.extend_from_slice(f.as_bytes());
        }
    }
    out.extend_from_slice(b"\r\n");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn jsonl_one_line_per_record() {
        let records = vec![json!({"a": 1}), json!({"a": 2})];
        let (bytes, ct) = encode(&records, Format::Jsonl).unwrap();
        let s = String::from_utf8(bytes).unwrap();
        assert_eq!(s, "{\"a\":1}\n{\"a\":2}\n");
        assert_eq!(ct, "application/x-ndjson");
    }

    #[test]
    fn csv_header_union_of_keys() {
        let records = vec![
            json!({"name": "A", "email": "a@x.com"}),
            json!({"name": "B", "phone": "+33"}),
        ];
        let (bytes, _) = encode(&records, Format::Csv).unwrap();
        let s = String::from_utf8(bytes).unwrap();
        // Header alphabétique : email,name,phone (CRLF RFC 4180).
        assert!(s.starts_with("email,name,phone\r\n"), "got: {s:?}");
        assert!(s.contains("a@x.com,A,\r\n"), "got: {s:?}");
        assert!(s.contains(",B,+33\r\n"), "got: {s:?}");
    }

    #[test]
    fn csv_escapes_commas_and_quotes() {
        let records = vec![json!({"v": "hello, \"world\""})];
        let (bytes, _) = encode(&records, Format::Csv).unwrap();
        let s = String::from_utf8(bytes).unwrap();
        assert!(s.contains("\"hello, \"\"world\"\"\""), "got: {s:?}");
    }

    #[test]
    fn json_pretty_array() {
        let records = vec![json!({"k": "v"})];
        let (bytes, ct) = encode(&records, Format::Json).unwrap();
        let s = String::from_utf8(bytes).unwrap();
        assert!(s.starts_with("[\n"));
        assert!(s.contains("\"k\": \"v\""));
        assert_eq!(ct, "application/json");
    }

    #[test]
    fn parquet_not_implemented() {
        let r = encode(&[json!({})], Format::Parquet);
        assert!(r.is_err());
    }
}
