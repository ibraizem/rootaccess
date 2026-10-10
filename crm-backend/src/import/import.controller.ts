import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UseGuards,
  Body,
  Req,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ImportService } from "./import.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("import")
@UseGuards(AuthGuard, RolesGuard)
export class ImportController {
  constructor(private readonly importService: ImportService) { }

  @Post("parse")
  @Roles("ADMIN")
  @UseInterceptors(FileInterceptor("file"))
  async parseFile(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException("Aucun fichier fourni");
    }
    return this.importService.parseHeaders(file.buffer);
  }

  @Post("upload")
  @Roles("ADMIN")
  @UseInterceptors(FileInterceptor("file"))
  async uploadFile(
    @UploadedFile() file: any,
    @Body() body: { campaignId?: string; mapping?: string; processId?: string; workspaceId?: string },
    @Req() req: any,
  ) {
    if (!file) {
      throw new BadRequestException("Aucun fichier fourni");
    }

    const user = req.user;
    const workspaceId = user.role === 'SUPER_ADMIN'
      ? (body.workspaceId || user.workspaceId)
      : user.workspaceId;

    let mapping = undefined;
    if (body.mapping) {
      try {
        mapping = JSON.parse(body.mapping);
      } catch (e) {
        throw new BadRequestException("Mapping invalide");
      }
    }

    return this.importService.importLeads(
      file.buffer,
      body.campaignId,
      mapping,
      body.processId,
      workspaceId,
      user.id
    );
  }
}
