import { describe, it, expect, vi } from 'vitest';
import { BuyerContactService } from './buyer-contact.service';

describe('BuyerContactService.submit', () => {
  it('crée un ContactRequest avec source allax-artisans', async () => {
    const prisma = { contactRequest: { create: vi.fn().mockResolvedValue({ id: 'c1' }) } } as any;
    const svc = new BuyerContactService(prisma);
    const r = await svc.submit({ name: 'Jean', company: 'ACME', email: 'j@acme.fr', segment: 'assureur', message: 'hello' });
    expect(r).toEqual({ ok: true });
    expect(prisma.contactRequest.create).toHaveBeenCalledWith({
      data: { name: 'Jean', company: 'ACME', email: 'j@acme.fr', segment: 'assureur', message: 'hello', source: 'allax-artisans' },
    });
  });

  it('rejette si email/name/company manquant', async () => {
    const prisma = { contactRequest: { create: vi.fn() } } as any;
    const svc = new BuyerContactService(prisma);
    await expect(svc.submit({ name: '', company: 'ACME', email: 'j@acme.fr' } as any)).rejects.toThrow();
    expect(prisma.contactRequest.create).not.toHaveBeenCalled();
  });
});
