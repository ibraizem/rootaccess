//! Chat templates par famille de modèle.
//!
//! ## Formats supportés
//!
//! - **ChatML** (Qwen, Yi, OpenChat, Hermes) : `<|im_start|>role\ncontent<|im_end|>\n`
//! - **Llama-2 / Mistral / Mixtral** : `<s>[INST] <<SYS>>\n{sys}\n<</SYS>>\n\n{user} [/INST] {assistant}</s>`
//! - **Llama-3 / Llama-3.1 / Llama-3.2 / Llama-3.3** : `<|begin_of_text|><|start_header_id|>role<|end_header_id|>\n\ncontent<|eot_id|>`
//! - **Gemma / Gemma-2 / Gemma-3** : `<start_of_turn>role\ncontent<end_of_turn>\n`
//! - **Phi-3** : `<|user|>\ncontent<|end|>\n<|assistant|>\ncontent<|end|>`
//! - **MiniCPM** : ChatML sans `<think>` (le mode reasoning fuyait en anglais)
//! - **Plain** (fallback completion) : concat brut séparé par double newline

use serde::{Deserialize, Serialize};

/// Famille de chat template. Default = ChatML (le format le plus courant
/// dans les SLMs open-source distribués en GGUF).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ChatTemplate {
    #[default]
    #[serde(alias = "ChatML", alias = "qwen")]
    Chatml,
    #[serde(alias = "llama-2", alias = "mistral", alias = "mixtral")]
    Llama2,
    #[serde(alias = "llama-3", alias = "llama3.1", alias = "llama-3.1", alias = "llama3.2", alias = "llama-3.2", alias = "llama3.3", alias = "llama-3.3")]
    Llama3,
    #[serde(alias = "gemma-2", alias = "gemma-3")]
    Gemma,
    #[serde(alias = "phi-3", alias = "phi3.5", alias = "phi-3.5")]
    Phi3,
    /// MiniCPM : ChatML sans <think> (le mode reasoning fuit en anglais).
    #[serde(alias = "minicpm")]
    MiniCPM,
    Plain,
}

impl ChatTemplate {
    /// Détecte la famille depuis le nom du modèle (path GGUF, alias config).
    /// Heuristique insensible à la casse, basée sur des sous-chaînes signatures.
    /// Si aucune match → `ChatTemplate::Chatml` (le fallback le moins risqué).
    pub fn detect_from_name(name: &str) -> Self {
        let n = name.to_ascii_lowercase();
        // Ordre important : "llama-3" doit matcher AVANT "llama" générique.
        if n.contains("llama-3") || n.contains("llama3") {
            return ChatTemplate::Llama3;
        }
        if n.contains("llama-2") || n.contains("llama2")
            || n.contains("mistral") || n.contains("mixtral")
            || n.contains("zephyr") || n.contains("dolphin")
        {
            return ChatTemplate::Llama2;
        }
        if n.contains("gemma") {
            return ChatTemplate::Gemma;
        }
        if n.contains("phi-3") || n.contains("phi3") || n.contains("phi-4") || n.contains("phi4") {
            return ChatTemplate::Phi3;
        }
        // ChatML par défaut — couvre Qwen, Yi, Hermes, OpenChat, Allax, etc.
        ChatTemplate::Chatml
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            ChatTemplate::Chatml => "chatml",
            ChatTemplate::Llama2 => "llama2",
            ChatTemplate::Llama3 => "llama3",
            ChatTemplate::Gemma => "gemma",
            ChatTemplate::Phi3 => "phi3",
            ChatTemplate::MiniCPM => "minicpm",
            ChatTemplate::Plain => "plain",
        }
    }
}

/// Applique le chat template à une liste de messages `(role, content)`.
/// `add_assistant=true` ajoute l'ouverture du tour assistant pour generate.
pub fn apply(template: ChatTemplate, messages: &[(String, String)], add_assistant: bool) -> String {
    match template {
        ChatTemplate::Chatml => apply_chatml(messages, add_assistant),
        ChatTemplate::Llama2 => apply_llama2(messages, add_assistant),
        ChatTemplate::Llama3 => apply_llama3(messages, add_assistant),
        ChatTemplate::Gemma => apply_gemma(messages, add_assistant),
        ChatTemplate::Phi3 => apply_phi3(messages, add_assistant),
        ChatTemplate::MiniCPM => apply_chatml(messages, add_assistant),
        ChatTemplate::Plain => apply_plain(messages, add_assistant),
    }
}

fn apply_chatml(messages: &[(String, String)], add_assistant: bool) -> String {
    let mut out = String::with_capacity(messages.iter().map(|(r, c)| r.len() + c.len() + 32).sum());
    for (role, content) in messages {
        out.push_str("<|im_start|>");
        out.push_str(role);
        out.push('\n');
        out.push_str(content);
        out.push_str("<|im_end|>\n");
    }
    if add_assistant {
        out.push_str("<|im_start|>assistant\n");
    }
    out
}

fn apply_llama2(messages: &[(String, String)], _add_assistant: bool) -> String {
    // Llama-2 / Mistral / Mixtral chat template :
    //   <s>[INST] <<SYS>>\n{system}\n<</SYS>>\n\n{user_1} [/INST] {assistant_1}</s>\
    //   <s>[INST] {user_2} [/INST] {assistant_2}</s>...
    // On extrait le system une fois, puis on paire user/assistant.
    let mut out = String::with_capacity(messages.iter().map(|(r, c)| r.len() + c.len() + 32).sum());
    let mut system = String::new();
    let mut user_assistant: Vec<(Option<&String>, Option<&String>)> = Vec::new();
    let mut last_user: Option<&String> = None;

    for (role, content) in messages {
        match role.as_str() {
            "system" => system.push_str(content),
            "user" => {
                if let Some(u) = last_user.take() {
                    // user consécutif sans assistant entre — flush avec assistant None.
                    user_assistant.push((Some(u), None));
                }
                last_user = Some(content);
            }
            "assistant" => {
                user_assistant.push((last_user.take(), Some(content)));
            }
            _ => {}
        }
    }
    if let Some(u) = last_user {
        user_assistant.push((Some(u), None));
    }

    let mut first = true;
    for (u, a) in user_assistant {
        out.push_str("<s>[INST] ");
        if first && !system.is_empty() {
            out.push_str("<<SYS>>\n");
            out.push_str(&system);
            out.push_str("\n<</SYS>>\n\n");
        }
        if let Some(u) = u {
            out.push_str(u);
        }
        out.push_str(" [/INST]");
        if let Some(a) = a {
            out.push(' ');
            out.push_str(a);
            out.push_str("</s>");
        }
        first = false;
    }
    // Llama-2 ne demande pas de tag ouvrant explicite pour assistant à venir —
    // le " [/INST]" final suffit (le modèle continue après).
    out
}

fn apply_llama3(messages: &[(String, String)], add_assistant: bool) -> String {
    // Llama-3 chat template :
    //   <|begin_of_text|><|start_header_id|>role<|end_header_id|>\n\ncontent<|eot_id|>
    //   <|start_header_id|>assistant<|end_header_id|>\n\n
    let mut out = String::with_capacity(messages.iter().map(|(r, c)| r.len() + c.len() + 64).sum());
    out.push_str("<|begin_of_text|>");
    for (role, content) in messages {
        out.push_str("<|start_header_id|>");
        out.push_str(role);
        out.push_str("<|end_header_id|>\n\n");
        out.push_str(content);
        out.push_str("<|eot_id|>");
    }
    if add_assistant {
        out.push_str("<|start_header_id|>assistant<|end_header_id|>\n\n");
    }
    out
}

fn apply_gemma(messages: &[(String, String)], add_assistant: bool) -> String {
    // Gemma chat template :
    //   <start_of_turn>role\ncontent<end_of_turn>\n
    //   <start_of_turn>model\n
    // Gemma ne supporte pas le rôle "system" séparé : on le merge dans le 1er user.
    let mut out = String::with_capacity(messages.iter().map(|(r, c)| r.len() + c.len() + 32).sum());
    let mut system_buf = String::new();
    let mut consumed_system = false;
    for (role, content) in messages {
        let r = role.as_str();
        if r == "system" {
            if !system_buf.is_empty() { system_buf.push('\n'); }
            system_buf.push_str(content);
            continue;
        }
        // Gemma utilise "user" et "model" (pas "assistant").
        let mapped_role = if r == "assistant" { "model" } else { "user" };
        out.push_str("<start_of_turn>");
        out.push_str(mapped_role);
        out.push('\n');
        if mapped_role == "user" && !consumed_system && !system_buf.is_empty() {
            out.push_str(&system_buf);
            out.push_str("\n\n");
            consumed_system = true;
        }
        out.push_str(content);
        out.push_str("<end_of_turn>\n");
    }
    if add_assistant {
        out.push_str("<start_of_turn>model\n");
    }
    out
}

fn apply_phi3(messages: &[(String, String)], add_assistant: bool) -> String {
    // Phi-3 chat template :
    //   <|system|>\ncontent<|end|>\n<|user|>\ncontent<|end|>\n<|assistant|>\ncontent<|end|>
    let mut out = String::with_capacity(messages.iter().map(|(r, c)| r.len() + c.len() + 32).sum());
    for (role, content) in messages {
        out.push_str("<|");
        out.push_str(role);
        out.push_str("|>\n");
        out.push_str(content);
        out.push_str("<|end|>\n");
    }
    if add_assistant {
        out.push_str("<|assistant|>\n");
    }
    out
}

fn apply_plain(messages: &[(String, String)], _add_assistant: bool) -> String {
    let mut out = String::with_capacity(messages.iter().map(|(_, c)| c.len() + 4).sum());
    for (_role, content) in messages {
        out.push_str(content);
        out.push_str("\n\n");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msgs(items: &[(&str, &str)]) -> Vec<(String, String)> {
        items.iter().map(|(r, c)| ((*r).to_string(), (*c).to_string())).collect()
    }

    #[test]
    fn detect_qwen_chatml() {
        assert_eq!(ChatTemplate::detect_from_name("qwen3-next-30b-a3b"), ChatTemplate::Chatml);
        assert_eq!(ChatTemplate::detect_from_name("ra_rapide"), ChatTemplate::Chatml);
    }

    #[test]
    fn detect_llama3() {
        assert_eq!(ChatTemplate::detect_from_name("llama-3.1-8b-instruct"), ChatTemplate::Llama3);
        assert_eq!(ChatTemplate::detect_from_name("Llama-3.2-3B"), ChatTemplate::Llama3);
        assert_eq!(ChatTemplate::detect_from_name("Meta-Llama-3-70B-Instruct"), ChatTemplate::Llama3);
    }

    #[test]
    fn detect_llama2_mistral_mixtral() {
        assert_eq!(ChatTemplate::detect_from_name("llama-2-7b-chat"), ChatTemplate::Llama2);
        assert_eq!(ChatTemplate::detect_from_name("Mistral-7B-Instruct-v0.3"), ChatTemplate::Llama2);
        assert_eq!(ChatTemplate::detect_from_name("Mixtral-8x7B-Instruct"), ChatTemplate::Llama2);
    }

    #[test]
    fn detect_gemma() {
        assert_eq!(ChatTemplate::detect_from_name("gemma-2-9b-it"), ChatTemplate::Gemma);
        assert_eq!(ChatTemplate::detect_from_name("Gemma-3-12B"), ChatTemplate::Gemma);
    }

    #[test]
    fn detect_phi3() {
        assert_eq!(ChatTemplate::detect_from_name("Phi-3-mini-128k-instruct"), ChatTemplate::Phi3);
        assert_eq!(ChatTemplate::detect_from_name("phi-3.5-mini"), ChatTemplate::Phi3);
    }

    #[test]
    fn chatml_basic() {
        let m = msgs(&[("user", "hello")]);
        let out = apply(ChatTemplate::Chatml, &m, true);
        assert!(out.contains("<|im_start|>user\nhello<|im_end|>"));
        assert!(out.ends_with("<|im_start|>assistant\n"));
    }

    #[test]
    fn llama2_with_system() {
        let m = msgs(&[("system", "Be brief."), ("user", "Hi")]);
        let out = apply(ChatTemplate::Llama2, &m, false);
        assert!(out.contains("<s>[INST] <<SYS>>\nBe brief.\n<</SYS>>\n\nHi [/INST]"));
    }

    #[test]
    fn llama3_format() {
        let m = msgs(&[("system", "S"), ("user", "U")]);
        let out = apply(ChatTemplate::Llama3, &m, true);
        assert!(out.starts_with("<|begin_of_text|>"));
        assert!(out.contains("<|start_header_id|>system<|end_header_id|>\n\nS<|eot_id|>"));
        assert!(out.contains("<|start_header_id|>user<|end_header_id|>\n\nU<|eot_id|>"));
        assert!(out.ends_with("<|start_header_id|>assistant<|end_header_id|>\n\n"));
    }

    #[test]
    fn gemma_system_merges_into_user() {
        let m = msgs(&[("system", "Be brief."), ("user", "Hi")]);
        let out = apply(ChatTemplate::Gemma, &m, true);
        assert!(out.contains("<start_of_turn>user\nBe brief.\n\nHi<end_of_turn>"));
        assert!(out.ends_with("<start_of_turn>model\n"));
    }

    #[test]
    fn gemma_maps_assistant_to_model() {
        let m = msgs(&[("user", "Hi"), ("assistant", "Hey")]);
        let out = apply(ChatTemplate::Gemma, &m, false);
        assert!(out.contains("<start_of_turn>user\nHi"));
        assert!(out.contains("<start_of_turn>model\nHey"));
    }

    #[test]
    fn phi3_basic() {
        let m = msgs(&[("user", "Hi")]);
        let out = apply(ChatTemplate::Phi3, &m, true);
        assert!(out.contains("<|user|>\nHi<|end|>"));
        assert!(out.ends_with("<|assistant|>\n"));
    }
}
