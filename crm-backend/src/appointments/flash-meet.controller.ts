import { Controller, Get, Post, Body, UseGuards, Req, Param } from '@nestjs/common';
import { FlashMeetService } from './flash-meet.service';
import { AuthGuard } from '../auth/auth.guard';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('flash-meets')
@UseGuards(AuthGuard)
export class FlashMeetController {
    constructor(
        private readonly flashMeetService: FlashMeetService,
        private readonly prisma: PrismaService,
    ) { }

    @Post()
    async create(@Body() createDto: any, @Req() req: any) {
        const user = req.user;
        return this.flashMeetService.createFlashMeet({
            ...createDto,
            organizerId: user.id,
        });
    }

    @Get()
    async findAll(@Req() req: any) {
        const user = req.user;

        // Si l'utilisateur est un admin, il voit tous les flash meets du workspace
        // La filtration par workspaceId est gérée automatiquement par PrismaService
        if (['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
            return this.flashMeetService.getAllFlashMeets();
        }

        // Sinon, il ne voit que ceux auxquels il participe ou qu'il organise
        return this.flashMeetService.getFlashMeetsForUser(user.id);
    }

    @Get(':id/token')
    async getJoinToken(@Param('id') id: string, @Req() req: any) {
        const user = req.user;
        const token = await this.flashMeetService.getJoinToken(id, user.id, user.name || user.email);
        return { token };
    }

    @Post(':id/record')
    async startRecording(@Param('id') id: string) {
        return this.flashMeetService.startRecording(id);
    }
}
