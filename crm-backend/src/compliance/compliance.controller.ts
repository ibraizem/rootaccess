import { Controller, Post, Body, UseGuards, Req, Res } from '@nestjs/common';
import { ComplianceService } from './compliance.service';
import { CompliancePdfService } from './compliance-pdf.service';
import { AuthGuard } from '../auth/auth.guard';
import type { Response } from 'express';

@Controller('compliance')
@UseGuards(AuthGuard)
export class ComplianceController {
  constructor(
    private readonly complianceService: ComplianceService,
    private readonly compliancePdfService: CompliancePdfService,
  ) { }

  @Post('export/certificate')
  async exportCertificate(
    @Body() data: {
      recruiterName: string;
      complianceRate: number;
      totalDossiers: number;
      workRisk: number;
    },
    @Req() req: any,
    @Res() res: Response
  ) {
    const buffer = await this.compliancePdfService.generateCertificate({
      ...data,
      workspaceId: req.user.workspaceId,
    });

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename=Certificat_Conformite_${data.recruiterName.replace(/\s+/g, '_')}.pdf`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }
}
