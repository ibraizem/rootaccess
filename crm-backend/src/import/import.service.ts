import { Injectable, BadRequestException, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as XLSX from "xlsx";

/**
 * Mappage entre les noms de colonnes SQL/Excel et les champs Prisma (TypeScript).
 */
const PRISMA_FIELD_MAP: Record<string, string> = {
  'manager': 'manager',
  'activité': 'activite',
  'site web': 'siteWeb',
  'territoire': 'territoire',
  'code naf/ape': 'codeNafApe',
  'Date de Création (Sirene)': 'dateCreationSirene',
  'Catégorie Entreprise': 'categorieEntreprise',
  'Gérant': 'gerant',
  'Note Google': 'noteGoogle',
  'Nombre d\'avis': 'nombreAvis',
  'Lien Google Maps': 'lienGoogleMaps',
  'Statut RGE': 'statutRge',
  'Type de Qualification': 'typeQualification',
  'Qualité Artisanale': 'qualiteArtisanale',
  'Conventions Collectives (IDCC)': 'conventionsCollectives'
};

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(private readonly prisma: PrismaService) { }

  async parseHeaders(fileBuffer: Buffer) {
    try {
      const workbook = XLSX.read(fileBuffer, { type: "buffer" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const data: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      if (data.length === 0) throw new BadRequestException("Fichier vide");
      const headers = data[0].filter(h => !!h);
      return { headers, rowCount: data.length - 1 };
    } catch (e) {
      throw new BadRequestException("Erreur de lecture : " + e.message);
    }
  }

  async importLeads(
    fileBuffer: Buffer,
    campaignId?: string,
    mapping?: Record<string, string>,
    processId?: string,
    workspaceId?: string,
    userId?: string
  ) {
    this.logger.log(`🚀 IMPORTATION - Workspace: ${workspaceId} | Campaign: ${campaignId}`);

    if (!workspaceId) {
        throw new BadRequestException("ID Workspace manquant. Importation impossible sans espace de travail.");
    }

    const wsExists = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!wsExists) {
        throw new BadRequestException(`L'espace de travail "${workspaceId}" n'existe plus en base. Veuillez vous reconnecter.`);
    }

    // Résolution du cdoId et du statut initial depuis la campagne
    let cdoId: string | null = null;
    let defaultStatus = 'NEW';
    if (campaignId) {
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: campaignId },
        select: {
          cdoId: true,
          process: { select: { stage1Statuses: true } },
          cdo: { select: { processes: { where: { isActive: true }, select: { stage1Statuses: true }, take: 1 } } }
        }
      });
      if (campaign) {
        cdoId = campaign.cdoId || null;
        const proc = campaign.process || campaign.cdo?.processes?.[0];
        if (proc?.stage1Statuses && Array.isArray(proc.stage1Statuses) && proc.stage1Statuses.length > 0) {
          defaultStatus = String(proc.stage1Statuses[0]);
        }
      }
    }

    const workbook = XLSX.read(fileBuffer, { type: "buffer" });
    const records: any[] = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
    this.logger.log(`📊 Fichier lu : ${records.length} lignes.`);

    let importedCount = 0;
    const errors = [];

    for (const [index, record] of records.entries()) {
      try {
        const cleanRecord: Record<string, any> = {};
        Object.keys(record).forEach(k => cleanRecord[String(k).trim().toLowerCase()] = record[k]);

        const getRawVal = (target: string) => {
          const header = mapping ? Object.keys(mapping).find(h => mapping[h] === target) : null;
          if (!header) return null;
          const val = cleanRecord[header.trim().toLowerCase()];
          if (val === undefined || val === null || String(val).trim() === "") return null;
          return String(val).trim();
        };

        const email = getRawVal("email");
        const contactName = getRawVal("contactName") || getRawVal("name");
        const company = getRawVal("company") || getRawVal("raison_sociale");

        // Construction dynamique des données (Champs Core + Champs Étendus)
        const data: any = {
          contactName: contactName || null,
          company: company || null,
          email: email || null,
          phone: getRawVal("phone"),
          siren: getRawVal("siren"),
          siret: getRawVal("siret"),
          address: getRawVal("address"),
          city: getRawVal("city"),
          postalCode: getRawVal("postalCode"),
          department: getRawVal("department"),
          workspaceId,
          processId: processId || null,
          cdoId: cdoId || null,
          createdBy: userId,
          status: defaultStatus,
          source: 'Import',
          customFields: {}
        };

        // Remplissage des champs étendus mappés
        if (mapping) {
            Object.entries(mapping).forEach(([_header, target]) => {
                const val = getRawVal(target);
                if (val !== null) {
                    // Si c'est un champ Prisma connu (manager, activite, etc.)
                    const prismaField = PRISMA_FIELD_MAP[target] || target;
                    if (Object.keys(data).includes(prismaField) || Object.values(PRISMA_FIELD_MAP).includes(prismaField)) {
                        data[prismaField] = val;
                    } else if (target !== 'unmapped' && !['contactName', 'company', 'email', 'phone', 'siren', 'siret', 'address', 'city', 'postalCode', 'department'].includes(target)) {
                        // Sinon c'est une colonne vraiment personnalisée -> JSONB
                        data.customFields[target] = val;
                    }
                }
            });
        }

        await this.prisma.$transaction(async (tx) => {
          let lead = null;
          if (email) {
            lead = await tx.lead.findFirst({ where: { email, workspaceId } });
          }

          if (lead) {
            lead = await tx.lead.update({ where: { id: lead.id }, data });
          } else {
            lead = await tx.lead.create({ data });
          }

          if (campaignId) {
            await tx.campaignLead.upsert({
              where: { campaignId_leadId: { campaignId, leadId: lead.id } },
              create: { campaignId, leadId: lead.id },
              update: {}
            });
          }
        });
        importedCount++;
      } catch (e) {
        this.logger.error(`❌ Ligne ${index + 1} : ${e.message}`);
        errors.push(`Ligne ${index + 1}: ${e.message}`);
      }
    }

    return { 
        success: true, 
        imported: importedCount, 
        totalProcessed: records.length, 
        errors: errors.slice(0, 50) 
    };
  }
}
