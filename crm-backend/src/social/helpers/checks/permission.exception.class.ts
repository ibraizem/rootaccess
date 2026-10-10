import { HttpException, HttpStatus } from '@nestjs/common';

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

export class SubscriptionException extends HttpException {
  constructor(details: { action: string; section: string }) {
    super(
      { message: 'Subscription limit reached', ...details },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
