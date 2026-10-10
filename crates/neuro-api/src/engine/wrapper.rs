//! Thin Rust wrapper around oul-c FFI.
//! Strict rule: NO Rust-side inference logic. Sampling = greedy argmax (5 lines).
//! All compute happens inside llama_decode (C++/Zig kernels).

use super::ffi;
use std::ffi::CString;
use std::os::raw::c_char;
use std::sync::Once;

static BACKEND_INIT: Once = Once::new();

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KvType {
    F16,
    Bf16,
    F32,
    Q4_0,
    Q4_1,
    Q5_0,
    Q5_1,
    Q8_0,
    Iq4Nl,
    Turbo2_0,
    Turbo3_0,
    Turbo4_0,
}

impl KvType {
    pub fn to_oul(self) -> std::os::raw::c_uint {
        match self {
            KvType::F16 => ffi::GGML_TYPE_F16,
            KvType::Bf16 => ffi::GGML_TYPE_BF16,
            KvType::F32 => ffi::GGML_TYPE_F32,
            KvType::Q4_0 => ffi::GGML_TYPE_Q4_0,
            KvType::Q4_1 => ffi::GGML_TYPE_Q4_1,
            KvType::Q5_0 => ffi::GGML_TYPE_Q5_0,
            KvType::Q5_1 => ffi::GGML_TYPE_Q5_1,
            KvType::Q8_0 => ffi::GGML_TYPE_Q8_0,
            KvType::Iq4Nl => ffi::GGML_TYPE_IQ4_NL,
            KvType::Turbo2_0 => ffi::GGML_TYPE_TURBO2_0,
            KvType::Turbo3_0 => ffi::GGML_TYPE_TURBO3_0,
            KvType::Turbo4_0 => ffi::GGML_TYPE_TURBO4_0,
        }
    }
    pub fn parse_pair(s: &str) -> Result<(KvType, KvType), String> {
        if let Ok(p) = parse_single(s) {
            return Ok((p, p));
        }
        if let Some(idx) = s.find('_') {
            if let (Ok(k), Ok(v)) = (parse_single(&s[..idx]), parse_single(&s[idx + 1..])) {
                return Ok((k, v));
            }
        }
        Err(format!("kv_mode '{}' inconnu", s))
    }
}

fn parse_single(s: &str) -> Result<KvType, String> {
    match s.to_lowercase().as_str() {
        "f16" => Ok(KvType::F16),
        "bf16" => Ok(KvType::Bf16),
        "f32" => Ok(KvType::F32),
        "q4_0" | "q4" => Ok(KvType::Q4_0),
        "q4_1" => Ok(KvType::Q4_1),
        "q5_0" | "q5" => Ok(KvType::Q5_0),
        "q5_1" => Ok(KvType::Q5_1),
        "q8_0" | "q8" => Ok(KvType::Q8_0),
        "iq4_nl" | "iq4nl" => Ok(KvType::Iq4Nl),
        "turbo2_0" | "turbo2" | "tq2" => Ok(KvType::Turbo2_0),
        "turbo3_0" | "turbo3" | "tq3" => Ok(KvType::Turbo3_0),
        "turbo4_0" | "turbo4" | "tq4" => Ok(KvType::Turbo4_0),
        other => Err(format!("kv_mode '{}' inconnu", other)),
    }
}

#[derive(Debug, Clone)]
pub struct SamplingParams {
    pub temperature: f32,
    pub top_k: usize,
    pub top_p: f32,
    pub min_p: f32,
    pub typical_p: f32,
    pub repetition_penalty: f32,
    pub repetition_window: usize,
    pub presence_penalty: f32,
    pub frequency_penalty: f32,
    pub seed: Option<u64>,
    pub logit_bias: std::collections::HashMap<i32, f32>,
    pub stop_tokens: Vec<i32>,
}

impl Default for SamplingParams {
    fn default() -> Self {
        Self {
            temperature: 0.0,
            top_k: 0,
            top_p: 1.0,
            min_p: 0.0,
            typical_p: 1.0,
            repetition_penalty: 1.0,
            repetition_window: 256,
            presence_penalty: 0.0,
            frequency_penalty: 0.0,
            seed: None,
            logit_bias: std::collections::HashMap::new(),
            stop_tokens: Vec::new(),
        }
    }
}

/// Drain le plus long préfixe UTF-8 valide d'un buffer d'octets et le retourne
/// comme `String`. Les bytes laissés en queue (séquence multi-byte incomplète,
/// typiquement un emoji splité sur plusieurs tokens BPE) restent dans `buf`
/// pour être complétés à l'appel suivant. Une séquence confirmée invalide
/// (pas juste incomplète) est remplacée par `U+FFFD` et avancée.
pub(crate) fn drain_utf8(buf: &mut Vec<u8>) -> String {
    let mut out = String::new();
    loop {
        match std::str::from_utf8(buf) {
            Ok(s) => {
                out.push_str(s);
                buf.clear();
                return out;
            }
            Err(e) => {
                let valid = e.valid_up_to();
                out.push_str(unsafe { std::str::from_utf8_unchecked(&buf[..valid]) });
                match e.error_len() {
                    Some(n) => {
                        out.push('\u{FFFD}');
                        buf.drain(..valid + n);
                    }
                    None => {
                        buf.drain(..valid);
                        return out;
                    }
                }
            }
        }
    }
}

pub(crate) fn sample_token(logits: &[f32], params: &SamplingParams, recent: &[i32], rng: &mut impl rand::Rng) -> i32 {
    let mut adj: Vec<f32> = logits.to_vec();
    let n = adj.len();

    for (id, bias) in &params.logit_bias {
        let i = *id as usize;
        if i < n { adj[i] += *bias; }
    }

    if params.repetition_penalty > 1.0 {
        for &t in recent {
            let i = t as usize;
            if i < n {
                if adj[i] > 0.0 {
                    adj[i] /= params.repetition_penalty;
                } else {
                    adj[i] *= params.repetition_penalty;
                }
            }
        }
    }

    if params.presence_penalty != 0.0 {
        for &t in recent {
            let i = t as usize;
            if i < n { adj[i] -= params.presence_penalty; }
        }
    }
    if params.frequency_penalty != 0.0 {
        let mut counts: std::collections::HashMap<i32, u32> = std::collections::HashMap::new();
        for &t in recent { *counts.entry(t).or_insert(0) += 1; }
        for (id, c) in counts.iter() {
            let i = *id as usize;
            if i < n { adj[i] -= params.frequency_penalty * (*c as f32); }
        }
    }

    if params.temperature <= 1e-6 {
        let (mut best_id, mut best_v) = (0i32, f32::NEG_INFINITY);
        for (i, &v) in adj.iter().enumerate() {
            if v > best_v {
                best_v = v;
                best_id = i as i32;
            }
        }
        return best_id;
    }

    let inv_temp = 1.0 / params.temperature;
    for v in adj.iter_mut() {
        *v *= inv_temp;
    }

    let top_k = if params.top_k == 0 { n } else { params.top_k.min(n) };
    let mut indices: Vec<usize> = (0..n).collect();
    indices.sort_unstable_by(|&a, &b|
        adj[b].partial_cmp(&adj[a]).unwrap_or(std::cmp::Ordering::Equal)
    );
    indices.truncate(top_k);

    let max_logit = adj[indices[0]];
    let exps: Vec<f32> = indices.iter().map(|&i| (adj[i] - max_logit).exp()).collect();
    let sum: f32 = exps.iter().sum();
    let probs: Vec<f32> = exps.iter().map(|&e| e / sum).collect();

    let mut nucleus_n = if params.top_p < 1.0 && params.top_p > 0.0 {
        let mut cum = 0.0;
        let mut cutoff = probs.len();
        for (i, &p) in probs.iter().enumerate() {
            cum += p;
            if cum >= params.top_p {
                cutoff = i + 1;
                break;
            }
        }
        cutoff
    } else {
        probs.len()
    };

    if params.min_p > 0.0 && !probs.is_empty() {
        let p_top = probs[0];
        let threshold = params.min_p * p_top;
        let mut cutoff = 0usize;
        for (rank, &p) in probs.iter().enumerate().take(nucleus_n) {
            if p < threshold { break; }
            cutoff = rank + 1;
        }
        if cutoff > 0 { nucleus_n = cutoff; }
    }

    let kept_sum: f32 = probs[..nucleus_n].iter().sum();
    let r: f32 = rng.gen::<f32>() * kept_sum;
    let mut acc = 0.0;
    for i in 0..nucleus_n {
        acc += probs[i];
        if r < acc {
            return indices[i] as i32;
        }
    }
    indices[nucleus_n - 1] as i32
}

pub struct Engine {
    model: *mut ffi::llama_model,
    ctx: *mut ffi::llama_context,
    vocab: *const ffi::llama_vocab,
    vocab_size: i32,
    n_ctx: u32,
    n_batch: u32,
    eog_cache: Vec<bool>,
    /// Vision encoder + projector (mmproj). None tant que `load_mmproj` n'a pas
    /// été appelé. Lié au `llama_model` ci-dessus — le drop ordre est garanti
    /// (mtmd.drop() avant model_free dans Drop impl).
    pub(crate) mtmd: Option<super::vision::MtmdContext>,
}

unsafe impl Send for Engine {}

#[derive(Debug, Clone)]
pub struct LoadOpts {
    pub path: String,
    pub n_ctx: u32,
    pub n_threads: i32,
    pub kv_mode: Option<String>,
    /// Charge en mode embeddings (pour BGE/E5/etc.) — `llama_get_embeddings`
    /// renverra le vecteur après chaque decode.
    pub embeddings: bool,
    /// Capacité multi-session pour le KV cache (default 1).
    /// Doit être ≥ nombre de sessions concurrentes prévu via le scheduler
    /// in-flight (cf. `crate::inflight`). Chaque seq consomme ~n_ctx KV slots.
    pub n_seq_max: u32,
}

impl Engine {
    pub fn load(opts: &LoadOpts) -> Result<Self, String> {
        BACKEND_INIT.call_once(|| unsafe { ffi::llama_backend_init() });

        let path_c = CString::new(opts.path.as_str()).map_err(|e| e.to_string())?;
        let mparams = unsafe { ffi::llama_model_default_params() };
        let model = unsafe { ffi::llama_model_load_from_file(path_c.as_ptr(), mparams) };
        if model.is_null() {
            return Err(format!("model load failed: {}", opts.path));
        }
        let vocab = unsafe { ffi::llama_model_get_vocab(model) };
        let vocab_size = unsafe { ffi::llama_vocab_n_tokens(vocab) };

        let mut cparams = unsafe { ffi::llama_context_default_params() };
        cparams.n_ctx = opts.n_ctx;
        cparams.n_batch = 2048;
        cparams.n_ubatch = 512;
        cparams.n_threads = opts.n_threads;
        cparams.n_threads_batch = opts.n_threads;
        cparams.embeddings = opts.embeddings;
        // Multi-session : si > 1, le KV cache est partitionné en n_seq_max seqs.
        if opts.n_seq_max > 1 {
            cparams.n_seq_max = opts.n_seq_max;
        }
        let n_batch_saved = cparams.n_batch;
        if let Some(kv) = opts.kv_mode.as_deref() {
            let (k, v) = KvType::parse_pair(kv)?;
            cparams.type_k = k.to_oul();
            cparams.type_v = v.to_oul();
        }

        let ctx = unsafe { ffi::llama_init_from_model(model, cparams) };
        if ctx.is_null() {
            unsafe { ffi::llama_model_free(model) };
            return Err("ctx init failed".into());
        }

        let mut eog_cache = vec![false; vocab_size as usize];
        for (id, slot) in eog_cache.iter_mut().enumerate() {
            *slot = unsafe { ffi::llama_vocab_is_eog(vocab, id as i32) };
        }

        Ok(Engine {
            model,
            ctx,
            vocab,
            vocab_size,
            n_ctx: opts.n_ctx,
            n_batch: n_batch_saved,
            eog_cache,
            mtmd: None,
        })
    }

    /// Charge un fichier mmproj.gguf (vision encoder + projector LFM2-VL,
    /// Qwen-VL, LLaVA, etc.) attaché au modèle texte de ce slot. Doit être
    /// appelé après `load`. Idempotent : remplace le mtmd_context précédent.
    pub fn load_mmproj(&mut self, mmproj_path: &str, n_threads: i32) -> Result<(), String> {
        let mtmd = unsafe {
            super::vision::MtmdContext::init_from_file(mmproj_path, self.model, n_threads)?
        };
        self.mtmd = Some(mtmd);
        Ok(())
    }

    pub fn has_mmproj(&self) -> bool {
        self.mtmd.is_some()
    }

    /// Dimension des embeddings de sortie. Utile pour les modèles chargés en
    /// mode `embeddings=true` (retourne 0 si le mode embedding n'est pas actif).
    pub fn embedding_dim(&self) -> usize {
        if self.model.is_null() { return 0; }
        unsafe { ffi::llama_n_embd(self.model) as usize }
    }

    /// Prefill avec texte+images via mtmd_helper_eval_chunks, puis génère
    /// jusqu'à `max_new_tokens`. Le marker `<__media__>` (ou `mtmd_default_marker`)
    /// dans `prompt_with_markers` indique où chaque image s'insère.
    ///
    /// Si `mtmd` n'est pas chargé OU si `images` est vide → fallback `generate`.
    #[cfg(mtmd_enabled)]
    pub fn generate_with_images<F>(
        &mut self,
        prompt_with_markers: &str,
        images: &[&[u8]],
        max_new_tokens: usize,
        params: &SamplingParams,
        mut on_chunk: F,
    ) -> Result<usize, String>
    where
        F: FnMut(&str) -> bool,
    {
        // Pas d'images ou pas de mtmd → path texte standard.
        if images.is_empty() || self.mtmd.is_none() {
            return self.generate(prompt_with_markers, max_new_tokens, params, on_chunk);
        }
        self.clear_kv();

        // Prefill complet : text+images via mtmd helper. On déplace temporairement
        // le mtmd pour éviter le conflit borrow mutable/immutable sur self.
        let mtmd = self.mtmd.take().unwrap();
        let new_n_past_result = unsafe {
            mtmd.eval_text_and_images(self.ctx, prompt_with_markers, images, 0, 0, self.n_batch as i32)
        };
        self.mtmd = Some(mtmd);
        let new_n_past = new_n_past_result?;

        // Boucle de génération (greedy/sample), identique à `generate` mais sans
        // re-prefill du prompt — on continue à partir de new_n_past.
        let mut pos: i32 = new_n_past;
        let mut produced = 0usize;
        let window = params.repetition_window.max(1);
        let mut recent: std::collections::VecDeque<i32> = std::collections::VecDeque::with_capacity(window);
        let mut rng = rand::thread_rng();
        let mut byte_carry: Vec<u8> = Vec::with_capacity(8);

        for _ in 0..max_new_tokens {
            let logits = unsafe { ffi::llama_get_logits_ith(self.ctx, -1) };
            if logits.is_null() {
                return Err("get_logits returned null".into());
            }
            let logits_slice: &[f32] =
                unsafe { std::slice::from_raw_parts(logits, self.vocab_size as usize) };
            let recent_slice: Vec<i32> = recent.iter().copied().collect();
            let next_id = sample_token(logits_slice, params, &recent_slice, &mut rng);

            if (next_id as usize) < self.eog_cache.len() && self.eog_cache[next_id as usize] {
                break;
            }
            byte_carry.extend_from_slice(&self.token_to_bytes(next_id));
            let piece = drain_utf8(&mut byte_carry);
            if !piece.is_empty() && !on_chunk(&piece) {
                break;
            }
            recent.push_back(next_id);
            if recent.len() > window {
                recent.pop_front();
            }
            self.decode_batch(&[next_id], pos)?;
            pos += 1;
            produced += 1;
            if pos as u32 >= self.n_ctx {
                break;
            }
        }
        if !byte_carry.is_empty() {
            let tail = String::from_utf8_lossy(&byte_carry).into_owned();
            let _ = on_chunk(&tail);
        }
        Ok(produced)
    }

    /// Stub quand mtmd absent : forward au path texte (les images sont ignorées
    /// silencieusement, le marker reste dans le prompt — comportement attendu
    /// du runtime sans vision).
    #[cfg(not(mtmd_enabled))]
    pub fn generate_with_images<F>(
        &mut self,
        prompt_with_markers: &str,
        _images: &[&[u8]],
        max_new_tokens: usize,
        params: &SamplingParams,
        on_chunk: F,
    ) -> Result<usize, String>
    where
        F: FnMut(&str) -> bool,
    {
        self.generate(prompt_with_markers, max_new_tokens, params, on_chunk)
    }

    pub fn vocab_size(&self) -> i32 {
        self.vocab_size
    }

    /// Clear KV cache (resets context to empty). Call between unrelated requests.
    pub fn clear_kv(&mut self) {
        unsafe {
            let mem = ffi::llama_get_memory(self.ctx as *const _);
            if !mem.is_null() {
                ffi::llama_memory_clear(mem, true);
            }
        }
    }

    /// Vide les tokens KV d'une seq spécifique sur tout son range.
    /// Utilisé par le scheduler in-flight pour libérer un slot quand
    /// une session termine sans purger les autres seqs actives.
    pub fn clear_kv_seq(&mut self, seq_id: i32) {
        unsafe {
            let mem = ffi::llama_get_memory(self.ctx as *const _);
            if !mem.is_null() {
                ffi::llama_memory_seq_rm(mem, seq_id, -1, -1);
            }
        }
    }

    /// Donne un accès brut au ctx pour le scheduler in-flight qui construit
    /// son propre `llama_batch` multi-seq. Le scheduler appelle directement
    /// `ffi::llama_decode` + `ffi::llama_get_logits_ith`.
    #[doc(hidden)]
    pub fn ctx_raw(&self) -> *mut ffi::llama_context {
        self.ctx
    }

    /// Idem pour le vocab (sampling côté scheduler).
    #[doc(hidden)]
    pub fn vocab_raw(&self) -> *const ffi::llama_vocab {
        self.vocab
    }

    pub fn eog(&self, token: i32) -> bool {
        (token as usize) < self.eog_cache.len() && self.eog_cache[token as usize]
    }

    pub fn n_batch(&self) -> u32 {
        self.n_batch
    }

    pub fn n_ctx(&self) -> u32 {
        self.n_ctx
    }

    /// Format messages avec le chat template approprié à la famille du modèle.
    ///
    /// **Avant** : hardcodé ChatML — cassait silencieusement Llama-2/3, Mistral,
    /// Mixtral, Gemma, Phi-3 (qui hallucinaient car le prompt ne matchait pas
    /// les tokens d'entraînement). **Après** : on accepte un `template`
    /// explicite (cf. [`ChatTemplate`]). Le caller doit passer le bon template
    /// (détecté au load via `ChatTemplate::detect_from_name`).
    pub fn apply_chat_template(
        &self,
        messages: &[(String, String)],
        add_assistant: bool,
        template: super::chat_template::ChatTemplate,
    ) -> Result<String, String> {
        Ok(super::chat_template::apply(template, messages, add_assistant))
    }

    /// Détecte le chat template depuis le GGUF (tokenizer.chat_template).
    /// Ne tient pas compte des marqueurs `<think>` — MiniCPM/Qwen2.5-VL
    /// sont traités comme du ChatML (le mode reasoning fuit en anglais).
    pub fn detect_template(&self) -> super::chat_template::ChatTemplate {
        unsafe {
            let cstr = ffi::llama_model_chat_template(self.model, std::ptr::null());
            if !cstr.is_null() {
                let raw = std::ffi::CStr::from_ptr(cstr).to_string_lossy();
                if raw.contains("<|start_header_id|>") {
                    return super::chat_template::ChatTemplate::Llama3;
                }
                if raw.contains("[INST") {
                    return super::chat_template::ChatTemplate::Llama2;
                }
                if raw.contains("<start_of_turn>") {
                    return super::chat_template::ChatTemplate::Gemma;
                }
                // <think> est IGNORÉ — MiniCPM → ChatML
            }
        }
        super::chat_template::ChatTemplate::Chatml
    }

    pub fn tokenize(&self, text: &str, add_special: bool) -> Result<Vec<i32>, String> {
        let text_c = text.as_bytes();
        let mut buf = vec![0i32; text.len() + 8];
        let n = unsafe {
            ffi::llama_tokenize(
                self.vocab,
                text_c.as_ptr() as *const c_char,
                text_c.len() as i32,
                buf.as_mut_ptr(),
                buf.len() as i32,
                add_special,
                true,
            )
        };
        if n < 0 {
            buf.resize((-n) as usize, 0);
            let n2 = unsafe {
                ffi::llama_tokenize(
                    self.vocab,
                    text_c.as_ptr() as *const c_char,
                    text_c.len() as i32,
                    buf.as_mut_ptr(),
                    buf.len() as i32,
                    add_special,
                    false,
                )
            };
            if n2 < 0 {
                return Err(format!("tokenize failed: {}", n2));
            }
            buf.truncate(n2 as usize);
        } else {
            buf.truncate(n as usize);
        }
        Ok(buf)
    }

    pub fn token_to_bytes(&self, token: i32) -> Vec<u8> {
        let mut buf = [0i8; 256];
        let n = unsafe {
            ffi::llama_token_to_piece(
                self.vocab,
                token,
                buf.as_mut_ptr() as *mut c_char,
                buf.len() as i32,
                0,
                false,
            )
        };
        if n <= 0 {
            return Vec::new();
        }
        let bytes: &[u8] = unsafe { std::slice::from_raw_parts(buf.as_ptr() as *const u8, n as usize) };
        bytes.to_vec()
    }

    pub fn token_to_piece(&self, token: i32) -> String {
        String::from_utf8_lossy(&self.token_to_bytes(token)).into_owned()
    }

    fn decode_batch(&mut self, tokens: &[i32], pos_offset: i32) -> Result<(), String> {
        let n = tokens.len() as i32;
        let mut batch = unsafe { ffi::llama_batch_init(n, 0, 1) };
        unsafe {
            for (i, t) in tokens.iter().enumerate() {
                *batch.token.add(i) = *t;
                *batch.pos.add(i) = pos_offset + i as i32;
                *batch.n_seq_id.add(i) = 1;
                *(*batch.seq_id.add(i)).add(0) = 0;
                *batch.logits.add(i) = if i == tokens.len() - 1 { 1 } else { 0 };
            }
            batch.n_tokens = n;
        }
        let rc = unsafe { ffi::llama_decode(self.ctx, batch) };
        unsafe { ffi::llama_batch_free(batch) };
        if rc != 0 {
            return Err(format!("decode failed: {}", rc));
        }
        Ok(())
    }

    pub fn generate<F>(&mut self, prompt: &str, max_new_tokens: usize, params: &SamplingParams, mut on_chunk: F) -> Result<usize, String>
    where
        F: FnMut(&str) -> bool,
    {
        self.clear_kv();
        let prompt_tokens = self.tokenize(prompt, true)?;
        if prompt_tokens.is_empty() {
            return Err("empty prompt tokens".into());
        }
        let n_batch = self.n_batch as usize;
        let mut processed = 0usize;
        while processed < prompt_tokens.len() {
            let end = (processed + n_batch).min(prompt_tokens.len());
            self.decode_batch(&prompt_tokens[processed..end], processed as i32)?;
            processed = end;
        }

        let mut pos: i32 = prompt_tokens.len() as i32;
        let mut produced = 0usize;
        let window = params.repetition_window.max(1);
        let mut recent: std::collections::VecDeque<i32> =
            prompt_tokens.iter().rev().take(window).copied().collect();
        let mut rng = rand::thread_rng();
        let mut byte_carry: Vec<u8> = Vec::with_capacity(8);

        for _ in 0..max_new_tokens {
            let logits = unsafe { ffi::llama_get_logits_ith(self.ctx, -1) };
            if logits.is_null() {
                return Err("get_logits returned null".into());
            }
            let logits_slice: &[f32] = unsafe { std::slice::from_raw_parts(logits, self.vocab_size as usize) };
            let recent_slice: Vec<i32> = recent.iter().copied().collect();
            let next_id = sample_token(logits_slice, params, &recent_slice, &mut rng);

            if (next_id as usize) < self.eog_cache.len() && self.eog_cache[next_id as usize] {
                break;
            }
            byte_carry.extend_from_slice(&self.token_to_bytes(next_id));
            let piece = drain_utf8(&mut byte_carry);
            if !piece.is_empty() && !on_chunk(&piece) {
                break;
            }
            recent.push_back(next_id);
            if recent.len() > window {
                recent.pop_front();
            }
            self.decode_batch(&[next_id], pos)?;
            pos += 1;
            produced += 1;
            if pos as u32 >= self.n_ctx {
                break;
            }
        }
        if !byte_carry.is_empty() {
            let tail = String::from_utf8_lossy(&byte_carry).into_owned();
            let _ = on_chunk(&tail);
        }
        Ok(produced)
    }

    pub fn generate_greedy<F>(&mut self, prompt: &str, max_new_tokens: usize, on_chunk: F) -> Result<usize, String>
    where
        F: FnMut(&str) -> bool,
    {
        self.generate(prompt, max_new_tokens, &SamplingParams::default(), on_chunk)
    }

    // ────────────────────────────────────────────────────────────────────────
    // Helpers speculative decoding (utilisés par CbScheduler::spec_decode)
    // ────────────────────────────────────────────────────────────────────────

    /// Décode un batch de tokens en demandant les logits à CHAQUE position.
    /// Utilisé par le verify step du spec decoding : on pousse les N tokens
    /// proposés par le draft, on récupère les N+1 logits (1 par position) pour
    /// comparer l'argmax du main avec le draft à chaque rank.
    ///
    /// Retourne `Vec<Vec<f32>>` de longueur `tokens.len()` — `logits[i]` =
    /// distribution sortie après avoir vu `tokens[..=i]` à la position
    /// `pos_start + i`. Le scheduler peut sampler le token suivant chaque
    /// position pour comparer avec le draft.
    pub fn decode_batch_get_logits(
        &mut self,
        tokens: &[i32],
        pos_start: i32,
        seq_id: i32,
    ) -> Result<Vec<Vec<f32>>, String> {
        if tokens.is_empty() {
            return Ok(Vec::new());
        }
        let n = tokens.len() as i32;
        let mut batch = unsafe { ffi::llama_batch_init(n, 0, 1) };
        unsafe {
            for (i, t) in tokens.iter().enumerate() {
                *batch.token.add(i) = *t;
                *batch.pos.add(i) = pos_start + i as i32;
                *batch.n_seq_id.add(i) = 1;
                *(*batch.seq_id.add(i)).add(0) = seq_id;
                *batch.logits.add(i) = 1; // logits demandés à TOUTES les positions
            }
            batch.n_tokens = n;
        }
        let rc = unsafe { ffi::llama_decode(self.ctx, batch) };
        if rc != 0 {
            unsafe { ffi::llama_batch_free(batch) };
            return Err(format!("decode_batch_get_logits failed: rc={}", rc));
        }
        let vocab = self.vocab_size as usize;
        let mut out: Vec<Vec<f32>> = Vec::with_capacity(tokens.len());
        for i in 0..tokens.len() {
            let ptr = unsafe { ffi::llama_get_logits_ith(self.ctx, i as i32) };
            if ptr.is_null() {
                unsafe { ffi::llama_batch_free(batch) };
                return Err(format!("logits null at batch_idx={}", i));
            }
            let s: &[f32] = unsafe { std::slice::from_raw_parts(ptr, vocab) };
            out.push(s.to_vec());
        }
        unsafe { ffi::llama_batch_free(batch) };
        Ok(out)
    }

    /// Prefill un prompt sur une seq donnée (pour spec decode : draft et main
    /// doivent être initialisés avec le même prompt). Retourne la position
    /// suivante (== prompt_tokens.len()).
    pub fn prefill_seq(&mut self, prompt_tokens: &[i32], seq_id: i32) -> Result<i32, String> {
        if prompt_tokens.is_empty() {
            return Err("empty prompt".into());
        }
        let n_batch = self.n_batch as usize;
        let mut processed = 0usize;
        while processed < prompt_tokens.len() {
            let end = (processed + n_batch).min(prompt_tokens.len());
            self.decode_batch_seq(&prompt_tokens[processed..end], processed as i32, seq_id)?;
            processed = end;
        }
        Ok(prompt_tokens.len() as i32)
    }

    /// Variante de `decode_batch` qui prend un seq_id explicite (pas hardcode 0)
    /// et émet `logits=1` uniquement sur le dernier token (utilisé par le path
    /// classique generate). Pour spec decode, utiliser `decode_batch_get_logits`.
    pub fn decode_batch_seq(&mut self, tokens: &[i32], pos_offset: i32, seq_id: i32) -> Result<(), String> {
        if tokens.is_empty() {
            return Ok(());
        }
        let n = tokens.len() as i32;
        let mut batch = unsafe { ffi::llama_batch_init(n, 0, 1) };
        unsafe {
            for (i, t) in tokens.iter().enumerate() {
                *batch.token.add(i) = *t;
                *batch.pos.add(i) = pos_offset + i as i32;
                *batch.n_seq_id.add(i) = 1;
                *(*batch.seq_id.add(i)).add(0) = seq_id;
                *batch.logits.add(i) = if i == tokens.len() - 1 { 1 } else { 0 };
            }
            batch.n_tokens = n;
        }
        let rc = unsafe { ffi::llama_decode(self.ctx, batch) };
        unsafe { ffi::llama_batch_free(batch) };
        if rc != 0 {
            return Err(format!("decode failed: {}", rc));
        }
        Ok(())
    }

    /// Pop les K derniers tokens du KV cache pour une seq donnée (rollback
    /// après rejection en spec decode).
    pub fn pop_kv_seq(&mut self, seq_id: i32, pos_from: i32) {
        unsafe {
            let mem = ffi::llama_get_memory(self.ctx as *const _);
            if !mem.is_null() {
                ffi::llama_memory_seq_rm(mem, seq_id, pos_from, -1);
            }
        }
    }

    /// Calcule l'embedding d'un texte. Le slot DOIT avoir été chargé avec
    /// `LoadOpts.embeddings = true` (sinon `llama_get_embeddings` retourne null).
    /// Retourne le vecteur f32 normalisé L2, padded/truncated à 1024 dims.
    pub fn embed(&mut self, text: &str) -> Result<Vec<f32>, String> {
        self.clear_kv();
        let tokens = self.tokenize(text, true)?;
        if tokens.is_empty() {
            return Err("empty tokenization".into());
        }
        // Cap à n_ctx pour ne pas overflow ; les modèles BGE/E5 attendent
        // typiquement ≤ 512 tokens par séquence.
        let cap = (self.n_ctx as usize).min(8192);
        let tokens = if tokens.len() > cap { &tokens[..cap] } else { &tokens[..] };

        let n_batch = self.n_batch as usize;
        let mut processed = 0usize;
        while processed < tokens.len() {
            let end = (processed + n_batch).min(tokens.len());
            self.decode_batch(&tokens[processed..end], processed as i32)?;
            processed = end;
        }

        let n_embd = unsafe { ffi::llama_n_embd(self.model) } as usize;
        if n_embd == 0 {
            return Err("n_embd=0 (model not loaded with embeddings=true ?)".into());
        }
        let ptr = unsafe { ffi::llama_get_embeddings_seq(self.ctx, 0) };
        let ptr = if ptr.is_null() {
            unsafe { ffi::llama_get_embeddings(self.ctx) }
        } else {
            ptr
        };
        if ptr.is_null() {
            return Err("llama_get_embeddings returned null (slot not in embedding mode ?)".into());
        }
        let mut v = unsafe { std::slice::from_raw_parts(ptr, n_embd) }.to_vec();
        // L2 normalize
        let norm: f32 = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        if norm > 1e-6 {
            for x in v.iter_mut() {
                *x /= norm;
            }
        }
        // Pad/truncate à 1024 (la table SQL impose vector(1024)).
        if v.len() < 1024 {
            v.resize(1024, 0.0);
        } else if v.len() > 1024 {
            v.truncate(1024);
        }
        Ok(v)
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        // ORDRE CRITIQUE : mtmd (qui détient un ptr vers `model`) DOIT être libéré
        // avant `llama_model_free`. Le drop natural des fields se fait dans l'ordre
        // de déclaration, mais on force explicitement pour éviter toute surprise.
        self.mtmd = None;
        if !self.ctx.is_null() {
            unsafe { ffi::llama_free(self.ctx) };
            self.ctx = std::ptr::null_mut();
        }
        if !self.model.is_null() {
            unsafe { ffi::llama_model_free(self.model) };
            self.model = std::ptr::null_mut();
        }
    }
}
