import { BeehiivProvider } from '../newsletter/providers/beehiiv.provider';
import { EmailEmptyProvider } from '../newsletter/providers/email-empty.provider';
import { ListmonkProvider } from '../newsletter/providers/listmonk.provider';

export const newsletterProviders = [
  new BeehiivProvider(),
  new ListmonkProvider(),
  new EmailEmptyProvider(),
];
