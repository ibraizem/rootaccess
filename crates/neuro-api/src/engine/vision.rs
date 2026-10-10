//! Vision wrapper safe sur libmtmd (clip + projector + decode helper).
//!
//! Strict : ZÉRO calcul Rust. Toute l'inférence vision (clip encode + projector)
//! reste côté libmtmd C++ via FFI. Ce module ne fait que la gestion de cycle de
//! vie (init/free), la conversion `&[u8]` → `mtmd_bitmap`, et l'invocation du
//! helper d'évaluation `mtmd_helper_eval_chunks`.

use super::ffi;
#[cfg(mtmd_enabled)]
use std::ffi::CString;
#[cfg(mtmd_enabled)]
use std::ptr;

/// Raison pour laquelle la feature vision est désactivée à la compilation.
#[cfg(not(mtmd_enabled))]
pub const VISION_DISABLED_REASON: &str =
    "libmtmd.so absent du build oul-c — rebuild avec -DLLAMA_BUILD_TOOLS=ON";

#[cfg(mtmd_enabled)]
pub struct MtmdContext {
    ptr: *mut ffi::mtmd_context,
}

#[cfg(mtmd_enabled)]
unsafe impl Send for MtmdContext {}

#[cfg(mtmd_enabled)]
impl MtmdContext {
    /// Charge un mmproj.gguf (vision encoder + projector) lié à un `llama_model`.
    /// Le model doit rester vivant tant que le MtmdContext existe.
    ///
    /// # Safety
    /// `text_model` doit être un pointeur valide non-null vers un `llama_model`.
    pub unsafe fn init_from_file(
        mmproj_path: &str,
        text_model: *const ffi::llama_model,
        n_threads: i32,
    ) -> Result<Self, String> {
        if text_model.is_null() {
            return Err("text_model is null".into());
        }
        let path_c = CString::new(mmproj_path).map_err(|e| e.to_string())?;
        let mut params = ffi::mtmd_context_params_default();
        params.use_gpu = false;
        params.n_threads = n_threads;
        params.print_timings = false;
        params.warmup = true;

        let ptr = ffi::mtmd_init_from_file(path_c.as_ptr(), text_model, params);
        if ptr.is_null() {
            return Err(format!("mtmd_init_from_file failed for {mmproj_path}"));
        }
        if !ffi::mtmd_support_vision(ptr) {
            ffi::mtmd_free(ptr);
            return Err("mmproj loaded but vision not supported (audio-only model?)".into());
        }
        let _ = n_threads;
        Ok(Self { ptr })
    }

    /// Encode + decode une séquence (texte + N images) dans le `llama_context` donné.
    /// `text_with_markers` doit contenir un `<__media__>` (ou marker custom) là où
    /// chaque image s'insère. Retour : nouveau `n_past` après prefill.
    ///
    /// # Safety
    /// `lctx` doit être un pointeur valide vers le `llama_context` du model associé.
    pub unsafe fn eval_text_and_images(
        &self,
        lctx: *mut ffi::llama_context,
        text_with_markers: &str,
        images: &[&[u8]],
        n_past: i32,
        seq_id: i32,
        n_batch: i32,
    ) -> Result<i32, String> {
        // 1. Décode chaque buffer image (PNG/JPEG/GIF/BMP via stb_image bundled).
        let mut bitmap_ptrs: Vec<*mut ffi::mtmd_bitmap> = Vec::with_capacity(images.len());
        for buf in images {
            let b = ffi::mtmd_helper_bitmap_init_from_buf(self.ptr, buf.as_ptr(), buf.len());
            if b.is_null() {
                // Libère les bitmaps déjà créés avant de retourner l'erreur
                for &p in &bitmap_ptrs {
                    ffi::mtmd_bitmap_free(p);
                }
                return Err("mtmd_helper_bitmap_init_from_buf failed (format image non supporté ?)".into());
            }
            bitmap_ptrs.push(b);
        }

        // RAII manuel : free bitmaps + chunks au scope exit
        struct Cleanup {
            bitmaps: Vec<*mut ffi::mtmd_bitmap>,
            chunks: *mut ffi::mtmd_input_chunks,
        }
        impl Drop for Cleanup {
            fn drop(&mut self) {
                unsafe {
                    for &b in &self.bitmaps {
                        ffi::mtmd_bitmap_free(b);
                    }
                    if !self.chunks.is_null() {
                        ffi::mtmd_input_chunks_free(self.chunks);
                    }
                }
            }
        }
        let cleanup = Cleanup {
            bitmaps: bitmap_ptrs.clone(),
            chunks: ptr::null_mut(),
        };
        let _ = cleanup;

        // 2. Tokenize : produit le mix (text-tokens, image_tokens, …).
        let chunks = ffi::mtmd_input_chunks_init();
        if chunks.is_null() {
            return Err("mtmd_input_chunks_init returned null".into());
        }
        let _chunks_guard = Cleanup {
            bitmaps: Vec::new(),
            chunks,
        };

        let text_c = CString::new(text_with_markers).map_err(|e| e.to_string())?;
        let mtmd_text = ffi::mtmd_input_text {
            text: text_c.as_ptr(),
            add_special: false, // déjà géré par le chat template au-dessus
            parse_special: true,
        };

        // `bitmaps` doit être un `*const *const mtmd_bitmap` → cast Vec<*mut> en *const *const.
        let bitmap_const_ptrs: Vec<*const ffi::mtmd_bitmap> =
            bitmap_ptrs.iter().map(|&p| p as *const _).collect();

        let rc = ffi::mtmd_tokenize(
            self.ptr,
            chunks,
            &mtmd_text,
            bitmap_const_ptrs.as_ptr(),
            bitmap_const_ptrs.len(),
        );
        if rc != 0 {
            return Err(format!("mtmd_tokenize rc={rc}"));
        }

        // 3. Eval : helper qui dispatche text→llama_decode, image→clip+projector+decode.
        let mut new_n_past: i32 = 0;
        let rc = ffi::mtmd_helper_eval_chunks(
            self.ptr,
            lctx,
            chunks,
            n_past,
            seq_id,
            n_batch,
            true, // logits_last → on veut le dernier logits pour generate
            &mut new_n_past,
        );
        if rc != 0 {
            return Err(format!("mtmd_helper_eval_chunks rc={rc}"));
        }
        Ok(new_n_past)
    }
}

#[cfg(mtmd_enabled)]
impl Drop for MtmdContext {
    fn drop(&mut self) {
        unsafe {
            if !self.ptr.is_null() {
                ffi::mtmd_free(self.ptr);
                self.ptr = ptr::null_mut();
            }
        }
    }
}

/// Stub quand `libmtmd.so` n'est pas disponible (build sans tools).
#[cfg(not(mtmd_enabled))]
pub struct MtmdContext;

#[cfg(not(mtmd_enabled))]
impl MtmdContext {
    pub unsafe fn init_from_file(
        _mmproj_path: &str,
        _text_model: *const ffi::llama_model,
        _n_threads: i32,
    ) -> Result<Self, String> {
        Err(VISION_DISABLED_REASON.into())
    }
}

