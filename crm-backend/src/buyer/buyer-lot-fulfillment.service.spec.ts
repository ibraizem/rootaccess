import { describe, it, expect, vi } from 'vitest';
import { BuyerLotFulfillmentService } from './buyer-lot-fulfillment.service';

const lot = { id: 'lot1', artisanIds: ['a'], paymentStatus: 'PENDING' };

function makePrisma() {
  return {
    buyerLot: {
      findUnique: vi.fn().mockResolvedValue(lot),
      update: vi.fn().mockResolvedValue({ ...lot, paymentStatus: 'PAID', exportPath: '/x.csv' }),
    },
  } as any;
}

describe('BuyerLotFulfillmentService.fulfill', () => {
  it('marque le lot PAID et génère un export', async () => {
    const prisma = makePrisma();
    const catalog = { search: vi.fn().mockResolvedValue({ items: [{ id: 'a', company: 'X', metiers: [] }] }) } as any;
    const exporter = { toCsv: vi.fn().mockReturnValue('company\nX') } as any;
    const svc = new BuyerLotFulfillmentService(prisma, catalog, exporter);
    await svc.fulfill('lot1');
    expect(prisma.buyerLot.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ paymentStatus: 'PAID' }) }),
    );
  });

  it('ne refait rien si déjà PAID (idempotent)', async () => {
    const prisma = makePrisma();
    prisma.buyerLot.findUnique.mockResolvedValue({ ...lot, paymentStatus: 'PAID' });
    const catalog = { search: vi.fn() } as any;
    const exporter = { toCsv: vi.fn() } as any;
    const svc = new BuyerLotFulfillmentService(prisma, catalog, exporter);
    await svc.fulfill('lot1');
    expect(prisma.buyerLot.update).not.toHaveBeenCalled();
  });
});
