import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { ProspectingService } from './prospecting.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';

@Controller('prospecting')
@UseGuards(AuthGuard, RolesGuard)
export class ProspectingController {
  constructor(private readonly prospectingService: ProspectingService) { }

  @Post('search')
  async search(@Body() params: any, @Req() req: any) {
    return this.prospectingService.searchCompanies(params, req);
  }

  @Post('import-to-campaign')
  async importToCampaign(@Body() body: { campaignId: string; companies: any[] }, @Req() req: any) {
    return this.prospectingService.importToCampaign(body.campaignId, body.companies, req.user.id);
  }
}
