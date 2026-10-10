use std::alloc::{alloc, dealloc, Layout};
use std::ops::{Deref, DerefMut};
use std::sync::Mutex;

/// Erreurs liées à la gestion de la mémoire physique et des pools d'allocation.
#[derive(Debug, Clone)]
pub enum AllocError {
    /// Le verrou du pool est corrompu (poisoned).
    PoisonedLock,
    /// Capacité insuffisante dans le pool pour satisfaire la requête.
    InsufficientCapacity { requested: usize, available: usize },
}

impl std::fmt::Display for AllocError {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            AllocError::PoisonedLock => write!(f, "Verrou du pool d'allocation corrompu"),
            AllocError::InsufficientCapacity { requested, available } => 
                write!(f, "Capacité insuffisante : requis {}, disponible {}", requested, available),
        }
    }
}
impl std::error::Error for AllocError {}

/// Wrapper d'alignement SOTA (V10) pour structures de données.
#[repr(align(32))]
#[derive(Debug, Clone, Copy)]
pub struct Aligned32<T>(pub T);

/// Buffer mémoire aligné sur 32 octets (SOTA V10).
/// 
/// **ALIGNEMENT CRITIQUE** : L'alignement sur 32 octets est indispensable pour 
/// les instructions SIMD (AVX2/AVX-512) afin d'éviter les pénalités de chargement 
/// non aligné (Unaligned Load).
pub struct AlignedBuffer<T> {
    ptr: *mut T,
    len: usize,
    capacity: usize,
}

impl<T> AlignedBuffer<T> {
    /// Alloue un nouveau buffer aligné sur 32 octets.
    /// Initialise la mémoire à zéro (sécurité anti-fuite de données).
    pub fn new(len: usize) -> Self {
        let element_size = std::mem::size_of::<T>();
        let total_size = len.checked_mul(element_size).expect("Débordement de taille AlignedBuffer");
        
        let layout = Layout::from_size_align(total_size, 32)
            .expect("AlignedBuffer : Layout invalide (taille ou alignement)");

        // SAFETY: L'alignement 32 est une puissance de 2 valide. 
        // L'initialisation à zéro via write_bytes prévient l'usage de données résiduelles.
        unsafe {
            let ptr = alloc(layout) as *mut T;
            if ptr.is_null() {
                std::alloc::handle_alloc_error(layout);
            }
            std::ptr::write_bytes(ptr, 0, len);
            Self { ptr, len, capacity: len }
        }
    }

    pub fn as_ptr(&self) -> *const T { self.ptr }
    pub fn as_mut_ptr(&mut self) -> *mut T { self.ptr }
    pub fn len(&self) -> usize { self.len }
    pub fn is_empty(&self) -> bool { self.len == 0 }
    pub fn capacity(&self) -> usize { self.capacity }

    /// Redimensionne logiquement le buffer sans réallocation si la capacité est suffisante.
    pub fn resize(&mut self, new_len: usize) -> Result<(), AllocError> {
        if new_len > self.capacity {
             return Err(AllocError::InsufficientCapacity {
                 requested: new_len,
                 available: self.capacity
             });
        }
        self.len = new_len;
        Ok(())
    }
}

impl<T> Deref for AlignedBuffer<T> {
    type Target = [T];
    fn deref(&self) -> &Self::Target {
        // SAFETY: ptr est garanti aligné et valide pour la durée de vie du buffer.
        unsafe { std::slice::from_raw_parts(self.ptr, self.len) }
    }
}

impl<T> DerefMut for AlignedBuffer<T> {
    fn deref_mut(&mut self) -> &mut Self::Target {
        // SAFETY: &mut self garantit l'accès exclusif à la tranche mémoire.
        unsafe { std::slice::from_raw_parts_mut(self.ptr, self.len) }
    }
}

impl<T> Drop for AlignedBuffer<T> {
    /// Libère proprement la mémoire système.
    fn drop(&mut self) {
        if !self.ptr.is_null() {
            let size = self.capacity
                .checked_mul(std::mem::size_of::<T>())
                .expect("AlignedBuffer::drop - Capacité corrompue");

            let layout = Layout::from_size_align(size, 32)
                .expect("AlignedBuffer::drop - Layout corrompu");

            unsafe { dealloc(self.ptr as *mut u8, layout); }
        }
    }
}

unsafe impl<T: Send> Send for AlignedBuffer<T> {}
unsafe impl<T: Sync> Sync for AlignedBuffer<T> {}

/// Pool de recyclage de buffers alignés (SOTA V10).
/// 
/// Réduit drastiquement la pression sur l'allocateur système et la fragmentation 
/// mémoire lors des cycles d'inférence rapides.
pub struct AlignedPool<T> {
    pool: Mutex<Vec<AlignedBuffer<T>>>,
    max_capacity: usize,
}

impl<T: Send> AlignedPool<T> {
    /// Initialise un nouveau pool de recyclage.
    pub fn new(max_capacity: usize) -> Self {
        Self {
            pool: Mutex::new(Vec::with_capacity(max_capacity)),
            max_capacity,
        }
    }

    /// Récupère un buffer du pool (Best-Fit) ou en alloue un nouveau si nécessaire.
    pub fn acquire(&self, len: usize) -> AlignedBuffer<T> {
        let mut pool = self.pool.lock().unwrap_or_else(|e| e.into_inner());
        
        let mut best_idx = None;
        let mut min_waste = usize::MAX;

        // Stratégie Best-Fit pour minimiser la fragmentation interne
        for (i, buf) in pool.iter().enumerate() {
            if buf.capacity >= len {
                let waste = buf.capacity - len;
                if waste < min_waste {
                    min_waste = waste;
                    best_idx = Some(i);
                    if waste < 64 { break; } // Optimisation : Acceptable fit
                }
            }
        }

        if let Some(idx) = best_idx {
            let mut buf = pool.remove(idx);
            buf.resize(len).expect("Erreur logique interne dans Best-Fit"); 
            return buf;
        }

        // Fallback vers l'allocation système si le pool est vide ou inadapté
        AlignedBuffer::new(len)
    }

    /// Retourne un buffer au pool pour réutilisation ultérieure.
    pub fn release(&self, buf: AlignedBuffer<T>) {
        let mut pool = self.pool.lock().unwrap_or_else(|e| e.into_inner());
        if pool.len() < self.max_capacity {
            pool.push(buf);
        }
    }
}