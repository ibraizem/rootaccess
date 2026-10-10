import { describe, it, expect } from 'vitest';
import { runQueue } from './concurrency';

describe('runQueue', () => {
  it('processes every item and reports progress to completion', async () => {
    const items = [1, 2, 3, 4, 5];
    const seen: number[] = [];
    let lastProgress = 0;
    await runQueue(items, 2, async (n) => { seen.push(n); return n * 2; }, (done, total) => { lastProgress = done / total; });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(lastProgress).toBe(1);
  });

  it('never runs more than `limit` workers at once', async () => {
    let active = 0; let max = 0;
    const items = Array.from({ length: 10 }, (_, i) => i);
    await runQueue(items, 3, async () => {
      active++; max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    });
    expect(max).toBeLessThanOrEqual(3);
  });

  it('keeps going when a worker throws', async () => {
    const ok: number[] = [];
    await runQueue([1, 2, 3], 2, async (n) => { if (n === 2) throw new Error('boom'); ok.push(n); });
    expect(ok.sort()).toEqual([1, 3]);
  });
});
