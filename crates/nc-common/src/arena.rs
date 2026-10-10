use std::alloc::{alloc, dealloc, Layout};
use std::ptr::NonNull;
use std::sync::atomic::{AtomicUsize, Ordering};

/// Gestionnaire de mémoire éphémère optimisé pour l'inférence LLM (Niveau 2026).
/// Bump Allocator haute performance avec alignement 64 octets forcé.
pub struct MemoryArena {
    ptr: NonNull<u8>,
    capacity: usize,
    offset: AtomicUsize,
    layout: Layout,
}

impl MemoryArena {
    /// Crée une nouvelle Arena avec une capacité fixe alignée sur 64 octets.
    pub fn new(capacity_mb: usize) -> anyhow::Result<Self> {
        let capacity = capacity_mb * 1024 * 1024;
        let layout = Layout::from_size_align(capacity, 64)
            .map_err(|_| anyhow::anyhow!("Alignement 64B invalide pour l'Arena"))?;
        
        let ptr = unsafe { alloc(layout) };
        if ptr.is_null() {
            anyhow::bail!("Échec de l'allocation de l'Arena ({} MB)", capacity_mb);
        }

        Ok(Self {
            ptr: NonNull::new(ptr).unwrap(),
            capacity,
            offset: AtomicUsize::new(0),
            layout,
        })
    }

    /// Alloue un bloc de mémoire aligné sur 64 octets dans l'Arena (Bump).
    pub fn alloc_bump<T>(&self, count: usize) -> Option<&mut [T]> {
        let size = std::mem::size_of::<T>() * count;
        let aligned_size = (size + 63) & !63;

        loop {
            let current = self.offset.load(Ordering::Relaxed);
            if current + aligned_size > self.capacity {
                return None;
            }

            if self.offset.compare_exchange(current, current + aligned_size, Ordering::Acquire, Ordering::Relaxed).is_ok() {
                unsafe {
                    let ptr = self.ptr.as_ptr().add(current);
                    return Some(std::slice::from_raw_parts_mut(ptr as *mut T, count));
                }
            }
        }
    }

    /// Réinitialise le Bump Allocator en O(1).
    pub fn reset(&self) {
        self.offset.store(0, Ordering::Release);
    }

    pub fn usage(&self) -> usize { self.offset.load(Ordering::Relaxed) }
    pub fn capacity(&self) -> usize { self.capacity }
}

impl Drop for MemoryArena {
    fn drop(&mut self) {
        unsafe { dealloc(self.ptr.as_ptr(), self.layout); }
    }
}

unsafe impl Send for MemoryArena {}
unsafe impl Sync for MemoryArena {}
