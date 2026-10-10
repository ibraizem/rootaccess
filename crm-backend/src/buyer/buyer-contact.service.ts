import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ContactDto } from './dto/contact.dto';

@Injectable()
export class BuyerContactService {
  constructor(private prisma: PrismaService) {}

  async submit(dto: ContactDto): Promise<{ ok: true }> {
    if (!dto.name || !dto.company || !dto.email) {
      throw new BadRequestException('name, company et email requis');
    }
    await this.prisma.contactRequest.create({
      data: {
        name: dto.name,
        company: dto.company,
        email: dto.email,
        segment: dto.segment ?? null,
        message: dto.message ?? null,
        source: 'allax-artisans',
      },
    });
    return { ok: true };
  }
}
