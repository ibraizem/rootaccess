use std::alloc::{alloc, dealloc, Layout};
use std::ops::{Deref, DerefMut};

/// **Aligned32** : Wrapper garantissant un alignement de 32 octets.
/// Utile pour forcer l'alignement de structures de données sur les lignes de cache
/// et permettre des accès vectorisés AMX/SIMD sans pénalité.
#[repr(align(32))]
#[derive(Debug, Clone, Copy)]
pub struct Aligned32<T>(pub T);

/// **AlignedBuffer** : Conteneur haute performance garantissant l'alignement mémoire (V10 SOTA).
/// Contrairement à un `Vec` standard, ce buffer assure que le premier élément est aligné 
/// sur une frontière de 32 octets, condition sine qua non pour l'utilisation optimale 
/// des instructions `_mm256_load_ps` (AVX2) et `_mm512_load_ps` (AVX-512).
pub struct AlignedBuffer<T> {
    ptr: *mut T,
    len: usize,
    capacity: usize,
}

impl<T> AlignedBuffer<T> {
    /// Alloue un nouveau buffer de `len` éléments de type `T` alignés sur 32 octets.
    /// Les données sont initialisées à zéro par défaut pour garantir la sécurité.
    pub fn new(len: usize) -> Self {
        let element_size = std::mem::size_of::<T>();
        let total_size = len * element_size;
        
        // On aligne sur 32 octets pour la performance SIMD maximale.
        let layout = Layout::from_size_align(total_size, 32)
            .expect("BUG: L'alignement de 32 est invalide (doit être une puissance de 2)");

        unsafe {
            let ptr = alloc(layout) as *mut T;
            if ptr.is_null() {
                std::alloc::handle_alloc_error(layout);
            }
            
            // Initialisation explicite à zéro (Zero-Initialization)
            std::ptr::write_bytes(ptr, 0, len);

            Self {
                ptr,
                len,
                capacity: len,
            }
        }
    }

    /// Retourne un pointeur constant vers les données.
    pub fn as_ptr(&self) -> *const T {
        self.ptr
    }

    /// Retourne un pointeur mutable vers les données.
    pub fn as_mut_ptr(&mut self) -> *mut T {
        self.ptr
    }

    /// Retourne le nombre d'éléments dans le buffer.
    pub fn len(&self) -> usize {
        self.len
    }

    /// Vérifie si le buffer est vide.
    pub fn is_empty(&self) -> bool {
        self.len == 0
    }
}

impl<T> Deref for AlignedBuffer<T> {
    type Target = [T];
    fn deref(&self) -> &Self::Target {
        // SAFETY: On garantit la validité du pointeur et de la longueur durant la durée de vie de AlignedBuffer
        unsafe { std::slice::from_raw_parts(self.ptr, self.len) }
    }
}

impl<T> DerefMut for AlignedBuffer<T> {
    fn deref_mut(&mut self) -> &mut Self::Target {
        // SAFETY: Le pointeur est unique et aligné
        unsafe { std::slice::from_raw_parts_mut(self.ptr, self.len) }
    }
}

impl<T> Drop for AlignedBuffer<T> {
    fn drop(&mut self) {
        if !self.ptr.is_null() {
            let element_size = std::mem::size_of::<T>();
            if let Ok(layout) = Layout::from_size_align(self.capacity * element_size, 32) {
                unsafe {
                    dealloc(self.ptr as *mut u8, layout);
                }
            }
        }
    }
}

// Implémentations pour la sécurité multi-thread
unsafe impl<T: Send> Send for AlignedBuffer<T> {}
unsafe impl<T: Sync> Sync for AlignedBuffer<T> {}

impl<T: Clone + Copy> AlignedBuffer<T> {
    /// Crée un `AlignedBuffer` à partir d'un slice existant.
    pub fn from_slice(slice: &[T]) -> Self {
        let mut buffer = Self::new(slice.len());
        buffer.copy_from_slice(slice);
        buffer
    }
}
