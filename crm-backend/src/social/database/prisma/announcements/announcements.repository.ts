import { PrismaRepository } from '../../../database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { AnnouncementDto } from '../../../dtos/announcements/announcements.dto';
import { SocialAnnouncementColor } from '@prisma/client';

@Injectable()
export class AnnouncementsRepository {
  constructor(private _announcements: PrismaRepository<'socialAnnouncement'>) {}

  getAnnouncements() {
    return this._announcements.model.socialAnnouncement.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  createAnnouncement(body: AnnouncementDto) {
    return this._announcements.model.socialAnnouncement.create({
      data: {
        title: body.title,
        description: body.description,
        color: (body.color as SocialAnnouncementColor) || SocialAnnouncementColor.INFO,
      },
    });
  }

  deleteAnnouncement(id: string) {
    return this._announcements.model.socialAnnouncement.delete({
      where: {
        id,
      },
    });
  }
}
