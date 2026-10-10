import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    Delete,
    UseGuards,
    Req,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { TeamsWebhookService } from './teams-webhook.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
    constructor(
        private readonly notificationsService: NotificationsService,
        private readonly teamsWebhook: TeamsWebhookService,
    ) { }

    @Get()
    findAll(@Req() req: any) {
        return this.notificationsService.findAll(req.user.id);
    }

    @Get('unread')
    findUnread(@Req() req: any) {
        return this.notificationsService.findUnread(req.user.id);
    }

    @Patch(':id/read')
    markAsRead(@Param('id') id: string) {
        return this.notificationsService.markAsRead(id);
    }

    @Post('read-all')
    markAllAsRead(@Req() req: any) {
        return this.notificationsService.markAllAsRead(req.user.id);
    }

    @Delete('clear-all')
    clearAll(@Req() req: any) {
        return this.notificationsService.clearAll(req.user.id);
    }

    @Delete(':id')
    remove(@Param('id') id: string, @Req() req: any) {
        return this.notificationsService.remove(id, req.user.id);
    }

    @Post('subscribe')
    subscribe(@Req() req: any, @Body() subscription: any) {
        return this.notificationsService.subscribe(req.user.id, subscription);
    }

    @Post('custom')
    createCustom(@Req() req: any, @Body() body: { title: string, message: string, type?: string, link?: string }) {
        return this.notificationsService.create({
            userId: req.user.id,
            title: body.title,
            message: body.message,
            type: body.type,
            link: body.link
        });
    }

    // ========== Teams Webhook Settings ==========

    @Get('settings/teams-webhook')
    @UseGuards(RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    getTeamsWebhook(@Req() req: any) {
        return this.teamsWebhook.getConfig(req.user.workspaceId);
    }

    @Post('settings/teams-webhook')
    @UseGuards(RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    upsertTeamsWebhook(@Req() req: any, @Body() body: { webhookUrl: string }) {
        return this.teamsWebhook.upsertConfig(req.user.workspaceId, body.webhookUrl);
    }

    @Delete('settings/teams-webhook')
    @UseGuards(RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    deleteTeamsWebhook(@Req() req: any) {
        return this.teamsWebhook.deleteConfig(req.user.workspaceId);
    }
}
