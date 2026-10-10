import { defineSearchAttributeKey, SearchAttributeType } from '@temporalio/common';

export const organizationId = defineSearchAttributeKey('organizationId', SearchAttributeType.TEXT);
export const postId = defineSearchAttributeKey('postId', SearchAttributeType.TEXT);
export const integrationId = defineSearchAttributeKey('integrationId', SearchAttributeType.TEXT);
export const type = defineSearchAttributeKey('type', SearchAttributeType.TEXT);
