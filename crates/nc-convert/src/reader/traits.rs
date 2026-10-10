use crate::error::ConvertResult;

/// Trait d'abstraction pour la lecture de modèles.
/// Permet de supporter différents formats sources (SafeTensors, GGUF) de manière transparente.
pub trait ModelReader: Send + Sync {
    /// Liste tous les noms de tenseurs présents dans le modèle.
    fn tensor_names(&self) -> ConvertResult<Vec<String>>;

    /// Récupère la forme (shape/dimensions) d'un tenseur.
    fn tensor_shape(&self, name: &str) -> ConvertResult<Vec<u64>>;

    /// Charge les données d'un tenseur et les convertit en FP32.
    /// Cette méthode gère le cast automatique depuis FP16/BF16 si nécessaire.
    fn load_tensor_f32(&self, name: &str) -> ConvertResult<Vec<f32>>;

    /// Charge les données d'un tenseur en conservant ou convertissant vers FP16.
    /// Note : Actuellement retourne un Vec<f32> par souci de simplicité dans le pipeline.
    fn load_tensor_f16(&self, name: &str) -> ConvertResult<Vec<f32>>;

    /// Récupère les métadonnées globales du modèle au format JSON.
    fn get_metadata(&self) -> ConvertResult<serde_json::Value>;
}
