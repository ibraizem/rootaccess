import { SetMetadata } from '@nestjs/common';

export const CHECK_POLICIES_KEY = 'check_policies';

export const AuthorizationActions = {
  Create: 'Create',
} as const;

export const Sections = {
  ADMIN: 'ADMIN',
  AI: 'AI',
  CHANNEL: 'CHANNEL',
  POSTS_PER_MONTH: 'POSTS_PER_MONTH',
  VIDEOS_PER_MONTH: 'VIDEOS_PER_MONTH',
  WEBHOOKS: 'WEBHOOKS',
} as const;

export const CheckPolicies = (policies: any) =>
  SetMetadata(CHECK_POLICIES_KEY, policies);
