use crate::format::TensorType;
use std::fmt;

/// Référence immuable vers des données de poids mappées en mémoire (AIC V3).
///
/// Cette structure est légère et conçue pour être copiée. Elle ne possède pas
/// les données mais pointe vers une plage d'octets dans le `MmapBackend`.
#[derive(Clone, Copy)]
pub struct StaticTensor<'a> {
    pub data: &'a [u8],
    pub dtype: TensorType,
    pub shape: [usize; 4],
    pub n_dims: usize,
    pub alignment: u32,
}

impl<'a> StaticTensor<'a> {
    /// Crée une nouvelle référence de tenseur statique.
    pub fn new(data: &'a [u8], dtype: TensorType, shape: [usize; 4], n_dims: usize) -> Self {
        Self {
            data,
            dtype,
            shape,
            n_dims,
            alignment: 64, // Convention Neuro Engine
        }
    }

    /// Retourne la taille en octets des données.
    pub fn size_bytes(&self) -> usize {
        self.data.len()
    }

    /// Accès direct aux données brutes.
    pub fn as_bytes(&self) -> &'a [u8] {
        self.data
    }

    /// Copie les données du tenseur vers un vecteur F32 (avec conversion si nécessaire).
    pub fn to_f32_vec(&self) -> Vec<f32> {
        let mut out = Vec::with_capacity(self.shape[0]);
        if self.dtype == TensorType::F16 {
            let f16_data = unsafe { 
                std::slice::from_raw_parts(self.data.as_ptr() as *const half::f16, self.data.len() / 2)
            };
            for val in f16_data.iter().take(self.shape[0]) {
                out.push(val.to_f32());
            }
        } else {
            let f32_data = unsafe { 
                std::slice::from_raw_parts(self.data.as_ptr() as *const f32, self.data.len() / 4)
            };
            out.extend_from_slice(&f32_data[..self.shape[0]]);
        }
        out
    }
}

impl<'a> fmt::Debug for StaticTensor<'a> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("StaticTensor")
            .field("dtype", &self.dtype)
            .field("shape", &&self.shape[..self.n_dims])
            .field("size_bytes", &self.data.len())
            .finish()
    }
}

/// Buffer mutable pointant vers une zone de travail dans la `MemoryArena`.
///
/// Utilisé pour les activations intermédiaires (Query, Key, Value, Hidden States).
/// Contrairement à `StaticTensor`, ce buffer est mutable et sa durée de vie 'v
/// est liée une "frame" d'exécution de l'Arena.
pub struct ActivationBuffer<'v> {
    pub data: &'v mut [f32],
}

impl<'v> ActivationBuffer<'v> {
    pub fn new(data: &'v mut [f32]) -> Self {
        Self { data }
    }

    pub fn len(&self) -> usize {
        self.data.len()
    }

    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }

    pub fn as_slice(&self) -> &[f32] {
        self.data
    }

    pub fn as_mut_slice(&mut self) -> &mut [f32] {
        self.data
    }
}

impl<'v> fmt::Debug for ActivationBuffer<'v> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ActivationBuffer")
            .field("len", &self.data.len())
            .finish()
    }
}
