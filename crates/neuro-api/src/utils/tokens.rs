//! Comptage de tokens — V2.
//!
//! Estimation mot-basée par défaut. Pour un comptage exact (BPE), passer par
//! `engine::Engine::tokenize` qui appelle la tokenisation native de llama.cpp.

/// Estimation : `word_count / 0.75` (≈ ±10 % vs BPE).
pub fn estimate_tokens(text: &str) -> i32 {
    if text.is_empty() {
        return 0;
    }
    let word_count = text.split_whitespace().count();
    ((word_count as f64) / 0.75).ceil() as i32
}

#[inline]
pub fn count_input_tokens(input: &str) -> i32 { estimate_tokens(input) }

#[inline]
pub fn count_output_tokens(output: &str) -> i32 { estimate_tokens(output) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_empty_text() {
        assert_eq!(estimate_tokens(""), 0);
    }

    #[test]
    fn test_word_count_estimation() {
        assert_eq!(estimate_tokens("Hello world this is a test"), 8); // 6/0.75
    }
}
