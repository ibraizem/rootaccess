use serde::{Deserialize, Serialize};
use anyhow::Result;

/// Utilitaires pour la sérialisation bincode utilisés dans le format AIC
pub struct BincodeUtils;

impl BincodeUtils {
    /// Sérialise une structure en bytes bincode
    pub fn serialize<T: Serialize>(data: &T) -> Result<Vec<u8>> {
        bincode::serialize(data).map_err(|e| anyhow::anyhow!("Bincode serialization error: {}", e))
    }

    /// Désérialise des bytes bincode vers une structure
    pub fn deserialize<T: for<'a> Deserialize<'a>>(data: &[u8]) -> Result<T> {
        bincode::deserialize(data).map_err(|e| anyhow::anyhow!("Bincode deserialization error: {}", e))
    }

    /// Calcule la taille sérialisée (limité pour bincode 1.3)
    pub fn serialized_size<T: Serialize>(data: &T) -> Result<u64> {
        let serialized = Self::serialize(data)?;
        Ok(serialized.len() as u64)
    }
}
