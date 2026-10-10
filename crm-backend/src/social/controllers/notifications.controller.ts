import { Controller, Get } from '@nestjs/common';
import { GetUserFromRequest } from '../user/user.from.request';
import { SocialOrganization, SocialUser } from '@prisma/client';
import { GetOrgFromRequest } from '../user/org.from.request';
import { NotificationService } from '../database/prisma/notifications/notification.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Notification')
@Controller('/notifications')
export class NotificationsController {
  constructor(private _notificationsService: NotificationService) {}
  @Get('/')
  async mainPageList(
    @GetUserFromRequest() user: SocialUser,
    @GetOrgFromRequest() organization: SocialOrganization
  ) {
    return this._notificationsService.getMainPageCount(
      organization.id,
      user.id
    );
  }

  @Get('/list')
  async notifications(
    @GetUserFromRequest() user: SocialUser,
    @GetOrgFromRequest() organization: SocialOrganization
  ) {
    return this._notificationsService.getNotifications(
      organization.id,
      user.id
    );
  }
}
