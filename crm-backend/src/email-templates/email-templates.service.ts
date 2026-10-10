import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { EmailTemplate, TemplateStatus } from "@prisma/client";

@Injectable()
export class EmailTemplatesService {
  constructor(private prisma: PrismaService) {}

  async getAllTemplates(): Promise<EmailTemplate[]> {
    return this.prisma.emailTemplate.findMany();
  }

  async getTemplateById(id: string): Promise<EmailTemplate | null> {
    return this.prisma.emailTemplate.findUnique({
      where: { id },
    });
  }

  async createTemplate(data: {
    name: string;
    subject: string;
    htmlContent?: string;
    textContent?: string;
    status?: TemplateStatus;
  }): Promise<EmailTemplate> {
    return this.prisma.emailTemplate.create({
      data: {
        name: data.name,
        subject: data.subject,
        htmlContent: data.htmlContent,
        textContent: data.textContent,
        status: data.status || TemplateStatus.DRAFT,
      },
    });
  }

  async updateTemplate(
    id: string,
    data: {
      name?: string;
      subject?: string;
      htmlContent?: string;
      textContent?: string;
      status?: TemplateStatus;
    },
  ): Promise<EmailTemplate> {
    return this.prisma.emailTemplate.update({
      where: { id },
      data: {
        name: data.name,
        subject: data.subject,
        htmlContent: data.htmlContent,
        textContent: data.textContent,
        status: data.status,
      },
    });
  }

  async deleteTemplate(id: string): Promise<EmailTemplate> {
    return this.prisma.emailTemplate.delete({
      where: { id },
    });
  }
}
