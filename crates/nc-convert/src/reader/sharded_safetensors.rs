use crate::error::{ConvertError, ConvertResult};
use crate::reader::traits::ModelReader;
use half::{bf16, f16};
use memmap2::Mmap;
use safetensors::SafeTensors;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub struct ShardedSafetensorsReader {
    mmaps: Vec<Mmap>,
    tensor_to_shard: HashMap<String, usize>,
    _paths: Vec<PathBuf>,
}

impl ShardedSafetensorsReader {
    pub fn from_dir(dir: &Path) -> ConvertResult<Self> {
        let index_path = dir.join("model.safetensors.index.json");
        if index_path.exists() {
            return Self::from_index(dir, &index_path);
        }
        let single = dir.join("model.safetensors");
        if single.exists() {
            return Self::from_single(&single);
        }
        let mut entries: Vec<PathBuf> = std::fs::read_dir(dir)
            .map_err(ConvertError::Io)?
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| {
                p.extension()
                    .and_then(|x| x.to_str())
                    .map(|s| s.eq_ignore_ascii_case("safetensors"))
                    .unwrap_or(false)
            })
            .collect();
        if entries.is_empty() {
            return Err(ConvertError::InvalidInput(format!(
                "Aucun .safetensors dans {}",
                dir.display()
            )));
        }
        if entries.len() == 1 {
            return Self::from_single(&entries[0]);
        }
        entries.sort();
        Self::from_shard_paths(&entries)
    }

    fn from_index(dir: &Path, index_path: &Path) -> ConvertResult<Self> {
        let raw = std::fs::read_to_string(index_path).map_err(ConvertError::Io)?;
        let v: serde_json::Value = serde_json::from_str(&raw).map_err(|e| {
            ConvertError::InvalidInput(format!("safetensors.index.json: {e}"))
        })?;
        let weight_map = v
            .get("weight_map")
            .and_then(|x| x.as_object())
            .ok_or_else(|| {
                ConvertError::InvalidInput("safetensors.index.json: weight_map absent".into())
            })?;
        let mut shard_index: HashMap<String, usize> = HashMap::new();
        let mut paths: Vec<PathBuf> = Vec::new();
        let mut tensor_to_shard: HashMap<String, usize> = HashMap::new();
        for (tname, fval) in weight_map {
            let fname = fval.as_str().ok_or_else(|| {
                ConvertError::InvalidInput(format!("weight_map[{}] non-string", tname))
            })?;
            let idx = if let Some(i) = shard_index.get(fname) {
                *i
            } else {
                let i = paths.len();
                shard_index.insert(fname.to_string(), i);
                paths.push(dir.join(fname));
                i
            };
            tensor_to_shard.insert(tname.clone(), idx);
        }
        let mmaps = open_all(&paths)?;
        Ok(Self {
            mmaps,
            tensor_to_shard,
            _paths: paths,
        })
    }

    fn from_single(path: &Path) -> ConvertResult<Self> {
        let mmap = mmap_one(path)?;
        let st = SafeTensors::deserialize(&mmap)
            .map_err(|e| ConvertError::SafetensorsError(e.to_string()))?;
        let tensor_to_shard: HashMap<String, usize> =
            st.names().iter().map(|n| (n.to_string(), 0usize)).collect();
        Ok(Self {
            mmaps: vec![mmap],
            tensor_to_shard,
            _paths: vec![path.to_path_buf()],
        })
    }

    fn from_shard_paths(paths: &[PathBuf]) -> ConvertResult<Self> {
        let mmaps = open_all(paths)?;
        let mut tensor_to_shard = HashMap::new();
        for (i, mmap) in mmaps.iter().enumerate() {
            let st = SafeTensors::deserialize(mmap)
                .map_err(|e| ConvertError::SafetensorsError(e.to_string()))?;
            for n in st.names() {
                tensor_to_shard.insert(n.to_string(), i);
            }
        }
        Ok(Self {
            mmaps,
            tensor_to_shard,
            _paths: paths.to_vec(),
        })
    }

    fn st_for(&self, name: &str) -> ConvertResult<SafeTensors<'_>> {
        let idx = self.tensor_to_shard.get(name).ok_or_else(|| {
            ConvertError::Internal(format!("Tenseur {} introuvable dans aucun shard", name))
        })?;
        SafeTensors::deserialize(&self.mmaps[*idx])
            .map_err(|e| ConvertError::SafetensorsError(e.to_string()))
    }
}

fn open_all(paths: &[PathBuf]) -> ConvertResult<Vec<Mmap>> {
    paths.iter().map(|p| mmap_one(p)).collect()
}

fn mmap_one(path: &Path) -> ConvertResult<Mmap> {
    let f = std::fs::File::open(path).map_err(ConvertError::Io)?;
    unsafe { Mmap::map(&f) }.map_err(ConvertError::Io)
}

impl ModelReader for ShardedSafetensorsReader {
    fn tensor_names(&self) -> ConvertResult<Vec<String>> {
        Ok(self.tensor_to_shard.keys().cloned().collect())
    }

    fn tensor_shape(&self, name: &str) -> ConvertResult<Vec<u64>> {
        let st = self.st_for(name)?;
        let t = st
            .tensor(name)
            .map_err(|_| ConvertError::Internal(format!("Tenseur {} introuvable", name)))?;
        Ok(t.shape().iter().map(|&d| d as u64).collect())
    }

    fn load_tensor_f32(&self, name: &str) -> ConvertResult<Vec<f32>> {
        let st = self.st_for(name)?;
        let t = st
            .tensor(name)
            .map_err(|_| ConvertError::Internal(format!("Tenseur {} introuvable", name)))?;
        match t.dtype() {
            safetensors::Dtype::F32 => {
                let data: &[f32] = bytemuck::cast_slice(t.data());
                Ok(data.to_vec())
            }
            safetensors::Dtype::F16 => {
                let data: &[f16] = bytemuck::cast_slice(t.data());
                Ok(data.iter().map(|x| x.to_f32()).collect())
            }
            safetensors::Dtype::BF16 => {
                let data: &[bf16] = bytemuck::cast_slice(t.data());
                Ok(data.iter().map(|x| x.to_f32()).collect())
            }
            other => Err(ConvertError::UnsupportedFormat {
                format: format!("dtype {other:?} non géré pour load_tensor_f32"),
            }),
        }
    }

    fn load_tensor_f16(&self, name: &str) -> ConvertResult<Vec<f32>> {
        self.load_tensor_f32(name)
    }

    fn get_metadata(&self) -> ConvertResult<serde_json::Value> {
        Ok(serde_json::json!({}))
    }
}
