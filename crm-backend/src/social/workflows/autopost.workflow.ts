import { proxyActivities } from '@temporalio/workflow';
import type { AutopostActivity } from './autopost.activity';

const { runAutopost } = proxyActivities<typeof AutopostActivity.prototype>({
  startToCloseTimeout: '10m',
  retry: { maximumAttempts: 2, initialInterval: '5s' },
});

export interface AutopostWorkflowArgs {
  id: string;
  immediately: boolean;
}

export async function autoPostWorkflow(args: AutopostWorkflowArgs): Promise<void> {
  await runAutopost(args.id);
}
