import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContactDto } from './dto/contact.dto';
import { NewsletterDto } from './dto/newsletter.dto';

@Injectable()
export class ContactService {
  constructor(private prisma: PrismaService) {}

  async submit(dto: ContactDto): Promise<{ ok: true }> {
    await this.prisma.contactRequest.create({
      data: {
        name: dto.name,
        company: '',
        email: dto.email,
        message: `${dto.subject}\n\n${dto.message}`,
        source: 'allax-crm-lp',
      },
    });
    return { ok: true };
  }

  async subscribe(dto: NewsletterDto): Promise<{ ok: true }> {
    await this.prisma.contactRequest.create({
      data: {
        name: '',
        company: '',
        email: dto.email,
        message: 'Inscription newsletter',
        source: 'newsletter-lp',
      },
    });
    return { ok: true };
  }
}
