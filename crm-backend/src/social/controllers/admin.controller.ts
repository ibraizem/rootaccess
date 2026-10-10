import {
  Controller,
  Get,
  HttpException,
  Query,
} from '@nestjs/common';
import { GetUserFromRequest } from '../user/user.from.request';
import { SocialUser } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { ErrorsService } from '../database/prisma/errors/errors.service';

@ApiTags('Admin')
@Controller('/admin')
export class AdminController {
  constructor(private _errorsService: ErrorsService) {}

  private assertSuperAdmin(user: SocialUser) {
    if (!user?.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }
  }

  @Get('/errors')
  async listErrors(
    @GetUserFromRequest() user: SocialUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('platform') platform?: string,
    @Query('email') email?: string,
    @Query('unknownFirst') unknownFirst?: string
  ) {
    this.assertSuperAdmin(user);
    return this._errorsService.listErrors({
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? parseInt(limit, 10) : 20,
      platform: platform || undefined,
      email: email || undefined,
      unknownFirst: unknownFirst === 'true' || unknownFirst === '1',
    });
  }

  @Get('/errors/platforms')
  async listPlatforms(@GetUserFromRequest() user: SocialUser) {
    this.assertSuperAdmin(user);
    return this._errorsService.listPlatforms();
  }
}
