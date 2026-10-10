import { describe, it, expect, vi } from 'vitest';
import * as crypto from 'crypto';
import { AllaxIngestController } from './allax-ingest.controller';

const SECRET = 'test-allax-secret';

function sign(body: unknown): string {
  const raw = JSON.stringify(body);
  return crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
}

function build(prismaOverrides: Record<string, any> = {}) {
  const prisma: any = {
    workspace: {
      findUnique: vi.fn().mockResolvedValue({ id: 'ws_1' }),
    },
    lead: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    ...prismaOverrides,
  };
  const config: any = {
    get: vi.fn().mockReturnValue(SECRET),
  };
  const billing: any = { trackLeadConsumption: vi.fn() };
  const controller = new AllaxIngestController(prisma, config, billing);
  return { controller, prisma };
}

describe('AllaxIngestController.check', () => {
  it('renvoie les domaines/sirens déjà présents avec une signature HMAC valide', async () => {
    const { controller, prisma } = build({
      lead: {
        findMany: vi.fn().mockResolvedValue([
          { allaxDomain: 'acme.com', siren: '123456789' },
          { allaxDomain: 'other.com', siren: null },
        ]),
      },
    });

    const body = {
      workspace_id: 'ws_1',
      domains: ['https://www.ACME.com/', 'absent.com'],
      sirens: ['123456789'],
    };

    const res = await controller.check(body, sign(body), { ip: '127.0.0.1' } as any);

    expect(prisma.lead.findMany).toHaveBeenCalledOnce();
    expect(res.existing_domains).toContain('acme.com');
    expect(res.existing_domains).toContain('other.com');
    expect(res.existing_sirens).toEqual(['123456789']);
  });

  it('rejette une signature HMAC invalide', async () => {
    const { controller } = build();
    const body = { workspace_id: 'ws_1', domains: ['acme.com'], sirens: [] };
    await expect(
      controller.check(body, 'deadbeef', { ip: '127.0.0.1' } as any),
    ).rejects.toThrow();
  });

  it('rejette si ni domains ni sirens fournis', async () => {
    const { controller } = build();
    const body = { workspace_id: 'ws_1', domains: [], sirens: [] };
    await expect(
      controller.check(body, sign(body), { ip: '127.0.0.1' } as any),
    ).rejects.toThrow();
  });
});
