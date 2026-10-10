import { proxyActivities, sleep } from '@temporalio/workflow';
import type { RefreshTokenActivity } from './refresh-token.activity';

const { fetchAndRefreshToken } = proxyActivities<typeof RefreshTokenActivity.prototype>({
  startToCloseTimeout: '30s',
  retry: { maximumAttempts: 3, initialInterval: '1s' },
});

export interface RefreshTokenWorkflowArgs {
  integrationId: string;
  organizationId: string;
}

export async function refreshTokenWorkflow(args: RefreshTokenWorkflowArgs): Promise<void> {
  while (true) {
    await fetchAndRefreshToken(args.integrationId, args.organizationId);
    await sleep('12h');
  }
}
