import { Controller, Delete, Get, Param } from '@nestjs/common';
import { GetUserFromRequest } from '../user/user.from.request';
import { SocialUser } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { OAuthService } from '../database/prisma/oauth/oauth.service';

@ApiTags('Approved Apps')
@Controller('/user/approved-apps')
export class ApprovedAppsController {
  constructor(private _oauthService: OAuthService) {}

  @Get('/')
  async list(@GetUserFromRequest() user: SocialUser) {
    return this._oauthService.getApprovedApps(user.id);
  }

  @Delete('/:id')
  async revoke(
    @GetUserFromRequest() user: SocialUser,
    @Param('id') id: string
  ) {
    return this._oauthService.revokeApp(user.id, id);
  }
}
