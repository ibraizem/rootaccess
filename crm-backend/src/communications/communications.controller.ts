import { Controller, Get, Post, Body, Query, UseGuards, Param, Req, Delete } from '@nestjs/common';
import { CommunicationsService } from './communications.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Prisma } from '@prisma/client';

@Controller('communications')
export class CommunicationsController {
    constructor(private readonly communicationsService: CommunicationsService) { }

    @UseGuards(AuthGuard, RolesGuard)
    @Get()
    async getCommunications(
        @Query('skip') skip?: string,
        @Query('take') take?: string,
        @Query('leadId') leadId?: string,
        @Query('taskId') taskId?: string,
        @Query('userId') userId?: string,
        @Query('type') type?: string,
    ) {
        const where: Prisma.CommunicationWhereInput = {};
        if (leadId) where.leadId = leadId;
        if (taskId) where.taskId = taskId;
        if (userId) where.userId = userId;
        if (type) where.type = type as any;

        const [items, total] = await Promise.all([
            this.communicationsService.findAll({
                skip: skip ? parseInt(skip, 10) : 0,
                take: take ? parseInt(take, 10) : 50,
                where,
                orderBy: { createdAt: 'desc' },
            }),
            this.communicationsService.count(where)
        ]);

        return { data: items, total };
    }

    @Post('webhook/onoff')
    // Depending on Onoff webhook config, you might want to add a guard or raw body verification here.
    async handleOnoffWebhook(@Body() payload: any) {
        return this.communicationsService.handleOnoffWebhook(payload);
    }

    @Post('webhook/aircall')
    async handleAircallWebhook(@Body() payload: any) {
        return this.communicationsService.handleAircallWebhook(payload);
    }

    // ========== Telephony Settings ==========

    @Get('settings/config')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async getTelephonyConfigs(@Req() req: any) {
        return this.communicationsService.getTelephonyConfigs(req.user.workspaceId);
    }

    @Post('settings/config')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async upsertTelephonyConfig(@Req() req: any, @Body() body: { provider: string; apiKey?: string; apiSecret?: string; isActive?: boolean }) {
        return this.communicationsService.upsertTelephonyConfig(req.user.workspaceId, body);
    }

    @Delete('settings/config/:provider')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async deleteTelephonyConfig(@Req() req: any, @Param('provider') provider: string) {
        return this.communicationsService.deleteTelephonyConfig(req.user.workspaceId, provider);
    }

    // ========== WhatsApp Config ==========

    @Get('settings/whatsapp')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async getWhatsAppConfig(@Req() req: any) {
        return this.communicationsService.getWhatsAppConfig(req.user.workspaceId);
    }

    @Post('settings/whatsapp')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async upsertWhatsAppConfig(
        @Req() req: any,
        @Body() body: { accessToken: string; phoneNumberId: string; phoneNumber: string; isActive?: boolean },
    ) {
        return this.communicationsService.upsertWhatsAppConfig(req.user.workspaceId, body);
    }

    @Delete('settings/whatsapp')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'SUPER_ADMIN')
    async deleteWhatsAppConfig(@Req() req: any) {
        return this.communicationsService.deleteWhatsAppConfig(req.user.workspaceId);
    }
}
