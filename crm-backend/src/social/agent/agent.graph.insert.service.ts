import { Injectable } from '@nestjs/common';
import { agentCategories } from '../agent/agent.categories';
import { agentTopics } from '../agent/agent.topics';
import { PostsService } from '../database/prisma/posts/posts.service';
import { RaApiService } from '../../ra-api/ra-api.service';

@Injectable()
export class AgentGraphInsertService {
  constructor(
    private _postsService: PostsService,
    private _raApiService: RaApiService,
  ) {}

  async findCategory(post: string): Promise<string> {
    const prompt = `You are an assistant that gets a social media post and categorizes it into one of the following categories:
${agentCategories.join(', ')}

Here is the post:
"${post}"

Output ONLY the category name, exactly as listed. Do not explain, do not add markdown code blocks, do not add preamble.`;

    const res = await this._raApiService.answer({} as any, { query: prompt, depth: 'fast' });
    return res.answer.trim();
  }

  async findTopic(post: string): Promise<string> {
    const prompt = `You are an assistant that gets a social media post and categorizes it into one of the following topics:
${agentTopics.join(', ')}

Here is the post:
"${post}"

Output ONLY the topic name, exactly as listed. Do not explain, do not add markdown code blocks, do not add preamble.`;

    const res = await this._raApiService.answer({} as any, { query: prompt, depth: 'fast' });
    return res.answer.trim();
  }

  async findHook(post: string): Promise<string> {
    const prompt = `You are an assistant that gets a social media post and extracts the hook. The hook is usually the first or second sentence of the post (or both), but can be in a different place. Make sure you do NOT change the wording of the post, use the exact text from the post.

Here is the post:
"${post}"

Output ONLY the exact hook text. Do not explain, do not add markdown code blocks, do not add preamble.`;

    const res = await this._raApiService.answer({} as any, { query: prompt, depth: 'fast' });
    return res.answer.trim();
  }

  async newPost(post: string) {
    const category = await this.findCategory(post);
    const topic = await this.findTopic(post);
    const hook = await this.findHook(post);

    await this._postsService.createPopularPosts({
      category,
      topic,
      hook,
      content: post,
    });

    return {};
  }
}
