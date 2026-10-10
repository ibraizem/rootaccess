import { proxyActivities, sleep } from '@temporalio/workflow';
import type { PostActivity } from './post.activity';

const { getPostPublishDate, publishPost } = proxyActivities<typeof PostActivity.prototype>({
  startToCloseTimeout: '5m',
  retry: { maximumAttempts: 3, initialInterval: '1s' },
});

export interface PostWorkflowArgs {
  taskQueue: string;
  postId: string;
  organizationId: string;
}

export async function postWorkflowV105(args: PostWorkflowArgs): Promise<void> {
  const publishDate = await getPostPublishDate(args.organizationId, args.postId);
  if (!publishDate) return;

  const delay = new Date(publishDate).getTime() - Date.now();
  if (delay > 0) await sleep(delay);

  await publishPost(args.postId, args.organizationId);
}
