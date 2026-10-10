//! Conversion d'un tokenizer HuggingFace (`tokenizer.json` +
//! `tokenizer_config.json`) vers les métadonnées GGUF `tokenizer.ggml.*`.
//!
//! Trois familles de tokenizers HF sont supportées :
//!
//! | Type HF      | Modèle GGUF | Champ source dans tokenizer.json | Caractéristiques |
//! |--------------|-------------|----------------------------------|-----------------|
//! | `BPE`        | `gpt2`      | `model.vocab` (dict), `model.merges` (array) | GPT-2, Llama-2/3, Mistral, Qwen |
//! | `Unigram`    | `llama`     | `model.vocab` (array `[token, score]`) | Gemma, T5, certains Llama SentencePiece |
//! | `WordPiece`  | `bert`      | `model.vocab` (dict), `continuing_subword_prefix` | BERT, DistilBERT |
//!
//! Pour chaque token, on calcule son [`TokenType`] (Normal / Control / Byte /
//! UserDefined / Unknown) qui est écrit dans `tokenizer.ggml.token_type`. Les
//! tokens spéciaux (`<0xAB>`) sont automatiquement classés `Byte`.
//!
//! Référence upstream : `third_party/oul-c/gguf-py/gguf/vocab.py`.

use crate::error::{ConvertError, ConvertResult};
use crate::writer::{GgufWriter, KvArray, KvType, KvValue};
use serde_json::Value;
use std::path::Path;

/// Types de tokens selon la convention GGUF (cf. `gguf-py/gguf/constants.py::TokenType`).
#[repr(i32)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenType {
    Normal = 1,
    Unknown = 2,
    Control = 3,
    UserDefined = 4,
    Unused = 5,
    Byte = 6,
}

impl TokenType {
    #[inline]
    pub fn as_i32(self) -> i32 {
        self as i32
    }
}

/// Vocabulaire + métadonnées prêts à être sérialisés en GGUF.
pub struct GgufTokenizer {
    /// Modèle GGUF : `"gpt2"` (BPE) | `"llama"` (Unigram) | `"bert"` (WordPiece).
    pub model: String,
    /// Identifiant du pre-tokenizer (`"llama-bpe"`, `"gpt-2"`, `"default"`, ...).
    pub pre: String,
    /// Vocabulaire indexé par token ID.
    pub tokens: Vec<String>,
    /// Scores Unigram (log-probabilités). `None` pour BPE/WordPiece.
    pub scores: Option<Vec<f32>>,
    /// Merges BPE format `"left right"`. `None` pour Unigram/WordPiece.
    pub merges: Option<Vec<String>>,
    /// Type de chaque token, indexé par token ID.
    pub token_types: Vec<TokenType>,
    pub bos_id: Option<u32>,
    pub eos_id: Option<u32>,
    pub pad_id: Option<u32>,
    pub unk_id: Option<u32>,
    pub add_bos: Option<bool>,
    pub add_eos: Option<bool>,
    /// `tokenizer.ggml.add_space_prefix` GGUF KV. Lu depuis
    /// `tokenizer_config.json["add_prefix_space"]` (attention au rename : la
    /// clé HF s'appelle `add_prefix_space`, le KV GGUF `add_space_prefix`).
    /// Critique pour la tokenization SentencePiece/Unigram.
    pub add_space_prefix: Option<bool>,
    pub chat_template: Option<String>,
}

impl GgufTokenizer {
    /// Lit un répertoire HuggingFace (`tokenizer.json` + `tokenizer_config.json`).
    pub fn from_hf_dir(dir: &Path) -> ConvertResult<Self> {
        let tk_path = dir.join("tokenizer.json");
        let cfg_path = dir.join("tokenizer_config.json");
        let template_path = dir.join("chat_template.jinja");

        let tk_str = std::fs::read_to_string(&tk_path).map_err(ConvertError::Io)?;
        let tk: Value = serde_json::from_str(&tk_str)
            .map_err(|e| ConvertError::InvalidInput(format!("tokenizer.json: {e}")))?;
        let cfg: Value = std::fs::read_to_string(&cfg_path)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .unwrap_or(Value::Null);

        let model_type = tk["model"]["type"].as_str().unwrap_or("BPE");

        let mut t = match model_type {
            "BPE" => parse_bpe(&tk, &cfg)?,
            "Unigram" => parse_unigram(&tk, &cfg)?,
            "WordPiece" => parse_wordpiece(&tk, &cfg)?,
            other => {
                return Err(ConvertError::UnsupportedFormat {
                    format: format!(
                        "tokenizer type {other:?} non géré (BPE/Unigram/WordPiece supportés)"
                    ),
                });
            }
        };

        t.bos_id = read_special_id(&cfg, &tk, "bos_token", &t.tokens);
        t.eos_id = read_special_id(&cfg, &tk, "eos_token", &t.tokens);
        t.pad_id = read_special_id(&cfg, &tk, "pad_token", &t.tokens);
        t.unk_id = read_special_id(&cfg, &tk, "unk_token", &t.tokens);
        t.add_bos = cfg["add_bos_token"].as_bool();
        t.add_eos = cfg["add_eos_token"].as_bool();
        t.add_space_prefix = cfg["add_prefix_space"].as_bool();
        t.chat_template = std::fs::read_to_string(&template_path)
            .ok()
            .or_else(|| cfg["chat_template"].as_str().map(|s| s.to_string()));

        Ok(t)
    }

    /// Pad tokens et token_types jusqu'à `target` avec `[PAD{i}]` / [`TokenType::UserDefined`].
    /// Indispensable quand `config.vocab_size` > `tokens.len()` réels (ex: Qwen3
    /// déclare 151936 dans config mais le tokenizer en contient 151669).
    /// Llama.cpp impose : `n_vocab == shape[1] de token_embd`.
    pub fn pad_to_vocab_size(&mut self, target: usize) {
        if self.tokens.len() >= target {
            return;
        }
        let start = self.tokens.len();
        self.tokens.resize_with(target, String::new);
        self.token_types
            .resize(target, TokenType::UserDefined);
        for i in start..target {
            self.tokens[i] = format!("[PAD{i}]");
        }
        // Si on a un array scores (Unigram), padder avec 0.0
        if let Some(scores) = &mut self.scores {
            scores.resize(target, 0.0);
        }
    }

    pub fn write_kv(&self, w: &mut GgufWriter) {
        w.set_kv("tokenizer.ggml.model", KvValue::String(self.model.clone()));
        w.set_kv("tokenizer.ggml.pre", KvValue::String(self.pre.clone()));

        write_string_array(w, "tokenizer.ggml.tokens", &self.tokens);
        write_i32_array(
            w,
            "tokenizer.ggml.token_type",
            self.token_types.iter().map(|t| t.as_i32()),
            self.token_types.len(),
        );

        if let Some(scores) = &self.scores {
            write_f32_array(w, "tokenizer.ggml.scores", scores);
        }

        if let Some(merges) = &self.merges {
            if !merges.is_empty() {
                write_string_array(w, "tokenizer.ggml.merges", merges);
            }
        }

        if let Some(id) = self.bos_id {
            w.set_kv("tokenizer.ggml.bos_token_id", KvValue::U32(id));
        }
        if let Some(id) = self.eos_id {
            w.set_kv("tokenizer.ggml.eos_token_id", KvValue::U32(id));
        }
        if let Some(id) = self.pad_id {
            w.set_kv("tokenizer.ggml.padding_token_id", KvValue::U32(id));
        }
        if let Some(id) = self.unk_id {
            w.set_kv("tokenizer.ggml.unknown_token_id", KvValue::U32(id));
        }
        if let Some(b) = self.add_bos {
            w.set_kv("tokenizer.ggml.add_bos_token", KvValue::Bool(b));
        }
        if let Some(b) = self.add_eos {
            w.set_kv("tokenizer.ggml.add_eos_token", KvValue::Bool(b));
        }
        if let Some(b) = self.add_space_prefix {
            w.set_kv("tokenizer.ggml.add_space_prefix", KvValue::Bool(b));
        }
        if let Some(t) = &self.chat_template {
            w.set_kv("tokenizer.chat_template", KvValue::String(t.clone()));
        }
    }
}

// ════════════════════════════════════════════════════════════════════════════
// Parsers par famille
// ════════════════════════════════════════════════════════════════════════════

/// BPE (GPT-2, Llama-2/3, Mistral, Qwen2/3) :
/// - `model.vocab` est un dict `{token: id}`
/// - `model.merges` est un array de strings `"a b"` ou de paires `["a", "b"]`
/// - Pas de scores (les BPE n'en ont pas)
fn parse_bpe(tk: &Value, cfg: &Value) -> ConvertResult<GgufTokenizer> {
    let tokens = collect_vocab_dict(&tk["model"]["vocab"])?;
    let merges = collect_merges(&tk["model"]["merges"]);
    let mut token_types = compute_token_types(&tokens);
    apply_added_token_types(&tk["added_tokens"], &mut token_types);

    Ok(GgufTokenizer {
        model: "gpt2".to_string(),
        pre: detect_pre(tk, cfg),
        tokens,
        scores: None,
        merges: Some(merges),
        token_types,
        bos_id: None,
        eos_id: None,
        pad_id: None,
        unk_id: None,
        add_bos: None,
        add_eos: None,
        add_space_prefix: None,
        chat_template: None,
    })
}

/// Unigram (Gemma, T5, certains Llama SentencePiece) :
/// - `model.vocab` est un array de paires `[token, score_f32]`
/// - Pas de `merges`
/// - Les scores sont des log-probabilités négatives (cf. SentencePiece)
/// - Modèle GGUF = `"llama"` (vocabulaire SentencePiece côté llama.cpp)
fn parse_unigram(tk: &Value, cfg: &Value) -> ConvertResult<GgufTokenizer> {
    let vocab = tk["model"]["vocab"].as_array().ok_or_else(|| {
        ConvertError::InvalidInput(
            "Unigram tokenizer.json: model.vocab doit être un array [token, score]".into(),
        )
    })?;

    let mut tokens = Vec::with_capacity(vocab.len());
    let mut scores = Vec::with_capacity(vocab.len());

    for (idx, entry) in vocab.iter().enumerate() {
        let pair = entry.as_array().ok_or_else(|| {
            ConvertError::InvalidInput(format!(
                "Unigram vocab[{idx}] doit être un array [token, score], reçu {entry:?}"
            ))
        })?;
        if pair.len() != 2 {
            return Err(ConvertError::InvalidInput(format!(
                "Unigram vocab[{idx}] doit avoir 2 éléments, reçu {}",
                pair.len()
            )));
        }
        let token = pair[0]
            .as_str()
            .ok_or_else(|| {
                ConvertError::InvalidInput(format!(
                    "Unigram vocab[{idx}][0] doit être une string, reçu {:?}",
                    pair[0]
                ))
            })?
            .to_string();
        // Le score peut être u64 (0) ou f64 négatif — sentencepiece sérialise
        // parfois les scores comme entiers quand ils sont exactement 0.
        let score = pair[1].as_f64().unwrap_or(0.0) as f32;
        tokens.push(token);
        scores.push(score);
    }

    let mut token_types = compute_token_types(&tokens);
    // Sentencepiece : score == -inf (généralement -1e9 ou très négatif) marque
    // un token UNUSED réservé. On laisse Normal par défaut, les UNK/CONTROL
    // sont détectés par leur contenu via compute_token_types puis raffinés
    // par apply_added_token_types.
    apply_added_token_types(&tk["added_tokens"], &mut token_types);

    Ok(GgufTokenizer {
        model: "llama".to_string(),
        pre: detect_pre(tk, cfg),
        tokens,
        scores: Some(scores),
        merges: None,
        token_types,
        bos_id: None,
        eos_id: None,
        pad_id: None,
        unk_id: None,
        add_bos: None,
        add_eos: None,
        add_space_prefix: None,
        chat_template: None,
    })
}

/// WordPiece (BERT, DistilBERT) :
/// - `model.vocab` est un dict `{token: id}`
/// - `model.continuing_subword_prefix` (souvent `"##"`) marque les subwords
/// - Pas de merges, pas de scores
/// - Tokens spéciaux usuels : `[CLS]`, `[SEP]`, `[MASK]`, `[PAD]`, `[UNK]`
fn parse_wordpiece(tk: &Value, cfg: &Value) -> ConvertResult<GgufTokenizer> {
    let tokens = collect_vocab_dict(&tk["model"]["vocab"])?;
    let mut token_types = compute_token_types(&tokens);

    // Tokens BERT canoniques → Control
    for (i, tok) in tokens.iter().enumerate() {
        if matches!(
            tok.as_str(),
            "[CLS]" | "[SEP]" | "[MASK]" | "[PAD]" | "[UNK]"
        ) {
            token_types[i] = TokenType::Control;
        }
    }
    apply_added_token_types(&tk["added_tokens"], &mut token_types);

    Ok(GgufTokenizer {
        model: "bert".to_string(),
        pre: detect_pre(tk, cfg),
        tokens,
        scores: None,
        merges: None,
        token_types,
        bos_id: None,
        eos_id: None,
        pad_id: None,
        unk_id: None,
        add_bos: None,
        add_eos: None,
        add_space_prefix: None,
        chat_template: None,
    })
}

// ════════════════════════════════════════════════════════════════════════════
// Helpers
// ════════════════════════════════════════════════════════════════════════════

/// Parse un vocab format dict `{token: id}` (BPE / WordPiece) → Vec ordonné par id.
fn collect_vocab_dict(vocab: &Value) -> ConvertResult<Vec<String>> {
    let obj = vocab.as_object().ok_or_else(|| {
        ConvertError::InvalidInput("model.vocab doit être un objet {token: id}".into())
    })?;
    let mut pairs: Vec<(u32, String)> = obj
        .iter()
        .filter_map(|(k, v)| v.as_u64().map(|id| (id as u32, k.clone())))
        .collect();
    pairs.sort_by_key(|p| p.0);
    let max_id = pairs.last().map(|p| p.0).unwrap_or(0);
    let mut out = vec![String::new(); (max_id as usize) + 1];
    for (id, tok) in pairs {
        out[id as usize] = tok;
    }
    Ok(out)
}

/// Parse `model.merges` qui peut être :
/// - Array de strings `["a b", "c d"]` (format ancien)
/// - Array de paires `[["a", "b"], ["c", "d"]]` (format récent, depuis tokenizers 0.20)
fn collect_merges(merges: &Value) -> Vec<String> {
    let Some(arr) = merges.as_array() else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|v| {
            if let Some(s) = v.as_str() {
                Some(s.to_string())
            } else if let Some(arr) = v.as_array() {
                let parts: Vec<&str> = arr.iter().filter_map(|x| x.as_str()).collect();
                if parts.len() == 2 {
                    Some(format!("{} {}", parts[0], parts[1]))
                } else {
                    None
                }
            } else {
                None
            }
        })
        .collect()
}

/// Calcule le type initial de chaque token :
/// - `<0xAB>` (regex) → [`TokenType::Byte`]
/// - tout le reste → [`TokenType::Normal`]
///
/// Les tokens special / control / unused sont raffinés ensuite par
/// `apply_added_token_types` (qui lit `added_tokens` de `tokenizer.json`).
fn compute_token_types(tokens: &[String]) -> Vec<TokenType> {
    tokens
        .iter()
        .map(|tok| {
            if is_byte_token(tok) {
                TokenType::Byte
            } else {
                TokenType::Normal
            }
        })
        .collect()
}

/// Match strict du pattern `<0xHH>` où HH = 2 hex digits.
fn is_byte_token(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 6
        && b[0] == b'<'
        && b[1] == b'0'
        && b[2] == b'x'
        && b[3].is_ascii_hexdigit()
        && b[4].is_ascii_hexdigit()
        && b[5] == b'>'
}

/// Patche les `token_types` à partir du tableau `added_tokens` de
/// `tokenizer.json`. Un token marqué `"special": true` devient
/// [`TokenType::Control`], sinon [`TokenType::UserDefined`].
fn apply_added_token_types(added: &Value, token_types: &mut [TokenType]) {
    let Some(arr) = added.as_array() else { return };
    for at in arr {
        let Some(id) = at["id"].as_u64() else { continue };
        let i = id as usize;
        if i >= token_types.len() {
            continue;
        }
        let is_special = at["special"].as_bool().unwrap_or(false);
        token_types[i] = if is_special {
            TokenType::Control
        } else {
            TokenType::UserDefined
        };
    }
}

/// Heuristique pour deviner le `pre` GGUF.
///
/// **Note** : cette fonction couvre les pre-tokenizers les plus courants par
/// inspection de `tokenizer_class` + signature de vocab. Le mainline
/// llama.cpp utilise un hash SHA256 du résultat de tokenisation d'une chaîne
/// de test fixe (`get_vocab_base_pre` dans `convert_hf_to_gguf.py`) pour
/// distinguer ~166 variantes. Si tu vises un modèle exotique (DeepSeek,
/// Hunyuan, GLM4, etc.), il faudra étendre cette liste ou implémenter le
/// hash-based detection.
fn detect_pre(tk: &Value, cfg: &Value) -> String {
    if let Some(s) = cfg["tokenizer_class"].as_str() {
        let s_lower = s.to_lowercase();
        if s_lower.contains("qwen2") {
            return "qwen2".into();
        }
        if s_lower.contains("llama") {
            // Llama-3 marque "ignore_merges": true côté BPE
            if tk["model"]["ignore_merges"].as_bool().unwrap_or(false) {
                return "llama-bpe".into();
            }
            return "llama-bpe".into();
        }
        if s_lower.contains("gpt2") {
            return "gpt-2".into();
        }
        if s_lower.contains("gemma") {
            return "default".into();
        }
        if s_lower.contains("bert") {
            return "default".into();
        }
        if s_lower.contains("mistral") {
            return "llama-bpe".into();
        }
    }

    // LFM2 : signature combinaison de tokens dans le vocab
    if let Some(vocab) = tk["model"]["vocab"].as_object() {
        let has = |k: &str| vocab.contains_key(k);
        if has("<|tool_list_start|>") && has("<|im_start|>") && has("<|startoftext|>") {
            return "lfm2".into();
        }
    }

    // Pre-tokenizer ByteLevel = comportement GPT-2 par défaut
    if let Some(pp) = tk["pre_tokenizer"].as_object() {
        if let Some(t) = pp.get("type").and_then(|v| v.as_str()) {
            if t.to_lowercase().contains("bytelevel") {
                return "default".into();
            }
        }
    }

    "default".into()
}

/// Lit un ID de token spécial depuis `tokenizer_config.json` puis le résout
/// soit dans `tk["added_tokens"]` soit dans le `vocab` ordonné.
fn read_special_id(cfg: &Value, tk: &Value, key: &str, tokens: &[String]) -> Option<u32> {
    let target = match cfg.get(key)? {
        Value::Object(map) => map
            .get("content")
            .and_then(|x| x.as_str())
            .map(|s| s.to_string()),
        Value::String(s) => Some(s.clone()),
        _ => None,
    }?;

    if let Some(added) = tk["added_tokens"].as_array() {
        for at in added {
            if at["content"].as_str() == Some(&target) {
                if let Some(id) = at["id"].as_u64() {
                    return Some(id as u32);
                }
            }
        }
    }
    tokens.iter().position(|t| t == &target).map(|p| p as u32)
}

// ── Helpers d'écriture KV array ──────────────────────────────────────────────

fn write_string_array(w: &mut GgufWriter, key: &str, items: &[String]) {
    let kv_items: Vec<KvValue> = items.iter().map(|s| KvValue::String(s.clone())).collect();
    w.set_kv(
        key,
        KvValue::Array(Box::new(KvArray {
            elem_type: KvType::String,
            items: kv_items,
        })),
    );
}

fn write_i32_array(w: &mut GgufWriter, key: &str, items: impl Iterator<Item = i32>, _hint: usize) {
    let kv_items: Vec<KvValue> = items.map(KvValue::I32).collect();
    w.set_kv(
        key,
        KvValue::Array(Box::new(KvArray {
            elem_type: KvType::I32,
            items: kv_items,
        })),
    );
}

fn write_f32_array(w: &mut GgufWriter, key: &str, items: &[f32]) {
    let kv_items: Vec<KvValue> = items.iter().map(|x| KvValue::F32(*x)).collect();
    w.set_kv(
        key,
        KvValue::Array(Box::new(KvArray {
            elem_type: KvType::F32,
            items: kv_items,
        })),
    );
}

// ════════════════════════════════════════════════════════════════════════════
// Tests
// ════════════════════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn write_json(path: &Path, content: &str) {
        fs::write(path, content).unwrap();
    }

    fn make_dir() -> TempDir {
        tempfile::tempdir().unwrap()
    }

    // ─── BPE ────────────────────────────────────────────────────────────────

    #[test]
    fn parses_minimal_bpe() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {
                    "type": "BPE",
                    "vocab": {"hello": 0, "world": 1, "<|endoftext|>": 2},
                    "merges": [["h", "e"], ["w", "o"]]
                },
                "added_tokens": [
                    {"id": 2, "content": "<|endoftext|>", "special": true}
                ]
            }"#,
        );
        write_json(
            &dir.path().join("tokenizer_config.json"),
            r#"{"tokenizer_class": "GPT2Tokenizer", "eos_token": "<|endoftext|>"}"#,
        );

        let tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        assert_eq!(tk.model, "gpt2");
        assert_eq!(tk.pre, "gpt-2");
        assert_eq!(tk.tokens, vec!["hello", "world", "<|endoftext|>"]);
        assert_eq!(tk.scores, None);
        assert_eq!(tk.merges.as_ref().unwrap().len(), 2);
        assert_eq!(tk.merges.as_ref().unwrap()[0], "h e");
        assert_eq!(tk.token_types[0], TokenType::Normal);
        assert_eq!(tk.token_types[2], TokenType::Control);
        assert_eq!(tk.eos_id, Some(2));
    }

    #[test]
    fn detects_byte_tokens_in_bpe() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {
                    "type": "BPE",
                    "vocab": {"a": 0, "<0x41>": 1, "<0xFF>": 2, "<0xZZ>": 3},
                    "merges": []
                }
            }"#,
        );
        let tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        assert_eq!(tk.token_types[0], TokenType::Normal);
        assert_eq!(tk.token_types[1], TokenType::Byte);
        assert_eq!(tk.token_types[2], TokenType::Byte);
        // <0xZZ> n'est pas valide hex → reste Normal
        assert_eq!(tk.token_types[3], TokenType::Normal);
    }

    // ─── Unigram ─────────────────────────────────────────────────────────────

    #[test]
    fn parses_minimal_unigram() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {
                    "type": "Unigram",
                    "vocab": [
                        ["<unk>", 0.0],
                        ["<s>", 0.0],
                        ["</s>", 0.0],
                        ["▁hello", -7.5],
                        ["▁world", -8.2]
                    ]
                },
                "added_tokens": [
                    {"id": 0, "content": "<unk>", "special": true},
                    {"id": 1, "content": "<s>", "special": true},
                    {"id": 2, "content": "</s>", "special": true}
                ]
            }"#,
        );
        write_json(
            &dir.path().join("tokenizer_config.json"),
            r#"{"tokenizer_class": "GemmaTokenizer", "bos_token": "<s>", "eos_token": "</s>", "unk_token": "<unk>"}"#,
        );

        let tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        assert_eq!(tk.model, "llama"); // Unigram → "llama" (pas "t5")
        assert_eq!(tk.merges, None);
        let scores = tk.scores.expect("Unigram doit avoir des scores");
        assert_eq!(scores.len(), 5);
        assert!((scores[3] - (-7.5)).abs() < 1e-6);
        assert!((scores[4] - (-8.2)).abs() < 1e-6);
        assert_eq!(tk.tokens[3], "▁hello");
        // Special tokens
        assert_eq!(tk.token_types[0], TokenType::Control);
        assert_eq!(tk.token_types[1], TokenType::Control);
        assert_eq!(tk.token_types[3], TokenType::Normal);
        assert_eq!(tk.bos_id, Some(1));
        assert_eq!(tk.eos_id, Some(2));
        assert_eq!(tk.unk_id, Some(0));
    }

    #[test]
    fn rejects_malformed_unigram_vocab() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {
                    "type": "Unigram",
                    "vocab": [["only_one_field"]]
                }
            }"#,
        );
        let err = GgufTokenizer::from_hf_dir(dir.path()).unwrap_err();
        let msg = format!("{err}");
        assert!(msg.contains("Unigram"), "expected Unigram error, got: {msg}");
    }

    // ─── WordPiece ───────────────────────────────────────────────────────────

    #[test]
    fn parses_minimal_wordpiece() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r###"{
                "model": {
                    "type": "WordPiece",
                    "vocab": {"[PAD]": 0, "[CLS]": 1, "[SEP]": 2, "hello": 3, "##ing": 4}
                }
            }"###,
        );
        write_json(
            &dir.path().join("tokenizer_config.json"),
            r#"{"tokenizer_class": "BertTokenizer", "pad_token": "[PAD]"}"#,
        );

        let tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        assert_eq!(tk.model, "bert");
        assert_eq!(tk.merges, None);
        assert_eq!(tk.scores, None);
        // Tokens BERT canoniques détectés
        assert_eq!(tk.token_types[0], TokenType::Control); // [PAD]
        assert_eq!(tk.token_types[1], TokenType::Control); // [CLS]
        assert_eq!(tk.token_types[2], TokenType::Control); // [SEP]
        assert_eq!(tk.token_types[3], TokenType::Normal); // hello
        assert_eq!(tk.token_types[4], TokenType::Normal); // ##ing
        assert_eq!(tk.pad_id, Some(0));
    }

    // ─── Pad to vocab size ───────────────────────────────────────────────────

    #[test]
    fn pad_to_vocab_extends_tokens_and_scores() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {
                    "type": "Unigram",
                    "vocab": [["a", -1.0], ["b", -2.0]]
                }
            }"#,
        );
        let mut tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        assert_eq!(tk.tokens.len(), 2);
        tk.pad_to_vocab_size(5);
        assert_eq!(tk.tokens.len(), 5);
        assert_eq!(tk.tokens[2], "[PAD2]");
        assert_eq!(tk.token_types[2], TokenType::UserDefined);
        // Les scores doivent aussi être étendus
        let scores = tk.scores.as_ref().unwrap();
        assert_eq!(scores.len(), 5);
        assert_eq!(scores[2], 0.0);
    }

    #[test]
    fn pad_to_vocab_noop_when_already_large_enough() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{
                "model": {"type": "BPE", "vocab": {"a": 0, "b": 1, "c": 2}, "merges": []}
            }"#,
        );
        let mut tk = GgufTokenizer::from_hf_dir(dir.path()).unwrap();
        tk.pad_to_vocab_size(2); // < tokens.len()
        assert_eq!(tk.tokens.len(), 3); // inchangé
    }

    // ─── Erreurs ─────────────────────────────────────────────────────────────

    #[test]
    fn rejects_unknown_tokenizer_type() {
        let dir = make_dir();
        write_json(
            &dir.path().join("tokenizer.json"),
            r#"{"model": {"type": "MysteryTokenizer", "vocab": {}}}"#,
        );
        let err = GgufTokenizer::from_hf_dir(dir.path()).unwrap_err();
        let msg = format!("{err}");
        assert!(
            msg.contains("MysteryTokenizer"),
            "expected mention of unknown type, got: {msg}"
        );
    }
}
