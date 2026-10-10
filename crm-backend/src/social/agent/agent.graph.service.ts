import { Injectable, Logger } from '@nestjs/common';
import { PostsService } from '../database/prisma/posts/posts.service';
import { MediaService } from '../database/prisma/media/media.service';
import { UploadFactory } from '../upload/upload.factory';
import { GeneratorDto } from '../dtos/generator/generator.dto';
import { RaApiService } from '../../ra-api/ra-api.service';

@Injectable()
export class AgentGraphService {
  private readonly logger = new Logger(AgentGraphService.name);
  private storage = UploadFactory.createStorage();

  constructor(
    private _postsService: PostsService,
    private _mediaService: MediaService,
    private _raApiService: RaApiService,
  ) {}

  private async generateVisual(prompt: string): Promise<string> {
    try {
      const res = await this._raApiService.answer({} as any, {
        query: `Génère une description détaillée en une phrase pour une image illustrant ce concept : "${prompt}". Réponds uniquement avec la description, sans texte additionnel.`,
        depth: 'fast',
      });
      return res.answer?.trim() || '';
    } catch {
      return '';
    }
  }

  async *start(orgId: string, body: GeneratorDto) {
    yield { name: 'agent' };

    // 1. Research
    yield { name: 'research' };
    let researchResultsText = '';
    try {
      const searchRes = await this._raApiService.search({} as any, {
        query: body.research,
        limit: 3,
      });
      if (searchRes && searchRes.results) {
        researchResultsText = searchRes.results
          .map((r) => `Title: ${r.title}\nLink: ${r.link}\nSnippet: ${r.snippet}\n`)
          .join('\n');
      }
    } catch (e: any) {
      this.logger.warn(`Search failed: ${e?.message ?? e}`);
    }

    // 2. Find Category
    yield { name: 'find-category' };
    const allCategories = await this._postsService.findAllExistingCategories();
    let categoryName = '';
    if (allCategories.length > 0) {
      const categoriesStr = allCategories.map((p) => p.category).join(', ');
      const prompt = `You are an assistant that gets a text that will be later summarized into a social media post and classifies it into one of the following categories:
${categoriesStr}

Text to classify:
"${body.research}
${researchResultsText}"

Output ONLY the category name, exactly as listed. Do not explain, do not add markdown code blocks, do not add preamble.`;

      try {
        const answerRes = await this._raApiService.answer({} as any, {
          query: prompt,
          depth: 'fast',
        });
        categoryName = answerRes.answer.trim();
      } catch (e) {
        categoryName = allCategories[0].category;
      }
    }

    // 3. Find Topic
    yield { name: 'find-topic' };
    let topicName: string | null = null;
    if (categoryName) {
      const allTopics = await this._postsService.findAllExistingTopicsOfCategory(categoryName);
      if (allTopics.length > 0) {
        const topicsStr = allTopics.map((p) => p.topic).join(', ');
        const prompt = `You are an assistant that gets a text that will be later summarized into a social media post and classifies it into one of the following topics:
${topicsStr}

Text to classify:
"${body.research}
${researchResultsText}"

Output ONLY the topic name, exactly as listed. Do not explain, do not add markdown code blocks, do not add preamble.`;

        try {
          const answerRes = await this._raApiService.answer({} as any, {
            query: prompt,
            depth: 'fast',
          });
          topicName = answerRes.answer.trim();
        } catch (e) {
          topicName = allTopics[0].topic;
        }
      }
    }

    // 4. Find Popular Posts
    yield { name: 'find-popular-posts' };
    const popularPosts = await this._postsService.findPopularPosts(categoryName, topicName);

    // 5. Generate Hook
    yield { name: 'generate-hook' };
    const hooksList = popularPosts && popularPosts.length > 0
      ? popularPosts.map((p) => p.hook).join('\n')
      : '';

    const hookPrompt = `You are an assistant that gets content for a social media post, and generate only the hook.
The hook is the 1-2 sentences of the post that will be used to grab the attention of the reader.
You will be provided existing hooks you should use as inspiration.
- Avoid weird hook that starts with "Discover the secret...", "The best...", "The most...", "The top..."
- Make sure it sounds ${body.tone}
- Use ${body.tone === 'personal' ? '1st' : '3rd'} person mode
- Make sure it's engaging
- Don't be cringy
- Use simple english
- Make sure you add "\\n" between the lines
- Don't take the hook from "request of the user"

<!-- BEGIN request of the user -->
${body.research}
<!-- END request of the user -->

<!-- BEGIN existing hooks -->
${hooksList}
<!-- END existing hooks -->

<!-- BEGIN current content -->
${researchResultsText}
<!-- END current content -->

Output ONLY the generated hook text. Do not explain, do not add markdown code blocks, do not add preamble.`;

    let hookText = '';
    try {
      const hookRes = await this._raApiService.answer({} as any, {
        query: hookPrompt,
        depth: 'fast',
      });
      hookText = hookRes.answer.trim();
    } catch (e) {
      hookText = `Excited to share some new insights with you today!`;
    }

    // 6. Generate Content
    yield { name: 'generate-content' };
    const isPicture = !!body.isPicture;
    const formatReq = body.format;
    const isSingle = formatReq === 'one_short' || formatReq === 'one_long';

    const contentPrompt = `You are an assistant that gets existing hook of a social media, content and generate only the content.
- Don't add any hashtags
- Make sure it sounds ${body.tone}
- Use ${body.tone === 'personal' ? '1st' : '3rd'} person mode
- ${isSingle ? 'Post should be a single post.' : 'Post should be a thread of multiple consecutive posts (at least 2).'}
- ${formatReq === 'one_short' || formatReq === 'thread_short' ? 'Each post content must be short, maximum 200 characters.' : 'Each post content should be detailed and long.'}
- Use the hook as inspiration
- Make sure it's engaging
- Don't be cringy
- Use simple english
- The Content should not contain the hook
- Try to put some call to action at the end of the post
- Make sure you add "\\n" between the lines
- Add "\\n" after every "."

Hook:
${hookText}

SocialUser request:
${body.research}

Current content information:
${researchResultsText}

Format the output strictly as a JSON object matching this schema:
{
  "posts": [
    {
      "content": "the post content text",
      "website": "a relevant root domain website URL if a brand is mentioned, otherwise null",
      ${isPicture ? '"prompt": "highly descriptive prompt to generate a style-aligned image for this post without using brand names"' : ''}
    }
  ]
}

Important: Return ONLY the JSON object. Do not include markdown code block formatting like \`\`\`json.`;

    let generatedPosts: Array<{ content: string; website?: string; prompt?: string }> = [];
    try {
      const contentRes = await this._raApiService.answer({} as any, {
        query: contentPrompt,
        depth: 'fast',
      });
      const cleanAnswer = contentRes.answer.trim().replace(/^```json/, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(cleanAnswer);
      generatedPosts = parsed.posts || [];
    } catch (e) {
      generatedPosts = [
        {
          content: `Here is some interesting information based on ${body.research}. Let us know your thoughts!`,
          website: undefined,
          prompt: isPicture ? `A professional digital illustration of ${body.research}` : undefined,
        },
      ];
    }

    // 7. Generate Picture
    const postsWithImages = [];
    if (isPicture) {
      yield { name: 'generate-picture' };
      for (const post of generatedPosts) {
        let imageUrl = null;
        if (post.prompt) {
          try {
            imageUrl = await this.generateVisual(post.prompt);
          } catch (e: any) {
            this.logger.warn(`Image generation failed: ${e?.message ?? e}`);
          }
        }
        postsWithImages.push({
          ...post,
          image: imageUrl,
        });
      }
    } else {
      postsWithImages.push(...generatedPosts.map(p => ({ ...p, image: null })));
    }

    // 8. Upload Pictures
    let finalContent = [];
    if (isPicture) {
      yield { name: 'upload-pictures' };
      for (const post of postsWithImages) {
        if (post.image) {
          try {
            const upload = await this.storage.uploadSimple(post.image);
            const name = upload.split('/').pop()!;
            const uploadWithId = await this._mediaService.saveFile(
              orgId,
              name,
              upload
            );
            finalContent.push({
              content: post.content,
              website: post.website,
              image: uploadWithId,
            });
          } catch (e: any) {
            this.logger.warn(`Uploading image failed: ${e?.message ?? e}`);
            finalContent.push({
              content: post.content,
              website: post.website,
            });
          }
        } else {
          finalContent.push({
            content: post.content,
            website: post.website,
          });
        }
      }
    } else {
      finalContent = postsWithImages.map(p => ({
        content: p.content,
        website: p.website,
      }));
    }

    // 9. Post Time
    yield { name: 'post-time' };
    const freeDateTime = await this._postsService.findFreeDateTime(orgId);

    const finalResult = {
      hook: hookText,
      content: finalContent,
      date: freeDateTime,
    };

    yield { name: 'post-time', data: { output: finalResult } };
  }
}
