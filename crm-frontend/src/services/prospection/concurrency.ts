// File d'exécution : traite TOUS les items (pas de plafond métier), seule borne
// = `limit` workers simultanés (technique, pour ne pas saturer le proxy RA).
export async function runQueue<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<unknown>,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const total = items.length;
  let done = 0;
  let next = 0;
  const lanes = Array.from({ length: Math.min(Math.max(1, limit), total || 1) }, async () => {
    while (next < total) {
      const i = next++;
      // une ligne qui échoue n'arrête pas la file, mais on trace l'erreur (pas d'échec silencieux)
      try { await worker(items[i], i); } catch (err) { console.error('[runQueue] worker', i, 'a échoué :', err); }
      done++;
      onProgress?.(done, total);
    }
  });
  await Promise.all(lanes);
}
