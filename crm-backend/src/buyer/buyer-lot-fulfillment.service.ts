import { Injectable } from '@nestjs/common';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { BuyerCatalogService } from './buyer-catalog.service';
import { BuyerExportService } from './buyer-export.service';

@Injectable()
export class BuyerLotFulfillmentService {
  constructor(
    private prisma: PrismaService,
    private catalog: BuyerCatalogService,
    private exporter: BuyerExportService,
  ) {}

  /** Appelé par le webhook Stripe sur checkout.session.completed (metadata.buyerLotId). */
  async fulfill(buyerLotId: string): Promise<void> {
    const lot = await this.prisma.buyerLot.findUnique({ where: { id: buyerLotId } });
    if (!lot || lot.paymentStatus === 'PAID') return;

    const all = await this.catalog.search({ pageSize: 200 });
    const selected = all.items.filter((a) => lot.artisanIds.includes(a.id));
    const csv = this.exporter.toCsv(selected);

    const dir = join(process.cwd(), 'uploads', 'buyer-exports');
    mkdirSync(dir, { recursive: true });
    const exportPath = join('uploads', 'buyer-exports', `lot-${lot.id}.csv`);
    writeFileSync(join(process.cwd(), exportPath), csv, 'utf8');

    await this.prisma.buyerLot.update({
      where: { id: lot.id },
      data: { paymentStatus: 'PAID', exportPath },
    });
  }
}
