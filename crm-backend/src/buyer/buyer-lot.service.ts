import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from '../saas-billing/stripe.service';
import { BuyerCatalogService } from './buyer-catalog.service';
import { CreateLotDto } from './dto/create-lot.dto';

export function computeLotPricing(artisanIds: string[], unitPrice: number) {
  const artisanCount = artisanIds.length;
  return { artisanCount, priceTotal: Math.round(artisanCount * unitPrice * 100) / 100 };
}

@Injectable()
export class BuyerLotService {
  constructor(
    private prisma: PrismaService,
    private catalog: BuyerCatalogService,
    private stripe: StripeService,
  ) {}

  /** Résout les artisanIds (sélection explicite ou résultat des critères, sans pagination). */
  async resolveArtisanIds(dto: CreateLotDto): Promise<string[]> {
    if (dto.artisanIds && dto.artisanIds.length > 0) return dto.artisanIds;
    const res = await this.catalog.search({ ...dto.criteria, page: 1, pageSize: 200 });
    return res.items.map((a) => a.id);
  }

  async createLot(dto: CreateLotDto, workspaceId: string, userId: string) {
    const artisanIds = await this.resolveArtisanIds(dto);
    const { artisanCount, priceTotal } = computeLotPricing(artisanIds, dto.unitPrice);
    return this.prisma.buyerLot.create({
      data: {
        workspaceId,
        label: dto.label,
        criteria: dto.criteria as any,
        artisanIds,
        artisanCount,
        unitPrice: dto.unitPrice,
        priceTotal,
        paymentStatus: 'PENDING',
        createdBy: userId,
      },
    });
  }

  async createCheckout(lotId: string, successUrl: string, cancelUrl: string) {
    const lot = await this.prisma.buyerLot.findUniqueOrThrow({ where: { id: lotId } });
    const session = await this.stripe.client.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(lot.priceTotal * 100),
          product_data: { name: `Lot artisans — ${lot.label} (${lot.artisanCount} artisans)` },
        },
      }],
      metadata: { buyerLotId: lot.id },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
    await this.prisma.buyerLot.update({
      where: { id: lot.id },
      data: { stripeCheckoutSessionId: session.id },
    });
    return { checkoutUrl: session.url, sessionId: session.id };
  }
}
