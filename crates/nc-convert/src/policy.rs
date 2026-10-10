use crate::models::{QuantizationTarget, TargetFormat};

/// Moteur de politique déclarative pour la quantification des modèles NeuroOS.
/// Définit quel tenseur doit être quantifié selon quel format en fonction de son nom.
pub struct QuantPolicy;

impl QuantPolicy {
    /// Retourne la cible de quantification pour un tenseur donné.
    /// Basé sur des patterns de noms standards (Llama, Qwen, Mistral, LFM2).
    pub fn get_target(name: &str, default_strategy: TargetFormat) -> QuantizationTarget {
        // 1. Tenseurs devant impérativement rester en Haute Précision (F16)
        // Ces couches sont critiques pour la stabilité numérique et la perplexité.
        const PRECISION_PATTERNS: &[&str] = &[
            "embed_tokens", "wte", "wpe",         // Embeddings
            "lm_head",                            // Output logits
            "norm", "ln_1", "ln_2", "ln_f",       // LayerNorms standard
            "rms_norm", "input_layernorm",        // RMSNorms
            "post_attention_layernorm",
            "operator_norm", "ffn_norm",          // Liquid LFM2 specific
            "q_layernorm", "k_layernorm",         // LFM2 Attention Norms
            "conv.conv",                          // Convolutional kernels (LFM2/Mamba)
            "bias",                               // Tous les biais
            "time_embedding", "dt_proj", "A_log", // LFM2 State Space Parameters
            "D",
        ];

        if PRECISION_PATTERNS.iter().any(|&pat| name.contains(pat)) {
            return QuantizationTarget::PrecisionF16;
        }

        // 2. Matrices de poids éligibles à BitNet ou Quantification forte
        const COMPUTE_PATTERNS: &[&str] = &[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
            "w1", "w2", "w3",
            "c_attn", "c_proj", "c_fc",
            "in_proj", "out_proj",
        ];

        if COMPUTE_PATTERNS.iter().any(|&pat| name.contains(pat)) {
            match default_strategy {
                TargetFormat::BitNet158 => {
                    // Sécurité SOTA LFM 2.5 : Ne jamais quantifier les couches LIV (Conv/State) en BitNet
                    if name.contains("conv") || name.contains("time") || name.contains("dt_proj") {
                        QuantizationTarget::PrecisionF16
                    } else {
                        QuantizationTarget::BitNet158
                    }
                },
                TargetFormat::Q4Group   => QuantizationTarget::Q4Group,
                TargetFormat::Q5K       => QuantizationTarget::Q5K,
                TargetFormat::Q6K       => QuantizationTarget::Q6K,
                TargetFormat::Q3K       => QuantizationTarget::Q3K,
                TargetFormat::Q2K       => QuantizationTarget::Q2K,
                TargetFormat::IQ4XS     => QuantizationTarget::IQ4XS,
                TargetFormat::Q8Zero    => QuantizationTarget::Q8Zero,
                TargetFormat::PreservePrecision => QuantizationTarget::PrecisionF16,
            }
        } else {
            // Par défaut, on suit la stratégie globale si le tenseur n'est pas "sensible"
            QuantizationTarget::Q8Zero
        }
    }

    /// Identifie si un tenseur est un candidat pour l'AWQ (Heuristique d'activation).
    pub fn is_awq_candidate(name: &str) -> bool {
        name.contains("q_proj") || name.contains("k_proj") || name.contains("v_proj") ||
        name.contains("up_proj") || name.contains("gate_proj")
    }
}
