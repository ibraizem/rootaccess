'use client';

import { InstagramContinue } from '../new-launch/providers/continue-provider/instagram/instagram.continue';
import { FacebookContinue } from '../new-launch/providers/continue-provider/facebook/facebook.continue';
import { LinkedinContinue } from '../new-launch/providers/continue-provider/linkedin/linkedin.continue';
import { GmbContinue } from '../new-launch/providers/continue-provider/gmb/gmb.continue';
import { YoutubeContinue } from '../new-launch/providers/continue-provider/youtube/youtube.continue';

export const continueProviderList = {
  instagram: InstagramContinue,
  facebook: FacebookContinue,
  'linkedin-page': LinkedinContinue,
  gmb: GmbContinue,
  youtube: YoutubeContinue,
};
