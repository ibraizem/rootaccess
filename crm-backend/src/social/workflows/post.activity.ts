import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { PostsRepository } from '../database/prisma/posts/posts.repository';
import { IntegrationService } from '../database/prisma/integrations/integration.service';
import { IntegrationManager } from '../providers/integration.manager';
import type { PostDetails } from '../providers/social.integrations.interface';

@Injectable()
@Activity({ name: 'post-activities' })
export class PostActivity {
  constructor(
    private _postsRepository: PostsRepository,
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager,
  ) {}

  @ActivityMethod('getPostPublishDate')
  async getPostPublishDate(orgId: string, postId: string): Promise<string | null> {
    const post = await this._postsRepository.getPostById(postId, orgId);
    return post?.publishDate?.toISOString() ?? null;
  }

  @ActivityMethod('publishPost')
  async publishPost(postId: string, orgId: string): Promise<void> {
    const post = await this._postsRepository.getPostById(postId, orgId);
    if (!post) return;

    const integration = await this._integrationService.getIntegrationById(orgId, post.integrationId);
    if (!integration) return;

    const provider = this._integrationManager.getSocialIntegration(integration.providerIdentifier);
    if (!provider) return;

    let parsedSettings: any = {};
    try { parsedSettings = JSON.parse(post.settings || '{}'); } catch {}

    const postDetails: PostDetails[] = [{
      id: postId,
      message: post.content || '',
      settings: parsedSettings,
    }];

    const results = await provider.post(
      integration.id,
      integration.token,
      postDetails,
      integration,
    );

    for (const result of results) {
      await this._postsRepository.updatePost(result.id, result.postId, result.releaseURL);
    }
  }
}
