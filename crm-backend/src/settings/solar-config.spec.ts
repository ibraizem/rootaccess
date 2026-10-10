import { describe, it, expect, vi } from "vitest";
import { SettingsService } from "./settings.service";
import { DEFAULT_SOLAR_ASSUMPTIONS } from "./solar-defaults";

describe("SolarConfig", () => {
    it("getSolarConfig returns defaults when none stored", async () => {
        // SettingsService n'a qu'une seule dépendance : PrismaService.
        // resolveWorkspaceId() résout le workspaceId via user.findUnique
        // (comme AllaxProxyController.trackUsage), puis solarConfig.findUnique
        // renvoie null → on doit retomber sur DEFAULT_SOLAR_ASSUMPTIONS.
        const prisma = {
            user: {
                findUnique: vi.fn().mockResolvedValue({ workspaceId: "ws_1" }),
            },
            solarConfig: {
                findUnique: vi.fn().mockResolvedValue(null),
            },
        } as any;

        const svc = new SettingsService(prisma);
        const cfg = await svc.getSolarConfig("user_1");

        expect(cfg.assumptions).toEqual(DEFAULT_SOLAR_ASSUMPTIONS);
        expect(prisma.solarConfig.findUnique).toHaveBeenCalledWith({
            where: { workspaceId: "ws_1" },
        });
    });

    it("updateSolarConfig upserts and returns the stored assumptions", async () => {
        const incoming = { horizon_years: 30 };
        const prisma = {
            user: {
                findUnique: vi.fn().mockResolvedValue({ workspaceId: "ws_1" }),
            },
            solarConfig: {
                upsert: vi.fn().mockResolvedValue({ assumptions: incoming }),
            },
        } as any;

        const svc = new SettingsService(prisma);
        const res = await svc.updateSolarConfig("user_1", incoming);

        expect(res.assumptions).toEqual(incoming);
        expect(prisma.solarConfig.upsert).toHaveBeenCalledWith({
            where: { workspaceId: "ws_1" },
            create: { workspaceId: "ws_1", assumptions: incoming },
            update: { assumptions: incoming },
        });
    });
});
