import { Controller, Get, Post, Put, Delete, Body, UseGuards, Request, UploadedFile, UseInterceptors, Param, HttpException, HttpStatus, Res, BadRequestException } from '@nestjs/common';
import { PartnerService } from './partner.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import type { Response } from 'express';
import { createReadStream, existsSync } from 'fs';

@Controller('partner')
@UseGuards(AuthGuard)
export class PartnerController {
    constructor(private readonly partnerService: PartnerService) { }

    @Get('me')
    @Roles('PARTNER')
    async getMyDossier(@Request() req) {
        return this.partnerService.getPartnerDossier(req.user.email);
    }

    @Put('me')
    @Roles('PARTNER')
    async updateMyInfo(@Request() req, @Body() data: any) {
        return this.partnerService.updatePartnerInfo(req.user.email, data);
    }

    @Post('verify-urssaf')
    @Roles('PARTNER')
    async verifyUrssaf(@Request() req, @Body() body: { code: string }) {
        if (!body.code) {
            throw new BadRequestException('Code URSSAF requis');
        }
        return this.partnerService.verifyUrssafCode(req.user.email, body.code);
    }

    @Get('document/:itemCode/view-uploaded')
    @Roles('PARTNER')
    async viewDocument(
        @Request() req,
        @Param('itemCode') itemCode: string,
        @Res() res: Response
    ) {
        const fileInfo = await this.partnerService.viewDocument(req.user.email, itemCode);
        const fullPath = join(process.cwd(), fileInfo.path);

        if (!existsSync(fullPath)) {
            throw new HttpException('Fichier introuvable sur le disque', HttpStatus.NOT_FOUND);
        }

        res.setHeader('Content-Type', fileInfo.type);
        res.setHeader('Content-Disposition', `inline; filename="${fileInfo.name}"`);

        const stream = createReadStream(fullPath);
        stream.pipe(res);
    }

    @Post('upload/:itemCode')
    @Roles('PARTNER')
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './uploads/compliance',
            filename: (req, file, cb) => {
                const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
                cb(null, `${file.fieldname}-${uniqueSuffix}${extname(file.originalname)}`);
            }
        }),
        limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
    }))
    async uploadDocument(
        @Request() req,
        @Param('itemCode') itemCode: string,
        @UploadedFile() file: Express.Multer.File
    ) {
        if (!file) {
            throw new HttpException('Fichier requis', HttpStatus.BAD_REQUEST);
        }
        return this.partnerService.uploadDocument(req.user.email, itemCode, file, req);
    }

    @Post('selfie')
    @Roles('PARTNER')
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './uploads/compliance',
            filename: (req, file, cb) => {
                const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
                cb(null, `selfie-${uniqueSuffix}${extname(file.originalname)}`);
            }
        }),
        limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
    }))
    async uploadSelfie(
        @Request() req,
        @UploadedFile() file: Express.Multer.File
    ) {
        if (!file) {
            throw new BadRequestException('Fichier selfie requis');
        }
        return this.partnerService.uploadSelfie(req.user.email, file);
    }

    @Get('selfie')
    @Roles('PARTNER')
    async viewSelfie(
        @Request() req,
        @Res() res: Response
    ) {
        const fileInfo = await this.partnerService.viewSelfie(req.user.email);
        const fullPath = join(process.cwd(), fileInfo.path);

        if (!existsSync(fullPath)) {
            throw new HttpException('Fichier introuvable sur le disque', HttpStatus.NOT_FOUND);
        }

        res.setHeader('Content-Type', fileInfo.type);
        res.setHeader('Content-Disposition', `inline; filename="${fileInfo.name}"`);

        const stream = createReadStream(fullPath);
        stream.pipe(res);
    }

    @Get(':leadId/selfie')
    async viewSelfieByLeadId(
        @Request() req,
        @Param('leadId') leadId: string,
        @Res() res: Response
    ) {
        // Utilisé par l'Admin pour voir le selfie du partenaire depuis le CRM
        const fileInfo = await this.partnerService.viewSelfieByLeadId(leadId, req.user);
        const fullPath = join(process.cwd(), fileInfo.path);

        if (!existsSync(fullPath)) {
            throw new HttpException('Fichier introuvable sur le disque', HttpStatus.NOT_FOUND);
        }

        res.setHeader('Content-Type', fileInfo.type);
        res.setHeader('Content-Disposition', `inline; filename="${fileInfo.name}"`);

        const stream = createReadStream(fullPath);
        stream.pipe(res);
    }

    @Delete('document/:itemCode')
    @Roles('PARTNER')
    async deleteDocument(
        @Request() req,
        @Param('itemCode') itemCode: string
    ) {
        return this.partnerService.deleteDocument(req.user.email, itemCode);
    }

    @Post('invite')
    async invitePartner(@Request() req, @Body() body: { leadId: string; email: string; name?: string }) {
        if (!body.email || !body.leadId) {
            throw new HttpException('Email et LeadId requis', HttpStatus.BAD_REQUEST);
        }
        return this.partnerService.invitePartner(body, req.user.workspaceId);
    }
}
