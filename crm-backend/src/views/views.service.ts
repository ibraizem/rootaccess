import { Injectable, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma, View } from "@prisma/client";

@Injectable()
export class ViewsService {
  constructor(private prisma: PrismaService) {}

  async create(data: Prisma.ViewUncheckedCreateInput): Promise<View> {
    return this.prisma.view.create({
      data,
    });
  }

  async findAllForUser(userId: string): Promise<View[]> {
    return this.prisma.view.findMany({
      where: {
        OR: [{ userId }, { isPublic: true }],
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  async findOne(id: string, userId: string): Promise<View | null> {
    const view = await this.prisma.view.findUnique({ where: { id } });
    if (!view) {
      return null;
    }
    if (view.userId !== userId && !view.isPublic) {
      throw new ForbiddenException(
        "You do not have permission to view this resource",
      );
    }
    return view;
  }

  async update(
    id: string,
    data: Prisma.ViewUpdateInput,
    userId: string,
  ): Promise<View> {
    const viewToUpdate = await this.prisma.view.findUnique({ where: { id } });
    if (!viewToUpdate || viewToUpdate.userId !== userId) {
      throw new ForbiddenException(
        "You do not have permission to update this view",
      );
    }
    return this.prisma.view.update({
      where: { id },
      data,
    });
  }

  async remove(id: string, userId: string): Promise<View> {
    const viewToDelete = await this.prisma.view.findUnique({ where: { id } });
    if (!viewToDelete || viewToDelete.userId !== userId) {
      throw new ForbiddenException(
        "You do not have permission to delete this view",
      );
    }
    return this.prisma.view.delete({
      where: { id },
    });
  }
}
