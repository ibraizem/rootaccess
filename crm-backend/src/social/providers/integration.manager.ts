import 'reflect-metadata';

import { Injectable } from '@nestjs/common';
import { XProvider } from './x.provider';
import { SocialProvider } from './social.integrations.interface';
import { LinkedinProvider } from './linkedin.provider';
import { RedditProvider } from './reddit.provider';
import { DevToProvider } from './dev.to.provider';
import { HashnodeProvider } from './hashnode.provider';
import { MediumProvider } from './medium.provider';
import { FacebookProvider } from './facebook.provider';
import { InstagramProvider } from './instagram.provider';
import { YoutubeProvider } from './youtube.provider';
import { TiktokProvider } from './tiktok.provider';
import { PinterestProvider } from './pinterest.provider';
import { DribbbleProvider } from './dribbble.provider';
import { LinkedinPageProvider } from './linkedin.page.provider';
import { ThreadsProvider } from './threads.provider';
import { DiscordProvider } from './discord.provider';
import { SlackProvider } from './slack.provider';
import { MastodonProvider } from './mastodon.provider';
import { BlueskyProvider } from './bluesky.provider';
import { LemmyProvider } from './lemmy.provider';
import { InstagramStandaloneProvider } from './instagram.standalone.provider';
import { FarcasterProvider } from './farcaster.provider';
import { TelegramProvider } from './telegram.provider';
import { NostrProvider } from './nostr.provider';
import { VkProvider } from './vk.provider';
import { WordpressProvider } from './wordpress.provider';
import { ListmonkProvider } from './listmonk.provider';
import { GmbProvider } from './gmb.provider';
import { KickProvider } from './kick.provider';
import { TwitchProvider } from './twitch.provider';
import { SocialAbstract } from './social.abstract';
import { MoltbookProvider } from './moltbook.provider';
import { SkoolProvider } from './skool.provider';
import { WhopProvider } from './whop.provider';
import { MeweProvider } from './mewe.provider';

export const socialIntegrationList: Array<SocialAbstract & SocialProvider> = [
  new XProvider(),
  new LinkedinProvider(),
  new LinkedinPageProvider(),
  new RedditProvider(),
  new InstagramProvider(),
  new InstagramStandaloneProvider(),
  new FacebookProvider(),
  new ThreadsProvider(),
  new YoutubeProvider(),
  new GmbProvider(),
  new TiktokProvider(),
  new PinterestProvider(),
  new DribbbleProvider(),
  new DiscordProvider(),
  new SlackProvider(),
  new KickProvider(),
  new TwitchProvider(),
  new MastodonProvider(),
  new BlueskyProvider(),
  new LemmyProvider(),
  new FarcasterProvider(),
  new TelegramProvider(),
  new NostrProvider(),
  new VkProvider(),
  new MediumProvider(),
  new DevToProvider(),
  new HashnodeProvider(),
  new WordpressProvider(),
  new ListmonkProvider(),
  new MoltbookProvider(),
  new WhopProvider(),
  new SkoolProvider(),
  new MeweProvider(),
  // new MastodonCustomProvider(),
];

@Injectable()
export class IntegrationManager {
  async getAllIntegrations() {
    return {
      social: await Promise.all(
        socialIntegrationList.map(async (p) => ({
          name: p.name,
          identifier: p.identifier,
          toolTip: p.toolTip,
          editor: p.editor,
          isExternal: !!p.externalUrl,
          isWeb3: !!p.isWeb3,
          isChromeExtension: !!p.isChromeExtension,
          ...(p.extensionCookies ? { extensionCookies: p.extensionCookies } : {}),
          ...(p.customFields ? { customFields: await p.customFields() } : {}),
        }))
      ),
      article: [] as any[],
    };
  }

  getAllTools(): {
    [key: string]: {
      description: string;
      dataSchema: any;
      methodName: string;
    }[];
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata('custom:tool', current.constructor.prototype) ||
          [],
      }),
      {}
    );
  }

  getAllRulesDescription(): {
    [key: string]: string;
  } {
    return socialIntegrationList.reduce(
      (all, current) => ({
        ...all,
        [current.identifier]:
          Reflect.getMetadata(
            'custom:rules:description',
            current.constructor
          ) || '',
      }),
      {}
    );
  }

  getAllPlugs() {
    return socialIntegrationList
      .map((p) => {
        return {
          name: p.name,
          identifier: p.identifier,
          plugs: (
            Reflect.getMetadata('custom:plug', p.constructor.prototype) || []
          )
            .filter((f: any) => !f.disabled)
            .map((p: any) => ({
              ...p,
              fields: p.fields.map((c: any) => ({
                ...c,
                validation: c?.validation?.toString(),
              })),
            })),
        };
      })
      .filter((f) => f.plugs.length);
  }

  getInternalPlugs(providerName: string) {
    const p = socialIntegrationList.find((p) => p.identifier === providerName)!;
    return {
      internalPlugs:
        (
          Reflect.getMetadata(
            'custom:internal_plug',
            p.constructor.prototype
          ) || []
        ).filter((f: any) => !f.disabled) || [],
    };
  }

  getAllowedSocialsIntegrations() {
    return socialIntegrationList.map((p) => p.identifier);
  }
  getSocialIntegration(integration: string): SocialProvider {
    return socialIntegrationList.find((i) => i.identifier === integration)!;
  }
}
