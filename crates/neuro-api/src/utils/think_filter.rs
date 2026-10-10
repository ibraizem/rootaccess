//! Strip `<think>...</think>` reasoning traces émis par les chain-of-thought
//! models (Qwen3-Thinking, DeepSeek-R1, etc.) avant exposition au user ou
//! réinjection dans un parser downstream (JSON, ligne-par-ligne…).
//!
//! Deux modes :
//! - [`strip_think_tags`] : blocking, prend un texte complet.
//! - [`ThinkStripper`]    : stateful, token-par-token pour le streaming SSE.
//!
//! Variantes de tags reconnues : `<think>`, `<thinking>`, et leurs fermetures.
//! On accepte aussi les attributs (`<think attr="x">`) en cherchant le premier
//! `>` après `<think`.

/// Strip tous les blocs `<think>...</think>` d'un texte complet.
///
/// - Bloc clos normalement → contenu retiré, le reste préservé.
/// - Bloc non clos (modèle tronqué) → tout depuis `<think` à EOF est dropé.
/// - Pas de bloc `<think>` détecté → texte renvoyé tel quel.
///
/// Le résultat est `trim()` à la fin (les modèles laissent souvent un `\n\n`
/// après `</think>`).
pub fn strip_think_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut cur = input;

    loop {
        match cur.find("<think") {
            None => {
                out.push_str(cur);
                break;
            }
            Some(p) => {
                out.push_str(&cur[..p]);
                let rest = &cur[p..];
                // Saute jusqu'au `>` qui termine le tag d'ouverture.
                let after_open = match rest.find('>') {
                    Some(g) => &rest[g + 1..],
                    None => {
                        // Tag d'ouverture tronqué — drop le reste.
                        break;
                    }
                };
                // Cherche `</think...>`.
                match after_open.find("</think") {
                    None => {
                        // Pas de fermeture — drop le reste.
                        break;
                    }
                    Some(c) => {
                        let close_rest = &after_open[c..];
                        cur = match close_rest.find('>') {
                            Some(g) => &close_rest[g + 1..],
                            None => break,
                        };
                    }
                }
            }
        }
    }

    out.trim().to_string()
}

/// Stripper stateful pour streams token-par-token. Le modèle émet des chunks
/// incrémentaux et un tag peut traverser plusieurs chunks (`<thi` + `nk>` +
/// `…raisonnement…` + `</thi` + `nk>`). [`feed`] retourne uniquement les bytes
/// qu'on a confirmé être en-dehors d'un bloc `<think>`.
///
/// Latence : au plus `MAX_PARTIAL_TAG` (8) bytes de buffer = quelques ms à
/// vitesse de génération typique (20-100 tok/s).
pub struct ThinkStripper {
    pending: String,
    in_think: bool,
}

/// Longueur max d'un préfixe de tag qu'on garde en buffer pour résoudre les
/// tags coupés à cheval. `</think` fait 7 chars — on prend 7 pour être safe.
const MAX_PARTIAL_TAG: usize = 7;

impl ThinkStripper {
    pub fn new() -> Self {
        Self {
            pending: String::new(),
            in_think: false,
        }
    }

    /// Pousse un nouveau chunk et retourne ce qui peut être émis safely.
    pub fn feed(&mut self, chunk: &str) -> String {
        self.pending.push_str(chunk);
        let mut out = String::new();

        loop {
            if !self.in_think {
                match self.pending.find("<think") {
                    Some(p) => {
                        out.push_str(&self.pending[..p]);
                        let rest = self.pending[p..].to_string();
                        match rest.find('>') {
                            Some(g) => {
                                self.in_think = true;
                                self.pending = rest[g + 1..].to_string();
                                // continue la boucle pour chercher le close
                            }
                            None => {
                                // Tag d'ouverture partiel — wait next chunk
                                self.pending = rest;
                                return out;
                            }
                        }
                    }
                    None => {
                        // Pas de `<think` — émets tout sauf un éventuel
                        // suffixe qui pourrait être un préfixe partiel.
                        let safe = safe_emit_len(&self.pending);
                        out.push_str(&self.pending[..safe]);
                        let tail = self.pending[safe..].to_string();
                        self.pending = tail;
                        return out;
                    }
                }
            } else {
                match self.pending.find("</think") {
                    Some(p) => {
                        let rest = self.pending[p..].to_string();
                        match rest.find('>') {
                            Some(g) => {
                                self.in_think = false;
                                self.pending = rest[g + 1..].to_string();
                            }
                            None => {
                                // Tag de fermeture partiel — keep just from `</`
                                self.pending = rest;
                                return out;
                            }
                        }
                    }
                    None => {
                        // Pas de `</think` — drop pending sauf préfixe partiel.
                        let safe = safe_emit_len(&self.pending);
                        // En mode in_think on DROP les bytes safe (raisonnement).
                        let tail = self.pending[safe..].to_string();
                        self.pending = tail;
                        return out;
                    }
                }
            }
        }
    }

    /// Vide tout le pending. À appeler quand le stream est terminé.
    /// Si on est encore in_think (modèle coupé), retourne `""`.
    pub fn flush(&mut self) -> String {
        if self.in_think {
            self.pending.clear();
            self.in_think = false;
            return String::new();
        }
        let out = std::mem::take(&mut self.pending);
        out
    }
}

impl Default for ThinkStripper {
    fn default() -> Self {
        Self::new()
    }
}

/// Stripper "scratchpad" — supprime le préambule chain-of-thought des reasoning
/// models qui ne respectent pas le system prompt (préfixes type `Let me…`,
/// `Source 1:`, `Now, write the response.`…).
///
/// Stratégie :
/// - Tampon les premiers tokens jusqu'à ce qu'un signal indique que la vraie
///   réponse a commencé (heading markdown `##` / `# `, longueur dépassée,
///   timeout).
/// - Au moment du flush, applique en boucle une blacklist de patterns sur les
///   lignes de tête pour gommer les phrases CoT résiduelles.
/// - Une fois "started", tous les tokens passent en transparence (pas de
///   buffering supplémentaire).
///
/// Le caller doit appeler [`ScratchpadStripper::feed`] sur chaque token reçu et
/// [`ScratchpadStripper::flush`] à la fin du stream. La méthode
/// [`ScratchpadStripper::should_emit_start`] indique quand émettre l'événement
/// `answer_start` exactement une fois (juste avant la première sortie utile).
pub struct ScratchpadStripper {
    buffer: String,
    started: bool,
    start_signaled: bool,
    first_token_at: Option<std::time::Instant>,
    timeout: std::time::Duration,
    max_buffer_chars: usize,
}

impl ScratchpadStripper {
    pub fn new() -> Self {
        Self {
            buffer: String::new(),
            started: false,
            start_signaled: false,
            first_token_at: None,
            timeout: std::time::Duration::from_secs(1),
            max_buffer_chars: 400,
        }
    }

    /// Mode passthrough : aucun buffering, le premier token passe directement.
    /// Utilise pour les SLM non-thinking (350M, 1.2B instruct) où il n'y a pas
    /// de CoT à stripper — économise 0-5s de latence au TTFS.
    pub fn passthrough() -> Self {
        Self {
            buffer: String::new(),
            started: true,
            start_signaled: false,
            first_token_at: None,
            timeout: std::time::Duration::from_secs(1),
            max_buffer_chars: 400,
        }
    }

    /// Pousse un nouveau token. Retourne le texte prêt à streamer (vide tant
    /// qu'on n'a pas franchi le guard).
    pub fn feed(&mut self, chunk: &str) -> String {
        if chunk.is_empty() {
            return String::new();
        }
        if self.first_token_at.is_none() {
            self.first_token_at = Some(std::time::Instant::now());
        }

        if self.started {
            // Phase nominale : passthrough complet.
            return chunk.to_string();
        }

        self.buffer.push_str(chunk);

        if self.should_flush() {
            self.started = true;
            self.cleanup_buffer();
            return std::mem::take(&mut self.buffer);
        }

        String::new()
    }

    /// Indique si le guard a été franchi. Le caller doit checker ceci APRÈS
    /// chaque `feed` (qui peut retourner du texte non-vide) pour décider quand
    /// émettre `AnswerStart`.
    pub fn should_emit_start(&mut self) -> bool {
        if self.started && !self.start_signaled {
            self.start_signaled = true;
            return true;
        }
        false
    }

    /// Vide le buffer en fin de stream. Si le guard n'a jamais été franchi,
    /// le buffer est nettoyé et retourné (et `should_emit_start` redeviendra
    /// vrai une dernière fois).
    pub fn flush(&mut self) -> String {
        if self.started {
            return std::mem::take(&mut self.buffer);
        }
        // Stream terminé sans guard franchi — on flush ce qu'on a, nettoyé.
        self.started = true;
        self.cleanup_buffer();
        std::mem::take(&mut self.buffer)
    }

    fn should_flush(&self) -> bool {
        if has_markdown_heading(&self.buffer) {
            return true;
        }
        let trimmed_len = self.buffer.trim().chars().count();
        // Hard ceiling : même si la queue ressemble à du CoT, on ne laisse
        // jamais le buffer grossir au-delà de 4× la cible douce. Sans ce
        // garde-fou, un modèle qui enchaîne 100 `Source N:` peut faire
        // ballonner la mémoire jusqu'à ce que le timeout 5s déclenche.
        if trimmed_len >= self.max_buffer_chars.saturating_mul(4) {
            return true;
        }
        if trimmed_len >= self.max_buffer_chars {
            let tail: String = self
                .buffer
                .chars()
                .rev()
                .take(80)
                .collect::<String>()
                .chars()
                .rev()
                .collect();
            if !tail_looks_like_cot(&tail) {
                return true;
            }
        }
        if let Some(t0) = self.first_token_at {
            if t0.elapsed() >= self.timeout {
                return true;
            }
        }
        false
    }

    /// Override de `max_buffer_chars` pour les tests — permet d'exercer le
    /// hard cap sans avoir à pousser 1600+ chars dans le buffer.
    #[cfg(test)]
    pub fn with_max_buffer_chars(mut self, n: usize) -> Self {
        self.max_buffer_chars = n;
        self
    }

    /// Override du timeout pour les tests — utile si on veut vérifier le
    /// déclenchement timeout sans bloquer 5s.
    #[cfg(test)]
    #[allow(dead_code)]
    pub fn with_timeout(mut self, d: std::time::Duration) -> Self {
        self.timeout = d;
        self
    }

    fn cleanup_buffer(&mut self) {
        // Strip répétitif des lignes de tête qui matchent la blacklist CoT.
        loop {
            let trimmed = self.buffer.trim_start_matches(['\n', '\r', ' ', '\t']);
            let offset = self.buffer.len() - trimmed.len();
            let (line_end, advance) = match trimmed.find('\n') {
                Some(p) => (p, p + 1),
                None => (trimmed.len(), trimmed.len()),
            };
            let line = &trimmed[..line_end];
            if line_matches_cot(line) {
                let new_start = offset + advance;
                self.buffer.replace_range(..new_start, "");
                continue;
            }
            // Strip leading whitespace une dernière fois et stop.
            let lead_ws = self
                .buffer
                .chars()
                .take_while(|c| matches!(c, '\n' | '\r' | ' ' | '\t'))
                .map(|c| c.len_utf8())
                .sum::<usize>();
            if lead_ws > 0 {
                self.buffer.replace_range(..lead_ws, "");
            }
            break;
        }
    }
}

impl Default for ScratchpadStripper {
    fn default() -> Self {
        Self::new()
    }
}

/// Heuristique : la queue (80 derniers chars) ressemble à une fin de phrase
/// CoT (style "Source 12:" ou "Now, let me…"). Si oui, on attend plus de
/// tokens avant de flush sur seuil longueur.
fn tail_looks_like_cot(tail: &str) -> bool {
    let t = tail.trim_end();
    let lower = t.to_ascii_lowercase();
    // Encore en plein dans une énumération de sources, ou phrase de transition.
    if lower.ends_with("let me structure:")
        || lower.ends_with("let me think")
        || lower.ends_with("now,")
        || lower.ends_with("now, write the response.")
        || lower.ends_with("based on the provided sources:")
        || lower.ends_with("based on the sources:")
    {
        return true;
    }
    // Pattern `Source NN:` sans retour à la ligne après.
    if let Some(last_line) = t.lines().last() {
        let ll = last_line.trim_start().to_ascii_lowercase();
        if ll.starts_with("source ") && ll.contains(':') {
            return true;
        }
    }
    false
}

fn has_markdown_heading(buf: &str) -> bool {
    for line in buf.lines() {
        let l = line.trim_start();
        if l.starts_with("## ") || l.starts_with("# ") || l.starts_with("### ") {
            return true;
        }
    }
    false
}

/// Renvoie true si la ligne matche un des patterns CoT à éliminer.
/// Case-insensitive sur le préfixe, anchored ^.
fn line_matches_cot(line: &str) -> bool {
    let l = line.trim();
    if l.is_empty() {
        return true; // ligne vide en tête → on saute
    }
    let lower = l.to_ascii_lowercase();

    // `Let me …` (toute la ligne)
    if lower.starts_with("let me ") || lower == "let me:" || lower == "let me think." {
        return true;
    }
    // `Now, write the response.` / `Now, let's …` / `Now, I will …`
    if lower.starts_with("now, write")
        || lower.starts_with("now write")
        || lower.starts_with("now, let")
        || lower.starts_with("now let")
        || lower.starts_with("now, i ")
        || lower.starts_with("now i ")
        || lower == "now."
        || lower == "now:"
    {
        return true;
    }
    // `I will …`
    if lower.starts_with("i will ") || lower.starts_with("i'll ") {
        return true;
    }
    // `First, I …`
    if lower.starts_with("first, i ") || lower.starts_with("first i ") {
        return true;
    }
    // `Based on the provided sources:` seul, vide derrière.
    if lower == "based on the provided sources:"
        || lower == "based on the provided sources"
        || lower == "based on the sources:"
        || lower == "based on the sources"
    {
        return true;
    }
    // `Source N: …` (énumération CoT)
    if lower.starts_with("source ") {
        // récupère ce qui suit `source ` → doit commencer par un chiffre puis `:`.
        let rest = &lower["source ".len()..];
        let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        if !digits.is_empty() {
            let after = &rest[digits.len()..];
            if after.starts_with(':') {
                return true;
            }
        }
    }
    false
}

/// Retourne la position byte jusqu'à laquelle on peut émettre safely
/// (= longueur totale - longueur d'un éventuel suffixe partiel de tag).
fn safe_emit_len(s: &str) -> usize {
    let max = MAX_PARTIAL_TAG.min(s.len());
    for n in (1..=max).rev() {
        let cut = s.len() - n;
        if !s.is_char_boundary(cut) {
            continue;
        }
        let suf = &s[cut..];
        if "<think".starts_with(suf) || "</think".starts_with(suf) {
            return cut;
        }
    }
    s.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strip_simple_closed() {
        let s = "<think>raisonnement bla bla</think>\n\nVoici la réponse.";
        assert_eq!(strip_think_tags(s), "Voici la réponse.");
    }

    #[test]
    fn strip_multiline_closed() {
        let s = "<think>\nLine 1\nLine 2\n</think>Réponse finale.";
        assert_eq!(strip_think_tags(s), "Réponse finale.");
    }

    #[test]
    fn strip_unclosed_drops_to_eof() {
        let s = "Prelude\n<think>raisonnement incomplet…";
        assert_eq!(strip_think_tags(s), "Prelude");
    }

    #[test]
    fn strip_no_tags_passthrough() {
        let s = "Réponse normale sans tag.";
        assert_eq!(strip_think_tags(s), s);
    }

    #[test]
    fn strip_multiple_blocks() {
        let s = "<think>a</think>X<think>b</think>Y";
        assert_eq!(strip_think_tags(s), "X<think>b</think>Y".replace("<think>b</think>", ""));
        // Plus précis :
        assert_eq!(strip_think_tags("<think>a</think>X<think>b</think>Y"), "XY");
    }

    #[test]
    fn strip_thinking_variant() {
        let s = "<thinking>...</thinking>OK";
        assert_eq!(strip_think_tags(s), "OK");
    }

    #[test]
    fn streaming_complete_in_one_chunk() {
        let mut s = ThinkStripper::new();
        let out = s.feed("<think>reason</think>Answer.");
        let flush = s.flush();
        assert_eq!(out + &flush, "Answer.");
    }

    #[test]
    fn streaming_tag_split_open() {
        let mut s = ThinkStripper::new();
        let o1 = s.feed("Hello <thi");
        let o2 = s.feed("nk>secret</think>World");
        let o3 = s.flush();
        assert_eq!(o1 + &o2 + &o3, "Hello World");
    }

    #[test]
    fn streaming_tag_split_close() {
        let mut s = ThinkStripper::new();
        let o1 = s.feed("<think>blabla</thi");
        let o2 = s.feed("nk> end");
        let o3 = s.flush();
        assert_eq!(o1 + &o2 + &o3, " end");
    }

    #[test]
    fn streaming_tag_split_mid_open_text() {
        let mut s = ThinkStripper::new();
        // Le `<` peut commencer du texte non-think (markdown link `<http://`).
        // Mais on garde tail partiel en buffer jusqu'à confirmation.
        let o1 = s.feed("Voir < pour le détail");
        let o2 = s.flush();
        assert_eq!(o1 + &o2, "Voir < pour le détail");
    }

    #[test]
    fn streaming_truncated_in_think_drops_all() {
        let mut s = ThinkStripper::new();
        let o1 = s.feed("<think>incomplete reason");
        let o2 = s.flush(); // pas de </think>
        assert_eq!(o1 + &o2, "");
    }

    #[test]
    fn streaming_token_by_token() {
        let mut s = ThinkStripper::new();
        let chunks = ["<", "thi", "nk", ">", "se", "cret", "</", "think", ">", "X"];
        let mut out = String::new();
        for c in chunks {
            out.push_str(&s.feed(c));
        }
        out.push_str(&s.flush());
        assert_eq!(out, "X");
    }

    // ────────────────────────────────────────────────────────────────────
    // ScratchpadStripper tests
    // ────────────────────────────────────────────────────────────────────

    #[test]
    fn scratchpad_passthrough_on_immediate_heading() {
        let mut s = ScratchpadStripper::new();
        let out = s.feed("## Synthèse");
        assert_eq!(out, "## Synthèse");
        assert!(s.should_emit_start());
        // exactly-once : subsequent calls return false
        assert!(!s.should_emit_start());
        // post-start = passthrough
        let out2 = s.feed("\nMore content");
        assert_eq!(out2, "\nMore content");
        assert!(!s.should_emit_start());
    }

    #[test]
    fn scratchpad_strips_let_me_prefix() {
        let mut s = ScratchpadStripper::new();
        let out = s.feed("Let me structure.\n## Synthèse\nReal content");
        assert!(
            out.starts_with("## Synthèse"),
            "expected cleaned output starting at heading, got {:?}",
            out
        );
        assert!(out.contains("Real content"));
        assert!(s.should_emit_start());
    }

    #[test]
    fn scratchpad_emit_start_fires_exactly_once() {
        let mut s = ScratchpadStripper::new();
        // Pre-guard : pas de start.
        assert!(!s.should_emit_start());
        let _ = s.feed("Some prelude without heading ");
        // Toujours pas de start (default max_buffer_chars=400, on est sous le seuil).
        assert!(!s.should_emit_start());
        // Heading déclenche le guard.
        let _ = s.feed("\n## Real heading\nbody");
        let mut starts = 0;
        for _ in 0..10 {
            if s.should_emit_start() {
                starts += 1;
            }
        }
        // Flush ne ré-arme pas le signal.
        let _ = s.flush();
        for _ in 0..5 {
            if s.should_emit_start() {
                starts += 1;
            }
        }
        assert_eq!(starts, 1, "should_emit_start doit fire exactement une fois");
    }

    #[test]
    fn scratchpad_emit_start_on_flush_without_guard() {
        let mut s = ScratchpadStripper::new();
        let out = s.feed("short");
        assert_eq!(out, "", "sub-threshold feed ne doit rien émettre");
        assert!(!s.should_emit_start());
        let flushed = s.flush();
        assert_eq!(flushed, "short");
        assert!(s.should_emit_start());
        assert!(!s.should_emit_start());
    }

    #[test]
    fn scratchpad_multiline_cot_cleanup() {
        let mut s = ScratchpadStripper::new();
        let out = s.feed(
            "Let me think.\nSource 1: foo\nNow, write the response.\n## Synthèse\nReal content",
        );
        assert!(
            out.starts_with("## Synthèse"),
            "expected cleanup to leave heading first, got {:?}",
            out
        );
        assert!(out.contains("Real content"));
        assert!(s.should_emit_start());
    }

    #[test]
    fn scratchpad_strips_based_on_sources() {
        // Petit max pour déclencher le flush sans avoir besoin d'un heading.
        let mut s = ScratchpadStripper::new().with_max_buffer_chars(8);
        let out = s.feed("Based on the provided sources:\nReal answer here.");
        // La 1re ligne est en blacklist → strip ; le reste passe.
        assert!(
            out.starts_with("Real answer here."),
            "expected first line stripped, got {:?}",
            out
        );
        assert!(s.should_emit_start());
    }

    #[test]
    fn scratchpad_strips_source_n_enumeration() {
        let mut s = ScratchpadStripper::new().with_max_buffer_chars(8);
        // On force le hard cap (32 chars) en gardant la queue CoT-like.
        let out = s.feed("Source 1: Foo\nSource 2: Bar\nReal answer here.");
        assert!(
            out.starts_with("Real answer here."),
            "expected both Source N: lines stripped, got {:?}",
            out
        );
        assert!(s.should_emit_start());
    }

    #[test]
    fn scratchpad_handles_unicode() {
        let mut s = ScratchpadStripper::new();
        // Multi-byte chars (accents + emoji) ne doivent jamais panic sur slicing.
        let out = s.feed("## Synthèse ✓\nContenu françàis avec emoji 🦀");
        assert!(out.starts_with("## Synthèse ✓"));
        assert!(out.contains("🦀"));
        assert!(s.should_emit_start());
        // Token-par-token sur des bytes multibyte split-safe (en pratique le
        // tokenizer ne split jamais un codepoint, on simule au niveau chunk).
        let out2 = s.feed("\nlégère suite");
        assert_eq!(out2, "\nlégère suite");
    }

    #[test]
    fn scratchpad_buffer_cap() {
        // max=8 → hard cap = 32 chars. Tail "Source N: xxx" reste CoT-like
        // donc le path normal ne flush pas — c'est le hard cap qui doit fire.
        let mut s = ScratchpadStripper::new().with_max_buffer_chars(8);
        let mut total_returned = String::new();
        // ~14 chars/line, 5 lignes = 70 chars > 32.
        for n in 1..=5 {
            total_returned.push_str(&s.feed(&format!("Source {n}: xxxx\n")));
        }
        // Le hard cap a dû déclencher le flush quelque part — donc start émis.
        assert!(
            s.should_emit_start(),
            "hard buffer cap doit déclencher le guard même si tail CoT-like"
        );
        // total_returned peut être vide après cleanup (toutes lignes Source N:
        // sont blacklist) — c'est OK, le point est que le guard a fired.
        // Important : aucun panic, aucune fuite mémoire perceptible côté API.
        let _ = total_returned; // silence unused
    }

    #[test]
    fn scratchpad_line_matches_cot_patterns() {
        // Table-driven : chaque pattern de la blacklist doit matcher.
        let positive: &[&str] = &[
            "Let me think.",
            "Let me structure the response.",
            "let me:",
            "Now, write the response.",
            "now write the answer",
            "Now, let's begin",
            "Now let us go",
            "Now, I will summarize",
            "Now i will detail",
            "I will now describe",
            "I'll begin",
            "First, I will list",
            "First i need to",
            "Based on the provided sources:",
            "Based on the provided sources",
            "Based on the sources:",
            "Source 1: Foo",
            "Source 42: Bar baz",
        ];
        for line in positive {
            assert!(
                line_matches_cot(line),
                "line_matches_cot devrait matcher {:?}",
                line
            );
        }
        let negative: &[&str] = &[
            "## Synthèse",
            "Real answer here.",
            "The source code is available.",
            "Source: trust me bro", // pas de numéro → pas match
            "Sources include foo",
            "Letter from a friend",
            "Nowhere to be found",
            "First place wins",
        ];
        for line in negative {
            assert!(
                !line_matches_cot(line),
                "line_matches_cot ne devrait PAS matcher {:?}",
                line
            );
        }
    }
}
