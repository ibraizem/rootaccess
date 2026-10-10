import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogQueryDto, CatalogResult, CatalogArtisan } from './dto/catalog-query.dto';

@Injectable()
export class BuyerCatalogService {
  constructor(private prisma: PrismaService) {}

  async search(q: CatalogQueryDto): Promise<CatalogResult> {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, q.pageSize ?? 50));

    const where: any = {};
    if (q.metier) where.metiers = { has: q.metier.toUpperCase() };
    if (q.department) where.department = q.department;
    if (q.isRge) where.isRge = true;
    if (q.minRating) where.noteGoogle = { gte: String(q.minRating) };
    if (q.search) {
      where.OR = [
        { company: { contains: q.search, mode: 'insensitive' } },
        { contactName: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
      ];
    }

    // Query ArtisanDatabase (base plateforme) au lieu de Lead (leads users)
    const [total, artisans] = await Promise.all([
      this.prisma.artisanDatabase.count({ where }),
      this.prisma.artisanDatabase.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true, company: true, contactName: true, email: true,
          phone: true, address: true, department: true, metiers: true,
          isRge: true, noteGoogle: true, nombreAvis: true, lienGoogleMaps: true,
          certifications: true, qualiteArtisanale: true, city: true,
        },
      }),
    ]);

    const items: CatalogArtisan[] = artisans.map((a) => ({
      id: a.id, company: a.company, contactName: a.contactName, email: a.email,
      phone: a.phone, address: a.address, department: a.department, metiers: a.metiers,
      isRge: a.isRge, noteGoogle: a.noteGoogle, nombreAvis: a.nombreAvis,
      lienGoogleMaps: a.lienGoogleMaps, certifications: a.certifications,
      qualiteArtisanale: a.qualiteArtisanale, categorieEntreprise: a.city,
    }));
    return { items, total, page, pageSize };
  }
}
