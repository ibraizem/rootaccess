import { Lead } from './api';

export interface ColumnDef {
    key: keyof Lead | string;
    label: string;
    visible: boolean;
    width?: number;
    originalKey?: string;
}

export interface Campaign {
    id: string;
    name: string;
    columnMapping?: any;
    status: string;
}

export interface SortConfig {
    key: string | null;
    direction: 'asc' | 'desc';
}

export interface FilterState {
    [key: string]: string;
}

export class LeadTableService {
    /**
     * Liste des clés SQL Core (Source de Vérité)
     */
    static readonly CORE_KEYS = [
        'status', 'contactName', 'company', 'email', 'phone',
        'siren', 'siret', 'address', 'city', 'postalCode',
        'department', 'createdAt', 'createdBy', 'id', 'score',
        'manager', 'activite', 'siteWeb', 'territoire', 'codeNafApe',
        'dateCreationSirene', 'categorieEntreprise', 'gerant', 'noteGoogle',
        'nombreAvis', 'lienGoogleMaps', 'statutRge', 'typeQualification',
        'qualiteArtisanale', 'conventionsCollectives',
        // Allax Lead — enrichis via webhook RA → CRM (cf. allax-ingest.controller).
        'allaxIntentScore', 'allaxIndustryFit', 'allaxSizeFit', 'allaxIsHiring',
        'allaxSignals', 'allaxExtractedAt', 'allaxDomain', 'allaxJobId',
    ];

    /**
     * Colonnes par défaut du tableau
     */
    static getDefaultColumns(): ColumnDef[] {
        return [
            { key: 'status', label: 'Statut', visible: true, width: 120 },
            { key: 'contactName', label: 'Nom du Contact', visible: true, width: 160 },
            { key: 'company', label: 'Raison Sociale', visible: true, width: 180 },
            { key: 'email', label: 'Email', visible: true, width: 200 },
            { key: 'phone', label: 'Téléphone', visible: true, width: 130 },
            { key: 'siren', label: 'SIREN', visible: true, width: 120 },
            { key: 'siret', label: 'SIRET', visible: true, width: 140 },
            { key: 'address', label: 'Adresse', visible: true, width: 200 },
            { key: 'city', label: 'Ville', visible: true, width: 120 },
            { key: 'postalCode', label: 'Code Postal', visible: true, width: 100 },
            { key: 'department', label: 'Département', visible: true, width: 120 },
            { key: 'createdAt', label: 'Date Création', visible: true, width: 130 },
            { key: 'createdBy', label: 'Créé Par', visible: true, width: 120 },
            { key: 'id', label: 'ID', visible: false, width: 200 },
            { key: 'manager', label: 'Manager', visible: false, width: 150 },
            { key: 'activite', label: 'Activité', visible: false, width: 160 },
            { key: 'siteWeb', label: 'Site Web', visible: false, width: 180 },
            { key: 'territoire', label: 'Territoire', visible: false, width: 130 },
            { key: 'codeNafApe', label: 'Code NAF / APE', visible: false, width: 130 },
            { key: 'dateCreationSirene', label: 'Date de Création (Sirene)', visible: false, width: 190 },
            { key: 'categorieEntreprise', label: 'Catégorie Entreprise', visible: false, width: 160 },
            { key: 'gerant', label: 'Gérant', visible: false, width: 150 },
            { key: 'noteGoogle', label: 'Note Google', visible: false, width: 120 },
            { key: 'nombreAvis', label: "Nombre d'Avis", visible: false, width: 120 },
            { key: 'lienGoogleMaps', label: 'Lien Google Maps', visible: false, width: 200 },
            { key: 'statutRge', label: 'Statut RGE', visible: false, width: 120 },
            { key: 'typeQualification', label: 'Type de Qualification', visible: false, width: 180 },
            { key: 'qualiteArtisanale', label: 'Qualité Artisanale', visible: false, width: 160 },
            { key: 'conventionsCollectives', label: 'Conventions Collectives', visible: false, width: 200 },
            // ── Colonnes Allax Lead (visibles par défaut pour la valeur perçue) ──
            { key: 'allaxIntentScore', label: 'Intent', visible: true, width: 90 },
            { key: 'allaxIndustryFit', label: 'Fit industrie', visible: false, width: 110 },
            { key: 'allaxSizeFit', label: 'Fit taille', visible: false, width: 100 },
            { key: 'allaxIsHiring', label: 'Recrute', visible: false, width: 90 },
            { key: 'allaxSignals', label: 'Signaux', visible: true, width: 180 },
            { key: 'allaxExtractedAt', label: 'Extrait Allax', visible: false, width: 140 },
            // ── Colonnes Solaire (lues depuis enrichedData.solar, libellés localisés au rendu) ──
            { key: 'solarPower', label: 'Puissance', visible: false, width: 110 },
            { key: 'solarProduction', label: 'Production', visible: false, width: 130 },
            { key: 'solarPayback', label: 'ROI', visible: false, width: 110 },
            { key: 'solarScore', label: 'Score solaire', visible: false, width: 110 },
        ];
    }

    /** Clés de colonnes solaires dérivées de enrichedData.solar (non persistées en SQL). */
    static readonly SOLAR_KEYS = ['solarPower', 'solarProduction', 'solarPayback', 'solarScore'];

    /**
     * Fusionne les colonnes sauvegardées avec les colonnes par défaut
     */
    static mergeDefaultColumnsWithCustom(defaults: ColumnDef[], custom: ColumnDef[]): ColumnDef[] {
        return defaults.map(defaultCol => {
            const savedCol = custom.find(c => c.key === defaultCol.key);
            return savedCol
                ? { ...defaultCol, label: savedCol.label, visible: savedCol.visible, width: savedCol.width || defaultCol.width }
                : defaultCol;
        }).filter(col => defaults.some(d => d.key === col.key));
    }

    /**
     * Construit les colonnes à partir du mapping d'une campagne
     */
    static buildColumnsFromMapping(mapping: any): ColumnDef[] {
        if (!mapping) {
            return this.getDefaultColumns();
        }

        if (typeof mapping === 'string') {
            try {
                mapping = JSON.parse(mapping);
            } catch (e) {
                console.error("Failed to parse columnMapping", e);
                return this.getDefaultColumns();
            }
        }

        if (typeof mapping !== 'object') {
            return this.getDefaultColumns();
        }

        // Support du nouveau format { fields, labels }
        const fields = mapping.fields || mapping;
        const labels = mapping.labels || {};

        const columns: ColumnDef[] = [];

        // 1. Identifier les colonnes à afficher
        Object.keys(fields).forEach(header => {
            const standardKey = fields[header];
            const key = standardKey || header;

            // Déduplication par clé : si c'est une clé core ou déjà ajoutée, on passe
            if (columns.some(c => c.key === key)) {
                return;
            }

            const label = labels[header] || (header !== key ? header : this.formatDiscoveryLabel(key));

            columns.push({
                key: key,
                label: label,
                visible: true,
                originalKey: header
            });
        });

        // 2. Ajouter les colonnes Core qui n'ont pas été incluses par le mapping
        const defaults = this.getDefaultColumns();
        defaults.forEach(def => {
            // Si la clé core est déjà présente (via mapping), on ne l'ajoute pas à nouveau
            if (!columns.some(c => c.key === def.key)) {
                columns.push(def);
            }
        });

        return columns;
    }

    /**
     * Récupère les colonnes initiales (avec fusion des sauvegardes)
     */
    static getInitialColumns(): ColumnDef[] {
        try {
            const savedSettings = localStorage.getItem('lead-table-columns-settings-v4');
            if (savedSettings) {
                const savedColumns = JSON.parse(savedSettings) as ColumnDef[];
                return this.mergeDefaultColumnsWithCustom(this.getDefaultColumns(), savedColumns);
            }
        } catch (error) {
            console.error("Failed to parse column settings from localStorage", error);
        }
        return this.getDefaultColumns();
    }

    /**
     * Sérialise les filtres pour la sauvegarde
     */
    static serializeFilters(filters: FilterState): string {
        return JSON.stringify(filters);
    }

    /**
     * Désérialise les filtres depuis la sauvegarde
     */
    static deserializeFilters(str: string): FilterState {
        try {
            return JSON.parse(str);
        } catch {
            return {};
        }
    }

    /**
     * Filtre les leads selon les colonnes et filtres actifs
     */
    static filterLeads(leads: Lead[], columns: ColumnDef[], filters: FilterState, searchQuery: string): Lead[] {
        return leads.filter(lead => {
            // Filtres par colonnes
            const matchesColumns = columns.every(col => {
                const filterValue = (filters as any)[col.key];
                if (!filterValue) return true;
                const cellValue = String(this.getCellValue(lead, col.key, col.originalKey) ?? '').toLowerCase();
                return cellValue.includes(filterValue.toLowerCase());
            });

            if (!matchesColumns) return false;

            // Recherche globale
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();

            const contactName = (lead.contactName || '').toLowerCase();
            const company = (lead.company || '').toLowerCase();
            const email = (lead.email || '').toLowerCase();
            const status = (lead.status || '').toLowerCase();

            return (
                contactName.includes(q) ||
                company.includes(q) ||
                email.includes(q) ||
                status.includes(q)
            );
        });
    }

    /**
     * Extrait la valeur d'un lead pour une colonne (core ou custom / JSON).
     * Utilise la même logique que l'affichage des cellules (key + originalKey pour les imports).
     */
    /**
     * Extrait la valeur d'un lead pour une colonne (core ou custom / JSON).
     * Version ULTRA-ROBUSTE : gère les accents, la casse, le JSON brut et les valeurs falsy.
     */
    static getCellValue(lead: Lead, key: string, originalKey?: string): any {
        if (!lead) return null;
        const L = lead as any;

        // Colonnes solaires : valeurs dérivées de enrichedData.solar (pour tri/filtre/affichage).
        if (key === 'solarPower' || key === 'solarProduction' || key === 'solarPayback' || key === 'solarScore') {
            const solar = L.enrichedData?.solar;
            if (!solar) return null;
            switch (key) {
                case 'solarPower': return solar.input?.peak_kwc ?? null;
                case 'solarProduction': return solar.analysis?.production_kwh_year ?? null;
                case 'solarPayback': return solar.simulation?.payback_years ?? null;
                case 'solarScore': return solar.simulation?.potential_score ?? null;
            }
        }

        // Helper pour vérifier si une valeur est REELLEMENT manquante
        const isNullish = (val: any) => val === null || val === undefined;
        const isEmptyStr = (val: any) => typeof val === 'string' && (val.trim() === '' || val.trim() === '-');

        // 1. Essayer la clé directe (SQL native ou aplatie par le backend)
        let value = L[key];
        
        // 2. Fallbacks spécifiques historiques (doublon de logique avec backend mais utile en sécurité front)
        if (isNullish(value) || isEmptyStr(value)) {
            if (key === 'phone') value = L.numéro_mobile || L.telephone;
            else if (key === 'company') value = L.entreprise || L.raison_sociale;
        }

        // 3. Extraction depuis customFields
        if ((isNullish(value) || isEmptyStr(value)) && L.customFields) {
            let cf = L.customFields;
            // Sécurité : si customFields est resté une chaîne JSON (cas rare mais bloquant)
            if (typeof cf === 'string') {
                try { cf = JSON.parse(cf); } catch { cf = {}; }
            }
            
            // a. Tentative directe
            if (!isNullish(cf[key])) value = cf[key];
            
            // b. Tentative via originalKey (nom de la colonne importée)
            if ((isNullish(value) || isEmptyStr(value)) && originalKey) {
                if (!isNullish(cf[originalKey])) value = cf[originalKey];
            }

            // c. RECHERCHE FUZZY (Dernier recours : insensible aux accents, casse, espaces)
            if (isNullish(value) || isEmptyStr(value)) {
                const normalize = (s: string) => s.toLowerCase()
                    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Enlever les accents
                    .replace(/[^a-z0-9]/g, ''); // Garder uniquement alphanumérique
                
                const target = normalize(key);
                const targetOriginal = originalKey ? normalize(originalKey) : null;
                
                const keys = Object.keys(cf);
                const foundKey = keys.find(k => {
                    const normK = normalize(k);
                    return normK === target || (targetOriginal && normK === targetOriginal);
                });
                
                if (foundKey) {
                    value = cf[foundKey];
                }
            }
        }

        // 4. Fallback sur les propriétés de premier niveau si originalKey est fourni
        if ((isNullish(value) || isEmptyStr(value)) && originalKey) {
            if (!isNullish(L[originalKey])) value = L[originalKey];
        }

        return value;
    }

    /**
     * Trie les leads selon la configuration de tri.
     * LOGIQUE COPIÉE DE SIRET - fonctionne parfaitement pour toutes les colonnes SQL natives
     * Si columnForSort est fourni avec originalKey, les colonnes personnalisées (JSON) sont prises en charge.
     */
    static sortLeads(leads: Lead[], sortConfig: SortConfig, columnForSort?: ColumnDef): Lead[] {
        if (!sortConfig.key) return leads;

        const { key, direction } = sortConfig;
        const isAsc = direction === 'asc';
        const originalKey = columnForSort?.originalKey;

        return [...leads].sort((a, b) => {
            let aValue = this.getCellValue(a, key, originalKey);
            let bValue = this.getCellValue(b, key, originalKey);

            // LOGIQUE EXACTE DE SIRET - Gestion des valeurs nulles/vides/tirets (toujours à la fin peu importe le sens du tri)
            const isEmpty = (val: any) => {
                if (val === null || val === undefined || val === '') return true;
                if (typeof val === 'string' && val.trim() === '-') return true;
                return false;
            };

            if (isEmpty(aValue) && isEmpty(bValue)) return 0;
            if (isEmpty(aValue)) return 1;
            if (isEmpty(bValue)) return -1;

            // LOGIQUE EXACTE DE SIRET - Comparaison numérique
            if (typeof aValue === 'number' && typeof bValue === 'number') {
                return isAsc ? aValue - bValue : bValue - aValue;
            }

            // LOGIQUE EXACTE DE SIRET - Comparaison textuelle (insensible à la casse/accents)
            const aStr = String(aValue);
            const bStr = String(bValue);
            return isAsc 
                ? aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' })
                : bStr.localeCompare(aStr, undefined, { numeric: true, sensitivity: 'base' });
        });
    }

    /**
     * Sauvegarde les paramètres des colonnes
     */
    static saveColumnSettings(columns: ColumnDef[], campaignId?: string): void {
        try {
            // Sauvegarde seulement si on est en mode "toutes les campagnes"
            if (!campaignId || campaignId === 'all') {
                const defaultKeys = this.getDefaultColumns().map(c => c.key);
                const columnsToSave = columns.filter(c => defaultKeys.includes(c.key));
                localStorage.setItem('lead-table-columns-settings-v4', JSON.stringify(columnsToSave));
            }
        } catch (error) {
            console.error("Failed to save column settings to localStorage", error);
        }
    }


    static formatDiscoveryLabel(key: string): string {
        // Remove prefixes
        let label = key.replace(/^custom_column_/, '').replace(/^custom_/, '');

        // Si le label commence par "activites" ou "adresse", on peut le retourner tel quel ou formaté
        if (label === 'activites' || label === 'adresse') return label;
        if (label === 'numéro_mobile') return 'Téléphone';
        if (label === 'entreprise') return 'Raison Sociale';

        // Replace underscores with spaces
        label = label.replace(/_/g, ' ');

        // Capitalize first letter
        return label.charAt(0).toUpperCase() + label.slice(1);
    }

    /**
     * Récupère les colonnes pour une campagne spécifique
     */
    static getColumnsForCampaign(campaign: Campaign | undefined, discoveredKeys: string[]): ColumnDef[] {
        let baseColumns: ColumnDef[] = [];

        if (!campaign || campaign.id === 'all') {
            // Mode "toutes les campagnes"
            baseColumns = this.getInitialColumns();
        } else {
            // Mode campagne spécifique
            let mapping = campaign.columnMapping;
            if (typeof mapping === 'string') {
                try { mapping = JSON.parse(mapping); } catch (e) { mapping = null; }
            }

            if (mapping && typeof mapping === 'object') {
                baseColumns = this.buildColumnsFromMapping(mapping);
            } else {
                // Fallback si pas de mapping : colonnes par défaut uniquement
                baseColumns = this.getDefaultColumns();
            }
        }

        // Fusion avec les clés découvertes dynamiquement (Leads déjà en base)
        const merged = [...baseColumns];
        discoveredKeys.forEach(key => {
            // RÈGLE D'OR : On n'ajoute JAMAIS une discoveredKey qui est déjà une CORE_KEY
            if (this.CORE_KEYS.includes(key)) {
                return;
            }

            if (!merged.some(m => m.key === key)) {
                merged.push({
                    key: key as any,
                    label: this.formatDiscoveryLabel(key),
                    visible: false // Caché par défaut, l'utilisateur l'active dans le sélecteur
                });
            }
        });

        return merged;
    }
}