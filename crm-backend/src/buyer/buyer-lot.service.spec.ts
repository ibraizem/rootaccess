import { describe, it, expect } from 'vitest';
import { computeLotPricing } from './buyer-lot.service';

describe('computeLotPricing', () => {
  it('priceTotal = unitPrice * nombre d artisans', () => {
    const r = computeLotPricing(['a', 'b', 'c'], 12);
    expect(r.artisanCount).toBe(3);
    expect(r.priceTotal).toBe(36);
  });
  it('lot vide → prix 0', () => {
    expect(computeLotPricing([], 10).priceTotal).toBe(0);
  });
});
