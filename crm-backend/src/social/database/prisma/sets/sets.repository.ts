import { PrismaRepository } from '../../../database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { SetsDto } from '../../../dtos/sets/sets.dto';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SetsRepository {
  constructor(private _sets: PrismaRepository<'socialSet'>) {}

  getTotal(orgId: string) {
    return this._sets.model.socialSet.count({
      where: {
        organizationId: orgId,
      },
    });
  }

  getSets(orgId: string) {
    return this._sets.model.socialSet.findMany({
      where: {
        organizationId: orgId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  deleteSet(orgId: string, id: string) {
    return this._sets.model.socialSet.delete({
      where: {
        id,
        organizationId: orgId,
      },
    });
  }

  async createSet(orgId: string, body: SetsDto) {
    const { id } = await this._sets.model.socialSet.upsert({
      where: {
        id: body.id || uuidv4(),
        organizationId: orgId,
      },
      create: {
        id: body.id || uuidv4(),
        organizationId: orgId,
        name: body.name,
        content: body.content,
      },
      update: {
        name: body.name,
        content: body.content,
      },
    });

    return { id };
  }
} 