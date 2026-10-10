import { Controller, Get, Post, Body, Param, Patch, Delete, Query, UseGuards, UseInterceptors, UploadedFile, HttpException, HttpStatus, Req } from '@nestjs/common';
import { CdoService } from './cdo.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';

@Controller('cdo')
@UseGuards(AuthGuard, RolesGuard)
export class CdoController {
    constructor(private readonly cdoService: CdoService) { }

    @Get()
    async findAll(
        @Req() req: any,
        @Query('workspaceId') workspaceId?: string,
        @Query('processId') processId?: string
    ) {
        const user = req.user;
        const userRole = user?.role;
        // Sécurité V10 : Seul le SUPER_ADMIN peut naviguer entre les workspaces
        const finalWorkspaceId = (userRole === 'SUPER_ADMIN')
            ? workspaceId // Si undefined, le service retournera tout
            : user?.workspaceId;

        return this.cdoService.findAll(finalWorkspaceId, processId);
    }

    @Get(':id')
    async findOne(@Param('id') id: string) {
        return this.cdoService.findOne(id);
    }

    @Post()
    @Roles('ADMIN', 'SUPER_ADMIN')
    async create(@Req() req: any, @Body() data: any) {
        const workspaceId = (req.user?.role === 'SUPER_ADMIN' && data.workspaceId)
            ? data.workspaceId
            : req.user?.workspaceId;
        return this.cdoService.create({ ...data, workspaceId });
    }

    @Patch(':id')
    @Roles('SUPER_ADMIN', 'ADMIN')
    async update(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        const workspaceId = req.user?.workspaceId;
        const existing = await this.cdoService.findOne(id);
        
        if (!existing || (req.user.role !== 'SUPER_ADMIN' && existing.workspaceId !== workspaceId)) {
            throw new HttpException('CDO introuvable dans votre workspace', HttpStatus.FORBIDDEN);
        }

        const finalWorkspaceId = (req.user.role === 'SUPER_ADMIN') ? existing.workspaceId : workspaceId;
        return this.cdoService.update(id, { ...data, workspaceId: finalWorkspaceId });
    }

    @Delete(':id')
    @Roles('SUPER_ADMIN')
    async delete(@Param('id') id: string, @Req() req: any) {
        return this.cdoService.delete(id, req.user?.id);
    }

    @Post('upload-template')
    @Roles('ADMIN', 'SUPER_ADMIN')
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './uploads/templates',
            filename: (req, file, cb) => {
                const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
                cb(null, `template-${uniqueSuffix}${extname(file.originalname)}`);
            }
        }),
        fileFilter: (req, file, cb) => {
            if (file.mimetype !== 'application/pdf') {
                return cb(new HttpException('Seuls les fichiers PDF sont autorisés', HttpStatus.BAD_REQUEST), false);
            }
            cb(null, true);
        },
        limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
    }))
    async uploadTemplate(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new HttpException('Fichier requis', HttpStatus.BAD_REQUEST);
        }
        return {
            path: file.path.replace(/\\/g, '/'), // Force forward slashes
            originalName: file.originalname
        };
    }
}
