import {
    Controller,
    Get,
    Post,
    Delete,
    Param,
    Body,
    Req,
    Res,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { createReadStream, existsSync, mkdirSync } from 'fs';
import type { Response } from 'express';
import { WorkspaceDocumentsService } from './workspace-documents.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller()
@UseGuards(AuthGuard, RolesGuard)
export class WorkspaceDocumentsController {
    constructor(private readonly service: WorkspaceDocumentsService) { }

    // ========== ENDPOINTS ADMIN ==========

    @Get('settings/workspace-documents')
    @Roles('ADMIN', 'SUPER_ADMIN')
    listAdmin(@Req() req: any) {
        return this.service.listForAdmin(req.user.workspaceId);
    }

    @Post('settings/workspace-documents')
    @Roles('ADMIN', 'SUPER_ADMIN')
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: (req, file, cb) => {
                const uploadPath = join(process.cwd(), 'uploads', 'workspace_docs');
                if (!existsSync(uploadPath)) {
                    mkdirSync(uploadPath, { recursive: true });
                }
                cb(null, uploadPath);
            },
            filename: (req, file, cb) => {
                const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
                cb(null, `wsdoc-${uniqueSuffix}${extname(file.originalname)}`);
            },
        }),
        limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
        fileFilter: (req, file, cb) => {
            if (file.mimetype === 'application/pdf') {
                cb(null, true);
            } else {
                cb(new Error('Seuls les fichiers PDF sont acceptés'), false);
            }
        },
    }))
    async createDocument(
        @Req() req: any,
        @UploadedFile() file: Express.Multer.File,
        @Body() body: { title: string; description?: string; category?: string },
    ) {
        if (!file) {
            throw new HttpException('Fichier PDF requis', HttpStatus.BAD_REQUEST);
        }
        return this.service.create(req.user.workspaceId, file, body);
    }

    @Delete('settings/workspace-documents/:id')
    @Roles('ADMIN', 'SUPER_ADMIN')
    deleteDocument(@Req() req: any, @Param('id') id: string) {
        return this.service.delete(req.user.workspaceId, id);
    }

    // ========== ENDPOINTS PARTENAIRE ==========

    @Get('partner/workspace-documents')
    @Roles('PARTNER')
    listPartner(@Req() req: any) {
        return this.service.listForPartner(req.user.id, req.user.workspaceId);
    }

    @Get('partner/workspace-documents/:id/view')
    @Roles('PARTNER')
    async viewDocument(
        @Req() req: any,
        @Param('id') id: string,
        @Res() res: Response,
    ) {
        const { filePath, fileName } = await this.service.getFilePath(req.user.workspaceId, id);
        const fullPath = join(process.cwd(), filePath);

        if (!existsSync(fullPath)) {
            throw new HttpException('Fichier introuvable sur le disque', HttpStatus.NOT_FOUND);
        }

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        createReadStream(fullPath).pipe(res);
    }

    @Post('partner/workspace-documents/:id/accept')
    @Roles('PARTNER')
    acceptDocument(@Req() req: any, @Param('id') id: string) {
        const ipAddress = req.ip || req.headers['x-forwarded-for'];
        return this.service.accept(req.user.id, req.user.workspaceId, id, ipAddress);
    }
}
