import { Controller, Get, Post, Put, Delete, Body, UseGuards, Req, Param } from "@nestjs/common";
import { SettingsService } from "./settings.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("settings")
@UseGuards(AuthGuard, RolesGuard)
export class SettingsController {
    constructor(private readonly settingsService: SettingsService) { }

    @Get("workspace")
    getWorkspace() {
        return this.settingsService.getWorkspace();
    }

    @Put("workspace")
    @Roles("ADMIN")
    updateWorkspace(@Body() data: any) {
        return this.settingsService.updateWorkspace(data);
    }

    @Get("notifications")
    getNotificationSettings(@Req() req: any) {
        return this.settingsService.getNotificationSettings(req.user.id);
    }

    @Put("notifications")
    updateNotificationSettings(@Req() req: any, @Body() data: any) {
        return this.settingsService.updateNotificationSettings(req.user.id, data);
    }

    @Get("import")
    @Roles("ADMIN")
    getImportSettings() {
        return this.settingsService.getImportSettings();
    }

    @Put("import")
    @Roles("ADMIN")
    updateImportSettings(@Body() data: any) {
        return this.settingsService.updateImportSettings(data);
    }

    @Get("solar")
    getSolar(@Req() req: any) {
        return this.settingsService.getSolarConfig(req.user.id);
    }

    @Put("solar")
    @Roles("ADMIN")
    updateSolar(@Req() req: any, @Body() data: any) {
        return this.settingsService.updateSolarConfig(
            req.user.id,
            data?.assumptions ?? data,
        );
    }

    @Get("keys")
    getApiKeys(@Req() req: any) {
        return this.settingsService.getApiKeys(req.user.id);
    }

    @Post("keys")
    generateApiKey(@Req() req: any, @Body("name") name: string) {
        return this.settingsService.generateApiKey(req.user.id, name);
    }

    @Delete(":id/keys")
    deleteApiKey(@Req() req: any, @Param("id") id: string) {
        return this.settingsService.deleteApiKey(req.user.id, id);
    }
}
