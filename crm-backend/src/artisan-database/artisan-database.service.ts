import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  ArtisanDatabaseQueryDto,
  ArtisanDatabaseResult,
  ArtisanDatabaseItem,
  CreateArtisanDatabaseDto,
  UpdateArtisanDatabaseDto,
} from './dto/query.dto';

@Injectable()
export class ArtisanDatabaseService {
  constructor(private prisma: PrismaService) {}

  async search(q: ArtisanDatabaseQueryDto): Promise<ArtisanDatabaseResult> {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, q.pageSize ?? 50));

    const where: any = {};
    if (q.metier) where.metiers = { has: q.metier.toUpperCase() };
    if (q.department) where.department = q.department;
    if (q.region) where.region = q.region;
    if (q.isRge) where.isRge = true;
    if (q.complianceStatus) where.complianceStatus = q.complianceStatus;
    if (q.minRating) where.noteGoogle = { gte: String(q.minRating) };
    if (q.search) {
      where.OR = [
        { company: { contains: q.search, mode: 'insensitive' } },
        { contactName: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
        { siret: { contains: q.search, mode: 'insensitive' } },
      ];
    }

    const [total, artisans] = await Promise.all([
      this.prisma.artisanDatabase.count({ where }),
      this.prisma.artisanDatabase.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const items: ArtisanDatabaseItem[] = artisans.map((a) => ({
      id: a.id,
      company: a.company,
      contactName: a.contactName,
      email: a.email,
      phone: a.phone,
      siret: a.siret,
      address: a.address,
      city: a.city,
      department: a.department,
      region: a.region,
      metiers: a.metiers,
      isRge: a.isRge,
      qualiteArtisanale: a.qualiteArtisanale,
      noteGoogle: a.noteGoogle,
      nombreAvis: a.nombreAvis,
      lienGoogleMaps: a.lienGoogleMaps,
      certifications: a.certifications,
      complianceStatus: a.complianceStatus,
      identityVerified: a.identityVerified,
      kbisVerified: a.kbisVerified,
      rcProVerified: a.rcProVerified,
      decennaleVerified: a.decennaleVerified,
      urssafVerified: a.urssafVerified,
      source: a.source,
      createdAt: a.createdAt,
    }));

    return { items, total, page, pageSize };
  }

  async findById(id: string) {
    return this.prisma.artisanDatabase.findUnique({ where: { id } });
  }

  async create(dto: CreateArtisanDatabaseDto) {
    return this.prisma.artisanDatabase.create({
      data: {
        ...dto,
        metiers: dto.metiers ?? [],
        source: dto.source ?? 'manual',
      },
    });
  }

  async update(id: string, dto: UpdateArtisanDatabaseDto) {
    const data: any = { ...dto };
    return this.prisma.artisanDatabase.update({
      where: { id },
      data,
    });
  }

  async remove(id: string) {
    return this.prisma.artisanDatabase.delete({ where: { id } });
  }

  async getStats() {
    const [total, byDepartment, byCompliance, byMetier] = await Promise.all([
      this.prisma.artisanDatabase.count(),
      this.prisma.artisanDatabase.groupBy({
        by: ['department'],
        _count: true,
        orderBy: { _count: { department: 'desc' } },
        take: 20,
      }),
      this.prisma.artisanDatabase.groupBy({
        by: ['complianceStatus'],
        _count: true,
      }),
      this.prisma.artisanDatabase.groupBy({
        by: ['metiers'],
        _count: true,
        orderBy: { _count: { metiers: 'desc' } },
        take: 20,
      }),
    ]);

    return {
      total,
      byDepartment: byDepartment.map((d) => ({
        department: d.department ?? 'Inconnu',
        count: d._count,
      })),
      byCompliance: byCompliance.map((c) => ({
        status: c.complianceStatus,
        count: c._count,
      })),
      byMetier: byMetier.map((m) => ({
        metier: m.metiers,
        count: m._count,
      })),
    };
  }

  async createFromPartner(data: {
    userId: string;
    company?: string;
    contactName?: string;
    email?: string;
    phone?: string;
    siret?: string;
    address?: string;
    department?: string;
    metiers?: string[];
  }) {
    const existing = await this.prisma.artisanDatabase.findFirst({
      where: { partnerUserId: data.userId },
    });
    if (existing) return existing;

    return this.prisma.artisanDatabase.create({
      data: {
        partnerUserId: data.userId,
        company: data.company,
        contactName: data.contactName,
        email: data.email,
        phone: data.phone,
        siret: data.siret,
        address: data.address,
        department: data.department,
        metiers: data.metiers ?? [],
        source: 'partner-invite',
      },
    });
  }

  async importCsv(rows: Record<string, string>[]) {
    let created = 0;
    let updated = 0;

    for (const row of rows) {
      const siret = row.siret?.trim();
      const company = row.company || row.entreprise || row.enseigne;
      const department = row.department || row.departement;

      const existing = siret
        ? await this.prisma.artisanDatabase.findFirst({ where: { siret } })
        : null;

      const data = {
        company: company ?? null,
        contactName: row.contactName || row.nom || null,
        email: row.email ?? null,
        phone: (row.phone || row.telephone) ?? null,
        siret: siret ?? null,
        siren: row.siren ?? null,
        address: (row.address || row.adresse) ?? null,
        city: (row.city || row.ville) ?? null,
        postalCode: (row.postalCode || row.codePostal) ?? null,
        department: department ?? null,
        region: row.region ?? null,
        metiers: (row.metiers || row.metier || '')
          .split(',')
          .map((m: string) => m.trim().toUpperCase())
          .filter(Boolean),
        codeNafApe: (row.codeNafApe || row.naf) ?? null,
        isRge: row.isRge === 'true' || row.isRge === '1',
        qualiteArtisanale: row.qualiteArtisanale ?? null,
        noteGoogle: (row.noteGoogle || row.rating) ?? null,
        nombreAvis: (row.nombreAvis || row.reviews) ?? null,
        lienGoogleMaps: row.lienGoogleMaps ?? null,
        source: 'import-csv',
      };

      if (existing) {
        await this.prisma.artisanDatabase.update({
          where: { id: existing.id },
          data,
        });
        updated++;
      } else {
        await this.prisma.artisanDatabase.create({ data });
        created++;
      }
    }

    return { created, updated, total: rows.length };
  }
}
