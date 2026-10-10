import { proxyActivities, defineSignal, setHandler, condition, sleep } from '@temporalio/workflow';
import type { DigestEmailActivity, DigestNotification } from './digest-email.activity';

const { sendDigestEmails } = proxyActivities<typeof DigestEmailActivity.prototype>({
  startToCloseTimeout: '5m',
  retry: { maximumAttempts: 3 },
});

export interface DigestEmailWorkflowArgs {
  organizationId: string;
}

export const emailSignal = defineSignal<[DigestNotification[]]>('email');

export async function digestEmailWorkflow(args: DigestEmailWorkflowArgs): Promise<void> {
  const buffer: DigestNotification[] = [];

  setHandler(emailSignal, (notifications: DigestNotification[]) => {
    buffer.push(...notifications);
  });

  while (true) {
    await sleep('5m');
    if (buffer.length === 0) continue;
    const batch = buffer.splice(0);
    await sendDigestEmails(args.organizationId, batch);
  }
}
