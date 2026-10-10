import { Lead } from './api';
import { ColumnDef } from './LeadTableService';

export class LeadColumnManager {
    private static readonly STORAGE_KEY = 'lead-table-columns-settings-v4';

    /**
     * Découvre les clés personnalisées à partir d'une liste de leads
     */
    static discoverKeysFromLeads(leads: Lead[]): string[] {
        const keys = new Set<string>();

        leads.forEach(lead => {
            if (lead.customFields && typeof lead.customFields === 'object') {
                Object.keys(lead.customFields).forEach(k => keys.add(k));
            }
        });

        return Array.from(keys).sort();
    }

    /**
     * Charge les colonnes sauvegardées par l'utilisateur
     */
    static loadUserColumns(): ColumnDef[] {
        try {
            const savedSettings = localStorage.getItem(this.STORAGE_KEY);
            if (savedSettings) {
                return JSON.parse(savedSettings) as ColumnDef[];
            }
        } catch (error) {
            console.error("Failed to load user columns from localStorage", error);
        }
        return [];
    }

    /**
     * Sauvegarde les colonnes utilisateur
     */
    static saveUserColumns(columns: ColumnDef[]): void {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(columns));
        } catch (error) {
            console.error("Failed to save user columns to localStorage", error);
        }
    }

    /**
     * Met à jour une colonne spécifique
     */
    static updateColumn(columns: ColumnDef[], key: string, updates: Partial<ColumnDef>): ColumnDef[] {
        return columns.map(col =>
            col.key === key ? { ...col, ...updates } : col
        );
    }

    /**
     * Ajoute une nouvelle colonne
     */
    static addColumn(columns: ColumnDef[], newColumn: ColumnDef): ColumnDef[] {
        // Évite les doublons
        if (columns.some(col => col.key === newColumn.key)) {
            return columns;
        }
        return [...columns, newColumn];
    }

    /**
     * Supprime une colonne
     */
    static removeColumn(columns: ColumnDef[], key: string): ColumnDef[] {
        return columns.filter(col => col.key !== key);
    }

    /**
     * Réorganise les colonnes (drag & drop)
     */
    static reorderColumns(columns: ColumnDef[], fromIndex: number, toIndex: number): ColumnDef[] {
        const newColumns = [...columns];
        const [moved] = newColumns.splice(fromIndex, 1);
        newColumns.splice(toIndex, 0, moved);
        return newColumns;
    }

    /**
     * Réinitialise les colonnes aux valeurs par défaut
     */
    static resetToDefaults(): ColumnDef[] {
        try {
            localStorage.removeItem(this.STORAGE_KEY);
        } catch (error) {
            console.error("Failed to reset columns in localStorage", error);
        }

        // Retourne les colonnes par défaut du service
        const { LeadTableService } = require('./LeadTableService');
        return LeadTableService.getDefaultColumns();
    }

    /**
     * Exporte la configuration des colonnes
     */
    static exportConfiguration(columns: ColumnDef[]): string {
        return JSON.stringify({
            columns,
            exportedAt: new Date().toISOString(),
            version: '1.0'
        }, null, 2);
    }

    /**
     * Importe une configuration de colonnes
     */
    static importConfiguration(jsonString: string): ColumnDef[] {
        try {
            const config = JSON.parse(jsonString);
            if (config.columns && Array.isArray(config.columns)) {
                return config.columns as ColumnDef[];
            }
        } catch (error) {
            console.error("Failed to import column configuration", error);
        }
        return [];
    }

    /**
     * Valide la configuration des colonnes
     */
    static validateColumns(columns: ColumnDef[]): { valid: boolean; errors: string[] } {
        const errors: string[] = [];

        if (!Array.isArray(columns)) {
            errors.push("Configuration doit être un tableau");
            return { valid: false, errors };
        }

        columns.forEach((col, index) => {
            if (!col.key) {
                errors.push(`Colonne ${index}: clé manquante`);
            }
            if (!col.label) {
                errors.push(`Colonne ${index}: label manquant`);
            }
            if (typeof col.visible !== 'boolean') {
                errors.push(`Colonne ${index}: visibilité doit être un booléen`);
            }
        });

        // Vérifie les doublons de clés
        const keys = columns.map(col => col.key);
        const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
        if (duplicates.length > 0) {
            errors.push(`Clés dupliquées: ${duplicates.join(', ')}`);
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Met à jour automatiquement les colonnes quand de nouvelles clés sont découvertes
     */
    static updateColumnsWithDiscoveredKeys(currentColumns: ColumnDef[], discoveredKeys: string[]): ColumnDef[] {
        const updatedColumns = [...currentColumns];

        discoveredKeys.forEach(key => {
            if (!updatedColumns.some(col => col.key === key)) {
                updatedColumns.push({
                    key: key as any,
                    label: key,
                    visible: true
                });
            }
        });

        return updatedColumns;
    }

    /**
     * Obtient un résumé des colonnes pour le debug
     */
    static getColumnsSummary(columns: ColumnDef[]): {
        total: number;
        visible: number;
        hidden: number;
        withCustomWidth: number;
    } {
        return {
            total: columns.length,
            visible: columns.filter(col => col.visible).length,
            hidden: columns.filter(col => !col.visible).length,
            withCustomWidth: columns.filter(col => col.width && col.width !== 150).length
        };
    }
}