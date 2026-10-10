import { PrismaClient } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DynamicColumnService {
  private prisma: PrismaClient;

  constructor(private prismaService: PrismaService) {
    this.prisma = this.prismaService;
  }

  /**
   * Crée dynamiquement une colonne SQL pour un champ custom fréquemment utilisé
   * SOLUTION RADICALE : transformer les custom_fields en colonnes SQL natives
   */
  async createDynamicColumn(columnName: string, columnType: 'string' | 'number' | 'boolean' = 'string'): Promise<boolean> {
    try {
      // 1. Vérifier si la colonne existe déjà
      const existingColumns = await this.prisma.$queryRaw<Array<{column_name: string}>>`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'Lead' 
        AND column_name = ${columnName}
      `;
      
      if (existingColumns && existingColumns.length > 0) {
        console.log(`Colonne ${columnName} existe déjà`);
        return true;
      }

      // 2. Créer la colonne SQL dynamiquement
      const sqlType = this.getSqlType(columnType);
      await this.prisma.$executeRaw`
        ALTER TABLE "Lead" 
        ADD COLUMN "${columnName}" ${sqlType}
      `;

      // 3. Ajouter au CORE_LEAD_FIELDS pour le filtrage/tri
      await this.updateCoreLeadFields(columnName);

      // 4. Migrer les données existantes depuis custom_fields
      await this.migrateDataFromCustomFields(columnName);

      console.log(`Colonne SQL ${columnName} créée avec succès !`);
      return true;
    } catch (error) {
      console.error(`Erreur création colonne ${columnName}:`, error);
      return false;
    }
  }

  /**
   * Crée plusieurs colonnes SQL en batch (pour les imports massifs)
   */
  async createMultipleDynamicColumns(columns: Array<{name: string, type: 'string' | 'number' | 'boolean'}>): Promise<{success: string[], failed: string[]}> {
    const success: string[] = [];
    const failed: string[] = [];

    for (const column of columns) {
      const result = await this.createDynamicColumn(column.name, column.type);
      if (result) {
        success.push(column.name);
      } else {
        failed.push(column.name);
      }
    }

    return { success, failed };
  }

  /**
   * Analyse les custom_fields les plus utilisés et suggère leur conversion en colonnes SQL
   */
  async analyzeCustomFieldsUsage(): Promise<Array<{column: string, usage: number, suggested: boolean}>> {
    try {
      // Analyser les 10000 premiers leads pour trouver les champs custom les plus utilisés
      const leads = await this.prisma.lead.findMany({
        select: { customFields: true },
        take: 10000,
        where: { customFields: { not: null } }
      });

      const fieldUsage = new Map<string, number>();

      for (const lead of leads) {
        if (lead.customFields && typeof lead.customFields === 'object') {
          for (const [fieldName] of Object.keys(lead.customFields)) {
            fieldUsage.set(fieldName, (fieldUsage.get(fieldName) || 0) + 1);
          }
        }
      }

      return Array.from(fieldUsage.entries())
        .map(([column, usage]) => ({
          column,
          usage,
          suggested: usage > 100 // Suggérer si utilisé dans >100 leads
        }))
        .sort((a, b) => b.usage - a.usage)
        .slice(0, 20); // Top 20 des champs les plus utilisés

    } catch (error) {
      console.error('Erreur analyse custom_fields:', error);
      return [];
    }
  }

  /**
   * Convertit un type TypeScript en type SQL
   */
  private getSqlType(columnType: 'string' | 'number' | 'boolean'): string {
    switch (columnType) {
      case 'string':
        return 'TEXT';
      case 'number':
        return 'DOUBLE PRECISION';
      case 'boolean':
        return 'BOOLEAN';
      default:
        return 'TEXT';
    }
  }

  /**
   * Met à jour la liste CORE_LEAD_FIELDS (nécessite un redémarrage du service)
   */
  private async updateCoreLeadFields(columnName: string): Promise<void> {
    // Note: Cette approche nécessite de modifier le fichier source et redémarrer
    // Alternative: utiliser une table de méta-données pour les colonnes dynamiques
    await this.prisma.$executeRaw`
      INSERT INTO "dynamic_columns" (column_name, column_type, created_at)
      VALUES (${columnName}, 'string', NOW())
      ON CONFLICT (column_name) DO NOTHING
    `;
  }

  /**
   * Migre les données depuis custom_fields vers la nouvelle colonne SQL
   */
  private async migrateDataFromCustomFields(columnName: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "Lead" 
      SET "${columnName}" = (custom_fields->>${columnName})
      WHERE custom_fields IS NOT NULL 
      AND custom_fields ? (${columnName})
    `;
  }

  /**
   * Synchronise les colonnes SQL avec les mappings des campagnes
   * APPEL AUTOMATIQUE à chaque import si nécessaire
   */
  async syncColumnsWithMappings(mappings: Record<string, string>): Promise<void> {
    const customColumns = Object.entries(mappings)
      .filter(([_, target]) => !this.isCoreColumn(target))
      .map(([_, target]) => target);

    if (customColumns.length === 0) return;

    console.log(`Synchronisation de ${customColumns.length} colonnes custom...`);
    
    const result = await this.createMultipleDynamicColumns(
      customColumns.map(name => ({ name, type: 'string' }))
    );

    console.log(`Colonnes créées: ${result.success.join(', ')}`);
    if (result.failed.length > 0) {
      console.error(`Échecs: ${result.failed.join(', ')}`);
    }
  }

  /**
   * Vérifie si une colonne est une colonne core
   */
  private isCoreColumn(columnName: string): boolean {
    const CORE_COLUMNS = [
      'contactName', 'company', 'email', 'phone', 'siren', 'siret',
      'address', 'city', 'postalCode', 'department', 'source',
      'status', 'score', 'frozenAt', 'createdBy', 'workspaceId',
      'processId', 'cdoId', 'assignedToId', 'trainingTrainerId',
      'enrichedData', 'enrichmentStatus', 'urssafSecurityCode', 'solvencyStatus'
    ];
    return CORE_COLUMNS.includes(columnName);
  }
}
