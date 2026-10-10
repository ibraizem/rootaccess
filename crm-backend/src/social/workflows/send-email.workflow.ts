import { proxyActivities, defineSignal, setHandler, condition } from '@temporalio/workflow';
import type { SendEmailActivity, EmailMessage } from './send-email.activity';

const { sendEmail } = proxyActivities<typeof SendEmailActivity.prototype>({
  startToCloseTimeout: '30s',
  retry: { maximumAttempts: 5, initialInterval: '1s' },
});

export const sendEmailSignal = defineSignal<[EmailMessage]>('sendEmail');
export const flushSignal = defineSignal<[] >('flush');

export async function sendEmailWorkflow(args: { queue: EmailMessage[] }): Promise<void> {
  const buffer: EmailMessage[] = [...(args.queue || [])];
  let flushRequested = false;

  setHandler(sendEmailSignal, (msg: EmailMessage) => {
    buffer.push(msg);
  });

  setHandler(flushSignal, () => {
    flushRequested = true;
  });

  while (true) {
    if (flushRequested && buffer.length === 0) break;
    if (buffer.length > 0) {
      const msg = buffer.shift()!;
      await sendEmail(msg);
    } else {
      await condition(() => buffer.length > 0 || flushRequested);
    }
  }
}
