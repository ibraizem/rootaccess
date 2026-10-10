import { IsEnum } from 'class-validator';
import { SocialShortLinkPreference } from '@prisma/client';

export class ShortlinkPreferenceDto {
  @IsEnum(SocialShortLinkPreference)
  shortlink: SocialShortLinkPreference;
}

