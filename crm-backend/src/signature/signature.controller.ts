import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Req,
    UseGuards,
    HttpCode,
    HttpStatus,
    Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SignatureService } from './signature.service';
import { SignDocumentDto, ConfigureProviderDto, UpdateProviderDto } from './signature.dto';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';

@Controller()
@UseGuards(AuthGuard)
export class SignatureController {
    constructor(private readonly signatureService: SignatureService) { }

    // ============================================
    // ENDPOINTS PARTENAIRE (sous /api/partner/)
    // ============================================

    /**
     * Récupère les documents à signer pour le partenaire connecté
     */
    @Get('partner/signable-documents')
    async getSignableDocuments(@Req() req: any) {
        return this.signatureService.getSignableDocuments(req.user.email);
    }

    /**
     * Récupère les documents déjà signés
     */
    @Get('partner/signed-documents')
    async getSignedDocuments(@Req() req: any) {
        return this.signatureService.getSignedDocuments(req.user.email);
    }

    /**
     * Récupère un document pour affichage avant signature
     */
    @Get('partner/document/:itemId')
    async getDocumentForSigning(@Param('itemId') itemId: string, @Req() req: any) {
        return this.signatureService.getDocumentForSigning(itemId, req.user.email);
    }

    /**
     * Visualise le template PDF pour signature
     */
    @Get('partner/document/:itemId/view')
    async viewDocument(@Param('itemId') itemId: string, @Req() req: any, @Res() res: Response) {
        return this.signatureService.viewDocument(itemId, req.user.email, res);
    }

    /**
     * Visualise la preuve eIDAS (Audit Trail)
     */
    @Get('partner/document/:itemId/eidas-proof')
    async viewEidasProof(@Param('itemId') itemId: string, @Req() req: any, @Res() res: Response) {
        return this.signatureService.viewEidasProof(itemId, req.user, res);
    }

    /**
     * Signe un document avec la signature interne (canvas)
     */
    @Post('partner/sign/:itemId')
    @HttpCode(HttpStatus.OK)
    async signDocument(
        @Param('itemId') itemId: string,
        @Body() dto: SignDocumentDto,
        @Req() req: any,
    ) {
        // Ajouter l'IP depuis la requête
        const signatureDto = {
            ...dto,
            signerIp: req.ip || req.headers['x-forwarded-for'] || 'unknown',
        };
        return this.signatureService.signDocument(itemId, signatureDto, req.user.email);
    }

    /**
     * Initie une procédure de signature externe (DocuSign/Yousign)
     */
    @Post('partner/sign-external/:itemId')
    @HttpCode(HttpStatus.OK)
    async initiateExternalSignature(
        @Param('itemId') itemId: string,
        @Req() req: any,
    ) {
        return this.signatureService.initiateExternalSignature(itemId, req.user.email);
    }

    // ============================================
    // ENDPOINTS ADMIN (sous /api/settings/signature/)
    // ============================================

    /**
     * Liste les fournisseurs de signature configurés
     */
    @Get('settings/signature/providers')
    @Roles('ADMIN', 'SUPER_ADMIN')
    async getProviders(@Req() req: any) {
        const workspaceId = req.user.workspaceId;
        return this.signatureService.getProviders(workspaceId);
    }

    /**
     * Configure un nouveau fournisseur de signature
     */
    @Post('settings/signature/providers')
    @Roles('ADMIN', 'SUPER_ADMIN')
    async configureProvider(@Body() dto: ConfigureProviderDto, @Req() req: any) {
        const workspaceId = req.user.workspaceId;
        return this.signatureService.configureProvider(workspaceId, dto);
    }

    /**
     * Met à jour un fournisseur existant
     */
    @Patch('settings/signature/providers/:id')
    @Roles('ADMIN', 'SUPER_ADMIN')
    async updateProvider(
        @Param('id') providerId: string,
        @Body() dto: UpdateProviderDto,
    ) {
        return this.signatureService.updateProvider(providerId, dto);
    }

    /**
     * Supprime un fournisseur de signature
     */
    @Delete('settings/signature/providers/:id')
    @Roles('ADMIN', 'SUPER_ADMIN')
    async deleteProvider(@Param('id') providerId: string) {
        return this.signatureService.deleteProvider(providerId);
    }
}
