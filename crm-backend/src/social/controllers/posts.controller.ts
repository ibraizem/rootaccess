import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Post,
  Put,
  Query,
  Res,
} from "@nestjs/common";
import {
  CheckPolicies,
  AuthorizationActions,
  Sections,
} from "../helpers/checks";
import { PostValidationException } from "../exceptions/post-validation.exception";
import { PostsService } from "../database/prisma/posts/posts.service";
import { GetOrgFromRequest } from "../user/org.from.request";
import { SocialOrganization, SocialUser } from "@prisma/client";
import { GetPostsDto } from "../dtos/posts/get.posts.dto";
import { GetPostsListDto } from "../dtos/posts/get.posts.list.dto";
import { ApiTags } from "@nestjs/swagger";
import { GeneratorDto } from "../dtos/generator/generator.dto";
import { CreateGeneratedPostsDto } from "../dtos/generator/create.generated.posts.dto";
import type { Response } from "express";
import { GetUserFromRequest } from "../user/user.from.request";
import { ShortLinkService } from "../short-linking/short.link.service";
import { CreateTagDto } from "../dtos/posts/create.tag.dto";
@ApiTags("Posts")
@Controller("/posts")
export class PostsController {
  constructor(
    private _postsService: PostsService,
    private _shortLinkService: ShortLinkService,
  ) {}

  @Get("/:id/statistics")
  async getStatistics(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
  ) {
    return this._postsService.getStatistics(org.id, id);
  }

  @Get("/:id/missing")
  async getMissingContent(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
  ) {
    return this._postsService.getMissingContent(org.id, id);
  }

  @Put("/:id/release-id")
  async updateReleaseId(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
    @Body("releaseId") releaseId: string,
  ) {
    return this._postsService.updateReleaseId(org.id, id, releaseId);
  }

  @Post("/should-shortlink")
  async shouldShortlink(@Body() body: { messages: string[] }) {
    return { ask: this._shortLinkService.askShortLinkedin(body.messages) };
  }

  @Post("/:id/comments")
  async createComment(
    @GetOrgFromRequest() org: SocialOrganization,
    @GetUserFromRequest() user: SocialUser,
    @Param("id") id: string,
    @Body() body: { comment: string },
  ) {
    return this._postsService.createComment(org.id, user.id, id, body.comment);
  }

  @Get("/tags")
  async getTags(@GetOrgFromRequest() org: SocialOrganization) {
    return { tags: await this._postsService.getTags(org.id) };
  }

  @Post("/tags")
  async createTag(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: CreateTagDto,
  ) {
    return this._postsService.createTag(org.id, body);
  }

  @Put("/tags/:id")
  async editTag(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: CreateTagDto,
    @Param("id") id: string,
  ) {
    return this._postsService.editTag(id, org.id, body);
  }

  @Delete("/tags/:id")
  async deleteTag(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
  ) {
    return this._postsService.deleteTag(id, org.id);
  }

  @Get("/")
  async getPosts(
    @GetOrgFromRequest() org: SocialOrganization,
    @Query() query: GetPostsDto,
  ) {
    return this._postsService.getPostsMinified(org.id, query);
  }

  @Get("/find-slot")
  async findSlot(@GetOrgFromRequest() org: SocialOrganization) {
    return { date: await this._postsService.findFreeDateTime(org.id) };
  }

  @Get("/find-slot/:id")
  async findSlotIntegration(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id?: string,
  ) {
    return { date: await this._postsService.findFreeDateTime(org.id, id) };
  }

  @Get("/list")
  async getPostsList(
    @GetOrgFromRequest() org: SocialOrganization,
    @Query() query: GetPostsListDto,
  ) {
    return this._postsService.getPostsList(org.id, query);
  }

  @Get("/old")
  oldPosts(
    @GetOrgFromRequest() org: SocialOrganization,
    @Query("date") date: string,
  ) {
    return this._postsService.getOldPosts(org.id, date);
  }

  @Get("/group/:group/debug-export")
  async getPostGroupDebugExport(
    @GetOrgFromRequest() org: SocialOrganization,
    @GetUserFromRequest() user: SocialUser,
    @Param("group") group: string,
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException("Forbidden", 403);
    }
    return this._postsService.getPostGroupDebugExport(org.id, group);
  }

  @Get("/group/:group")
  getPostsByGroup(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("group") group: string,
  ) {
    return this._postsService.getPostsByGroup(org.id, group);
  }

  @Get("/:id")
  getPost(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
  ) {
    return this._postsService.getPost(org.id, id);
  }

  @Post("/valid")
  async validatePosts(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() rawBody: any,
  ) {
    return this._postsService.validatePosts(org.id, rawBody?.posts || []);
  }

  @Post("/")
  @CheckPolicies([AuthorizationActions.Create, Sections.POSTS_PER_MONTH])
  async createPost(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() rawBody: any,
  ) {
    // Server-side validation — never trust the client to have validated.
    const validation = await this._postsService.validatePosts(
      org.id,
      rawBody?.posts || [],
    );

    const fail = (item: (typeof validation)[number], error: string) => {
      throw new PostValidationException({
        provider: item.identifier,
        name: item.name,
        error,
      });
    };

    for (const item of validation) {
      if (item.emptyContent) {
        fail(
          item,
          "Your post should have at least one character or one image.",
        );
      }
    }

    if (rawBody?.type !== "draft") {
      for (const item of validation) {
        if (!item.valid) {
          fail(item, item.settingsError || "Please fix your settings");
        }
        if (item.errors !== true) {
          fail(item, item.errors as string);
        }
        if (item.tooLong) {
          fail(item, "post is too long, please fix it");
        }
      }
    }

    const body = await this._postsService.mapTypeToPost(rawBody, org.id);
    return this._postsService.createPost(org.id, body, "WEB");
  }

  @Post("/generator/draft")
  @CheckPolicies([AuthorizationActions.Create, Sections.POSTS_PER_MONTH])
  generatePostsDraft(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: CreateGeneratedPostsDto,
  ) {
    return this._postsService.generatePostsDraft(org.id, body);
  }

  @Post("/generator")
  @CheckPolicies([AuthorizationActions.Create, Sections.POSTS_PER_MONTH])
  async generatePosts(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: GeneratorDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.write(JSON.stringify({ name: 'done', data: { output: { text: 'Agent IA déconnecté' } } }) + "\n");
    res.end();
  }

  @Delete("/:group")
  deletePost(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("group") group: string,
  ) {
    return this._postsService.deletePost(org.id, group);
  }

  @Put("/:id/date")
  changeDate(
    @GetOrgFromRequest() org: SocialOrganization,
    @Param("id") id: string,
    @Body("date") date: string,
    @Body("action") action: "schedule" | "update" = "schedule",
  ) {
    return this._postsService.changeDate(org.id, id, date, action);
  }

  @Post("/separate-posts")
  async separatePosts(
    @GetOrgFromRequest() org: SocialOrganization,
    @Body() body: { content: string; len: number },
  ) {
    return this._postsService.separatePosts(body.content, body.len);
  }
}
