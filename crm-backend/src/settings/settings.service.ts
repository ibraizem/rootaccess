import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { DEFAULT_SOLAR_ASSUMPTIONS } from "./solar-defaults";

@Injectable()
export class SettingsService implements OnModuleInit {
    constructor(private prisma: PrismaService) { }

    async onModuleInit() {
        // Initialize default workspace if not exists
        const workspace = await (this.prisma as any).workspace.findFirst();
        if (!workspace) {
            await (this.prisma as any).workspace.create({
                data: {
                    name: "DevLink CRM",
                    language: "fr",
                    timezone: "Europe/Paris",
                },
            });
        }

        // Initialize default import settings if not exists
        const importSettings = await (this.prisma as any).importSettings.findFirst();
        if (!importSettings) {
            await (this.prisma as any).importSettings.create({
                data: {
                    detectHeaders: true,
                    duplicateHandle: "skip",
                    defaultEncoding: "UTF-8",
                },
            });
        }
    }

    // Workspace
    async getWorkspace() {
        return (this.prisma as any).workspace.findFirst();
    }

    async updateWorkspace(data: any) {
        try {
            const workspace = await (this.prisma as any).workspace.findFirst();
            if (!workspace) return null;
            
            console.log("Updating workspace", workspace.id, "with data keys:", Object.keys(data));
            
            return await (this.prisma as any).workspace.update({
                where: { id: workspace.id },
                data,
            });
        } catch (error) {
            console.error("Prisma Workspace Update Error:", error);
            throw error;
        }
    }

    // Notification Settings (Per User)
    async getNotificationSettings(userId: string) {
        let settings = await (this.prisma as any).notificationSettings.findUnique({
            where: { userId },
        });

        if (!settings) {
            settings = await (this.prisma as any).notificationSettings.create({
                data: { userId },
            });
        }

        return settings;
    }

    async updateNotificationSettings(userId: string, data: any) {
        return (this.prisma as any).notificationSettings.upsert({
            where: { userId },
            update: data,
            create: { ...data, userId },
        });
    }

    // Import Settings (Global for now)
    async getImportSettings() {
        return (this.prisma as any).importSettings.findFirst();
    }

    async updateImportSettings(data: any) {
        const settings = await (this.prisma as any).importSettings.findFirst();
        if (!settings) return null;
        return (this.prisma as any).importSettings.update({
            where: { id: settings.id },
            data,
        });
    }

    // API Keys
    async getApiKeys(userId: string) {
        return (this.prisma as any).apiKey.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
        });
    }

    async generateApiKey(userId: string, name?: string) {
        const key = `sk_live_${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}`;
        return (this.prisma as any).apiKey.create({
            data: {
                key,
                name: name || "Clé par défaut",
                userId,
            },
        });
    }

    async deleteApiKey(userId: string, id: string) {
        return (this.prisma as any).apiKey.delete({
            where: { id, userId },
        });
    }

    // Solar Config (per workspace)

    /**
     * Résout le workspaceId d'un user via Prisma, à la manière de
     * `AllaxProxyController.trackUsage` (req.user.workspaceId n'est pas garanti).
     */
    private async resolveWorkspaceId(userId: string): Promise<string> {
        const user = await (this.prisma as any).user.findUnique({
            where: { id: userId },
            select: { workspaceId: true },
        });
        if (!user?.workspaceId) {
            throw new Error("Aucun workspace associé à cet utilisateur");
        }
        return user.workspaceId;
    }

    async getSolarConfig(userId: string) {
        const workspaceId = await this.resolveWorkspaceId(userId);
        const row = await (this.prisma as any).solarConfig.findUnique({
            where: { workspaceId },
        });
        return { assumptions: row?.assumptions ?? DEFAULT_SOLAR_ASSUMPTIONS };
    }

    async updateSolarConfig(userId: string, assumptions: unknown) {
        const workspaceId = await this.resolveWorkspaceId(userId);
        const row = await (this.prisma as any).solarConfig.upsert({
            where: { workspaceId },
            create: { workspaceId, assumptions: assumptions as any },
            update: { assumptions: assumptions as any },
        });
        return { assumptions: row.assumptions };
    }
}
