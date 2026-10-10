import { Controller, Get, Param, Query } from '@nestjs/common';
import { SocialOrganization } from '@prisma/client';
import { GetOrgFromRequest } from '../user/org.from.request';
import { ApiTags } from '@nestjs/swagger';
import { IntegrationService } from '../database/prisma/integrations/integration.service';
import { PostsService } from '../database/prisma/posts/posts.service';

@ApiTags('Analytics')
@Controller('/analytics')
export class AnalyticsController {
  constructor(
    private _integrationService: IntegrationService,
    private _postsService: PostsService
  ) {}

  @Get('/:integration')
  async getIntegration(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param('integration') integration: string,
    @Query('date') date: string
  ) {
    return this._integrationService.checkAnalytics(org, integration, date);
  }

  @Get('/post/:postId')
  async getPostAnalytics(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param('postId') postId: string,
    @Query('date') date: string
  ) {
    return this._postsService.checkPostAnalytics(org.id, postId, +date);
  }
}
