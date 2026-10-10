import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    Patch,
    Delete,
    UseGuards,
    Req,
    Res,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ResultUnitService } from './result-unit.service';
import { ResultUnitOrchestratorService } from './result-unit-orchestrator.service';
import { ReportingService } from './reporting.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SubmitResultUnitGuard } from './guards/submit-result-unit.guard';
import { ValidateResultUnitGuard } from './guards/validate-result-unit.guard';
import { ResultUnitStatus } from '@prisma/client';

@Controller('result-units')
@UseGuards(AuthGuard, RolesGuard)
export class ResultUnitController {
    constructor(
        private readonly service: ResultUnitService,
        private readonly orchestrator: ResultUnitOrchestratorService,
        private readonly reporting: ReportingService,
    ) { }

    @Post()
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    create(
        @Body()
        body: {
            cdoId: string;
            leadId: string;
            campaignId: string;
            processId: string;
            checklistTemplateId?: string;
        },
        @Req() req: { user: { id: string; role: string } }
    ) {
        return this.orchestrator.create(body, req.user.id, req.user.role);
    }

    @Get()
    @Roles('AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    findMany(
        @Req() req: any,
        @Query('cdoId') cdoId?: string,
        @Query('status') status?: ResultUnitStatus,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('processId') processId?: string,
        @Query('workspaceId') workspaceId?: string,
    ) {
        const user = req.user;
        const userRole = user?.role;
        // Sécurité V10 : Seul le SUPER_ADMIN peut filtrer par un workspaceId arbitraire via la query.
        const finalWorkspaceId = (userRole === 'SUPER_ADMIN')
            ? (workspaceId || 'all')
            : user?.workspaceId;

        return this.service.findMany({
            cdoId,
            status,
            search,
            processId,
            workspaceId: finalWorkspaceId,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
        });
    }

    @Get(':id')
    @Roles('AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    findOne(@Param('id') id: string) {
        return this.service.findOne(id);
    }

    @Post(':id/submit')
    @UseGuards(SubmitResultUnitGuard)
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    submit(@Param('id') id: string, @Req() req: { user: { id: string; role: string } }) {
        return this.orchestrator.transitionTo(id, ResultUnitStatus.SUBMITTED, req.user.id, req.user.role);
    }

    @Post(':id/validate')
    @UseGuards(ValidateResultUnitGuard)
    @Roles('VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    validate(@Param('id') id: string, @Req() req: { user: { id: string; role: string } }) {
        return this.orchestrator.transitionTo(id, ResultUnitStatus.VALIDATED, req.user.id, req.user.role);
    }

    @Post(':id/reject')
    @UseGuards(ValidateResultUnitGuard)
    @Roles('VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    reject(
        @Param('id') id: string,
        @Body('reason') reason: string,
        @Req() req: { user: { id: string; role: string } },
    ) {
        return this.orchestrator.transitionTo(id, ResultUnitStatus.REJECTED, req.user.id, req.user.role, { reason });
    }

    @Post(':id/link-tasks')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    linkTasks(
        @Param('id') id: string,
        @Body('taskIds') taskIds: string[],
        @Req() req: { user: { id: string; role: string } }
    ) {
        return this.service.linkTasks(id, taskIds, req.user.id, req.user.role);
    }

    @Patch('checklist-items/:itemId/toggle')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    toggleChecklistItem(
        @Param('itemId') itemId: string,
        @Body('isValid') isValid: boolean,
        @Req() req: { user: { id: string; role: string } }
    ) {
        return this.service.toggleChecklistItem(itemId, isValid, req.user.id, req.user.role);
    }

    @Post(':id/sync-checklist')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    syncChecklist(@Param('id') id: string) {
        return this.service.syncChecklistItems(id);
    }

    @Post(':id/sync-price')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    syncPrice(@Param('id') id: string) {
        return this.service.syncPriceFromProcess(id);
    }

    // ===== Document Management Endpoints =====

    @Post('checklist-items/:itemId/upload')
    @Roles('AGENT', 'MANAGER', 'ADMIN', 'SUPER_ADMIN')
    @UseInterceptors(FileInterceptor('file'))
    async uploadDocument(
        @Param('itemId') itemId: string,
        @UploadedFile() file: Express.Multer.File,
        @Req() req: { user: { id: string; role: string } }
    ) {
        if (!file) {
            throw new BadRequestException('Aucun fichier fourni');
        }
        return this.service.uploadDocument(itemId, file, req.user.id, req.user.role);
    }

    @Get('checklist-items/:itemId/download')
    @Roles('AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN', 'PARTNER')
    async downloadDocument(
        @Param('itemId') itemId: string,
        @Res() res: Response
    ) {
        const doc = await this.service.getDocument(itemId);

        const fs = await import('fs');
        if (!fs.existsSync(doc.filePath)) {
            throw new BadRequestException('Fichier introuvable sur le disque');
        }

        const stat = fs.statSync(doc.filePath);

        res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
        res.setHeader('Content-Length', stat.size);
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.fileName || 'document')}"`);

        const stream = fs.createReadStream(doc.filePath);
        stream.pipe(res);
    }

    @Delete('checklist-items/:itemId/document')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    async deleteDocument(
        @Param('itemId') itemId: string,
        @Req() req: { user: { id: string; role: string } }
    ) {
        return this.service.deleteDocument(itemId, req.user.id, req.user.role);
    }

    @Get('export')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    async export(
        @Res() res: Response,
        @Query('cdoId') cdoId?: string,
        @Query('status') status?: ResultUnitStatus,
        @Query('search') search?: string,
    ) {
        const where = this.service.getWhereClause({ cdoId, status, search });
        return this.reporting.exportExcel(where, res);
    }

    @Get(':id/report')
    @Roles('MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    async getReport(@Param('id') id: string, @Res() res: Response) {
        return this.reporting.generateProductionBail(id, res);
    }

    @Get(':id/events')
    @Roles('MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
    getEvents(@Param('id') id: string) {
        return this.service.getEvents(id);
    }

    @Delete(':id')
    @Roles('MANAGER', 'ADMIN', 'SUPER_ADMIN')
    delete(
        @Param('id') id: string,
        @Body('reason') reason: string,
        @Req() req: { user: { id: string; role: string } },
    ) {
        return this.orchestrator.remove(id, req.user.id, req.user.role, reason);
    }
}