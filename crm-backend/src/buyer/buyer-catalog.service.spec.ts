import { describe, it, expect, beforeAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { BuyerCatalogService } from './buyer-catalog.service';

const prisma = new PrismaClient();
const service = new BuyerCatalogService(prisma as any);

describe('BuyerCatalogService.search', () => {
  beforeAll(async () => { await prisma.$connect(); });

  it('filtre par métier PLOM (renvoie des coordonnées)', async () => {
    const res = await service.search({ metier: 'PLOM', pageSize: 10 });
    expect(res.total).toBeGreaterThan(0);
    for (const a of res.items) expect(a.metiers).toContain('PLOM');
  });

  it('pagine (pageSize respecté, max 200)', async () => {
    const res = await service.search({ pageSize: 5 });
    expect(res.items.length).toBeLessThanOrEqual(5);
    const big = await service.search({ pageSize: 9999 });
    expect(big.pageSize).toBe(200);
  });

  it('total cohérent avec la pagination', async () => {
    const res = await service.search({ metier: 'PLOM', pageSize: 10, page: 1 });
    expect(res.items.length).toBeLessThanOrEqual(10);
    expect(res.total).toBeGreaterThanOrEqual(res.items.length);
  });
});
