/// Abstraction du matériel de calcul (Hardware Abstraction Layer).
///
/// NeuroOS cible le CPU haute performance (AVX-512, AMX, NEON).
/// Les backends GPU restent possibles via le format .aic, mais la boucle chaude
/// est entièrement CPU avec kernels SIMD auto-dispatched.
#[derive(Debug, Clone, PartialEq, Default)]
pub enum ComputeDevice {
    /// CPU standard (x86_64 AVX-512/AVX2, ARM NEON/SME).
    #[default]
    Cpu,
    /// GPU NVIDIA (CUDA) — réservé pour la conversion et le chargement.
    Cuda(usize),
    /// GPU Apple Silicon (Metal) — réservé pour la conversion et le chargement.
    Metal(usize),
}
