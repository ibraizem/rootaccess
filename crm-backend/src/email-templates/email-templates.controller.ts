import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from "@nestjs/common";
import { EmailTemplatesService } from "./email-templates.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { EmailTemplate } from "@prisma/client";

@Controller('email-templates')
@UseGuards(AuthGuard, RolesGuard)
export class EmailTemplatesController {
  constructor(private readonly emailTemplatesService: EmailTemplatesService) { }

  @Get()
  async findAll(): Promise<EmailTemplate[]> {
    return this.emailTemplatesService.getAllTemplates();
  }

  @Get(":id")
  async findOne(@Param("id") id: string): Promise<EmailTemplate | null> {
    return this.emailTemplatesService.getTemplateById(id);
  }

  @Post()
  @Roles("ADMIN") // Only admins can create templates
  async create(@Body() templateData: any): Promise<EmailTemplate> {
    return this.emailTemplatesService.createTemplate(templateData);
  }

  @Put(":id")
  @Roles("ADMIN") // Only admins can update templates
  async update(
    @Param("id") id: string,
    @Body() templateData: any,
  ): Promise<EmailTemplate> {
    return this.emailTemplatesService.updateTemplate(id, templateData);
  }

  @Delete(":id")
  @Roles("SUPER_ADMIN") // Only super admins can delete templates
  async remove(@Param("id") id: string): Promise<EmailTemplate> {
    return this.emailTemplatesService.deleteTemplate(id);
  }
}
