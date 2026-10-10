import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, Query, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ProcessesService } from './processes.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('processes')
@UseGuards(AuthGuard)
export class ProcessesController {
    constructor(private readonly processesService: ProcessesService) { }

    @Post()
    create(@Body() createProcessDto: any, @Req() req: any) {
        const user = req.user;
        if (user.role === 'SUPER_ADMIN' && !createProcessDto.workspaceId) {
            throw new BadRequestException("Sécurité V11 : Le Super Admin doit spécifier un workspaceId cible pour le processus.");
        }
        const workspaceId = (user.role === 'SUPER_ADMIN') ? createProcessDto.workspaceId : user.workspaceId;
        return this.processesService.create({
            ...createProcessDto,
            workspaceId,
        });
    }

    @Get()
    findAll(@Req() req: any, @Query('workspaceId') workspaceId?: string) {
        const user = req.user;
        const userRole = user?.role;
        // Sécurité V10 : Seul le SUPER_ADMIN peut voir les processus d'autres workspaces
        const finalWorkspaceId = (userRole === 'SUPER_ADMIN')
            ? (workspaceId || 'all')
            : user?.workspaceId;

        return this.processesService.findAll(finalWorkspaceId);
    }

    @Get(':id')
    findOne(@Param('id') id: string, @Req() req: any) {
        return this.processesService.findOne(id, req.user.workspaceId);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateProcessDto: any, @Req() req: any) {
        // Vérification de propriété pour les non-SuperAdmins
        if (req.user.role !== 'SUPER_ADMIN') {
            const process = await this.processesService.findOne(id, req.user.workspaceId);
            if (!process) throw new ForbiddenException("Accès refusé à ce processus.");
        }
        return this.processesService.update(id, updateProcessDto);
    }

    @Delete(':id')
    async remove(@Param('id') id: string, @Req() req: any) {
        // Vérification de propriété pour les non-SuperAdmins
        if (req.user.role !== 'SUPER_ADMIN') {
            const process = await this.processesService.findOne(id, req.user.workspaceId);
            if (!process) throw new ForbiddenException("Accès refusé à ce processus.");
        }
        return this.processesService.remove(id);
    }
}
