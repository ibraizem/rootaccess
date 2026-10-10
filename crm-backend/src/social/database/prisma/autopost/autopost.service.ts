import { Injectable } from '@nestjs/common';
import { AutopostRepository } from '../../../database/prisma/autopost/autopost.repository';
import { AutopostDto } from '../../../dtos/autopost/autopost.dto';
import dayjs from 'dayjs';
import { SocialAutoPost, SocialIntegration } from '@prisma/client';
import striptags from 'striptags';
import { JSDOM } from 'jsdom';
import { PostsService } from '../../../database/prisma/posts/posts.service';
import Parser from 'rss-parser';
import { IntegrationService } from '../../../database/prisma/integrations/integration.service';
import { makeId } from '../../../services/make.is';
import { TemporalService } from 'nestjs-temporal-core';
import { TypedSearchAttributes, type SearchAttributePair } from '@temporalio/common';
import { organizationId } from '../../../temporal/temporal.search.attribute';
import { RaApiService } from '../../../../ra-api/ra-api.service';

const parser = new Parser();

@Injectable()
export class AutopostService {
  constructor(
    private _autopostsRepository: AutopostRepository,
    private _temporalService: TemporalService,
    private _integrationService: IntegrationService,
    private _postsService: PostsService,
    private _raApiService: RaApiService,
  ) {}

  async stopAll(org: string) {
    const getAll = (await this.getAutoposts(org)).filter((f) => f.active);
    for (const autopost of getAll) {
      await this.changeActive(org, autopost.id, false);
    }
  }

  getAutoposts(orgId: string) {
    return this._autopostsRepository.getAutoposts(orgId);
  }

  async createAutopost(orgId: string, body: AutopostDto, id?: string) {
    const data = await this._autopostsRepository.createAutopost(
      orgId,
      body,
      id
    );

    await this.processCron(body.active, orgId, data.id);

    return data;
  }

  async changeActive(orgId: string, id: string, active: boolean) {
    const data = await this._autopostsRepository.changeActive(
      orgId,
      id,
      active
    );
    await this.processCron(active, orgId, id);
    return data;
  }

  async processCron(active: boolean, orgId: string, id: string) {
    if (active) {
      try {
        return this._temporalService.client
          .getRawClient()
          ?.workflow.start('autoPostWorkflow', {
            workflowId: `autopost-${id}`,
            taskQueue: 'main',
            args: [{ id, immediately: true }],
            typedSearchAttributes: new TypedSearchAttributes([
              { key: organizationId, value: orgId } as SearchAttributePair,
            ]),
          });
      } catch (err) {}
    }

    try {
      return await this._temporalService.terminateWorkflow(`autopost-${id}`);
    } catch (err) {
      return false;
    }
  }

  async deleteAutopost(orgId: string, id: string) {
    const data = await this._autopostsRepository.deleteAutopost(orgId, id);
    await this.processCron(false, orgId, id);
    return data;
  }

  async loadXML(url: string) {
    try {
      const { items } = await parser.parseURL(url);
      const findLast = items.reduce(
        (all: any, current: any) => {
          if (dayjs(current.pubDate).isAfter(all.pubDate)) {
            return current;
          }
          return all;
        },
        { pubDate: dayjs().subtract(100, 'years') }
      );

      return {
        success: true,
        date: findLast.pubDate,
        url: findLast.link,
        description: striptags(
          findLast?.['content:encoded'] ||
            findLast?.content ||
            findLast?.description ||
            ''
        )
          .replace(/\n/g, ' ')
          .trim(),
      };
    } catch (err) {
      /** sent **/
    }

    return { success: false };
  }

  async loadUrl(url: string) {
    try {
      const loadDom = new JSDOM(await (await fetch(url)).text());
      loadDom.window.document
        .querySelectorAll('script')
        .forEach((s) => s.remove());
      loadDom.window.document
        .querySelectorAll('style')
        .forEach((s) => s.remove());
      // remove all html, script and styles
      return striptags(loadDom.window.document.body.innerHTML);
    } catch (err) {
      return '';
    }
  }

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

  async startAutopost(id: string) {
    const getPost = await this._autopostsRepository.getAutopost(id);
    if (!getPost || !getPost.active) {
      return;
    }

    const load = await this.loadXML(getPost.url);
    if (!load.success || load.url === getPost.lastUrl) {
      return;
    }

    const integrations = await this._integrationService.getIntegrationsList(
      getPost.organizationId
    );

    const parseIntegrations = JSON.parse(getPost.integrations || '[]') || [];
    const neededIntegrations = integrations.filter((i) =>
      parseIntegrations.some((ii: any) => ii.id === i.id)
    );

    const integrationsToSend =
      parseIntegrations.length === 0 ? integrations : neededIntegrations;
    if (integrationsToSend.length === 0) {
      return;
    }

    // 1. Generate description
    let description = '';
    if (!getPost.generateContent) {
      description = getPost.content || '';
    } else {
      let rawDescription = load.description;
      if (!rawDescription) {
        // Scrape page via RootAccess scrape API
        try {
          const scraped = await this._raApiService.scrape({} as any, {
            url: load.url,
            formats: ['text'],
          });
          rawDescription = scraped.content?.text || '';
        } catch (err) {
          // Fallback to local fetch loader
          rawDescription = await this.loadUrl(load.url);
        }
      }

      if (rawDescription) {
        const prompt = `You are an assistant that gets raw 'description' of a content and generate a social media post content.
Rules:
- Maximum 100 chars
- Try to make it a short as possible to fit any social media
- Add line breaks between sentences (\\n) 
- Don't add hashtags
- Add emojis when needed

'description':
${rawDescription}

Output ONLY the social media post content. Do not include markdown code block formatting or explanations.`;

        const res = await this._raApiService.answer({} as any, {
          query: prompt,
          depth: 'fast',
        });
        description = res.answer.trim();
      }
    }

    // 2. Generate picture (if active and description exists)
    let image = '';
    if (description && getPost.addPicture) {
      try {
        const prompt = `You are an assistant that gets description and generate a prompt that will be sent to DallE to generate pictures.
        
content:
${load.description || description}

Output ONLY the DallE prompt. Do not include markdown code block formatting or explanations.`;

        const res = await this._raApiService.answer({} as any, {
          query: prompt,
          depth: 'fast',
        });
        const dallePromptText = res.answer.trim();
        image = await this.generateVisual(dallePromptText);
      } catch (err) {
        /** ignore image gen error and fallback to no image **/
      }
    }

    // 3. Schedule post
    const nextTime = await this._postsService.findFreeDateTime(
      integrationsToSend[0].organizationId
    );

    await this._postsService.createPost(
      integrationsToSend[0].organizationId,
      {
        date: nextTime + 'Z',
        order: makeId(10),
        shortLink: false,
        type: 'draft',
        tags: [],
        posts: integrationsToSend.map((i) => ({
          settings: {
            __type: i.providerIdentifier as any,
            title: '',
            tags: [],
            subreddit: [],
          },
          group: makeId(10),
          integration: { id: i.id },
          value: [
            {
              id: makeId(10),
              delay: 0,
              content: description.replace(/\n/g, '\n\n') + '\n\n' + load.url,
              image: !image
                ? []
                : [
                    {
                      id: makeId(10),
                      name: makeId(10),
                      path: image,
                      organizationId: integrationsToSend[0].organizationId,
                    },
                  ],
            },
          ],
        })),
      },
      'AUTOPOST'
    );

    // 4. Update last url in DB
    await this._autopostsRepository.updateUrl(id, load.url);
  }
}
