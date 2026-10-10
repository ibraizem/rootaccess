import {
  Controller, Get, Post, Body, Param, Query, Req, Res,
  UseGuards, ForbiddenException, NotFoundException, BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import { join } from 'path';
import { existsSync, createReadStream } from 'fs';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BuyerLotService } from './buyer-lot.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLotDto } from './dto/create-lot.dto';

@Controller('buyer/lots')
@UseGuards(AuthGuard, RolesGuard)
@Roles('BUYER')
export class BuyerLotController {
  constructor(
    private readonly lots: BuyerLotService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  async create(@Req() req: any, @Body() dto: CreateLotDto, @Query('successUrl') successUrl: string, @Query('cancelUrl') cancelUrl: string) {
    if (!dto.label || dto.unitPrice == null) throw new BadRequestException('label et unitPrice requis');
    const lot = await this.lots.createLot(dto, req.user.workspaceId, req.user.id);
    if (lot.artisanCount === 0) throw new BadRequestException('Aucun artisan ne correspond aux critères');
    const checkout = await this.lots.createCheckout(lot.id, successUrl || '', cancelUrl || '');
    return { lot, checkoutUrl: checkout.checkoutUrl };
  }

  @Get()
  async list(@Req() req: any) {
    return this.prisma.buyerLot.findMany({
      where: { workspaceId: req.user.workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get(':id/download')
  async download(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const lot = await this.prisma.buyerLot.findUnique({ where: { id } });
    if (!lot || lot.workspaceId !== req.user.workspaceId) throw new NotFoundException('Lot introuvable');
    if (lot.paymentStatus !== 'PAID' || !lot.exportPath) throw new ForbiddenException('Lot non payé');
    const full = join(process.cwd(), lot.exportPath);
    if (!existsSync(full)) throw new NotFoundException('Export introuvable');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="lot-${lot.id}.csv"`);
    createReadStream(full).pipe(res);
  }
}
