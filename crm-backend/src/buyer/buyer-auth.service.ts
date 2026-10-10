import { Injectable, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BuyerAuthService {
  constructor(private prisma: PrismaService) {}

  async signup(data: { email: string; password: string; company: string; name?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existing) throw new BadRequestException('Email déjà utilisé');

    // Workspace dédié — model Workspace, seul `name` est requis (tout le reste a des defaults)
    const workspace = await this.prisma.workspace.create({ data: { name: data.company } });

    const hashed = await bcrypt.hash(data.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name || data.company,
        role: 'BUYER',
        workspaceId: workspace.id,
        accounts: {
          create: {
            providerId: 'credential',
            accountId: data.email,
            password: hashed,
          },
        },
      },
    });
    return { userId: user.id, workspaceId: workspace.id };
  }
}
